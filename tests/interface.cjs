const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path");
test("offline UI, synthetic file bridge and scheduled recovery", async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1150, height: 780 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://**/*", (r) => r.abort());
    const data = fs.readFileSync("fixtures/demo.json", "utf8");
    const gr =
      "Book Id,Title,Author,Exclusive Shelf,Bookshelves,My Rating\n100,A Map of Quiet Rivers,Mira Lorne,read,favorites,2";
    let saved = "",
      out = "",
      file = data,
      fail = false;
    const [localImage, remoteImage] = await page.evaluate(() =>
      ["#374665", "#953e34"].map((color) => {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 240;
        const pen = canvas.getContext("2d");
        pen.fillStyle = color;
        pen.fillRect(0, 0, 160, 240);
        pen.fillStyle = "white";
        pen.font = "24px Georgia";
        pen.fillText("Test cover", 22, 65);
        return canvas.toDataURL("image/jpeg").split(",")[1];
      }),
    );
    const images = {},
      requests = [];
    const searches = [];
    let mode = "pick",
      cancelSearch;
    await page.exposeFunction("fake", async ({ op, value }) => {
      if (op === "googleKey") return "on";
      if (op === "googleCancel") {
        cancelSearch?.("unavailable");
        return "ok";
      }
      if (op === "googleBooks") {
        if (mode === "pending")
          return new Promise((resolve) => {
            cancelSearch = resolve;
          });
        searches.push(JSON.parse(value));
        if (mode === "limited") return "limited";
        return JSON.stringify(
          (mode === "pick" ? ["one", "two"] : ["one"]).map((id) => ({
            id,
            label: "<Edition> " + id,
            image: "data:image/jpeg;base64," + remoteImage,
            exact: mode === "exact",
            expires: Date.now() + (mode === "expire" ? 500 : 60000),
          })),
        );
      }
      if (op === "load") {
        await loaded;
        return saved;
      }
      if (op === "covers") return JSON.stringify(images);
      if (op === "reset") for (const k in images) delete images[k];
      if (op === "lookupCover" || op === "localCover") {
        const q = JSON.parse(value);
        if (op === "lookupCover") requests.push(q.title);
        if (q.title === "Glass Moons") return "";
        return (images[q.work] =
          op === "localCover" ? localImage : remoteImage);
      }
      if (op === "removeCover") {
        delete images[JSON.parse(value).work];
        return "";
      }
      if (op === "folder") return file;
      if (op === "changed") return "yes";
      if (op === "goodreads") return gr;
      if (op === "library" || op === "sync") return file;
      if (op === "demo") return data;
      if (op === "csv") out = value;
      if (
        ["save", "attach", "reset", "watch", "checked", "detach"].includes(op)
      ) {
        if (fail) throw Error("disk");
        saved = value;
      }
      return "ok";
    });
    await page.addInitScript(() => {
      window.webkit = {
        messageHandlers: { relay: { postMessage: window.fake } },
      };
    });
    const shot = async (name) =>
      page.screenshot({ path: "build/" + name + ".png" });
    const star = (i, n) =>
      page.locator(
        "#stars" + i + ' ~ [role=radiogroup] [data-score="' + n + '"]',
      );
    const click = async (a) => {
      if (["goodreads", "library", "add"].includes(a)) await click("imports");
      const target = page.locator('[data-action="' + a + '"]').first();
      const summary = target.locator(
        "xpath=ancestor::details[not(@open)]/summary",
      );
      if (await summary.count()) await summary.click();
      await page
        .locator('[data-action="' + a + '"]')
        .first()
        .click({ timeout: 3000 });
      await page.waitForSelector("body[aria-busy=false]", { timeout: 3000 });
    };
    const text = () => page.locator("body").innerText();
    let release;
    const loaded = new Promise((resolve) => {
      release = resolve;
    });
    await page.goto(
      require("node:url").pathToFileURL(
        path.resolve("build/Library Relay.app/Contents/Resources/index.html"),
      ).href,
    );
    await page.waitForSelector(".loading");
    await shot("loading");
    release();
    await page.waitForSelector("h1");
    assert.match(await text(), /From returns/);
    await shot("welcome");
    await click("goodreads");
    await click("library");
    await click("sync");
    assert.equal(JSON.parse(saved).loans.length, 7);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1150, 350]) {
      await page.setViewportSize({ width, height: 780 });
      for (const i of [0, 2, 3, 4, 5, 1]) {
        await click("page:" + i);
        assert.ok(
          await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        );
        await shot("page-" + i + "-" + width);
      }
    }
    await page.setViewportSize({ width: 1150, height: 780 });
    await page.fill("#filter", "no-such-book");
    await page.press("#filter", "Enter");
    await page.waitForSelector(".empty");
    assert.equal(await page.locator("#filter:focus").count(), 1);
    await shot("no-results");
    await click("page:1");
    assert.equal(requests.length, 0);
    const beforeCovers = saved;
    await click("review:0");
    await star(0, 1).press("ArrowRight");
    assert.equal(await page.inputValue("#stars0"), "2");
    await star(0, 2).press("ArrowDown");
    assert.equal(await star(0, 3).getAttribute("aria-checked"), "true");
    await star(0, 4).click();
    await shot("review-design");
    await page.fill("#date", "2026-01-01");
    await click("googlePaste:0");
    await page.keyboard.press("Escape");
    assert.equal(await page.inputValue("#stars0"), "4");
    assert.equal(await page.inputValue("#date"), "2026-01-01");
    await click("googlePaste:0");
    for (const link of [
      "https://search.worldcat.org.evil/title/123",
      "https://search.worldcat.org/title/123?oclcNum=321",
    ]) {
      await page.fill("#oclc", link);
      await click("googleOCLC:0");
      assert.match(await text(), /numeric OCLC/);
    }
    assert.equal(searches.length, 0);
    await page.fill(
      "#oclc",
      "https://search.worldcat.org/title/123?oclcNum=123&ignored=private",
    );
    await click("googleOCLC:0");
    assert.deepEqual(searches, [{ oclc: "123" }]);
    assert.match(await text(), /<Edition> two/);
    await click("googleChoose:0:two");
    assert.equal(
      await page
        .locator("dialog button.googleArt img[alt='Powered by Google']")
        .count(),
      1,
    );
    assert.equal(await page.inputValue("#stars0"), "4");
    await click("googleRemove:0");
    assert.equal(await page.inputValue("#stars0"), "4");
    await click("close");
    await click("page:5");
    await click("googleKey");
    await click("page:1");
    await click("review:6");
    await click("googlePreview:6");
    await click("close");
    assert.equal(searches.length, 1);
    mode = "pending";
    await star(6, 3).click();
    await click("googlePreview:6");
    await page.locator('[data-action="googleSearch:6"]').click();
    await click("stopCovers");
    assert.equal(await page.inputValue("#stars6"), "3");
    mode = "limited";
    await click("googlePreview:6");
    await click("googleSearch:6");
    assert.match(await text(), /limited requests/);
    await click("close");
    assert.equal(await page.inputValue("#stars6"), "3");
    mode = "expire";
    await click("googlePreview:6");
    await click("googleSearch:6");
    await page
      .locator("dialog button.googleArt")
      .waitFor({ state: "detached", timeout: 3000 });
    await click("close");
    await click("close");
    mode = "pick";
    await page.locator('[data-action="covers"]').press("Enter");
    await page.waitForSelector("dialog[open]");
    assert.equal(requests.length, 0);
    assert.doesNotMatch(
      await page.locator("dialog").innerText(),
      /Little Clock|Pantry|Midnight Ferry/,
    );
    await click("close");
    await click("covers");
    await click("fetchCovers");
    assert.equal(requests.length, 4);
    assert.equal(saved, beforeCovers);
    assert.equal(await page.locator("img.cover").count(), 3);
    await click("review:0");
    await star(0, 3).click();
    await click("localCover:0");
    assert.equal(await page.inputValue("#stars0"), "3");
    await click("close");
    assert.equal(searches.length, 3);
    await click("covers");
    assert.equal(await page.isChecked("#googleFallback"), false);
    await page.check("#googleFallback");
    await click("fetchCovers");
    assert.deepEqual(requests.splice(4), ["Glass Moons"]);
    assert.deepEqual(
      searches.slice(1),
      Array(3).fill({ title: "Glass Moons", author: "Sal Alton" }),
    );
    assert.match(await text(), /Cover choices available/);
    await click("review:6");
    await click("googlePick:6");
    await click("googleChoose:6:two");
    await click("googleRemove:6");
    await click("close");
    mode = "exact";
    await click("covers");
    await page.check("#googleFallback");
    await click("fetchCovers");
    assert.deepEqual(requests.splice(4), ["Glass Moons"]);
    assert.equal(await page.locator("article button.googleArt").count(), 1);
    assert.equal(saved, beforeCovers);
    await page.reload();
    await click("page:1");
    assert.equal(requests.length, 4);
    assert.equal(
      await page.locator("img.cover").first().getAttribute("src"),
      "data:image/jpeg;base64," + localImage,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .locator("img.cover")
      .first()
      .evaluate((image) => image.decode());
    assert.ok(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    );
    await page.screenshot({ path: "build/covers-narrow.png" });
    await page.setViewportSize({ width: 1150, height: 780 });
    await click("review:0");
    await click("removeCover:0");
    await click("close");
    assert.equal(await page.locator("img.cover").count(), 2);
    await click("review:0");
    await star(0, 1).press("5");
    await page.keyboard.press("Tab");
    assert.equal(await page.inputValue("#stars0"), "5");
    assert.deepEqual(JSON.parse(saved).decisions, {});
    await click("choose:0:5");
    assert.equal(await page.locator(".openBook:focus").count(), 1);
    await click("sync");
    await page.reload();
    await click("page:1");
    await click("review:0");
    assert.equal(await page.inputValue("#stars0"), "5");
    await page.locator(".clear").click();
    await click("choose:0:5");
    await click("review:0");
    assert.equal(await page.inputValue("#stars0"), "");
    await click("undo:0");
    await click("batch");
    assert.equal(
      await page.locator('[data-action="approve"]').isDisabled(),
      true,
    );
    await star(0, 4).click();
    assert.equal(await page.inputValue("#stars1"), "");
    await star(1, 3).click();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page
        .locator("dialog")
        .evaluate((d) => d.scrollWidth <= d.clientWidth),
    );
    await page.screenshot({ path: "build/stars.png" });
    await page.setViewportSize({ width: 1150, height: 780 });
    await page.check("#pick0");
    await page.check("#pick1");
    assert.equal(await page.innerText(".selectedCount"), "2 selected");
    await page.check("#approx");
    await click("approve");
    await page.reload();
    await click("page:4");
    await click("review:1");
    assert.match(await text(), /Goodreads My Rating: 2/);
    await star(1, 5).click();
    await click("manual:1");
    assert.equal(JSON.parse(saved).pubs[0].rating, "5");
    await click("goodreads");
    assert.match(await text(), /Check rating/);
    await click("preview");
    assert.match(await page.locator("dialog").innerText(), /My Rating: 4/);
    await click("export");
    assert.match(out, /Orchard/);
    assert.match(out, /read-in-2026/);
    assert.doesNotMatch(out, /Quiet Rivers/);
    await click("review:0");
    await click("revoke:0");
    await click("reopen:0");
    await click("page:1");
    await click("review:0");
    await click("choose:0:3");
    await click("page:2");
    assert.match(await text(), /Orchard/);
    await click("review:0");
    await click("undo:0");
    await click("page:1");
    await click("review:0");
    await click("rule:0");
    await click("apply");
    assert.equal(JSON.parse(saved).rules.length, 1);
    await click("page:3");
    for (const option of [1, 2, 4, 5]) {
      await click("review:0");
      await click("choose:0:" + option);
      assert.ok(JSON.parse(saved).decisions[JSON.parse(saved).loans[0].key]);
      await click("review:0");
      await click("undo:0");
    }
    await click("page:1");
    const old = saved;
    fail = true;
    await click("review:0");
    await click("choose:0:0");
    assert.equal(saved, old);
    fail = false;
    await page.setViewportSize({ width: 390, height: 844 });
    await click("page:0");
    assert.ok(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    );
    await page.screenshot({ path: "build/narrow.png" });
    file = "login required";
    const expire = () => {
      saved = JSON.stringify({ ...JSON.parse(saved), last: 1, attempt: 1 });
    };
    expire();
    await page.reload();
    await page.waitForSelector("text=Check failed.", { timeout: 3000 });
    await shot("error");
    assert.equal(JSON.parse(saved).last, 1);
    file = JSON.stringify([
      ...JSON.parse(data),
      { title: "Second Sky", author: "M. A.", returned: "2026-12-01" },
    ]);
    expire();
    await page.reload();
    await page.waitForSelector("text=1 new loans", { timeout: 3000 });
    assert.equal(JSON.parse(saved).loans.length, 8);
    assert.equal(Object.keys(JSON.parse(saved).decisions).length, 1);
    await click("page:5");
    const print = (title) =>
      [
        "Borrowing History",
        title,
        "by Byrne, May",
        "Book, 2025",
        "Returned Oct 1, 2026",
      ].join("\n");
    file = "RELAY_PRINT:" + JSON.stringify([[print("Shore Birds")]]);
    await click("folder");
    assert.equal(JSON.parse(saved).loans.length, 9);
    file =
      "RELAY_PRINT:" +
      JSON.stringify([[print("Shore Birds")], [print("Southern Snow")]]);
    await page.evaluate(() => tick());
    await page.waitForFunction(() => document.body.ariaBusy === "false");
    assert.equal(JSON.parse(saved).loans.length, 10);
    await page.fill("#hours", "0");
    await click("prefs");
    assert.equal(JSON.parse(saved).hours, 0);
    await click("reset");
    await click("delete");
    assert.equal(JSON.parse(saved).loans.length, 0);
    assert.deepEqual(images, {});
    file = JSON.stringify([
      {
        title:
          "The Extraordinarily Long Name of a Little Book " + "abc".repeat(30),
        author: "",
        returned: "2026-05-02",
      },
    ]);
    await click("library");
    await click("page:3");
    assert.match(await text(), /Unknown format/);
    assert.equal(await page.locator(".book small.warn").count(), 1);
    await click("review:0");
    assert.ok(
      await page.evaluate(
        () =>
          document.body.scrollWidth <= innerWidth &&
          document.querySelector("dialog").scrollWidth <=
            document.querySelector("dialog").clientWidth,
      ),
    );
    await shot("long-title");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
