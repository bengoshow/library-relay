const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  Papa = require("papaparse");
const api = new Function(
  "Papa",
  fs.readFileSync("build/app.js", "utf8").split("const bridge =")[0] +
    ";return {fresh,restoreState,previewHistory,ingest,snapshot,previewSnapshot,applySnapshot,inspectLoan,day,classify,plan,match,csv,isbn,due,normalize}",
)(Papa);
const {
  fresh,
  ingest,
  snapshot,
  inspectLoan,
  classify,
  plan,
  match,
  csv,
  isbn,
  due,
  normalize,
} = api;
const demo = fs.readFileSync("fixtures/demo.json", "utf8");
const book = {
  title: "Signal Fields",
  author: "M. Lake",
  returned: "2026-01-01",
  audience: "Adult",
  format: "Book",
  isbn: "0306406152",
};
const gr =
  'Book Id,Title,Author,Exclusive Shelf,ISBN,My Review,Bookshelves,Date Read\r\n1,"Sky, Red",C D,read,"=""0306406152""","hello,\nworld",read-in-2026,2026/01/01';
const add = (s, ...rows) => ingest(s, JSON.stringify(rows));
const approve = (s) =>
  s.loans.forEach(
    (l) =>
      (s.decisions[l.key] = { choice: "Finished", date: "", approx: false }),
  );
