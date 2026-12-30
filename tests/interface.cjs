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
      fail = false,
      sampleUnavailable = false;
    const practicePrint = "RELAY_PRINT:" + JSON.stringify([
      [["Glass Lake", "Vale, Ari", "Book, 2023", "FIC VAL", "Oct 18, 2026"],
       ["Paper Lanterns", "Meyer, Ada", "Book, 2023", "FIC MEY", "Oct 12, 2026"]],
      [["The Weather Atlas", "Sato, Lina", "Book, 2023", "FIC SAT", "Oct 4, 2026"],
       ["Juniper Bridge", "Rios, Mar", "Book, 2023", "FIC RIO", "Sep 27, 2026"]],
      [["The Orchard Ledger", "Dane, Kit", "Book, 2023", "MYS DAN", "Sep 14, 2026"],
       ["A Room for Clouds", "Lo, Tess", "Book, 2023", "FIC LO", "Sep 2, 2026"]],
    ].map((rows) => ["INDY_TABLE:" + JSON.stringify(rows)]));
    const practiceSelections = [null, "INCOMPLETE_SAMPLE_PDFS", practicePrint];
    let candidates = "title,author\nAutumn Constellations,Elin Tarrow\nAutumn Constellations,Elin Tarrow";
    let backupState, restoreMode = "cancel";
    const catalogOpened = [];
    let catalogFails = false;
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
      if (op === "open" && value.startsWith("https://indypl.bibliocommons.com/")) {
        if (catalogFails) throw Error("browser unavailable");
        catalogOpened.push(value);
      }
      if (op === "backupLibrary") {
        backupState = saved;
        return "ok";
      }
      if (op === "restoreLibrary") {
        if (restoreMode === "cancel") return null;
        if (restoreMode === "invalid") throw Error("Invalid backup");
        saved = backupState;
        return "ok";
      }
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
        if (mode === "isbnMiss" && JSON.parse(value).isbn) return "[]";
        if (mode === "limited") return "limited";
        return JSON.stringify(
          (["pick", "isbnMiss"].includes(mode) ? ["one", "two"] : ["one"]).map((id) => ({
            id,
            label: "<Edition> " + id,
            image: "data:image/jpeg;base64," + remoteImage,
            matchesWork: mode !== "guideOnly" && (mode !== "pick" || id === "two"),
            exact: mode === "exact" || (mode === "isbnMiss" && id === "two"),
            expires: Date.now() + (mode === "expire" ? 500 : 60000),
          })),
        );
      }
      if (op === "load") {
        await loaded;
        return saved;
      }
      if (op === "covers") {
        return JSON.stringify(Object.fromEntries(
          JSON.parse(value).filter((key) => images[key]).map((key) => [key, images[key]])
        ));
      }
      if (op === "reset") for (const k in images) delete images[k];
      if (op === "lookupCover" || op === "localCover") {
        const q = JSON.parse(value);
        if (op === "lookupCover") {
          requests.push(q.title);
          assert.equal(q.allowOtherEdition, true);
        }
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
      if (op === "practiceHistoryFiles") return practiceSelections.shift();
      if (op === "candidateFile") return candidates;
      if (op === "demo") {
        if (sampleUnavailable) throw Error("Missing sample data");
        return data;
      }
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
        path.resolve("build/Relay.app/Contents/Resources/index.html"),
      ).href,
    );
    await page.waitForSelector(".loading");
    await shot("loading");
    release();
    await page.waitForSelector("h1");
    assert.match(await text(), /From returns/);
    await shot("welcome");
    await click("imports");
    await page.locator('[data-action="practiceBorrowing"]').press("Enter");
    await page.waitForSelector("#practice-heading:focus");
    await page.setViewportSize({ width: 350, height: 780 });
    assert.match(await text(), /Find the missing printout/);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await click("practiceGap:last");
    assert.match(await text(), /Check the range between items 1–2 and 5–6/);
    await click("practiceGap:middle");
    assert.match(await text(), /Import the complete set/);
    for (const expected of [/Ready for sample PDFs/, /Select all three PDFs/, /6 loans/i]) {
      await click("library");
      assert.match(await text(), expected);
    }
    await click("review:0");
    assert.equal(await page.locator("dialog .practiceTarget").innerText(), "Clear date");
    assert.equal(await page.inputValue("#date"), "2026-10-18");
    await click("choose:0:0");
    assert.match(await text(), /keep the unknown read date blank/);
    await page.getByRole("button", { name: "Clear date for Glass Lake" }).press("Enter");
    assert.equal(await page.inputValue("#date"), "");
    assert.equal(await page.locator("#date-note").innerText(), "Date left blank");
    await page.locator("#date").evaluate((field) => {
      field.reportValidity = () => false;
    });
    assert.equal(await page.locator("dialog .practiceTarget").innerText(), "Finished");
    await click("choose:0:0");
    assert.match(await text(), /Six loans imported/);
    await click("practiceExit");
    assert.match(await text(), /From returns/);
    assert.equal(saved, "");
    assert.equal(out, "");
    await page.setViewportSize({ width: 1150, height: 780 });
    await click("page:4");
    await page.setViewportSize({ width: 350, height: 780 });
    sampleUnavailable = true;
    await click("practiceStart");
    assert.match(await text(), /practice books could not be loaded/);
    assert.equal(saved, "");
    sampleUnavailable = false;
    await page.locator('[data-action="practiceStart"]').press("Enter");
    await page.waitForSelector("#practice-heading:focus");
    assert.match(await text(), /Finish both sample books/);
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    const stepHeading = page.locator("#practice-heading");
    const practiceCat = page.locator(".practiceCat");
    assert.equal(await stepHeading.evaluate((el) => getComputedStyle(el).animationName), "practice-type-on");
    await page.setViewportSize({ width: 1150, height: 780 });
    await page.locator('[data-action="review:0"].practiceTarget').scrollIntoViewIfNeeded();
    await practiceCat.waitFor({ state: "visible" });
    await click("page:1");
    assert.equal(await stepHeading.evaluate((el) => getComputedStyle(el).animationName), "none");
    await click("review:0");
    assert.equal(await page.locator('dialog .practiceTarget').innerText(), "Finished");
    assert.equal(await page.locator("dialog .practiceCat").count(), 1);
    assert.ok(await practiceCat.evaluate((dot) => dot.getAnimations().some((a) => a.effect.getTiming().duration === 440)));
    await practiceCat.evaluate((cat) => Promise.all(cat.getAnimations().map((motion) => motion.finished)));
    const eyes = practiceCat.locator(".practicePupils");
    const face = await practiceCat.boundingBox();
    await page.mouse.move(face.x + face.width / 2 - 40, face.y + face.height / 2);
    const lookLeft = await eyes.getAttribute("transform");
    await page.mouse.move(face.x + face.width / 2 + 40, face.y + face.height / 2);
    const lookRight = await eyes.getAttribute("transform");
    assert.match(lookLeft, /^translate\(-/);
    assert.match(lookRight, /^translate\([1-9]/);
    await star(0, 5).press("Space");
    await page.locator('[data-use-date="Return"]').press("Enter");
    await click("choose:0:0");
    assert.equal(await stepHeading.innerText(), "Review the Goodreads match");
    assert.equal(await stepHeading.evaluate((el) => getComputedStyle(el).animationName), "practice-type-on");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click("review:1");
    await click("choose:1:0");
    assert.equal(await stepHeading.evaluate((el) => getComputedStyle(el).animationName), "none");
    const exportNav = page.locator('nav [data-action="page:4"].practiceTarget');
    await exportNav.scrollIntoViewIfNeeded();
    await practiceCat.waitFor({ state: "visible" });
    const { right, top } = await exportNav.evaluate((el) => el.getBoundingClientRect().toJSON());
    const catBounds = await practiceCat.boundingBox();
    assert.ok(Math.abs(catBounds.x - (right - 27)) <= 1);
    assert.ok(Math.abs(catBounds.y - (top - 28)) <= 1);
    assert.equal(await practiceCat.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
    const stillGaze = await eyes.getAttribute("transform");
    await page.mouse.move(catBounds.x + catBounds.width + 30, catBounds.y + catBounds.height / 2);
    assert.equal(await eyes.getAttribute("transform"), stillGaze);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 350, height: 780 });
    await click("page:4");
    await click("preview");
    const practiceManifest = await page.locator("dialog").innerText();
    assert.match(practiceManifest, /The Orchard Beyond Mars.*My Rating: 5/s);
    assert.doesNotMatch(practiceManifest, /A Map of Quiet Rivers/);
    assert.doesNotMatch(practiceManifest, /Save CSV/);
    for (const box of await page.locator('[name="exportTitle"]').all()) await box.check();
    await click("export");
    await click("practiceAnswer:isbn");
    assert.match(await text(), /missing ISBN alone does not exclude/);
    await click("practiceAnswer:matched");
    await click("review:1");
    await click("manual:1");
    await click("practiceSnapshot:mismatch");
    assert.match(await text(), /Try a matching snapshot/);
    assert.match(await page.locator(".book").filter({ hasText: "The Orchard Beyond Mars" }).innerText(), /Submitted/);
    await click("practiceSnapshot:match");
    assert.match(await text(), /Both sample books verified/);
    assert.equal(await page.locator(".book .tag").filter({ hasText: "Verified" }).count(), 2);
    await click("practiceExit");
    assert.equal(await practiceCat.count(), 0);
    assert.match(await text(), /Nothing on this shelf yet/);
    assert.equal(saved, "");
    assert.equal(out, "");
    await page.setViewportSize({ width: 1150, height: 780 });
    await click("page:7");
    assert.match(await text(), /No picks yet/);
    await click("page:0");
    await click("demo");
    for (const width of [1150, 350]) {
      await page.setViewportSize({ width, height: 780 });
      await click("imports");
      const importGuide = page.locator("dialog .workflowGuide");
      await importGuide.locator("summary").press("Space");
      assert.match(await importGuide.innerText(), /Save as PDF.*gap/s);
      assert.match(await importGuide.innerText(), /Watch PDF folder.*Clear date/s);
      assert.equal(await page.locator('dialog [data-action="library"]').count(), 0);
      assert.ok(await importGuide.locator("img").evaluate((img) => img.decode().then(() => img.naturalWidth > 0)));
      assert.ok(await page.locator("dialog").evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth));
      await shot("import-guide-" + width);
      await page.keyboard.press("Escape");
      await page.waitForSelector("dialog", { state: "hidden" });
      await click("page:4");
      const exportGuide = page.locator("main .workflowGuide");
      await exportGuide.locator("summary").press("Enter");
      assert.match(await exportGuide.innerText(), /Export Library.*Save CSV.*Record manual submission.*Verified/s);
      assert.match(await exportGuide.innerText(), /The Orchard Beyond Mars.*A Map of Quiet Rivers/s);
      assert.ok(await exportGuide.locator("img").evaluate((img) => img.decode().then(() => img.naturalWidth > 0)));
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      await shot("export-guide-" + width);
      await click("page:0");
    }
    await page.setViewportSize({ width: 1150, height: 780 });
    await click("page:1");
    await click("review:0");
    await star(0, 5).click();
    await click("choose:0:0");
    await click("page:4");
    await click("preview");
    assert.match(await page.locator("dialog").innerText(), /The Orchard Beyond Mars.*My Rating: 5/s);
    await click("close");
    await click("page:7");
    assert.match(await text(), /The Distant Orchard/);
    assert.ok(await page.locator(".recPick .recArt .jacket").count());
    await click("pickCatalog:0");
    assert.match(await page.getByRole("status").innerText(), /External links disabled in demo/);
    assert.deepEqual(catalogOpened, []);
    for (const width of [1150, 350]) {
      await page.setViewportSize({ width, height: 780 });
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      await shot("recommendations-" + width);
    }
    await page.setViewportSize({ width: 1150, height: 780 });
    assert.match(await text(), /The Orchard Beyond Mars/);
    await click("candidateFile");
    assert.match(await page.locator("dialog").innerText(), /1 to add · 1 duplicates/);
    await click("candidateApply");
    assert.match(await text(), /Autumn Constellations/);
    await click("candidateFile");
    assert.match(await page.locator("dialog").innerText(), /0 to add/);
    await click("close");
    await page.locator('[data-action="dismissPick:0"]').press("Enter");
    await page.waitForSelector('[data-action="restorePick:0"]');
    await page.locator('[data-action="restorePick:0"]').press("Enter");
    await page.waitForSelector('[data-action="restorePick:0"]', {state: "detached"});
    await click("evaluatePicks");
    await click("close");
    await click("demo");
    await click("goodreads");
    await click("library");
    await click("sync");
    assert.equal(JSON.parse(saved).loans.length, 7);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1150, 350]) {
      await page.setViewportSize({ width, height: 780 });
      for (const i of [0, 2, 3, 4, 5, 7, 1]) {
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
    assert.equal(await page.inputValue("#coverSource"), "google");
    assert.equal(await page.isVisible("#allowOtherEdition"), true);
    assert.equal(await page.isChecked("#allowOtherEdition"), false);
    await page.selectOption("#coverSource", "open");
    assert.equal(await page.isChecked("#allowOtherEdition"), false);
    await page.check("#allowOtherEdition");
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
    await click("fetchCovers");
    assert.deepEqual(requests.splice(4), []);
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
    await click("fetchCovers");
    assert.deepEqual(requests.splice(4), []);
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
    await page.locator(".rating .clear").click();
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
    assert.equal(await page.inputValue("#date0"), "");
    await page.locator('[data-use-date="Return"]').first().click();
    assert.equal(await page.inputValue("#date0"), "2026-10-19");
    await click("approve");
    await page.reload();
    await click("page:4");
    const shelfLink =
      "https://www.goodreads.com/review/list/123-reader?tag=read-in-2026";
    await page.locator("summary").filter({ hasText: "Yearly shelf" }).click();
    await page.fill("#link", shelfLink.replace("?", "?ref=nav_mybooks&"));
    await click("link");
    assert.equal(JSON.parse(saved).link, shelfLink);
    await page.reload();
    await click("page:4");
    await page.locator("summary").filter({ hasText: "Yearly shelf" }).click();
    assert.equal(await page.inputValue("#link"), shelfLink);
    await page.fill("#link", shelfLink + "&shelf=read-in-2025");
    await click("link");
    assert.equal(JSON.parse(saved).link, shelfLink);
    await page.fill("#link", shelfLink.replace("?tag=", "?shelf="));
    await click("link");
    assert.equal(JSON.parse(saved).link, shelfLink.replace("?tag=", "?shelf="));

    await click("review:1");
    assert.match(await text(), /Goodreads My Rating: 2/);
    await star(1, 5).click();
    await page.fill("#date", "2027-01-04");
    await click("manual:1");
    assert.equal(JSON.parse(saved).pubs[0].shelf, "read-in-2027");
    assert.equal(JSON.parse(saved).pubs[0].date, "2027-01-04");
    assert.equal(JSON.parse(saved).pubs[0].rating, "5");
    await click("goodreads");
    assert.match(await text(), /Check rating/);
    await click("preview");
    assert.match(await page.locator("dialog").innerText(), /My Rating: 4/);
    for (const box of await page.locator('[name="exportTitle"]').all()) await box.check();
    await click("export");
    assert.match(out, /Orchard/);
    assert.match(out, /read-in-2026/);
    assert.doesNotMatch(out, /Quiet Rivers/);
    const originalCsv = out,
      originalState = saved;
    await click("repeatPreview");
    assert.equal(await page.locator('[name="repeatTitle"]').count(), 1);
    await click("repeatSave");
    await click("repeatAll");
    assert.equal(await page.locator('[name="repeatTitle"]:checked').count(), 0);
    await page.check('[name="repeatTitle"]');
    out = "";
    await click("repeatSave");
    assert.equal(out, originalCsv);
    assert.equal(saved, originalState);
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
    await click("backupLibrary");
    assert.equal(await page.getByRole("status").innerText(), "Library backup saved");
    assert.equal(backupState, saved);
    await click("restoreLibrary");
    assert.equal(saved, backupState);
    restoreMode = "invalid";
    await click("restoreLibrary");
    assert.match(await page.getByRole("status").innerText(), /Restore failed/);
    assert.equal(saved, backupState);
    await page.fill("#hours", "8");
    await click("prefs");
    assert.equal(JSON.parse(saved).hours, 8);
    restoreMode = "apply";
    await page.locator('[data-action="restoreLibrary"]').evaluate(el => el.closest("details").open = true);
    await Promise.all([
      page.waitForEvent("load"),
      page.getByRole("button", { name: "Restore library…" }).click(),
    ]);
    await click("page:5");
    assert.equal(await page.inputValue("#hours"), "0");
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
    await click("close");
    await click("goodreads");
    const checkouts = [
      "First Snow",
      "Over the Bridge",
      "High Tide",
      "Evening Song",
      "Open Window",
    ].map((title, i) => ({
      title,
      author: "Lea Finch",
      audience: "Adult",
      format: "Book",
      checkout: "2026-12-" + (27 + i),
      ...(i === 1 ? { returned: "2027-01-10" } : {}),
    }));
    file = JSON.stringify(checkouts);
    await click("library");
    await click("page:1");
    await click("review:1");
    assert.equal(await page.inputValue("#date"), "2026-12-27");
    assert.equal(await page.innerText("#date-note"), "Checkout estimate");
    await star(1, 4).click();
    await click("localCover:1");
    assert.equal(await page.innerText("#date-note"), "Checkout estimate");
    await shot("checkout-single");
    await click("choose:1:0");
    const decision = (index) => {
      const s = JSON.parse(saved);
      return s.decisions[s.loans[index].key];
    };
    assert.deepEqual(decision(1), {
      choice: "Finished",
      rating: "4",
      approx: true,
      date: "2026-12-27",
    });
    await click("batch");
    assert.equal(await page.inputValue("#date2"), "2026-12-28");
    assert.equal(await page.inputValue("#date3"), "2026-12-29");
    await page.check("#pick0");
    await page.locator("dialog summary").click();
    await page.fill("#sharedDate", "2027-01-01");
    await page.locator('[data-use-date="shared"]').click();
    assert.equal(await page.inputValue("#date2"), "2027-01-01");
    assert.equal(await page.inputValue("#date3"), "2026-12-29");
    await page.locator("dialog summary").click();
    await page.fill("#date2", "2027-01-02");
    await page.check("#pick1");
    await page
      .locator(".batchBook")
      .nth(1)
      .locator('[data-use-date=""]')
      .click();
    await page.check("#pick2");
    await shot("checkout-batch");
    await click("approve");
    assert.equal(decision(2).date, "2027-01-02");
    assert.equal(decision(2).approx, false);
    assert.equal(decision(3).date, "");
    assert.equal(decision(3).approx, false);
    assert.equal(decision(4).date, "2026-12-30");
    assert.equal(decision(4).approx, true);
    assert.equal(decision(5), undefined);
    await click("review:5");
    await click("choose:5:5");
    assert.equal(decision(5).date, "");
    await click("sync");
    await page.reload();
    await click("page:4");
    for (const [i, date] of [
      [1, "2026-12-27"],
      [2, "2027-01-02"],
      [3, ""],
    ]) {
      await click("review:" + i);
      assert.equal(await page.inputValue("#date"), date);
      await click("close");
    }
    await click("preview");
    assert.match(
      await page.locator("dialog").innerText(),
      /2027\/01\/02 · read, read-in-2027/,
    );
    assert.match(
      await page.locator("dialog").innerText(),
      /2026\/12\/27 \(estimate\)/,
    );
    for (const box of await page.locator('[name="exportTitle"]').all()) await box.check();
    await click("export");
    const rows = require("papaparse").parse(out, {
      header: true,
      skipEmptyLines: true,
    }).data;
    const entry = (title) => rows.find((row) => row.Title === title);
    assert.equal(entry("First Snow")["Date Read"], "2026/12/27");
    assert.equal(entry("Over the Bridge").Bookshelves, "read, read-in-2027");
    assert.equal(entry("High Tide")["Date Read"], "");
    assert.equal(entry("High Tide").Bookshelves, "read");
    assert.equal(entry("Evening Song")["Date Read"], "2026/12/30");
    assert.equal(entry("Open Window"), undefined);
    await click("page:6");
    assert.match(await text(), /2027 · 1 finished/);
    assert.match(await text(), /1 without a read date/);
    assert.match(await text(), /How you rated your reads/);
    await page.setViewportSize({ width: 1150, height: 780 });
    await shot("reports-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("summary").last().press("Enter");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await shot("reports-narrow");
    assert.equal(await page.locator(".yearTable").count(), 2);
    await page.selectOption("#compareFrom", "2026");
    await page.selectOption("#compareTo", "2027");
    await click("compare");
    assert.match(
      await page.locator(".yearTable").first().innerText(),
      /2026\s+2027/,
    );
    await page.locator(".yearTable").first().scrollIntoViewIfNeeded();
    await shot("comparison-narrow");
    const library = JSON.parse(saved);
    library.books = [
      { Title: "Spring Rain", Author: "Lena Vale", "Book Id": "901", "Exclusive Shelf": "read", "My Rating": "5" },
      { Title: "Autumn Leaves", Author: "Lena Vale", "Book Id": "902", "Exclusive Shelf": "to-read" },
      { Title: "Cedar & Salt", Author: "Lena Vale", "Book Id": "903", "Exclusive Shelf": "to-read", ISBN13: "9780593135204" },
    ];
    saved = JSON.stringify(library);
    await page.reload();
    await click("page:7");
    await click("pickCover:0");
    const jacket = page.getByRole("img", {name: "Cover of Autumn Leaves", exact: true});
    assert.equal(await jacket.getAttribute("src"), "data:image/jpeg;base64," + localImage);
    await page.reload();
    await click("page:7");
    assert.equal(await jacket.getAttribute("src"), "data:image/jpeg;base64," + localImage);
    candidates = [
      "title,author,format,isbn13,catalogId,recordUrl",
      "Anchor at Dawn,Lena Vale,Book,9780441569595,,https://indypl.bibliocommons.com/item/show/1232142165?tracking=private",
      "Across the Tidelands,Lena Vale,Audiobook,,S165C1232142,",
      "Bell & Tide,Lena Vale,Book,9780306406157,,https://other.example/item/show/1232142165",
      "Cedar & Salt,Lena Vale,Audiobook,,,",
    ].join("\n");
    await click("candidateFile");
    assert.match(await page.locator("dialog").innerText(), /4 to add/);
    await click("candidateApply");
    assert.deepEqual(catalogOpened, []);
    const lookup = (title) => page.getByRole("button", {name: "Open in library catalog: " + title, exact: true});
    const catalogChecks = [
      ["Anchor at Dawn", "IndyPL record · Book", "/item/show/1232142165"],
      ["Across the Tidelands", "IndyPL record · Audiobook", "/v2/record/S165C1232142"],
      ["Bell & Tide", "ISBN 9780306406157 · Book", "/v2/search?query=9780306406157&searchType=smart"],
      ["Cedar & Salt", "Title and author · any format (Audiobook suggested)", "/v2/search?query=Cedar+%26+Salt+Lena+Vale&searchType=smart"],
    ];
    for (const width of [1150, 350]) {
      await page.setViewportSize({ width, height: 780 });
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      await shot("recommendation-catalog-" + width);
    }
    const beforeCatalog = saved;
    for (const [title, description] of catalogChecks) {
      const button = lookup(title);
      const id = await button.getAttribute("aria-describedby");
      assert.match(id, /^catalogLookup\d+$/);
      assert.equal(await page.locator("#" + id).innerText(), description);
      await button.press("Enter");
      await page.waitForSelector("body[aria-busy=false]");
      assert.equal(await button.evaluate((el) => document.activeElement === el), true);
    }
    assert.deepEqual(catalogOpened, catalogChecks.map(([, , route]) => "https://indypl.bibliocommons.com" + route));
    catalogFails = true;
    await lookup("Cedar & Salt").click();
    await page.waitForSelector("body[aria-busy=false]");
    assert.match(await page.getByRole("status").innerText(), /Could not open the library catalog/);
    assert.equal(saved, beforeCatalog);
    assert.equal(await page.locator(".recPick").count(), 5);
    await page.reload();
    await click("page:7");
    assert.equal(await lookup("Across the Tidelands").count(), 1);
    assert.equal(catalogOpened.length, 4);
    // A legacy catalog author and an ISBN with no Google thumbnail.
    file = JSON.stringify([{ title: "Catalog Cover Test", author: "Vale, Lena, 1970-",
      isbn: "9780140328721", format: "Book", returned: "2027-01-12" }]);
    await click("library");
    await click("page:5");
    await click("googleKey");
    await click("page:1");
    await page.fill("#filter", "Catalog Cover Test");
    await page.press("#filter", "Enter");
    mode = "isbnMiss";
    const start = searches.length;
    await click("covers");
    assert.match(await page.locator("dialog").innerText(), /Lena Vale/);
    await click("fetchCovers");
    assert.deepEqual(searches.slice(start), [
      { isbn: "9780140328721" }, { title: "Catalog Cover Test", author: "Lena Vale" },
    ]);
    assert.equal(await page.locator('article [data-action="googleLink:two"]').count(), 1);
    file = JSON.stringify(["One", "Two"].map((suffix) => ({
      title: "Edition Test " + suffix, author: "Lena Vale", format: "Book", returned: "2027-01-12",
    })));
    await click("library");
    await click("page:1");
    await page.fill("#filter", "Edition Test");
    await page.press("#filter", "Enter");
    mode = "pick";
    await click("covers");
    await click("fetchCovers");
    assert.match(await page.getByRole("status").innerText(), /0 covers applied · 2 with editions to choose/);
    await click("covers");
    mode = "guideOnly";
    await page.check("#allowOtherEdition");
    await click("fetchCovers");
    assert.match(await page.getByRole("status").innerText(), /0 covers applied · 2 with editions to choose/);
    mode = "pick";
    await click("covers");
    await page.check("#allowOtherEdition");
    await click("fetchCovers");
    assert.equal(await page.locator('article [data-action="googleLink:two"]').count(), 2);
    assert.match(await page.getByRole("status").innerText(), /2 covers applied · 2 temporary/);
    assert.doesNotMatch(await text(), /Cover choices available/);
    saved = "";
    await page.reload();
    file = JSON.stringify([
      { title: "Original Novel", isbn: "9780140328721" },
      { title: "Study Guide to Original Novel", isbn: "9780593135204" },
      { title: "No Identifier Novel" },
    ].map(book => ({ ...book, author: "Lena Vale", format: "Book", returned: "2026-12-12" })));
    await click("library");
    await click("goodreads");
    await click("page:1");
    for (let i = 0; i < 3; i++) {
      await click("review:" + i);
      await click("choose:" + i + ":0");
    }
    await click("page:4");
    await click("preview");
    assert.equal(await page.locator('[name="exportTitle"]:checked').count(), 1);
    assert.match(await page.locator("dialog").innerText(), /Possible study guide/);
    await click("export");
    assert.deepEqual(require("papaparse").parse(out, { header: true }).data.map(row => row.Title), ["Original Novel"]);
    assert.equal(JSON.parse(saved).pubs.length, 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
