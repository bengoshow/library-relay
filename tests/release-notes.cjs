const test = require("node:test");
const assert = require("node:assert/strict");
const { releaseNotes } = require("../scripts/release-notes.cjs");

test("release metadata selects one matching, newly numbered stable release", () => {
  const inputs = { version: "1.0.0", macBuild: 12 };
  const current = "## 1.0.0 · Build 12\n\nInstall from the DMG.\n";
  const history = "\n## 0.9.0 · Local build 11\n\nEarlier change.\n";
  const notes = current + history;
  assert.equal(releaseNotes("v1.0.0", inputs, notes), current);
  assert.throws(() => releaseNotes("v1.0.1", inputs, notes));
  assert.throws(() => releaseNotes("v1.0.0", inputs, notes.replace("11", "13")));
  assert.throws(() => releaseNotes("v1.0.0", inputs, notes.replace("0.9.0", "1.0.0")));
  assert.throws(() => releaseNotes("v1.0.0", inputs, history));
  assert.throws(() => releaseNotes("v1.0.0", inputs, "## 1.0.0 · Build 12\n"));
});
