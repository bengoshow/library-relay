const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { fresh, evaluateRecommendations, normalize, recommendations } =
  new Function(
    "Papa",
    fs.readFileSync("build/app.js", "utf8").split("const bridge =")[0] +
      ";return {fresh,evaluateRecommendations,normalize,recommendations}",
  )(require("papaparse"));
test("historical check holds later ratings out of both rankings", () => {
  const s = fresh();
  for (let i = 1; i <= 9; i++) {
    s.books.push({
      Title: "Book " + i,
      Author: i === 1 || i === 6 ? "Favorite author" : "Author " + i,
      "Book Id": String(i),
      "Exclusive Shelf": "read",
      "Date Read": "2026/01/0" + i,
      "My Rating": i === 1 || i === 6 || i === 8 ? "5" : "3",
    });
  }
  const before = JSON.stringify(s);
  assert.match(
    evaluateRecommendations(s),
    /3 earlier reads to rank 6 later titles, the top five contained 1 of 2 later favorites. Favorite-author ranking found 1/,
  );
  assert.equal(JSON.stringify(s), before);
});
test("an unrated family checkout supplies no recommendation evidence", () => {
  const s = fresh();
  const book = (title) =>
    normalize({
      title,
      author: "Example Author",
      format: "Book",
      audience: "Adult",
    });
  const first = book("Earlier");
  s.loans = [first];
  s.candidates = [book("Later")];
  assert.equal(recommendations(s).picks.length, 0);
  s.decisions[first.key] = {
    choice: "Finished",
    rating: "5",
    date: "",
    approx: false,
  };
  assert.equal(recommendations(s).picks[0].book.title, "Later");
  s.decisions[first.key].rating = "1";
  assert.equal(recommendations(s).picks.length, 0);
});

test("shelf changes preserve dismissals and block known read ISBNs", () => {
  const s = fresh();
  const author = "Mira Lake";
  const id = "9780306406157";
  const alias = normalize({ title: "Earlier spelling", author, format: "Book", isbn: id });
  s.candidates.push(alias);
  s.dismissed.push(alias.work);
  const row = (Title, shelf, ISBN13) => ({
    Title, Author: author, "Book Id": String(s.books.length + 1),
    "Exclusive Shelf": shelf, ISBN13
  });
  s.books.push(row("Signal Hills", "read", ""));
  s.books.push(row("Later spelling", "to-read", id));
  assert.deepEqual(recommendations(s).picks, []);
  s.dismissed = [];
  assert.equal(recommendations(s).picks.length, 1);
  s.books.push(row("Read edition", "read", id));
  assert.deepEqual(recommendations(s).picks, []);
});

test("replay omits a reread with rating evidence from a later date", () => {
  const s = fresh();
  for (let i = 1; i <= 9; i++) {
    s.books.push({ Title: "Read " + i, Author: "Author", "Book Id": String(i),
      "Exclusive Shelf": "read", "Date Read": "2026/01/0" + i, "My Rating": "5" });
  }
  const reread = normalize({title: "Read 1", author: "Author", format: "Book", returned: "2026-11-01"});
  s.loans.push(reread);
  s.decisions[reread.key] = {choice: "Finished", rating: "1", date: reread.returned, approx: false};
  assert.match(evaluateRecommendations(s), /at least nine/);
});
