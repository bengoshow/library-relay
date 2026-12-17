// Replay a chronological split using only dated, personally confirmed reads.
// Unknown dates and uncertain matches cannot establish when evidence was available.
function evaluateRecommendations(s: State): string {
  const key = (title: string, author: string) =>
    JSON.stringify([workTitle(title), norm(author)]);
  type Example = {
    title: string;
    author: string;
    date: string;
    stars: string;
    series: string;
    subjects: string;
  };
  const examples = new Map<string, Example>();
  const conflicts = new Set<string>();
  const local = new Set<string>();
  const repeatDates = new Set<string>();
  function add(item: Example, fromLoan: boolean) {
    const id = key(item.title, item.author);
    const previous = examples.get(id);
    if (fromLoan && !local.has(id)) {
      local.add(id);
      conflicts.delete(id);
    } else if (previous && item.stars !== previous.stars) conflicts.add(id);
    if (previous && previous.date !== item.date) repeatDates.add(id);
    examples.set(id, item);
  }
  for (const b of s.books) {
    if (b["Exclusive Shelf"] !== "read") continue;
    add(
      {
        title: b.Title,
        author: b.Author,
        date: (b["Date Read"] || "").replaceAll("/", "-"),
        stars: rating(b["My Rating"]),
        series: "",
        subjects: "",
      },
      false,
    );
  }
  for (const l of s.loans) {
    const d = s.decisions[l.key];
    if (d?.choice !== "Finished") continue;
    const m = match(s, l);
    if (m.ambiguous) continue;
    add(
      {
        title: m.book?.Title || l.title,
        author: m.book?.Author || l.author,
        date: d.date,
        stars: rating(d.rating) || rating(m.book?.["My Rating"]),
        subjects: l.subjects,
        series: l.series,
      },
      true,
    );
  }
  const ordered = [...examples.entries()]
    .filter(
      ([id, e]) =>
        !conflicts.has(id) && !repeatDates.has(id) && e.author && /^\d{4}-\d{2}-\d{2}$/.test(e.date),
    )
    .map(([, e]) => e)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (ordered.length < 9)
    return "History check needs at least nine distinct dated reads, including later four- or five-star books.";
  const cutoff =
    ordered[Math.min(Math.floor(ordered.length * 0.75), ordered.length - 6)]
      .date;
  const train = ordered.filter((e) => e.date < cutoff);
  const pool = ordered.filter((e) => e.date >= cutoff);
  const favorites = pool.filter((e) => Number(e.stars) >= 4);
  if (train.length < 3 || !favorites.length)
    return "History check needs three earlier reads and at least one later four- or five-star book.";
  const replay = fresh();
  const authors = new Map<string, number>();
  for (const e of train) {
    const loan = normalize({
      ...e,
      format: "Book",
      audience: "Adult",
      returned: e.date,
    });
    replay.loans.push(loan);
    replay.decisions[loan.key] = {
      choice: "Finished",
      date: e.date,
      approx: false,
      rating: e.stars,
    };
    if (Number(e.stars) >= 4)
      authors.set(norm(e.author), (authors.get(norm(e.author)) || 0) + 1);
  }
  const authorScore = (e: Example) => authors.get(norm(e.author)) || 0;
  const baseline = pool
    .filter((e) => authorScore(e) > 0)
    .sort(
      (a, b) =>
        authorScore(b) - authorScore(a) || a.title.localeCompare(b.title),
    )
    .slice(0, 5);
  const hits = (picks: { title: string; author: string }[]) =>
    favorites.filter((e) =>
      picks.some((p) => key(p.title, p.author) === key(e.title, e.author)),
    ).length;
  replay.candidates = pool.map((e) =>
    normalize({
      title: e.title,
      author: e.author,
      series: e.series,
      subjects: e.subjects,
      format: "Book",
    }),
  );
  const picks = recommendations(replay).picks.map((p) => p.book);
  return (
    "Using " +
    train.length +
    " earlier reads to rank " +
    pool.length +
    " later titles, the top five contained " +
    hits(picks) +
    " of " +
    favorites.length +
    " later favorites. Favorite-author ranking found " +
    hits(baseline) +
    ". " +
    pool.filter((e) => e.series || e.subjects).length +
    " later titles had series or subject metadata."
  );
}
