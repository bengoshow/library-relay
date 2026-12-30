type Row = Record<string, string>;
type Loan = {
  key: string;
  title: string;
  author: string;
  format: string;
  audience: string;
  junior: string;
  series: string;
  returned: string;
  checkout: string;
  isbn: string;
  gid: string;
  catalog: string;
  url: string;
  subjects: string;
  work: string;
  edition: string;
};
type Decision = {
  rating?: string;
  choice: string;
  date: string;
  approx: boolean;
};
type Rule = {
  field: "author" | "series" | "title";
  value: string;
  bucket: string;
};
type Publication = {
  source?: "csv" | "manual";
  ratingMismatch?: boolean;
  rating?: string;
  key: string;
  work: string;
  stage: string;
  shelf: string;
  date: string;
  batch: string;
  isbn: string;
};
function fresh() {
  return {
    version: 1,
    notify: false,
    loans: [] as Loan[],
    books: [] as Row[],
    goodreadsRemaps: {} as Record<string, string>,
    candidates: [] as Loan[],
    dismissed: [] as string[],
    decisions: {} as Record<string, Decision>,
    juniorFilters: undefined as string[] | undefined,
    rules: [] as Rule[],
    pubs: [] as Publication[],
    errors: [] as string[],
    start: "2026-01-01",
    hours: 24,
    last: 0,
    attempt: 0,
    failures: 0,
    snapshot: 0,
    link: "",
    recent: [] as string[],
    source: false,
    folder: false,
  };
}
type State = ReturnType<typeof fresh>;
function restoreState(raw?: string | null): State {
  if (!raw) return fresh();
  const saved = JSON.parse(raw);
  if (saved?.version !== 1) throw Error("version");
  return { ...fresh(), ...saved };
}
const norm = (x: string) =>
  x
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
function isbn(raw: string) {
  let x = raw.replace(/[\s="\-]/g, "").toUpperCase();
  const check = (s: string) =>
    (10 -
      ([...s].reduce((sum, v, i) => sum + Number(v) * (i % 2 ? 3 : 1), 0) %
        10)) %
    10;
  if (
    /^\d{9}[\dX]$/.test(x) &&
    [...x].reduce((n, v, i) => n + (v === "X" ? 10 : +v) * (10 - i), 0) % 11 ===
      0
  ) {
    x = "978" + x.slice(0, 9);
    return x + check(x);
  }
  return /^97[89]\d{10}$/.test(x) && check(x.slice(0, 12)) === +x[12] ? x : "";
}
function readCSV(text: string) {
  const parsed = Papa.parse<Row>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    delimiter: ",",
    transformHeader: (h) => h.trim(),
  });
  if (
    parsed.errors.length ||
    !parsed.data.length ||
    Object.keys(
      (parsed.meta as { renamedHeaders?: object }).renamedHeaders || {},
    ).length
  )
    throw Error("csv");
  return parsed.data;
}
function rating(value?: string) {
  return value && /^[1-5]$/.test(value.trim()) ? value.trim() : "";
}
const goodreadsId = (book: Row) => book["Book Id"];
const editionISBNs = (book: Row) =>
  [...new Set([isbn(book.ISBN13 || ""), isbn(book.ISBN || "")].filter(Boolean))];