test("demo classifications, rule, title override and idempotency", () => {
  const s = fresh();
  ingest(s, demo);
  ingest(s, demo);
  assert.deepEqual(
    s.loans.map((l) => classify(s, l).bucket),
    [
      "Eligible",
      "Eligible",
      "Eligible",
      "Children’s",
      "Children’s",
      "Non-book",
      "Uncertain",
    ],
  );
  assert.equal(s.recent.length, 0);
  s.rules.push({ field: "title", value: s.loans[3].title, bucket: "Eligible" });
  assert.equal(inspectLoan(s, s.loans[3]).eligible, true);
  s.decisions[s.loans[3].key] = { choice: "Not mine" };
  assert.equal(inspectLoan(s, s.loans[3]).excluded, true);
});
test("pages, drift, renewals, missing dates, partial and expired pages", () => {
  const s = fresh(),
    items = Array.from({ length: 50 }, (_, i) => ({ ...book, loanId: i + 1 }));
  const load = (page) =>
    ingest(s, JSON.stringify({ pages: [{ items, next: true }, page] }));
  load({
    items: [items[0], { ...book, loanId: 100, returned: null }],
    next: false,
  });
  assert.equal(s.loans.length, 51);
  assert.equal(inspectLoan(s, s.loans[50]).eligible, false);
  add(
    s,
    { ...book, loanId: 100, renewals: 2 },
    { ...book, loanId: 101, returned: "2025-12-31" },
  );
  assert.equal(s.loans.length, 51);
  const saved = structuredClone(s);
  for (const bad of [
    { error: "expired" },
    { items, next: true },
    { items: [], next: false },
  ])
    assert.throws(() => load(bad));
  assert.throws(() => ingest(s, "<html>login</html>"));
  assert.throws(() => add(s, { ...book, returned: "2026-02-31" }));
  assert.deepEqual(s, saved);
});
test("reject wrong import type and changed identity", () => {
  const s = fresh();
  assert.throws(() => ingest(s, gr));
  add(s, { ...book, loanId: 2 });
  assert.throws(() => add(s, { ...book, loanId: 2, isbn: "9780140328721" }));
});
test("CSV BOM, multiline, Excel ISBN, no overwrite or title-only match", () => {
  const s = fresh();
  snapshot(s, "\uFEFF" + gr);
  assert.equal(s.books[0]["My Review"], "hello,\nworld");
  assert.equal(isbn(book.isbn), "9780306406157");
  assert.equal(isbn("9780306406158"), "");
  add(s, book, { ...book, title: "Sky, Red", author: "Other", isbn: "" });
  approve(s);
  assert.equal(match(s, s.loans[0]).label, "ISBN");
  assert.equal(match(s, s.loans[1]).ambiguous, true);
  assert.equal(plan(s).rows.length, 0);
  assert.throws(() => snapshot(s, gr.replace('1,"Sky', '2,"Sky')));
});
test("rereads and editions, repeat exports and reconciliation", () => {
  const s = fresh();
  snapshot(s, gr.replace("0306406152", ""));
  add(
    s,
    book,
    { ...book, returned: "2026-03-01" },
    { ...book, catalogId: "2", title: "Signal Fields: Deluxe" },
  );
  assert.equal(plan(s).rows.length, 0);
  approve(s);
  const first = plan(s);
  assert.equal(first.rows.length, 1);
  assert.equal(first.rows[0]["Date Read"], "");
  assert.equal(first.rows[0]["My Rating"], "");
  s.pubs.push(...first.pubs);
  assert.equal(plan(s).rows.length, 0);
  snapshot(s, gr);
  assert.equal(s.pubs[0].stage, "Verified");
});
test("scheduling, retry cap, disabled checks", () => {
  const s = fresh();
  s.source = true;
  s.last = 100;
  assert.equal(due(s), 86400100);
  s.failures = 1;
  s.attempt = 101;
  assert.equal(due(s), 60101);
  s.failures = 100;
  assert.equal(due(s), 3600101);
  s.hours = 0;
  assert.equal(due(s), 0);
});
test("later snapshots recheck read fields for rated and unrated exports", () => {
  for (const stars of ["", "4"]) {
    const s = fresh();
    snapshot(s, gr.replace("0306406152", ""));
    add(s, book);
    approve(s);
    Object.assign(s.decisions[s.loans[0].key], {
      date: "2026-01-01",
      rating: stars,
    });
    const [publication] = plan(s).pubs;
    const matching = {
      "Book Id": "1",
      Title: book.title,
      Author: book.author,
      ISBN: book.isbn,
      "Exclusive Shelf": "read",
      Bookshelves: publication.shelf,
      "Date Read": "2026/01/01",
      "My Rating": stars,
    };
    const changes = {
      "Exclusive Shelf": "to-read",
      Bookshelves: "another-tag",
      "Date Read": "2026/02/01",
    };
    assert.ok(publication.shelf);
    s.pubs.push(publication);
    for (const [field, value] of Object.entries(changes)) {
      snapshot(s, Papa.unparse([matching]));
      assert.equal(publication.stage, "Verified");
      snapshot(s, Papa.unparse([{ ...matching, [field]: value }]));
      assert.equal(publication.stage, "Check snapshot", `${field}, stars: ${stars}`);
    }
    snapshot(s, Papa.unparse([matching]));
    assert.equal(publication.stage, "Verified");
    for (const stage of ["Exported", "Submitted", "Failed"]) {
      publication.stage = stage;
      snapshot(s, Papa.unparse([{ ...matching, "Exclusive Shelf": "to-read" }]));
      assert.equal(publication.stage, stage);
    }
  }
});
test("conservative metadata, missing dates and ambiguity", () => {
  const s = fresh();
  snapshot(s, gr + '\r\n2,"Sky, Red",C D,read,,,,');
  assert.ok(
    match(s, normalize({ ...book, title: "Sky, Red", author: "C D" }))
      .ambiguous,
  );
  assert.equal(
    classify(s, normalize({ ...book, audience: "Young Adult" })).bucket,
    "Uncertain",
  );
  assert.equal(
    classify(s, normalize({ ...book, subjects: "Speculative fiction" })).bucket,
    "Eligible",
  );
  assert.equal(
    classify(s, normalize({ ...book, format: "Comic", audience: "" })).bucket,
    "Uncertain",
  );
});
test("confirmed snapshot remaps preserve local records and follow a later merge", () => {
  const { applySnapshot, previewSnapshot, restoreState } = api;
  const s = fresh();
  const old = {
    "Book Id": "101", Title: book.title, Author: book.author, ISBN: book.isbn,
    "Exclusive Shelf": "read", "My Rating": "4", "Date Read": "2026/01/01",
  };
  const removed = { ...old, "Book Id": "200", Title: "Lost chapter", ISBN: "" };
  const replacement = { ...old, "Book Id": "102" };
  snapshot(s, Papa.unparse([old, removed]));
  add(s, { ...book, goodreadsId: "101" });
  approve(s);
  const [loan] = s.loans;
  s.decisions[loan.key].rating = "4";
  s.pubs.push({
    key: loan.key, work: loan.work, stage: "Verified", rating: "4",
    date: "2026-01-01", shelf: "", batch: "test", isbn: loan.isbn,
  });
  const before = structuredClone(s);
  const preview = previewSnapshot(s, Papa.unparse([replacement]));
  assert.equal(preview.missing[0].replacement["Book Id"], "102");
  assert.equal(preview.missing[1].replacement, undefined);
  assert.throws(() => applySnapshot(s, preview, ["remove", "remap"]), /partial/);
  assert.deepEqual(s, before);
  applySnapshot(s, preview, ["remap", "remove"]);
  assert.deepEqual(s.loans, before.loans);
  assert.deepEqual(s.decisions, before.decisions);
  assert.equal(s.pubs[0].stage, "Verified");
  assert.equal(s.pubs[0].batch, "test");
  assert.equal(match(s, loan).label, "Goodreads ID");
  const reopened = restoreState(JSON.stringify(s));
  assert.deepEqual(reopened.goodreadsRemaps, { 101: "102" });
  const newer = { ...replacement, "Book Id": "103", "My Rating": "3" };
  applySnapshot(reopened, previewSnapshot(reopened, Papa.unparse([newer])), ["remap"]);
  assert.equal(match(reopened, reopened.loans[0]).book["Book Id"], "103");
  assert.equal(reopened.pubs[0].stage, "Check snapshot");
  assert.equal(reopened.pubs[0].ratingMismatch, true);
  assert.equal(reopened.decisions[loan.key].rating, "4");
  snapshot(reopened, Papa.unparse([newer, old]));
  assert.equal(match(reopened, reopened.loans[0]).book["Book Id"], "101");
});

