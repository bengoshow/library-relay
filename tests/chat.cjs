const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

test("chat previews each turn and leaves the offline ranking available", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 740 } });
    const requests = [];
    let result = JSON.stringify({ answer: "Try the candidate by Mira.", picks: [1] });
    const saved = JSON.stringify({
      version: 1, books: [
        { "Book Id": "1", Title: "Private earlier read", Author: "Mira", "Exclusive Shelf": "read", "My Rating": "5" },
        { "Book Id": "2", Title: "Salt Marsh", Author: "Mira", "Exclusive Shelf": "to-read" },
      ],
    });
    await page.exposeFunction("fakeChatBridge", ({ op, value }) => {
      if (op === "load") return saved;
      if (op === "covers") return "{}";
      if (op === "chatStatus") return "off";
      if (op === "chatKey") return "on";
      if (op === "chatSend") { requests.push(JSON.parse(value)); return result; }
      return "ok";
    });
    await page.addInitScript(() => {
      window.webkit = { messageHandlers: { relay: { postMessage: window.fakeChatBridge } } };
    });
    await page.goto(
      pathToFileURL(
        path.resolve("build/Library Relay.app/Contents/Resources/index.html"),
      ).href,
    );
    const button = name => page.getByRole("button", { name, exact: true });
    await button("Recommendations").click();
    await button("Recommendation chat…").click();
    await button("Enter OpenAI API key…").click();
    const question = page.getByLabel("Your question");
    await question.fill("Which should I try?");
    await button("Preview message").click();
    const payload = page.locator(".chatPayload");
    const first = JSON.parse(await payload.innerText());
    assert.equal(requests.length, 0);
    assert.deepEqual(first.candidates.map(b => b.title), ["Salt Marsh"]);
    assert.ok(!JSON.stringify(first).includes("Private earlier read"));
    await button("Edit message").click();
    assert.equal(await question.inputValue(), first.question);
    await button("Preview message").click();
    await button("Send to OpenAI").click();
    await page.getByText("Try the candidate by Mira.", { exact: true }).waitFor();
    assert.deepEqual(requests[0], first);
    await question.fill("Why that one?");
    await button("Preview message").click();
    const followup = JSON.parse(await payload.innerText());
    assert.equal(followup.conversation[0].answer, "Try the candidate by Mira.");
    result = "quota";
    await button("Send to OpenAI").click();
    await page.getByText(/OpenAI reported a quota/).waitFor();
    assert.deepEqual(requests[1], followup);
    result = JSON.stringify({ answer: "Invented suggestion", picks: [7] });
    await button("Preview message").click();
    await button("Send to OpenAI").click();
    await page.getByText(/No usable recommendation/).waitFor();
    assert.equal(await page.getByText("Invented suggestion").count(), 0);
    await button("Forget API key").click();
    await page.getByText("Key and conversation cleared.").waitFor();
    assert.equal(await page.locator(".chatTurn").count(), 0);
    await button("Cancel").click();
    await page.locator(".recPick h2", { hasText: "Salt Marsh" }).waitFor();
  } finally { await browser.close(); }
});