function previewSnapshot(s: State, text: string) {
  const books = readCSV(text);
  if (
    books.some(
      (r) =>
        !r.Title ||
        !r.Author ||
        !/^\d+$/.test(r["Book Id"]) ||
        !r["Exclusive Shelf"],
    )
  )
    throw Error("snapshot");
  const ids = new Set(books.map(goodreadsId));
  if (ids.size !== books.length) throw Error("snapshot");
  const missing = s.books.filter((book) => !ids.has(goodreadsId(book)));
  const byISBN = new Map<string, Set<Row>>();
  if (missing.length)
    for (const book of books)
      for (const id of editionISBNs(book)) {
        const editions = byISBN.get(id) ?? new Set<Row>();
        editions.add(book);
        byISBN.set(id, editions);
      }
  return {
    previous: s.books,
    books,
    missing: missing.map((book) => {
      const isbnValues = editionISBNs(book);
      const matches = new Set(
        isbnValues.flatMap((id) => [...(byISBN.get(id) ?? [])]),
      );
      const [candidate] = matches;
      const replacement =
        matches.size === 1 &&
        isbnValues.length === 1 &&
        editionISBNs(candidate).length === 1 &&
        workTitle(candidate.Title) === workTitle(book.Title) &&
        norm(candidate.Author) === norm(book.Author)
          ? candidate
          : undefined;
      return { book, replacement };
    }),
  };
}
function snapshot(s: State, text: string) {
  applySnapshot(s, previewSnapshot(s, text));
}
function applySnapshot(
  s: State,
  preview: ReturnType<typeof previewSnapshot>,
  choices: string[] = [],
) {
  if (s.books !== preview.previous || choices.length !== preview.missing.length)
    throw Error("partial");
  const changes = new Map<string, string>();
  for (const [index, { book, replacement }] of preview.missing.entries()) {
    const choice = choices[index];
    if (choice !== "remove" && (choice !== "remap" || !replacement))
      throw Error("partial");
    if (choice === "remap" && replacement)
      changes.set(goodreadsId(book), goodreadsId(replacement));
  }
  const ids = new Set(preview.books.map(goodreadsId));
  const remaps: Record<string, string> = {};
  for (const [old, current] of Object.entries(s.goodreadsRemaps)) {
    const target = changes.get(current) ?? current;
    if (!ids.has(old) && ids.has(target)) remaps[old] = target;
  }
  for (const [old, target] of changes) remaps[old] = target;
  s.goodreadsRemaps = remaps;
  s.books = preview.books;
  s.snapshot = Date.now();
  for (const p of s.pubs) {
    const loan = s.loans.find((l) => l.key === p.key)!;
    const { book } = match(s, loan);
    if (p.stage === "Verified") p.stage = "Check snapshot";
    if (p.rating) {
      p.ratingMismatch = rating(book?.["My Rating"]) !== p.rating;
      if (p.ratingMismatch) continue;
    }
    if (
      book &&
      book["Exclusive Shelf"] === "read" &&
      (!p.shelf || shelves(book).includes(p.shelf)) &&
      (!p.date || book["Date Read"]?.replaceAll("/", "-") === p.date)
    )
      p.stage = "Verified";
  }
}
const shelves = (b: Row) =>
  (b.Bookshelves || "").split(",").map((x) => x.trim());