test("snapshot preview rejects invalid CSV and withholds ambiguous remaps", () => {
  const { previewSnapshot } = api;
  const s = fresh();
  snapshot(s, gr);
  const original = structuredClone(s);
  const record = s.books[0];
  const first = { ...record, "Book Id": "2" };
  const second = { ...record, "Book Id": "3" };
  const preview = previewSnapshot(s, Papa.unparse([first, second]));
  assert.equal(preview.missing[0].replacement, undefined);
  const conflictingISBN = "9780140328721";
  const ambiguousIncoming = previewSnapshot(
    s,
    Papa.unparse([{ ...first, ISBN13: conflictingISBN }]),
  );
  assert.equal(ambiguousIncoming.missing[0].replacement, undefined);
  const ambiguousCurrent = fresh();
  snapshot(ambiguousCurrent, Papa.unparse([{ ...record, ISBN13: conflictingISBN }]));
  const checked = previewSnapshot(ambiguousCurrent, Papa.unparse([first]));
  assert.equal(checked.missing[0].replacement, undefined);
  assert.throws(() => previewSnapshot(s, Papa.unparse([first, first])), /snapshot/);
  assert.throws(() => previewSnapshot(s, Papa.unparse([first]) + '\n3,"Cut off'), /csv/);
  assert.deepEqual(s, original);
});
test("multi-file print import with split pages, repeat, partial file rejection", () => {
  const s = fresh();
  const pages = [
    "Borrowing History\nSignal Fields\nby Lake, Mira",
    "Book, 2025\nReturned Oct 1, 2026",
  ];
  const load = (docs) => ingest(s, "RELAY_PRINT:" + JSON.stringify(docs));
  load([pages, pages]);
  assert.equal(s.loans.length, 1);
  assert.equal(s.loans[0].author, "Mira Lake");
  assert.equal(s.loans[0].returned, "2026-10-01");
  const saved = structuredClone(s);
  assert.throws(() => load([pages, [pages[0]]]));
  assert.deepEqual(s, saved);
});
test("reject print account headers, numbered gaps and empty pages", () => {
  const s = fresh(),
    item =
      "Borrowing History\nSignal Fields\nby Lake, Mira\nBook\nReturned Jan 1, 2026";
  for (const pages of [
    [item.replace("Signal Fields", "Patron: Example\nSignal Fields")],
    [item + "\nPage 1 of 3"],
    [item + "\n   Page 1 of 3"],
    [item, "Borrowing History"],
  ]) {
    assert.throws(() => ingest(s, "RELAY_PRINT:" + JSON.stringify([pages])));
    assert.equal(s.last, 0);
  }
});
test("IndyPL table keeps checkout distinct, respects cutoff and protects existing novels", () => {
  const s = fresh();
  snapshot(
    s,
    "Book Id,Title,Author,Exclusive Shelf\n2,Signal Fields,Mira Lake,read",
  );
  const table = (rows) =>
    "RELAY_PRINT:" + JSON.stringify([["INDY_TABLE:" + JSON.stringify(rows)]]);
  const input = table([
    [
      "Signal Fields A Novel",
      "Lake, Mira",
      "Book, 2025",
      "FIC LAK",
      "Feb 2, 2026",
    ],
    [
      "Lantern Falls",
      "Vale, June",
      "Graphic Novel, 2023",
      "J GN VAL",
      "Feb 2, 2026",
    ],
    ["Overnight", "M. Lee", "Book, 2018", "FIC LEE", "Dec 31, 2025"],
    [
      "The Stair Page 1 of 4",
      "Allen, Ida",
      "Book, 2020",
      "SF ALL",
      "Jan 1, 2026",
    ],
  ]);
  ingest(s, input);
  ingest(s, input);
  assert.equal(s.loans.length, 3);
  assert.equal(s.recent.length, 0);
  assert.equal(s.loans[0].checkout, "2026-02-02");
  assert.equal(s.loans[0].returned, "");
  assert.equal(match(s, s.loans[0]).book?.Title, "Signal Fields");
  assert.equal(inspectLoan(s, s.loans[1]).excluded, true);
  assert.equal(inspectLoan(s, s.loans[2]).eligible, true);
  approve(s);
  assert.deepEqual(
    plan(s).rows.map((x) => x.Title),
    ["Lantern Falls", "The Stair"],
  );
  assert.equal(plan(s).rows[1]["Date Read"], "");
  assert.throws(() => ingest(s, table([["bad"]])));
});
test("ratings survive reimport, conflicts block, snapshots require exact personal stars", () => {
  const s = fresh();
  snapshot(s, gr.replace("0306406152", ""));
  add(s, book, { ...book, returned: "2026-04-01" });
  approve(s);
  const [a, b] = Object.values(s.decisions);
  a.rating = "4";
  assert.equal(plan(s).conflicts.size, 2);
  b.rating = "3";
  assert.equal(plan(s).rows.length, 0);
  b.rating = "4";
  add(s, book);
  const batch = plan(JSON.parse(JSON.stringify(s)));
  assert.equal(batch.rows.length, 1);
  assert.equal(batch.rows[0]["My Rating"], "4");
  s.pubs.push(...batch.pubs);
  for (const stars of ["4", "", "0", "4.5", "6", "04", "bad", "3", "4"]) {
    snapshot(
      s,
      "Book Id,Title,Author,Exclusive Shelf,Average Rating,My Rating\n1,Signal Fields,M. Lake,read,4," +
        stars,
    );
    assert.equal(s.pubs[0].ratingMismatch, stars !== "4");
    assert.equal(s.pubs[0].stage === "Verified", stars === "4");
    assert.equal(plan(s).rows.length, 0);
  }
  snapshot(s, gr);
  assert.equal(s.pubs[0].ratingMismatch, true);
});
test("linked editions cannot export again through a second ISBN", () => {
  const s = fresh();
  snapshot(s, gr.replace("0306406152", ""));
  const second = { ...book, isbn: "9780140328721", returned: "2026-04-01" };
  add(s, book, second, {
    ...second,
    title: "Other edition",
    returned: "2026-05-01",
  });
  approve(s);
  assert.equal(s.loans.length, 3);
  const batch = plan(s);
  assert.equal(batch.rows.length, 1);
  s.pubs.push(...batch.pubs);
  assert.equal(plan(s).rows.length, 0);
  s.pubs = [];
  snapshot(s, gr);
  assert.equal(plan(s).rows.length, 0);
});
test("Goodreads export uses the sample ISBN field and drops the generic novel subtitle", () => {
  const s = fresh();
  snapshot(s, gr.replace("0306406152", ""));
  add(s, { ...book, title: "Signal Fields A Novel" });
  approve(s);
  const row = plan(s).rows[0];
  assert.equal(row.Title, "Signal Fields");
  assert.equal(row.ISBN, isbn(book.isbn));
  assert.equal(s.loans[0].title, "Signal Fields A Novel");
});

