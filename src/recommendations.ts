function shelfCandidate(row: Row) {
  return normalize({
    title: row.Title,
    author: row.Author,
    isbn13: row.ISBN13,
    isbn: row.ISBN,
    format: "",
    goodreadsId: row["Book Id"],
  });
}
function previewCandidates(s: State, text: string) {
  const added: Loan[] = [];
  let duplicates = 0,
    uncertain = 0,
    shelfMatches = 0;
  const seen = new Set((s.candidates || []).map((b) => b.work));
  const identifiers = new Map(
    (s.candidates || []).filter((b) => b.isbn).map((b) => [b.isbn, b.work]),
  );
  for (const row of readCSV(text)) {
    const fields = Object.fromEntries(
      Object.entries(row).map(([k, v]) => [norm(k), v.trim()]),
    );
    if (!norm(fields.title || "") || !norm(fields.author || ""))
      throw Error("Book list requires title and author");
    const book = normalize({
      title: fields.title,
      author: fields.author,
      format: fields.format || "",
      subjects: fields.subjects || "",
      series: fields.series || "",
      isbn: fields.isbn || fields.isbn13 || "",
      catalogId: fields.catalogid || fields["catalog id"] || "",
      recordUrl: fields.recordurl || fields["record url"] || "",
    });
    const hit = match(s, book);
    if (hit.book) book.work = shelfCandidate(hit.book).work;
    if (
      (book.isbn &&
        identifiers.has(book.isbn) &&
        identifiers.get(book.isbn) !== book.work) ||
      (!hit.book &&
        s.books.some(
          (b) =>
            workTitle(b.Title.split(/[:(]/)[0]) ===
            workTitle(book.title.split(/[:(]/)[0]),
        ))
    ) {
      uncertain++;
      continue;
    }
    if (seen.has(book.work)) {
      duplicates++;
      continue;
    }
    if (hit.book) shelfMatches++;
    seen.add(book.work);
    if (book.isbn) identifiers.set(book.isbn, book.work);
    added.push(book);
  }
  return { added, duplicates, uncertain, shelfMatches };
}
function recommendationFeatures(book: Loan) {
  return [
    ...new Set(
      [
        ["author", book.author],
        ["series", book.series],
        ...book.subjects.split(/[,;|]/).map((v) => ["subject", v]),
      ]
        .filter(([, v]) => norm(v))
        .map(([kind, v]) => kind + "=" + norm(v)),
    ),
  ];
}
function recommendations(s: State) {
  const pool = new Map<
    string,
    { book: Loan; source: string; editionISBN: string }
  >();
  const signals = new Map<
    string,
    { book: Loan; stars: Set<string>; local: boolean }
  >();
  const blocked = new Set(s.dismissed || []);
  function signal(book: Loan, stars: string, local: boolean) {
    let entry = signals.get(book.work);
    if (!entry) {
      entry = { book, stars: new Set(), local: false };
      signals.set(book.work, entry);
    }
    if (local) entry.book = book;
    if (local && stars && !entry.local) {
      entry.stars.clear();
      entry.local = true;
    }
    if (stars && (local || !entry.local)) entry.stars.add(stars);
  }
  const blockedISBNs = new Set<string>();
  for (const row of s.books) {
    const book = shelfCandidate(row),
      stars = rating(row["My Rating"]);
    if (row["Exclusive Shelf"] === "to-read" && !stars)
      pool.set(book.work, {
        book,
        source: "Goodreads to-read",
        editionISBN: book.isbn,
      });
    else {
      blocked.add(book.work);
      if (book.isbn) blockedISBNs.add(book.isbn);
    }
    if (stars || row["Exclusive Shelf"] === "read") signal(book, stars, false);
  }
  const localRatings = new Map<string, Set<string>>();
  for (const loan of s.loans) {
    const decision = s.decisions[loan.key],
      hit = match(s, loan);
    const work = hit.book ? shelfCandidate(hit.book).work : loan.work;
    if (
      (decision && decision.choice !== "Defer") ||
      ["Children’s", "Non-book"].includes(classify(s, loan).bucket)
    ) {
      blocked.add(work);
      if (loan.isbn) blockedISBNs.add(loan.isbn);
    }
    if (
      decision?.choice === "Finished" &&
      (!hit.ambiguous ||
        !s.books.some(
          (b) =>
            workTitle(b.Title.split(/[:(]/)[0]) ===
            workTitle(loan.title.split(/[:(]/)[0]),
        ))
    ) {
      const values = localRatings.get(work) || new Set<string>();
      values.add(rating(decision.rating));
      localRatings.set(work, values);
      signal({ ...loan, work }, rating(decision.rating), true);
    }
  }
  for (const book of s.candidates || []) {
    const hit = match(s, book);
    if (
      !hit.book &&
      s.books.some(
        (b) =>
          workTitle(b.Title.split(/[:(]/)[0]) ===
          workTitle(book.title.split(/[:(]/)[0]),
      )
    )
      continue;
    const work = hit.book ? shelfCandidate(hit.book).work : book.work;
    if (blocked.has(book.work)) blocked.add(work);
    const shelfPick = pool.get(work);
    pool.set(work, {
      book: { ...book, work, isbn: book.isbn || shelfPick?.book.isbn || "" },
      // A known local format may differ from the Goodreads edition.
      editionISBN: book.isbn || (!book.format ? shelfPick?.editionISBN || "" : ""),
      source: shelfPick
        ? "Goodreads to-read and local list"
        : "Local book list",
    });
  }
  const evidence = new Map<
    string,
    { sum: number; count: number; best: number; label: string }
  >();
  for (const { book, stars } of signals.values()) {
    if (stars.size > 1 || (localRatings.get(book.work)?.size || 0) > 1)
      continue;
    const star = [...stars][0],
      weight = star ? [0, -3, -2, 0, 2, 3][Number(star)] : 0.4;
    for (const feature of recommendationFeatures(book)) {
      const item = evidence.get(feature) || {
        sum: 0,
        count: 0,
        best: 0,
        label: "",
      };
      item.sum += weight;
      item.count++;
      if (weight > item.best) {
        item.best = weight;
        item.label =
          book.title + (star ? " (" + star + " stars)" : " (finished)");
      }
      evidence.set(feature, item);
    }
  }
  let eligible = 0;
  const ranked: {
    book: Loan;
    source: string;
    editionISBN: string;
    reason: string;
    score: number;
  }[] = [];
  for (const { book, source, editionISBN } of pool.values()) {
    if (
      blocked.has(book.work) ||
      blockedISBNs.has(book.isbn) ||
      ["Children’s", "Non-book"].includes(classify(s, book).bucket)
    )
      continue;
    eligible++;
    let score = 0,
      best = 0,
      reason = "";
    for (const feature of recommendationFeatures(book)) {
      const item = evidence.get(feature);
      if (!item) continue;
      const [kind, value] = feature.split("=");
      const contribution =
        (item.sum / item.count) * (kind === "author" ? 2 : 1);
      score += contribution;
      if (contribution > best) {
        best = contribution;
        reason = "Shares " + kind + " (" + value + ") with " + item.label + ".";
      }
    }
    if (score > 0) ranked.push({ book, source, editionISBN, reason, score });
  }
  ranked.sort(
    (a, b) => b.score - a.score || a.book.title.localeCompare(b.book.title),
  );
  const picks: typeof ranked = [];
  const authors = new Set<string>();
  while (ranked.length && picks.length < 5) {
    const idx = ranked.findIndex(
      (r) =>
        r.score >= ranked[0].score * 0.9 && !authors.has(norm(r.book.author)),
    );
    const [pick] = ranked.splice(Math.max(0, idx), 1);
    picks.push(pick);
    authors.add(norm(pick.book.author));
  }
  return { picks, eligible, signals: evidence.size };
}
