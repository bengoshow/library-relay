const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

test("review Goodreads removals and remaps through Import", async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1150, height: 780 },
    });
    await page.route("https://**/*", (route) => route.abort());
    const header = "Book Id,Title,Author,Exclusive Shelf,ISBN\n";
    const retained = "104,The Blue Room,Mira Lorne,to-read,";
    const original =
      header +
      "101,A Silver Orchard,Mira Lorne,read,0306406152\n" +
      "103,A Vanishing Chapter,Mira Lorne,read,\n" +
      retained;
    const replacement =
      header + "102,A Silver Orchard,Mira Lorne,read,0306406152\n" + retained;
    let input = original;
    let saved = "";
    let failNextSave = false;
    await page.exposeFunction("nativeBridge", ({ op, value }) => {
      if (op === "load") return saved;
      if (op === "goodreads") return input;
      if (op === "covers") return "{}";
      if (op === "save") {
        if (failNextSave) {
          failNextSave = false;
          throw Error("interrupted save");
        }
        saved = value;
      }
      return "ok";
    });
    await page.addInitScript(() => {
      window.webkit = {
        messageHandlers: { relay: { postMessage: window.nativeBridge } },
      };
    });
    await page.goto(
      pathToFileURL(
        path.resolve("build/Library Relay.app/Contents/Resources/index.html"),
      ).href,
    );
    const ready = () => page.waitForSelector("body[aria-busy=false]");
    const openImport = async () => {
      await page.getByRole("button", { name: "Import", exact: true }).click();
      await page.getByRole("button", { name: /Import Goodreads/ }).click();
      await ready();
    };
    const dialog = page.getByRole("dialog");
    const apply = dialog.getByRole("button", { name: "Apply snapshot" });
    const readingState = () => JSON.parse(saved);
    await openImport();
    const start = readingState();
    assert.equal(start.books.length, 3);

    input = replacement;
    await openImport();
    assert.match(
      await dialog.innerText(),
      /Previous snapshot: 3 books · Incoming CSV: 2 books · Missing: 2/,
    );
    assert.match(
      await dialog.innerText(),
      /Matching ISBN: A Silver Orchard by Mira Lorne · Book ID 102/,
    );
    assert.equal(
      await dialog
        .getByLabel("Action for Book ID 103")
        .locator('option[value="remap"]')
        .count(),
      0,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.reload();
    assert.deepEqual(readingState(), start);

    input = replacement + '\n105,"Cut off';
    await openImport();
    assert.match(await page.getByRole("status").innerText(), /Import failed/);
    assert.deepEqual(readingState().books, start.books);
    assert.equal(readingState().snapshot, start.snapshot);

    await page.setViewportSize({ width: 350, height: 740 });
    input = replacement;
    await openImport();
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    const remap = dialog.getByLabel("Action for Book ID 101");
    const remove = dialog.getByLabel("Action for Book ID 103");
    const complete = dialog.getByLabel(
      "I exported my complete Goodreads library.",
    );
    await apply.press("Enter");
    await ready();
    assert.ok(await remap.evaluate((el) => el === document.activeElement));
    assert.match(await dialog.getByRole("alert").innerText(), /Choose an action/);
    await remap.selectOption("remap");
    await remove.selectOption("remove");
    await complete.press("Space");
    assert.equal(await complete.isChecked(), true);
    failNextSave = true;
    await apply.press("Enter");
    await ready();
    assert.match(
      await page.getByRole("status").innerText(),
      /could not be saved/,
    );
    assert.deepEqual(readingState().books, start.books);
    assert.deepEqual(readingState().goodreadsRemaps, {});

    await openImport();
    await remap.selectOption("remap");
    await remove.selectOption("remove");
    await complete.check();
    await apply.press("Enter");
    await ready();
    assert.deepEqual(
      readingState().books.map((book) => book["Book Id"]),
      ["102", "104"],
    );
    assert.deepEqual(readingState().goodreadsRemaps, { 101: "102" });
    await page.reload();
    await openImport();
    await dialog.waitFor({ state: "hidden" });
    assert.deepEqual(readingState().goodreadsRemaps, { 101: "102" });
  } finally {
    await browser.close();
  }
});