function day(v: string) {
  if (!v) return "";
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) v = m[3] + "-" + m[1].padStart(2, "0") + "-" + m[2].padStart(2, "0");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(v) ||
    new Date(v + "T12:00Z").toISOString().slice(0, 10) !== v
  )
    throw Error("date");
  return v;
}
function normalize(r: Row): Loan {
  if (!r || typeof r !== "object") throw Error("row");
  const data = new Map(
    Object.entries(r).map(([k, v]) => [norm(k).replaceAll(" ", ""), v]),
  );
  function get(...keys: string[]) {
    for (const k of keys) {
      const v = data.get(k);
      if (typeof v === "string" || typeof v === "number")
        if (String(v).trim()) return String(v).trim();
    }
    return "";
  }
  const title = get("title"),
    author = get("author"),
    format = get("format"),
    catalog = get("catalogid", "catalog"),
    returned = day(get("returndate", "returned", "datereturned")),
    checkout = day(get("checkoutdate", "checkout")),
    gid = get("goodreadsid"),
    id = isbn(get("isbn13")) || isbn(get("isbn"));
  if (
    data.has("exclusiveshelf") ||
    data.has("bookid") ||
    ![
      "returned",
      "returndate",
      "datereturned",
      "checkout",
      "checkoutdate",
      "catalogid",
      "loanid",
      "format",
    ].some((k) => data.has(k)) ||
    !norm(title) ||
    (!returned && !checkout && !catalog && !author && !get("loanid")) ||
    (gid && !/^\d+$/.test(gid))
  )
    throw Error("fields");
  const work = JSON.stringify([
      workTitle(title),
      norm(author) || catalog || id,
    ]),
    edition = catalog || id || JSON.stringify([work, format]);
  const key = JSON.stringify(
    get("loanid")
      ? ["event", get("loanid")]
      : [edition, checkout ? "out" + checkout : "in" + returned],
  );
  return {
    key,
    title,
    author,
    format,
    catalog,
    returned,
    checkout,
    gid,
    isbn: id,
    work,
    edition,
    audience: get("audience"),
    junior: importedGroup(get("callnumber"), get("category"), get("audience")),
    subjects: get("subjects", "subject"),
    series: get("series"),
    url: get("url", "recordurl"),
  };
}
function ingest(s: State, text: string) {
  const input = text.startsWith("RELAY_PRINT:")
    ? parsePrints(text)
    : /^\s*[\[{]/.test(text)
      ? JSON.parse(text)
      : readCSV(text);
  const pages = Array.isArray(input)
    ? [{ items: input, next: false }]
    : input.pages;
  if (!Array.isArray(pages) || !pages.length) throw Error("pages");
  const loans = new Map(s.loans.map((l) => [l.key, l])),
    recent = new Set<string>();
  for (const [i, page] of pages.entries()) {
    if (
      !page ||
      page.error ||
      page.next !== i < pages.length - 1 ||
      !Array.isArray(page.items) ||
      !page.items.length
    )
      throw Error("incomplete");
    for (const row of page.items) {
      const l = normalize(row);
      if ((l.returned || l.checkout) && (l.returned || l.checkout) < s.start)
        continue;
      const old = loans.get(l.key);
      if (!old) recent.add(l.key);
      else {
        if (
          (["isbn", "gid", "checkout", "catalog"] as const).some(
            (k) => old[k] && l[k] && old[k] !== l[k],
          )
        )
          throw Error("identity");
        if (
          norm(old.title) !== norm(l.title) ||
          (old.author && l.author && norm(old.author) !== norm(l.author))
        )
          throw Error("collision");
        for (const k of Object.keys(l) as (keyof Loan)[])
          if (!l[k]) l[k] = old[k];
        l.work = JSON.stringify([
          workTitle(l.title),
          norm(l.author) || l.catalog || l.isbn,
        ]);
        if (
          s.decisions[l.key] &&
          (old.work !== l.work ||
            old.isbn !== l.isbn ||
            old.gid !== l.gid ||
            old.returned !== l.returned)
        )
          throw Error("changed");
      }
      loans.set(l.key, l);
    }
  }
  s.loans = [...loans.values()];
  s.recent = [...recent];
  s.last = s.attempt = Date.now();
  s.failures = 0;
  return pages.reduce(
    (n: number, page: { items: Row[] }) => n + page.items.length,
    0,
  );
}
function previewHistory(current: State, data: string) {
  const source = fresh();
  source.start = "";
  const rawRows = ingest(source, data);
  const dates = source.loans
    .map((l) => l.checkout || l.returned)
    .filter(Boolean)
    .sort();
  const result = structuredClone(current);
  result.start = "";
  ingest(result, data);
  const added = result.recent.length;
  Object.assign(result, {
    start: current.start,
    last: current.last,
    attempt: current.attempt,
    failures: current.failures,
    recent: current.recent,
  });
  const years = new Map<string, number>();
  for (const l of source.loans) {
    const year = (l.checkout || l.returned).slice(0, 4) || "Undated";
    years.set(year, (years.get(year) || 0) + 1);
  }
  return {
    result,
    years,
    repeated: rawRows - source.loans.length,
    dates,
    total: source.loans.length,
    added,
  };
}
const buckets = ["Eligible", "Children’s", "Non-book", "Uncertain"];
const juniorShelves = new Map([
  ["GN", "Graphic Novels"],
  ["FIC", "Chapter Books"],
  ["E", "Early Chapter Books"],
  ["Z", "Beginning Readers"],
  ["P", "Picture Books"],
  ["B", "Biographies"],
  ["READALONG", "Readalongs"],
  ["NUM", "Nonfiction"],
  ["OTHER", "Other"],
]);
const juniorGroups = Array.from(
  juniorShelves.values(),
  (name) => "Junior " + name,
);
const filterGroups = [
  ...juniorGroups,
  ...juniorGroups.map((name) => "Possible " + name),
];

function importedGroup(call: string, category: string, audience: string) {
  const parts = call
    .toUpperCase()
    .replace(/^SPANISH\s+/, "")
    .split(/\s+/);
  if (parts[0] === "J") {
    const code = parts[1] === "LT" ? parts[2] : parts[1];
    return (
      "Junior " +
      (juniorShelves.get(/^\d/.test(code) ? "NUM" : code) ?? "Other")
    );
  }
  if (call) return "";
  const name = category || audience.match(/^Juvenile \((.+)\)$/)?.[1] || "";
  return filterGroups.includes(name) ? name : "";
}

// Earlier libraries retained the audience label but discarded CSV categories.
function juniorGroup(l: Loan) {
  return l.junior || importedGroup("", "", l.audience);
}
function juniorSelection(s: State) {
  return s.juniorFilters ?? juniorGroups;
}

function classify(s: State, l: Loan) {
  const rule = s.rules.find((r) => norm(l[r.field]) === norm(r.value));
  if (rule)
    return {
      bucket: rule.bucket,
      reason: "Your " + rule.field + " rule",
      confidence: "Manual",
    };
  const a = norm(l.audience + " " + l.subjects),
    f = norm(l.format);
  const result = (i: number, reason: string) => ({
    bucket: buckets[i],
    reason,
    confidence: i === 3 ? "Low" : "High",
  });
  if (/\b(dvd|blu ray|movie|music|film|game|video|magazine)\b/.test(f))
    return result(2, l.format);
  const group = juniorGroup(l);
  if (group) {
    const exclude = juniorSelection(s).includes(group);
    return {
      ...result(exclude ? 1 : 3, group),
      confidence: group.startsWith("Possible ") ? "Low" : "Inferred",
    };
  }
  if (
    /\b(children|child|juvenile|kids|middle grade|middle school|j fiction|j graphic)\b/.test(
      a + " " + f,
    )
  )
    return result(1, l.audience || l.subjects || l.format);
  if (/\b(ya|young adult|teen)\b/.test(a)) return result(3, "Check audience");
  if (
    /\badult\b/.test(a) &&
    /\b(book|novel|audio|audiobook|ebook|fiction|nonfiction|comic|print)\b/.test(
      f,
    )
  )
    return {
      ...result(0, l.audience || "Adult subject"),
      confidence: l.audience.startsWith("Adult (") ? "Inferred" : "High",
    };
  return result(3, "Check format and audience");
}
const cache = new WeakMap<Row[], WeakMap<Loan, ReturnType<typeof lookup>>>();
function match(s: State, l: Loan) {
  let index = cache.get(s.books);
  if (!index) {
    index = new WeakMap();
    cache.set(s.books, index);
  }
  let value = index.get(l);
  if (!value) {
    value = lookup(s, l);
    index.set(l, value);
  }
  return value;
}
function workTitle(title: string) {
  return norm(title).replace(/ a novel$/, "");
}
function isStudyGuide(title: string, author: string) {
  const guidePublisher = /\b(?:spark ?notes|cliffs? ?notes|super ?summary)\b/;
  return guidePublisher.test(norm(author)) || guidePublisher.test(norm(title)) ||
    /\b(?:study guide|reading guide|study companion|summary and analysis)\b/.test(norm(title));
}
function lookup(s: State, l: Loan) {
  const same = s.books.filter(
    (b) =>
      workTitle(b.Title) === workTitle(l.title) &&
      !!norm(l.author) &&
      norm(b.Author) === norm(l.author),
  );
  const gid = s.goodreadsRemaps[l.gid] || l.gid;
  const exact = s.books.filter((b) => gid && goodreadsId(b) === gid);
  const ids = s.books.filter(
    (b) =>
      l.isbn && [isbn(b.ISBN13 || ""), isbn(b.ISBN || "")].includes(l.isbn),
  );
  const hits = exact.length
    ? exact
    : ids.length
      ? [...new Set([...ids, ...same])]
      : same;
  const base = (t: string) => workTitle(t.split(/[:(]/)[0]);
  const possible = s.books.some((b) => base(b.Title) === base(l.title));
  const guideConflict = hits.some((b) => isStudyGuide(b.Title, b.Author) !== isStudyGuide(l.title, l.author));
  const ambiguous =
    guideConflict || hits.length > 1 ||
    (!hits.length &&
      (possible || !norm(l.author) || !!l.gid || (!l.returned && !l.checkout)));
  return {
    book: !ambiguous && hits.length === 1 ? hits[0] : undefined,
    ambiguous,
    label: guideConflict ? "Check study guide edition" : ambiguous
      ? "Check match or date"
      : exact.length
        ? "Goodreads ID"
        : ids.length
          ? "ISBN"
          : same.length
            ? "Title + author"
            : "No match",
  };
}
function inspectLoan(s: State, l: Loan) {
  const d = s.decisions[l.key],
    c = classify(s, l),
    m = match(s, l),
    p = s.pubs.find((p) => p.key === l.key);
  const shelf = d?.date ? "read-in-" + d.date.slice(0, 4) : "";
  const prior = s.pubs.some(
    (p) =>
      (p.work === l.work || (!!l.isbn && p.isbn === l.isbn)) && p.key !== l.key,
  );
  const excluded = d
    ? ["Kid’s book", "Not mine"].includes(d.choice)
    : [buckets[1], buckets[2]].includes(c.bucket);
  const eligible =
    !excluded &&
    !d &&
    c.bucket === buckets[0] &&
    !!(l.returned || l.checkout) &&
    !m.ambiguous;
  const approved = d?.choice === "Finished";
  const ready =
    !!s.snapshot && approved && !p && !m.book && !m.ambiguous && !prior;
  return { d, c, m, p, shelf, prior, excluded, eligible, approved, ready };
}
function csv(rows: Row[]) {
  if (!rows.length) throw Error("empty");
  return Papa.unparse(rows, { escapeFormulae: true, newline: "\r\n" });
}
function exportRow(l: Loan, p: Publication): Row {
  return {
    Title: l.title.replace(/(?:\s*:\s*|\s+)a novel$/i, "").trim() || l.title,
    Author: l.author,
    ISBN: p.isbn,
    "My Rating": rating(p.rating),
    "Date Read": p.date.replaceAll("-", "/"),
    Bookshelves: ["read", p.shelf].filter(Boolean).join(", "),
    "Exclusive Shelf": "read",
  };
}
function plan(s: State) {
  const pubs: Publication[] = [],
    rows: Row[] = [];
  const batch = new Date().toISOString();
  // Join editions transitively so a shared ISBN cannot bypass a work conflict.
  const groups = new Map<string, Set<Loan>>();
  const keys = (l: Loan) => [l.work, ...(l.isbn ? ["isbn:" + l.isbn] : [])];
  for (const l of s.loans) {
    const group = groups.get(l.work) ?? new Set<Loan>();
    const other = l.isbn && groups.get("isbn:" + l.isbn);
    if (other && other !== group)
      for (const item of other) {
        group.add(item);
        for (const k of keys(item)) groups.set(k, group);
      }
    group.add(l);
    for (const k of keys(l)) groups.set(k, group);
  }
  const conflicts = new Set<Loan>(),
    manual = new Set<Loan>();
  for (const group of new Set(groups.values())) {
    const members = [...group];
    const ready = members.filter((item) => inspectLoan(s, item).ready);
    if (!ready.length) continue;
    if (
      members.some((item) => {
        const { m, p, prior } = inspectLoan(s, item);
        return m.book || m.ambiguous || p || prior;
      })
    ) {
      for (const item of ready) manual.add(item);
      continue;
    }
    const [l] = ready;
    const { d, shelf } = inspectLoan(s, l);
    const stars = rating(d.rating);
    if (ready.some((item) => rating(s.decisions[item.key].rating) !== stars)) {
      for (const item of ready) conflicts.add(item);
      continue;
    }
    const publication: Publication = {
      source: "csv",
      key: l.key,
      work: l.work,
      stage: "Exported",
      rating: stars,
      shelf,
      date: d.date,
      batch,
      isbn: l.isbn,
    };
    pubs.push(publication);
    rows.push(exportRow(l, publication));
  }
  return { pubs, rows, conflicts, manual };
}
function due(s: State) {
  return s.hours && s.source
    ? s.failures
      ? s.attempt + Math.min(3600000, 60000 * 2 ** Math.min(6, s.failures - 1))
      : s.last + s.hours * 3600000
    : 0;
}