test("historical preview preserves reviewed loans and imports overlapping years atomically", () => {
  const s = fresh();
  add(s, book);
  approve(s);
  const before = structuredClone(s);
  const old = { ...book, checkout: "2024-12-29", returned: "2025-01-02" };
  const raw = JSON.stringify([book, old, old]);
  const p = api.previewHistory(s, raw);
  assert.deepEqual([p.total, p.added, p.result.loans.length], [2, 1, 2]);
  assert.deepEqual(p.result.decisions, s.decisions);
  assert.equal(api.previewHistory(p.result, raw).added, 0);
  assert.throws(() =>
    api.previewHistory(s, JSON.stringify([old, { title: "broken" }])),
  );
  assert.deepEqual(s, before);
});

test("junior filters persist and leave adult comics, decisions and rules alone", () => {
  const s = fresh();
  delete s.juniorFilters;
  const row = {
    ...book,
    format: "Graphic Novel",
    audience: "Juvenile (Junior Graphic Novels)",
  };
  add(s, row);
  const loan = s.loans[0];
  delete loan.junior;
  assert.ok(inspectLoan(s, loan).excluded);
  s.juniorFilters = [];
  assert.equal(classify(s, loan).bucket, "Uncertain");
  add(s, { ...row, callNumber: "Spanish J GN ABC" });
  assert.equal(s.loans.length, 1);
  assert.equal(s.loans[0].junior, "Junior Graphic Novels");
  assert.ok(!inspectLoan(JSON.parse(JSON.stringify(s)), s.loans[0]).excluded);
  s.juniorFilters = ["Junior Graphic Novels"];
  assert.ok(inspectLoan(s, loan).excluded);
  assert.ok(
    !inspectLoan(
      s,
      normalize({ ...book, format: "Graphic Novel", callNumber: "GN ABC" }),
    ).excluded,
  );
  s.decisions[loan.key] = { choice: "Finished", date: "", approx: false };
  assert.ok(!inspectLoan(s, loan).excluded);
  delete s.decisions[loan.key];
  s.rules.push({ field: "title", value: loan.title, bucket: "Eligible" });
  assert.equal(classify(s, loan).bucket, "Eligible");
});
test("title matches are opt-in and junior shelf codes are independent", () => {
  const s = fresh();
  const category = "Possible Junior Graphic Novels";
  const l = normalize({ ...book, audience: "Review", category });
  assert.ok(!inspectLoan(s, l).excluded);
  s.juniorFilters = [category, "Junior Chapter Books"];
  assert.ok(inspectLoan(s, l).excluded);
  for (const callNumber of [
    "J FIC ABC",
    "J LT FIC ABC",
    "J E ABC",
    "J GN ABC",
    "J Z ABC",
  ]) {
    assert.equal(
      inspectLoan(s, normalize({ ...book, callNumber })).excluded,
      callNumber.includes("FIC"),
    );
  }
});

test("a snapshot study guide cannot verify a novel through a shared ISBN or Goodreads ID", () => {
  for (const id of [{ isbn: book.isbn }, { isbn: "", goodreadsid: "1" }]) {
    const s = fresh();
    add(s, { ...book, ...id });
    s.pubs.push({ key: s.loans[0].key, stage: "Verified", date: "", shelf: "" });
    snapshot(s, gr.replace('"Sky, Red"', '"Signal Fields: A Study Guide"'));
    assert.equal(match(s, s.loans[0]).book, undefined);
    assert.equal(match(s, s.loans[0]).ambiguous, true);
    assert.equal(s.pubs[0].stage, "Check snapshot");
  }
});
