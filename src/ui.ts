declare const webkit: {
  messageHandlers: {
    relay: {
      postMessage: (data: {
        op: string;
        value: string;
      }) => Promise<string | null>;
    };
  };
};
const bridge = (op: string, value = "") =>
  webkit.messageHandlers.relay.postMessage({ op, value });
const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const val = (id: string) => get<HTMLInputElement>("#" + id).value;
const checked = (id: string) => get<HTMLInputElement>("#" + id).checked;
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (id: string, t: string, cls = "") =>
  '<button class="' + cls + '" data-action="' + id + '">' + t + "</button>";
const stamp = (n: number) => (n ? new Date(n).toLocaleString() : "—");
const dialog = get<HTMLDialogElement>("dialog");
const sections = [
  "Overview",
  "Review",
  "Excluded",
  "History",
  "Exports",
  "Settings",
  "Reports",
  "Recommendations",
];
const paths = [
  "M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z",
  "M4 3h16v18H4z M7 12l3 3 7-7",
  "M4 4h16v16H4z M8 12h8",
  "M3 12a9 9 0 1 0 2-6L3 8 M3 3v5h5 M12 6v6l4 2",
  "M12 16V2 M7 7l5-5 5 5 M4 12v9h16v-9",
  "M3 6h18 M3 12h18 M3 18h18 M7 3v6 M16 9v6 M9 15v6",
  "M3 3v18h18 M7 17v-5 M12 17V8 M17 17V4",
  "M12 3l3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z",
];
const icon = (d: string) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  d +
  '"/></svg>';
const art = '<img class="nap" src="nap.svg" alt="">';
const importGuide = `<details class="workflowGuide">
  <summary>Guide to importing borrowing history</summary>
  <div class="workflowGuideBody">
    <img src="guide-import.jpg" alt="" width="440" height="440">
    <ol>
      <li>In <strong>Overview</strong>, choose <strong>Open borrowing history</strong> and sign in to IndyPL in your browser.</li>
      <li>Print the first 50-item view using <strong>Print → Save as PDF</strong>. Go to the next view in your browser and repeat. Use names such as <strong>Borrowing History 01.pdf</strong> and <strong>Borrowing History 02.pdf</strong>. Check that the item ranges in your PDFs follow each other without gaps. Relay can check a PDF’s page count but cannot detect a missing browser view.</li>
      <li>Choose <strong>Import returns</strong> and select the PDFs together. To have Relay reread the files as they change, put them in one folder and use <strong>Settings → Watch PDF folder</strong> instead.</li>
      <li>Open <strong>Review</strong> and check the titles and dates. If a printout only shows a checkout date, leave the return date unknown. When you finish a book, enter the date you actually read it or use <strong>Clear date</strong> if you’re unsure.</li>
    </ol>
  </div>
</details>`;
const exportGuide = `<details class="workflowGuide">
  <summary>Guide to posting finished books to Goodreads</summary>
  <div class="workflowGuideBody">
    <img src="guide-exports.jpg" alt="" width="440" height="440">
    <ol>
      <li>Choose <strong>Open import page</strong> and use Goodreads’ <strong>Export Library</strong> control. Back in Relay, choose <strong>Import → Import Goodreads</strong> and select the complete snapshot before preparing a new batch.</li>
      <li>In <strong>Review</strong>, check the edition and set the rating and date you want to use, then mark the book <strong>Finished</strong>. In <strong>Exports</strong>, choose <strong>Export approved</strong> and check every row in the manifest before choosing <strong>Save CSV</strong>.</li>
      <li>For new books, use <strong>Open import page</strong> to send only the CSV you approved. In Goodreads, verify the edition, read shelf, rating, date read and any requested shelf. For an existing book or reread, open the matched book and edit it or record the reread in Goodreads. Then use <strong>Details → Record manual submission</strong> in Relay.</li>
      <li>Download a fresh complete snapshot, then choose <strong>Import → Import Goodreads</strong> again. In <strong>Exports</strong>, look for <strong>Verified</strong> or open <strong>Details</strong> to check any mismatch.</li>
    </ol>
  </div>
  <p>In the sample library, try finishing <strong>The Orchard Beyond Mars</strong> to preview a new CSV row. Use <strong>A Map of Quiet Rivers</strong> to see how Relay handles a book already on Goodreads. Keep sample CSVs local.</p>
</details>`;
function jacket(l: Loan, large: boolean) {
  const seed = Array.from(l.work).reduce(
    (n, c) => (31 * n + c.charCodeAt(0)) >>> 0,
    0,
  );
  const motif = [
    '<circle cx="43" cy="29" r="18"/><path fill="currentColor" d="M0 57 30 26l18 19 16-13 30 30v20H0Z"/><path d="M0 80Q22 41 94 58v24H0Z"/>',
    '<path d="M47 72Q35 11 13 16q-5 35 34 41Q30 30 49 4q21 27 1 50 12-40 35-31-2 27-33 36l-2 13Z"/><circle cx="22" cy="65" r="5"/>',
    '<path d="M49 2q-4 33-38 38 34 6 38 39 6-32 36-39Q54 34 49 2"/><circle cx="20" cy="16" r="7"/><circle cx="76" cy="66" r="5"/>',
  ][seed % 3];
  return `<div role="img" aria-label="Placeholder cover" class="jacket tone${seed % 5} ${large ? "largeCover" : "cover"}"><span>${esc(Array.from(l.title.replace(/^(the|an?)\s+/i, ""))[0] || "✦")}</span><svg aria-hidden="true" viewBox="0 0 94 82">${motif}</svg><b>RELAY</b></div>`;
}
let state = fresh(),
  page = 0,
  demo = false,
  busy = false,
  startup = false,
  filter = "",
  timer = 0;
const sampleGoodreads = [
  "Book Id,Title,Author,Exclusive Shelf,Bookshelves",
  "100,A Map of Quiet Rivers,Mira Lorne,read,favorites",
  "101,The Distant Orchard,Elin Tarrow,to-read,",
  "102,River Almanac,Mira Lorne,to-read,",
].join("\n");
const practiceNew = "The Orchard Beyond Mars";
const practiceExisting = "A Map of Quiet Rivers";
const borrowingSampleBook = "Glass Lake";

let practice: {
  previous: { state: State; demo: boolean; page: number; filter: string };
  mode: "goodreads" | "borrowing";
  explained: boolean;
} | undefined;

const practiceCat = document.createElement("span");
practiceCat.className = "practiceCat";
practiceCat.setAttribute("aria-hidden", "true");
practiceCat.innerHTML = `<svg viewBox="0 0 44 40" fill="none" aria-hidden="true">
  <path d="M7 17 6 4a1 1 0 0 1 2-1l9 7a21 21 0 0 1 10 0l9-7a1 1 0 0 1 2 1l-1 13c3 3 4 6 3 10-1 7-8 11-18 11S5 34 4 27c-1-4 0-7 3-10Z" fill="#ee8b4c" stroke="#163d37" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="m9 7 1 8 5-4m20-4-1 8-5-4M18 10l2 6m4-6-1 6" fill="#a54a31" stroke="#a54a31" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 29c2-5 8-6 14-2 6-4 12-3 14 2-2 5-7 8-14 8S10 34 8 29Z" fill="#ffdbac"/>
  <ellipse cx="15.5" cy="21" rx="4.1" ry="4.6" fill="#fff6dd" stroke="#163d37" stroke-width="1.05"/>
  <ellipse cx="28.5" cy="21" rx="4.1" ry="4.6" fill="#fff6dd" stroke="#163d37" stroke-width="1.05"/>
  <g class="practicePupils" fill="#163d37">
    <circle cx="15.5" cy="21" r="1.9"/><circle cx="28.5" cy="21" r="1.9"/>
  </g>
  <path d="M20 27h4l-2 2-2-2Z" fill="#a54a31" stroke="#163d37" stroke-width=".85" stroke-linejoin="round"/>
  <path d="M22 29c-1 3-3 3-4 2m4-2c1 3 3 3 4 2M10 27l-8-2m8 5-8 1m32-4 8-2m-8 5 8 1" stroke="#163d37" stroke-width="1.1" stroke-linecap="round"/>
</svg>`;
const practicePupils = practiceCat.querySelector(".practicePupils")!;
const practiceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let practiceTarget: Element | null = null;
let catPosition: { x: number; y: number } | undefined;
let catFlight: Animation | undefined;

function aimPracticeCat(pointer?: PointerEvent) {
  if (!practiceTarget || !practiceCat.isConnected || practiceCat.hidden) return;
  const face = practiceCat.getBoundingClientRect();
  const eyes = { x: face.left + face.width / 2, y: face.top + face.height * .525 };
  const target = practiceTarget.getBoundingClientRect();
  const nearby = pointer && !practiceMotion.matches &&
    Math.hypot(pointer.clientX - eyes.x, pointer.clientY - eyes.y) < 145;
  const dx = (nearby ? pointer.clientX : target.left + target.width / 2) - eyes.x;
  const dy = (nearby ? pointer.clientY : target.top + target.height / 2) - eyes.y;
  const scale = 1.55 / Math.max(18, Math.hypot(dx, dy));
  practicePupils.setAttribute("transform", `translate(${dx * scale} ${dy * scale})`);
}

function placePracticeCat(travel = false) {
  if (!practiceTarget?.isConnected) return;
  const inDialog = dialog.contains(practiceTarget);
  const host = inDialog ? dialog : document.body;
  const box = practiceTarget.getBoundingClientRect();
  const x = Math.max(0, Math.min(innerWidth - 42, box.right - 27));
  const y = Math.max(0, box.top - 28);
  const bounds = inDialog ? dialog.getBoundingClientRect() : null;
  if (box.right < 0 || box.left >= innerWidth || box.top < 0 || box.top >= innerHeight ||
      (bounds && (!dialog.open || box.top < bounds.top || box.top >= bounds.bottom))) {
    practiceCat.hidden = true;
    catFlight?.cancel();
    return;
  }

  const attached = practiceCat.parentElement === host;
  const wasVisible = practiceCat.isConnected && !practiceCat.hidden &&
    (!dialog.contains(practiceCat) || dialog.open);
  const samePosition = catPosition?.x === x && catPosition.y === y;
  if (attached && wasVisible && samePosition) return;

  const current = wasVisible ? practiceCat.getBoundingClientRect() : null;
  const from = current ? { x: current.left, y: current.top } : catPosition;
  catFlight?.cancel();
  if (!attached) host.append(practiceCat);
  practiceCat.style.left = x + "px";
  practiceCat.style.top = y + "px";
  practiceCat.hidden = false;
  catPosition = { x, y };
  aimPracticeCat();

  if (travel && from && (from.x !== x || from.y !== y) && !practiceMotion.matches) {
    catFlight = practiceCat.animate([
      { transform: `translate(${from.x - x}px, ${from.y - y}px)` },
      { transform: "translate(0, 0)" },
    ], { duration: 440, easing: "cubic-bezier(.22,.78,.28,1)" });
    catFlight.onfinish = () => aimPracticeCat();
  }
}

function pointPracticeCat(target: Element | null) {
  if (target === practiceTarget) return;
  if (practiceTarget && dialog.contains(practiceTarget))
    practiceTarget.classList.remove("practiceTarget");
  practiceTarget = target;
  if (target) {
    target.classList.add("practiceTarget");
    placePracticeCat(true);
  } else {
    catFlight?.cancel();
    practiceCat.remove();
    catPosition = undefined;
  }
}

async function sampleLibrary() {
  const sample = fresh();
  ingest(sample, (await bridge("demo"))!);
  snapshot(sample, sampleGoodreads);
  return sample;
}

function practiceCard(
  title: string,
  text: string,
  action: string,
  mode: "goodreads" | "borrowing",
  example = "",
) {
  const borrowing = mode === "borrowing";
  return `<section class="panel practiceGuide" aria-labelledby="practice-heading">
    <img src="${borrowing ? "guide-import.jpg" : "guide-exports.jpg"}" alt="" width="104" height="104">
    <div><p class="eyebrow">${borrowing ? "Borrowing history" : "Goodreads"} walkthrough · Sample library</p>
    <h2 id="practice-heading" tabindex="-1" aria-describedby="practice-instruction">${title}</h2>
    <p id="practice-instruction">${text}</p>
    ${example}
    ${action ? '<div class="actions practiceActions">' + action + '</div>' : ''}
    </div></section>`;
}

function borrowingPracticeHint() {
  if (!practice?.explained) {
    return practiceCard("Find the missing printout",
      "Two practice PDFs cover <strong>items 1–2</strong> and <strong>items 5–6</strong>. Which range is missing? These short sample views stand in for the 50-item views you save from IndyPL.",
      btn("practiceGap:middle", "Items 3–4") + btn("practiceGap:last", "Items 7–8"), "borrowing",
      '<ul class="practicePrintouts" aria-label="Sample PDFs already saved">' +
        '<li><strong>Items 1–2</strong><small>Borrowing History 1-2.pdf</small></li>' +
        '<li><strong>Items 5–6</strong><small>Borrowing History 5-6.pdf</small></li></ul>');
  }
  if (!state.loans.length) {
    return practiceCard("Import the complete set",
      "You found <strong>items 3–4</strong>. Relay can check the contents of a PDF, but you check the gaps between browser views. Choose <strong>Import → Import returns</strong>, then select all three sample PDFs together.", "", "borrowing");
  }
  const loan = state.loans.find((row) => row.title === borrowingSampleBook);
  if (loan && state.decisions[loan.key]?.choice === "Finished") {
    return practiceCard("Six loans imported",
      "You reviewed <strong>Glass Lake</strong> and left its read date blank. Relay still has the checkout date from the PDF. Unknown return and read dates stay unknown.",
      btn("practiceExit", "Finish walkthrough", "primary"), "borrowing");
  }
  return practiceCard("A checkout is not a finish date",
    "All six loans are in Review. Open <strong>Glass Lake</strong>. The PDF has a checkout date and no return date. Choose <strong>Clear date</strong> because you don’t know when you read it, then choose <strong>Finished</strong>.", "", "borrowing");
}

function practiceHint() {
  if (!practice) return "";
  if (practice.mode === "borrowing") return borrowingPracticeHint();
  const pending = state.loans.find((loan) => !inspectLoan(state, loan).approved);
  const exported = state.pubs.find((p) => p.source === "csv");
  const manual = state.pubs.find((p) => p.source === "manual");
  let title: string, text: string, action = "";
  if (pending && (!exported || !manual)) {
    title = pending.title === practiceNew ? "Finish both sample books" : "Review the Goodreads match";
    text = pending.title === practiceNew
      ? 'Open <strong>The Orchard Beyond Mars</strong> in Review. Try the stars and date controls, then choose <strong>Finished</strong>.'
      : 'Open <strong>A Map of Quiet Rivers</strong> in Review. Notice its Goodreads match, then choose <strong>Finished</strong>.';
  } else if (!exported) {
    title = "Two finished books, one export row";
    text = 'In <strong>Exports</strong>, choose <strong>Export approved (1)</strong>. Check the edition, date, rating, and shelf. Select the sample book in the manifest before simulating the submission.';
  } else if (!practice.explained) {
    title = "Where did A Map of Quiet Rivers go?";
    text = 'Look at its card below. Why does it use the <strong>Shelf checklist</strong>?';
    action = btn("practiceAnswer:matched", "It already matches a Goodreads book") +
      btn("practiceAnswer:isbn", "It has no ISBN");
  } else if (!manual) {
    title = "Follow the existing book";
    text = 'A match calls for a manual update or reread. Open <strong>Details</strong> for <strong>A Map of Quiet Rivers</strong> and choose <strong>Record manual submission</strong> to practice the local step after a Goodreads edit.';
  } else if ([exported, manual].every((p) => p.stage === "Verified")) {
    title = "Both sample books verified";
    text = 'The fresh snapshot agrees with the read shelf and any requested date, rating, and yearly shelf. You can find those checks in <strong>Details</strong>.';
    action = btn("practiceExit", "Finish walkthrough", "primary");
  } else if (state.books.some((b) => b.Title === practiceNew)) {
    title = "Try a matching snapshot";
    text = 'The first snapshot still had the audiobook on <strong>to-read</strong>, so its submission stayed unverified. Import a sample snapshot that shows both books as read.';
    action = btn("practiceSnapshot:match", "Import matching sample snapshot", "primary");
  } else {
    title = "Check a fresh Goodreads snapshot";
    text = 'Try a sample snapshot in which the audiobook still appears on <strong>to-read</strong>. Will Relay verify the submission?';
    action = btn("practiceSnapshot:mismatch", "Import sample snapshot", "primary");
  }
  return practiceCard(title, text, action, "goodreads");
}

function importPracticeSnapshot(matching: boolean) {
  const rows = readCSV(sampleGoodreads);
  for (const p of state.pubs) {
    const loan = state.loans.find((item) => item.key === p.key)!;
    const previous = rows.find((row) => row.Title === loan.title);
    const row: Row = {
      ...previous,
      "Book Id": previous?.["Book Id"] || "103",
      ...exportRow(loan, p),
    };
    if (!matching && loan.title === practiceNew) {
      row["Exclusive Shelf"] = "to-read";
      row.Bookshelves = "";
    }
    if (previous) Object.assign(previous, row);
    else rows.push(row);
  }
  snapshot(state, Papa.unparse(rows, {
    columns: ["Book Id", "Title", "Author", "Exclusive Shelf", "Bookshelves", "My Rating", "Date Read", "ISBN"],
  }));
}

function notice(message: string) {
  clearTimeout(timer);
  get("body > [role=status]").textContent = message;
  timer = window.setTimeout(
    () => (get("body > [role=status]").textContent = ""),
    5500,
  );
}
function popup(content: string) {
  dialog.innerHTML =
    content +
    '<div class="actions">' +
    btn("close", "Cancel", "link") +
    "</div>";
  notice("");
  dialog.setAttribute(
    "aria-label",
    dialog.querySelector("h2")?.textContent || "Relay",
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const heading = dialog.querySelector("h2");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}
function loanDate(l: Loan) {
  return l.returned
    ? "Returned " + l.returned
    : l.checkout
      ? "Checked out " + l.checkout
      : "Date unknown";
}
type CoverQuery = { work: string; title: string; author: string; isbn: string };
let covers: Record<string, string> = {};
let pendingCovers: CoverQuery[] = [];
type GoogleOption = {
  id: string;
  image: string;
  expires: number;
  label: string;
  exact: boolean;
  matchesWork: boolean;
};
let googleEnabled = false;
const googleArt = new Map<string, GoogleOption>();
const editions = new Map<string, GoogleOption[]>();
const branding =
  '<img src="poweredby.png" alt="Powered by Google" width="62" height="30">';
function googleSettings() {
  return demo
    ? ""
    : `<section class="panel"><h3>Google Books covers</h3>
 <details><summary>How to get a key</summary><p>WorldCat links and ISBN searches work without a key. For title and author searches, select a personal Google Cloud project, enable Books API, then create a key in Credentials and restrict it to Books API.</p></details>
 <p>${googleEnabled ? "Key entered for this session." : "No key entered."} Keys and Google thumbnails are temporary. Searches require confirmation.</p>
 <div class="actions">${btn("googleSetup", "Open Google Cloud")}${btn("googleKey", googleEnabled ? "Replace session key" : "Enter session key")}${googleEnabled ? btn("googleClear", "Clear key") : ""}</div></section>`;
}
function oclcNumber(raw: string) {
  const input = raw.trim();
  if (/^[1-9]\d{0,14}$/.test(input)) return input;
  try {
    const u = new URL(input);
    if (
      u.protocol !== "https:" ||
      !["search.worldcat.org", "www.worldcat.org", "worldcat.org"].includes(
        u.hostname,
      ) ||
      u.port ||
      u.username ||
      u.password
    )
      return "";
    const id = u.pathname.match(
      /^\/(?:[a-z]{2}(?:-[A-Za-z]{2})?\/)?(?:title\/(?:[^/]+\/oclc\/)?|oclc\/)([1-9]\d{0,14})\/?$/,
    )?.[1];
    return id && u.searchParams.getAll("oclcNum").every((v) => v === id)
      ? id
      : "";
  } catch {
    return "";
  }
}
function googleQuery(q: CoverQuery) {
  return q.isbn
    ? { isbn: q.isbn }
    : googleEnabled && q.author
      ? { title: q.title, author: q.author }
      : null;
}
function googleImage(g: GoogleOption, large = false) {
  return `<button class="googleArt" data-action="googleLink:${g.id}" data-until="${g.expires}" title="Open in Google Books"><img class="${large ? "largeCover" : "cover"}" alt="View cover on Google Books" src="${esc(g.image)}">${branding}</button>`;
}
function expireGoogle() {
  const now = Date.now();
  for (const [work, g] of googleArt)
    if (g.expires <= now) googleArt.delete(work);
  for (const [work, items] of editions) {
    const valid = items.filter((g) => g.expires > now);
    if (valid.length) editions.set(work, valid);
    else editions.delete(work);
  }
  document.querySelectorAll<HTMLElement>("[data-until]").forEach((el) => {
    if (Number(el.dataset.until) <= now) el.replaceWith("Cover expired");
  });
}
function googleButtons(l: Loan, i: number) {
  if (covers[l.work]) return "";
  const query = googleQuery(queryFor(l));
  return (
    btn("googlePaste:" + i, "Paste WorldCat link", "link") +
    (query ? btn("googlePreview:" + i, "Search Google Books", "link") : "") +
    (editions.has(l.work) ? btn("googlePick:" + i, "Choose edition") : "") +
    (googleArt.has(l.work)
      ? btn("googleRemove:" + i, "Clear temporary cover", "link")
      : "")
  );
}
async function googleLookup(query: object): Promise<GoogleOption[] | string> {
  const raw = await bridge("googleBooks", JSON.stringify(query));
  if (raw === "key")
    return "Check your session key and Books API access in Settings.";
  if (raw === "limited") return "Google Books limited requests. Try later.";
  if (!raw || raw === "unavailable")
    return "Google Books is unavailable. Try later.";
  const results: GoogleOption[] = JSON.parse(raw);
  const items = results.filter(
    (g) => g.expires > Date.now() && /^[a-zA-Z0-9_-]{1,64}$/.test(g.id),
  );
  for (const g of items)
    window.setTimeout(expireGoogle, g.expires - Date.now() + 1);
  return items;
}
function coverPicker(l: Loan, i: number) {
  const items = editions.get(l.work) ?? [];
  popup(
    `<h2>Choose a cover for ${esc(l.title)}</h2><p>Check the edition. Google covers last until expiry or app quit. Click a cover to open Google Books.</p>` +
      items
        .map(
          (g) =>
            `<article data-until="${g.expires}">${googleImage(g, true)}<div class="grow"><p>${esc(g.label)}</p>${btn("googleChoose:" + i + ":" + g.id, "Use this cover")}</div></article>`,
        )
        .join("") +
      (items.length
        ? ""
        : "<p>No usable Google cover found. Try a different WorldCat link or add a local image.</p>"),
  );
  dialog.scrollTop = 0;
}
// The cover picker replaces the review dialog. Preserve edits only for this review.
let reviewDraft:
  { index: number; stars: string; date: string; estimate: string } | undefined;
function resumeReview(l: Loan, i: number) {
  review(l, i);
  if (reviewDraft && get("#stars" + i)) {
    showRating(get<HTMLInputElement>("#stars" + i), reviewDraft.stars);
    setReadDate(
      get<HTMLInputElement>("#date"),
      reviewDraft.date,
      reviewDraft.estimate,
    );
  }
  reviewDraft = undefined;
}
function leaveCoverSearch() {
  if (!reviewDraft || get("#stars" + reviewDraft.index)) return false;
  const i = reviewDraft.index;
  resumeReview(state.loans[i], i);
  return true;
}
async function googleAction(cmd: string, id: string, choice: string) {
  if (demo) return;
  expireGoogle();
  if (cmd === "googleKey" || cmd === "googleClear") {
    const status = await bridge(cmd);
    if (status === "invalid")
      return notice("Check the key format and try again.");
    googleEnabled = status === "on";
    render();
    return;
  }
  if (cmd === "googleSetup" || cmd === "googleLink") {
    await bridge(cmd, id);
    return;
  }
  const i = Number(id),
    l = state.loans[i];
  if (!l || covers[l.work] || !dialog.open) return;
  if (cmd === "googlePaste") {
    popup(
      `<h2>Paste a WorldCat link</h2><label>WorldCat URL or OCLC number<input id="oclc" autocomplete="off"></label><p>Only the OCLC number goes to Google Books. Google sees your IP address. WorldCat is not contacted.</p><p role="alert" id="oclcError"></p>${btn("googleOCLC:" + i, "Find on Google Books", "primary")}`,
    );
    get("#oclc").focus();
    return;
  }
  if (cmd === "googlePick") {
    coverPicker(l, i);
    return;
  }
  if (cmd === "googleChoose" || cmd === "googleRemove") {
    if (cmd === "googleChoose") {
      const g = editions.get(l.work)?.find((g) => g.id === choice);
      if (!g) return coverPicker(l, i);
      googleArt.set(l.work, g);
    } else googleArt.delete(l.work);
    editions.delete(l.work);
    render();
    resumeReview(l, i);
    return;
  }
  const query = googleQuery(queryFor(l));
  if (cmd === "googlePreview" && query) {
    popup(
      `<h2>Search Google Books</h2><p>Send ${esc(query.isbn ? "ISBN " + query.isbn : query.title + " · " + query.author)} to Google Books? Google sees your IP address.</p>${btn("googleSearch:" + i, "Search now", "primary")}`,
    );
    return;
  }
  if (cmd !== "googleOCLC" && cmd !== "googleSearch") return;
  const oclc = cmd === "googleOCLC" ? oclcNumber(val("oclc")) : "";
  if (cmd === "googleOCLC" && !oclc) {
    get("#oclcError").textContent =
      "Enter a WorldCat title link or numeric OCLC number.";
    return;
  }
  const request = oclc ? { oclc } : query;
  if (!request) return;
  dialog.innerHTML =
    "<p>Searching Google Books…</p>" + btn("stopCovers", "Cancel");
  const progress = dialog.firstElementChild;
  const items = await googleLookup(request);
  if (!dialog.open || dialog.firstElementChild !== progress) return;
  if (typeof items === "string") return popup("<p>" + items + "</p>");
  if (items.length) editions.set(l.work, items);
  else editions.delete(l.work);
  coverPicker(l, i);
}

function coverAuthor(author: string) {
  const name = author.trim().replace(/,?\s+\d{4}\s*[-–]\s*(?:\d{4})?\.?$/, "").trim();
  const parts = name.split(",").map((part) => part.trim());
  if (parts.length === 2 && parts.every(Boolean) && !/^(?:Jr|Sr|II|III|IV)\.?$/i.test(parts[1]))
    return parts[1] + " " + parts[0];
  return name;
}

function queryFor(l: Loan): CoverQuery {
  const book = match(state, l).book;
  return {
    work: l.work,
    title: l.title,
    author: coverAuthor(l.author),
    isbn: l.isbn || isbn(book?.ISBN13 || "") || isbn(book?.ISBN || ""),
  };
}
function candidates() {
  const queries = new Map<string, CoverQuery>();
  for (const l of state.loans) {
    const { excluded, d } = inspectLoan(state, l);
    if (
      excluded ||
      (d && d.choice !== "Defer") ||
      covers[l.work] ||
      googleArt.has(l.work) ||
      (filter && !norm(l.title + " " + l.author).includes(norm(filter)))
    )
      continue;
    const q = queryFor(l);
    if (q.author || q.isbn) queries.set(l.work, q);
  }
  return [...queries.values()];
}
function coverArt(l: Loan, large = false) {
  const jpeg = !demo && covers[l.work];
  const g = !demo && googleArt.get(l.work);
  if (!jpeg && g && g.expires > Date.now()) return googleImage(g, large);
  return jpeg
    ? '<img class="' +
        (large ? "largeCover" : "cover") +
        '" alt="Cover of ' +
        esc(l.title) +
        '" src="data:image/jpeg;base64,' +
        esc(jpeg) +
        '">'
    : jacket(l, large);
}
async function reloadCovers() {
  if (!demo)
    covers = JSON.parse(
      (await bridge(
        "covers",
        JSON.stringify([...new Set([
          ...state.loans.map((l) => l.work),
          ...state.candidates.map((l) => l.work),
          ...state.books.filter((b) => b["Exclusive Shelf"] === "to-read").map((b) => shelfCandidate(b).work),
        ])]),
      )) || "{}",
    );
}
function previewCovers() {
  pendingCovers = candidates();
  if (!pendingCovers.length) {
    notice("No missing covers with enough information in this view.");
    return;
  }
  popup(
    "<h2>Find " +
      pendingCovers.length +
      " covers</h2><p>The selected service receives the listed book details and your IP address. Open Library covers are saved locally. Google covers expire by app quit.</p>" +
      (googleEnabled
        ? '<label>Cover source <select id="coverSource"><option value="google">Google Books</option><option value="open">Open Library</option></select></label>'
        : "<p>Search Open Library by ISBN or title and author.</p>" +
          (pendingCovers.some(googleQuery)
            ? '<label><input type="checkbox" id="googleFallback"> Also try Google Books by ISBN when Open Library finds no cover.</label>'
            : "")) +
      '<label><input type="checkbox" id="allowOtherEdition"> Use the first available cover when the edition is uncertain.</label>' +
      btn("fetchCovers", "Find covers now", "primary") +
      "<ol>" +
      pendingCovers
        .map(
          (q) =>
            "<li>" +
            esc(q.title) +
            " · " +
            esc(q.author) +
            (q.isbn ? " · " + q.isbn : "") +
            "</li>",
        )
        .join("") +
      "</ol>",
  );
  dialog.scrollTop = 0;
}
async function fetchCovers() {
  if (
    !dialog.open ||
    demo ||
    !pendingCovers.length ||
    JSON.stringify(candidates()) !== JSON.stringify(pendingCovers)
  )
    return;
  const googleFirst =
    get<HTMLSelectElement>("#coverSource")?.value === "google";
  const fallback = get<HTMLInputElement>("#googleFallback")?.checked;
  let temporary = 0,
    choices = 0;
  const allowOtherEdition = checked("allowOtherEdition");
  const batch = pendingCovers;
  pendingCovers = [];
  let saved = 0,
    checkedCount = 0,
    failures = 0,
    reason = "";
  dialog.innerHTML =
    '<h2>Finding covers</h2><p role="progressbar" id="progress"></p>' +
    btn("stopCovers", "Stop after this book");
  for (const q of batch) {
    if (!dialog.open) {
      reason = "Stopped.";
      break;
    }
    get("#progress").textContent =
      "Book " +
      (checkedCount + 1) +
      " of " +
      batch.length +
      " · " +
      (saved + temporary) +
      " applied";
    const data = googleFirst
      ? ""
      : await bridge("lookupCover", JSON.stringify({ ...q, allowOtherEdition }));
    if (data === "limited") {
      reason = "Open Library limited requests. Try later.";
      break;
    }
    if (data === "unavailable") {
      checkedCount++;
      if (++failures >= 3) {
        reason = "Service unavailable. Try later.";
        break;
      }
      continue;
    }
    checkedCount++;
    if (data) {
      editions.delete(q.work);
      covers[q.work] = data;
      saved++;
    } else if ((googleFirst || fallback) && dialog.open) {
      const query = googleQuery(q);
      if (!query) continue;
      let items = await googleLookup(query);
      if (googleFirst && googleEnabled && q.isbn && q.author && dialog.open &&
          Array.isArray(items) && items.length === 0) {
        items = await googleLookup({ title: q.title, author: q.author });
      }
      if (!dialog.open) {
        reason = "Stopped.";
        break;
      }
      editions.delete(q.work);
      if (typeof items === "string") {
        reason = items;
        break;
      }
      const exact = items.filter((item) => item.exact);
      const selected = exact.length === 1 ? exact[0] : allowOtherEdition ? items.find((item) => item.matchesWork) : undefined;
      if (selected) {
        googleArt.set(q.work, selected);
        temporary++;
      } else if (items.length) {
        editions.set(q.work, items);
        choices++;
      }
    }
  }
  dialog.close();
  render();
  notice(
    (saved + temporary) +
      (saved + temporary === 1 ? " cover applied · " : " covers applied · ") +
      (temporary ? temporary + " temporary · " : "") +
      (choices ? choices + " with editions to choose · " : "") +
      (checkedCount - saved - failures - temporary - choices) +
      " without a confident match. " +
      (failures ? failures + " errors. " : "") +
      reason,
  );
}

function exportEditionWarning(title: string, author: string, identifier: string) {
  if (isStudyGuide(title, author)) return "Possible study guide. Check that this is the book you finished.";
  if (!isbn(identifier || "")) return "No ISBN. Goodreads may choose a study guide or another edition.";
  return "";
}

function snapshotStars(book?: Row) {
  return book
    ? " · Goodreads My Rating: " +
        (rating(book["My Rating"]) || "Unrated or unavailable")
    : "";
}
function ratingPicker(l: Loan) {
  const i = state.loans.indexOf(l),
    current = rating(state.decisions[l.key]?.rating);
  return `<div class="rating"><span>Local rating</span><input id="stars${i}" type="hidden" value="${current}">
 <div role="radiogroup" aria-label="Local rating for ${esc(l.title)}">${[1, 2, 3, 4, 5].map((n) => `<button class="star" type="button" data-score="${n}" role="radio" aria-label="${n} ${n === 1 ? "star" : "stars"}" aria-checked="${n === Number(current)}" tabindex="${n === (Number(current) || 1) ? 0 : -1}" data-lit="${n <= Number(current)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.5 7.1 1-5.2 5.1 1.3 7.1-6.3-3.4-6.3 3.4L7 14.6 1.8 9.5l7.1-1Z"/></svg></button>`).join("")}</div>
 <button class="clear" data-score="" aria-label="Clear local rating for ${esc(l.title)}">Clear</button></div>`;
}
function showRating(input: HTMLInputElement, score: string, focus = false) {
  input.value = score;
  input
    .parentElement!.querySelectorAll<HTMLButtonElement>(".star")
    .forEach((star, j) => {
      star.dataset.lit = String(j < Number(score));
      star.setAttribute("aria-checked", String(j + 1 === Number(score)));
      star.tabIndex = j + 1 === (Number(score) || 1) ? 0 : -1;
      if (focus && star.tabIndex === 0) star.focus();
    });
}
function ratingEvent(event: MouseEvent | KeyboardEvent) {
  const button = (event.target as Element).closest<HTMLButtonElement>(
    "[data-score]",
  );
  if (!button || busy) return;
  let score = button.dataset.score!;
  if (event instanceof KeyboardEvent) {
    if (!score) return;
    if (["ArrowLeft", "ArrowUp"].includes(event.key))
      score = String(((Number(score) + 3) % 5) + 1);
    else if (["ArrowRight", "ArrowDown"].includes(event.key))
      score = String((Number(score) % 5) + 1);
    else if (/^[0-5]$/.test(event.key))
      score = event.key === "0" ? "" : event.key;
    else if (["Delete", "Backspace"].includes(event.key)) score = "";
    else return;
    event.preventDefault();
  }
  showRating(button.closest(".rating")!.querySelector("input")!, score, true);
}
function card(l: Loan, batch: ReturnType<typeof plan>) {
  const i = state.loans.indexOf(l),
    { c, m, d, p, shelf, ready, approved, prior } = inspectLoan(state, l);
  const tag =
    (batch.manual.has(l) && "Check reread") ||
    (batch.conflicts.has(l) && "Resolve ratings") ||
    (p?.ratingMismatch && "Check rating") ||
    p?.stage ||
    (ready
      ? "Ready to export"
      : approved
        ? !state.snapshot
          ? "Needs snapshot"
          : m.book
            ? "Shelf checklist"
            : prior
              ? "Check reread"
              : "Check manually"
        : d?.choice || c.bucket);
  const warning =
    m.ambiguous ||
    c.bucket === "Uncertain" ||
    p?.ratingMismatch ||
    batch.conflicts.has(l) ||
    batch.manual.has(l);
  const score = rating(d?.rating);
  return `<article class="book">
  ${coverArt(l)}<div class="grow">
  <div class="format">${esc(l.format || "Unknown format")}<span> · </span>${loanDate(l)}</div>
  <h3>${esc(l.title)}</h3><p>${esc(l.author || "Unknown author")}${score ? ` <span class="savedStars" aria-label="Local rating ${score} out of 5">${"★".repeat(Number(score))}</span>` : ""}</p>
  ${!demo && editions.has(l.work) && !covers[l.work] ? "<strong class=available>Cover choices available</strong>" : ""}
  <small class="${m.ambiguous ? "warn" : ""}">Goodreads · ${m.label}${m.book ? " · " + esc(m.book["Exclusive Shelf"]) + snapshotStars(m.book) : ""}</small>
  ${page === 2 || c.bucket === "Uncertain" ? "<small>" + esc(c.reason) + " · " + esc(c.confidence) + " confidence</small>" : ""}
  ${approved ? "<small>Finished " + (d.date || "date unknown") + (d.approx ? " (approx.)" : "") + " · " + (shelf || "No yearly shelf") + "</small>" : ""}
  ${p ? "<small>" + esc(p.batch) + " · " + (p.isbn || "No ISBN") + "</small>" : ""}</div>
  <div class="bookActions">${tag === "Eligible" ? "" : `<span class="tag ${warning ? "warn" : ""}">${tag}</span>`}<button class="openBook" data-action="review:${i}" aria-label="${d ? "Details for" : "Review"} ${esc(l.title)}">${d ? "Details" : "Review"}</button></div></article>`;
}
let comparisonYears: string[] = [];
let fullYears = false;
let historyPreview: ReturnType<typeof previewHistory> | undefined;
let snapshotPreview: ReturnType<typeof previewSnapshot> | undefined;
function reviewSnapshot(preview: ReturnType<typeof previewSnapshot>) {
  popup(
    `<h2>Review Goodreads snapshot</h2>
      <p>Previous snapshot: ${preview.previous.length} books · Incoming CSV: ${preview.books.length} books · Missing: ${preview.missing.length}</p>
      <p>Check why each Book ID is missing. If you expected any of these IDs in the export, cancel and download a fresh CSV.</p>
      <div class="snapshotChanges">${preview.missing
        .map(({ book, replacement }) => {
          const name = esc(book.Title) + " by " + esc(book.Author);
          const id = esc(goodreadsId(book));
          const suggested = replacement
            ? `<p>Matching ISBN: ${esc(replacement.Title)} by ${esc(replacement.Author)} · Book ID ${esc(goodreadsId(replacement))}</p>`
            : "<p>No unique replacement with a matching ISBN, title, and author.</p>";
          return `<fieldset><legend>${name} · Book ID ${id}</legend>
            ${suggested}
            <label>Action for Book ID ${id}<select name="snapshotChoice">
              <option value="">Choose an action</option>
              <option value="remove">Remove from snapshot</option>
              ${replacement ? '<option value="remap">Remap to matching edition</option>' : ""}
            </select></label>
          </fieldset>`;
        })
        .join("")}</div>
      <label><input id="completeSnapshot" type="checkbox"> I exported my complete Goodreads library.</label>
      <p id="snapshotValidation" role="alert"></p>` +
      btn("snapshotApply", "Apply snapshot", "primary"),
  );
}
function yearComparison(s: State, now = new Date()) {
  const finishes = s.loans
    .map((l) => s.decisions[l.key])
    .filter((d) => d?.choice === "Finished");
  const dates = s.loans
    .map((l) => l.checkout)
    .filter(Boolean)
    .sort();
  const years = [
    ...new Set(
      [...dates, ...finishes.map((d) => d.date).filter(Boolean)].map((d) =>
        d.slice(0, 4),
      ),
    ),
  ]
    .sort()
    .reverse();
  if (years.length < 2)
    return '<section class="panel"><h2>Compare years</h2><p>Import a second year of history to compare it here.</p></section>';
  const first = years.includes(comparisonYears[0])
    ? comparisonYears[0]
    : years[1];
  const second =
    years.includes(comparisonYears[1]) && comparisonYears[1] !== first
      ? comparisonYears[1]
      : years.find((y) => y !== first)!;
  const pair = [first, second];
  const limit =
    !fullYears && pair.includes(String(now.getFullYear()))
      ? String(now.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(now.getDate()).padStart(2, "0")
      : "12-31";
  const select = (y: string, id: string) =>
    `<select id="${id}">${years.map((v) => `<option ${v === y ? "selected" : ""}>${v}</option>`).join("")}</select>`;
  function counts(values: string[], y: string) {
    const months = Array<number>(12).fill(0);
    for (const d of values)
      if (d.slice(0, 4) === y && d.slice(5) <= limit)
        months[Number(d.slice(5, 7)) - 1]++;
    return months;
  }
  function table(label: string, values: string[]) {
    const [a, b] = pair.map((y) => counts(values, y));
    const observed = new Set(
      [...dates, ...(label === "Personal finishes" ? values : [])]
        .filter((d) => d.slice(5) <= limit)
        .map((d) => d.slice(0, 7)),
    );
    const known = (year: string, i: number) =>
      observed.has(year + "-" + String(i + 1).padStart(2, "0"));
    const row = (
      m: string,
      x: number | null,
      z: number | null,
      delta = true,
    ) => {
      const diff = x !== null && z !== null && delta ? z - x : null;
      return `<tr><th scope="row">${m}</th><td>${x ?? "—"}</td><td>${z ?? "—"}</td><td>${diff === null ? "—" : (diff > 0 ? "+" : "") + diff}</td></tr>`;
    };
    return `<section class="panel"><h3>${label}</h3><table class="yearTable" aria-label="${label}"><thead><tr><th>Month</th><th>${first}</th><th>${second}</th><th>Change</th></tr></thead><tbody>${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"
      .split(" ")
      .slice(0, Number(limit.slice(0, 2)))
      .map((m, i) =>
        row(m, known(first, i) ? a[i] : null, known(second, i) ? b[i] : null),
      )
      .join("")}</tbody><tfoot>${row(
      "Recorded",
      a.reduce((v, n) => v + n, 0),
      b.reduce((v, n) => v + n, 0),
      Array.from(
        { length: Number(limit.slice(0, 2)) },
        (_, i) => known(first, i) && known(second, i),
      ).every(Boolean),
    )}</tfoot></table></section>`;
  }
  return `<section class="panel"><h2>Compare years</h2><div class="actions"><label>From ${select(first, "compareFrom")}</label><label>To ${select(second, "compareTo")}</label><label><input id="fullYears" type="checkbox" ${fullYears ? "checked" : ""}> Full calendar years</label>${btn("compare", "Compare")}</div><p>${limit === "12-31" ? "Full calendar years" : "Both years through " + now.toLocaleDateString(undefined, { month: "long", day: "numeric" })}. Change is the second year minus the first.</p><small>${dates.length ? "Imported checkouts span " + dates[0] + " through " + dates[dates.length - 1] + ". " : ""}Coverage may be partial. A dash marks a month without source evidence or a change with missing coverage. ${s.loans.length - dates.length} loans lack checkout dates. DNFs without a finish date appear only in the overall tally.</small></section><div class="reportGrid">${table("Family checkouts", dates)}${table("Personal finishes", finishes.map((d) => d.date).filter(Boolean))}</div>`;
}
function readingReport(s: State) {
  const decisions = s.loans
    .map((loan) => s.decisions[loan.key])
    .filter(Boolean);
  const finished = decisions.filter((d) => d.choice === "Finished");
  const dnf = decisions.filter((d) => d.choice === "Did not finish").length;
  const reading = decisions.filter(
    (d) => d.choice === "Currently reading",
  ).length;
  const years = new Map<string, number[]>();
  const ratings = [0, 0, 0, 0, 0];
  let undated = 0,
    estimated = 0;
  for (const d of finished) {
    const stars = Number(rating(d.rating));
    if (stars) ratings[stars - 1]++;
    if (!d.date) {
      undated++;
      continue;
    }
    if (d.approx) estimated++;
    const year = d.date.slice(0, 4);
    const months = years.get(year) || Array<number>(12).fill(0);
    months[Number(d.date.slice(5, 7)) - 1]++;
    years.set(year, months);
  }
  function bars(labels: string[], counts: number[]) {
    const max = Math.max(1, ...counts);
    return (
      '<ul class="reportBars">' +
      labels
        .map(
          (label, i) =>
            `<li><span>${label}</span><meter aria-hidden="true" min="0" max="${max}" value="${counts[i]}"></meter><b>${counts[i]}</b></li>`,
        )
        .join("") +
      "</ul>"
    );
  }
  const timeline = [...years.keys()]
    .sort()
    .reverse()
    .map((year, i) => {
      const months = years.get(year)!;
      return `<details ${i === 0 ? "open" : ""}><summary>${esc(year)} · ${months.reduce((a, b) => a + b, 0)} finished</summary>${bars("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), months)}</details>`;
    })
    .join("");
  return `<div class="reportShelf"><div class="reportTotals">${[
    [finished.length, "Finished"],
    [dnf, "Did not finish"],
    [reading, "Currently reading"],
  ]
    .map(([n, label]) => `<div><strong>${n}</strong>${label}</div>`)
    .join(
      "",
    )}</div><img class="shelfResident" src="nap.svg" alt=""></div><p class="shelfCaption">Each reviewed loan counts once, including rereads.</p>
    <div class="reportGrid"><section class="panel"><h2>Finishes by month</h2>${timeline || "<p>No dated finishes yet.</p>"}<small>${undated} without a read date · ${estimated} with an estimated read date</small></section>
    <section class="panel"><h2>How you rated your reads</h2>${bars(["1 star", "2 stars", "3 stars", "4 stars", "5 stars"], ratings)}<small>${finished.length - ratings.reduce((a, b) => a + b, 0)} finished without a rating</small></section></div>${yearComparison(s)}`;
}
function juniorDialog() {
  const groups = new Map<string, Loan[]>();
  for (const loan of state.loans) {
    const group = juniorGroup(loan);
    if (!group || state.decisions[loan.key]) continue;
    const classification = classify(state, loan);
    if (
      classification.confidence === "Manual" ||
      classification.bucket === "Non-book"
    )
      continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(loan);
  }
  const selected = juniorSelection(state);
  function choices(names: string[]) {
    return names
      .map((name) => {
        const loans = groups.get(name) ?? [];
        return `<div class="juniorRow"><label><input type="checkbox" name="junior" value="${name}" data-count="${loans.length}" ${selected.includes(name) ? "checked" : ""}> ${name} (${loans.length})</label>
      ${loans.length ? `<details><summary>Titles</summary><div>${loans.map((l) => "<p>" + esc(l.title) + " · " + esc(l.checkout || l.returned) + "</p>").join("")}</div></details>` : ""}</div>`;
      })
      .join("");
  }
  popup(`<h2>Junior filters</h2>
  <p>Checked groups move to Excluded. Uncheck to review individually. Decisions and custom rules take priority and are omitted from counts.</p>
  ${groups.size ? "" : "<p>Import a classified CSV with category or callNumber, or new IndyPL print files, to identify groups.</p>"}
  <div class="actions">${btn("juniorDefault", "Shelf codes only")}${btn("juniorClear", "Clear all")}</div>
  <h3>Junior shelves</h3><small>Chapter books use J FIC and J LT FIC. Early chapter books use J E. Reading levels are estimates.</small>
  ${choices(juniorGroups)}
  <details><summary>Possible matches · optional</summary><p>Imported title matches without a confirmed shelf code.</p>${choices(filterGroups.slice(juniorGroups.length))}</details>
  <div class="actions"><strong id="juniorCount" aria-live="polite"></strong>${btn("juniorApply", "Apply filters", "primary")}</div>`);
  dialog
    .querySelectorAll('input[name="junior"]')
    .forEach((box) => box.addEventListener("change", countJunior));
  countJunior();
}
function juniorBoxes() {
  return Array.from(
    dialog.querySelectorAll<HTMLInputElement>('input[name="junior"]'),
  );
}
function countJunior() {
  get("#juniorCount").textContent =
    juniorBoxes()
      .reduce((n, b) => n + (b.checked ? Number(b.dataset.count) : 0), 0)
      .toLocaleString() + " to exclude";
}

function settings() {
  return `<section class="panel"><h3>Local checks</h3><details><summary>How folder checks work</summary><p>Save Borrowing History or IndyPL PDFs together in a dedicated local folder. Choose it after saving the first PDF. When enabled, checks run about 30 seconds after a change. They pause during editing, dialogs and demo mode. Prints without audience information need review or a rule.</p></details>
 ${!demo ? btn("folder", state.folder ? "Change watched folder" : "Watch PDF folder") : ""}
 <label>Backfill from <input type="date" id="start" value="${state.start}"></label><label>Every <input type="number" min="0" max="8760" id="hours" value="${state.hours}"> hours · 0 turns checks off</label>
 <label><input type="checkbox" id="notify" ${state.notify ? "checked" : ""}> Notify me about new loans and errors</label>
 <div class="actions">${btn("prefs", "Save settings", "primary")}${!demo ? btn("toggle", startup ? "Disable launch at login" : "Launch at login") : ""}${state.source ? btn("detach", "Disconnect source") : ""}</div>
 <small>The cutoff uses checkout dates when returns are missing. Changes to the start date apply on the next import. Saved loans stay in History.</small></section>
 <section class="panel"><h3>Junior collections</h3>${btn("juniorOpen", "Junior filters")}</section>
 <details class="panel"><summary>Classification rules (${state.rules.length})</summary><p>Open a book to preview a rule. Your individual decisions take priority.</p>${state.rules.map((r, i) => "<p>" + r.field + " · " + esc(r.value) + " → " + r.bucket + " " + btn("remove:" + i, "Remove") + "</p>").join("")}</details>
 ${googleSettings()}<details class="panel" ${state.failures ? "open" : ""}><summary>Data &amp; recovery</summary>${!demo ? `<p>Back up records, saved covers and source settings to a private local file. Restore previews both libraries before replacing this one.</p><div class="actions">${btn("backupLibrary", "Back up library…")}${btn("restoreLibrary", "Restore library…")}</div>` : ""}<p>Exports may contain personal data. Save them in a private local folder.</p><div class="actions">${btn("all", "All records · JSON")}${btn("new", "Latest new loans · CSV")}${btn("allcsv", "All loans · CSV")}${btn("reset", "Reset local library", "danger")}</div><h3>Recent errors</h3>${state.errors.map((e) => "<p>" + esc(e) + "</p>").join("") || "<p>No errors logged.</p>"}</details>`;
}
const indyCatalog = "https://indypl.bibliocommons.com";
function recommendationCatalog(book: Loan, editionISBN: string) {
  const recordPath = /^\/(?:v2\/record\/S165C\d+|item\/show\/\d+)(?:\/)?$/;
  let record = "";
  if (book.url) {
    try {
      const url = new URL(book.url);
      if (
        url.origin === indyCatalog &&
        !url.username &&
        !url.password &&
        recordPath.test(url.pathname)
      )
        record = url.pathname;
    } catch {
      // A malformed imported link can still have a usable catalog ID or ISBN.
    }
  }
  if (!record && /^S165C\d+$/.test(book.catalog))
    record = "/v2/record/" + book.catalog;
  if (!record && /^\d+165$/.test(book.catalog))
    record = "/item/show/" + book.catalog;
  const format = book.format ? " · " + book.format : "";
  if (record)
    return { url: indyCatalog + record, label: "IndyPL record" + format };

  const search = new URLSearchParams({
    query: editionISBN || [book.title, book.author].filter(Boolean).join(" "),
    searchType: "smart",
  });
  const label = editionISBN
    ? "ISBN " + editionISBN + format
    : "Title and author · any format" +
      (book.format ? " (" + book.format + " suggested)" : "");
  return { url: indyCatalog + "/v2/search?" + search, label };
}
type ChatBook = {
  id: number; title: string; author: string; format: string; series: string; subjects: string;
};
type ChatTurn = { question: string; answer: string; picks: number[] };
type ChatContext = { candidates: ChatBook[]; conversation: ChatTurn[]; question: string };

let readingChat: {
  candidates: ChatBook[];
  turns: ChatTurn[];
  hasKey: boolean;
  preview?: ChatContext;
  draft: string;
  sending: boolean;
} | undefined;

function chatDialog(message = "") {
  const chat = readingChat;
  if (!chat) return;
  const turns = chat.turns.map(turn => {
    const books = turn.picks.map(id => chat.candidates[id - 1]);
    return `<section class="chatTurn"><strong>You</strong><p>${esc(turn.question)}</p>
      <strong>Reading advisor</strong><p>${esc(turn.answer)}</p>
      ${books.length ? "<ol>" + books.map(b => "<li>" + esc(b.title) +
        " · local rank " + b.id + "</li>").join("") + "</ol>" : ""}</section>`;
  }).join("");
  let controls: string;
  if (chat.sending) controls = '<p role="status">Waiting for OpenAI…</p>';
  else if (chat.preview) controls = `<h3>Review what OpenAI will receive</h3>
    <pre class="chatPayload">${esc(JSON.stringify(chat.preview, null, 2))}</pre>
    <p>Sending uses your OpenAI project’s API balance.</p>
    ${btn("chatSend", "Send to OpenAI", "primary")} ${btn("chatEdit", "Edit message")}`;
  else controls = `<p>Ask about this Mac’s top unread picks. Relay sends the book fields you preview and up to four recent exchanges to OpenAI.</p>
    ${chat.hasKey ? btn("chatClear", "Forget API key", "link") : btn("chatKey", "Enter OpenAI API key…")}
    ${chat.candidates.length ? `<label for="chatQuestion">Your question</label>
    <textarea id="chatQuestion" rows="3" maxlength="1000" placeholder="Which of these fits my interest in…?">${esc(chat.draft)}</textarea>
    ${chat.hasKey ? btn("chatPreview", "Preview message", "primary") : ""}` : "<p>Add unread picks to start a conversation.</p>"}`;
  popup(`<h2>Recommendation chat</h2>${turns}${message ? '<p role="status">' + esc(message) + "</p>" : ""}${controls}`);
  if (!chat.sending && !chat.preview && chat.hasKey) get("#chatQuestion")?.focus();
}

async function chatAction(cmd: string) {
  if (demo) return;
  if (cmd === "chatOpen") {
    const field = (v: string | undefined) => Array.from(v || "").slice(0, 400).join("");
    const picks = recommendations(state).picks;
    readingChat = {
      candidates: picks.map(({ book }, index) => ({
        id: index + 1, title: field(book.title), author: field(book.author),
        format: field(book.format), series: field(book.series), subjects: field(book.subjects),
      })),
      turns: [], hasKey: (await bridge("chatStatus")) === "on", draft: "", sending: false,
    };
    chatDialog();
    return;
  }
  const chat = readingChat;
  if (!chat || !dialog.open) return;
  if (cmd === "chatPreview" || cmd === "chatKey") chat.draft = get("#chatQuestion") ? val("chatQuestion").trim() : "";
  if (cmd === "chatKey") {
    const status = await bridge("chatKey");
    chat.hasKey = status === "on";
    chatDialog(status === "invalid" ? "Enter a valid project key." : "");
  } else if (cmd === "chatClear") {
    await bridge("chatClear");
    chat.hasKey = false;
    chat.turns = [];
    chat.draft = "";
    chatDialog("Key and conversation cleared.");
  } else if (cmd === "chatPreview" && chat.hasKey) {
    if (!chat.draft) return chatDialog("Enter a question first.");
    chat.preview = { candidates: chat.candidates, conversation: chat.turns.slice(-4), question: chat.draft };
    chatDialog();
  } else if (cmd === "chatEdit") {
    chat.preview = undefined;
    chatDialog();
  } else if (cmd === "chatSend" && chat.preview && chat.hasKey) {
    const context = chat.preview;
    chat.preview = undefined;
    chat.sending = true;
    chatDialog();
    let message = "";
    try {
      const raw = await bridge("chatSend", JSON.stringify(context));
      if (raw === "key") message = "OpenAI rejected the key or model access. Check the project key.";
      else if (raw === "quota") message = "OpenAI reported a quota or rate limit. Check your API billing or try later.";
      else if (raw === "unavailable") message = "OpenAI is unavailable. Check your connection and try again.";
      else {
        const reply = JSON.parse(raw || "");
        if (typeof reply.answer !== "string" || !reply.answer.trim() || reply.answer.length > 4800 ||
          !Array.isArray(reply.picks) || new Set(reply.picks).size !== reply.picks.length ||
          !reply.picks.every((id: number) => Number.isInteger(id) && id >= 1 && id <= context.candidates.length))
          throw Error("Invalid recommendation");
        chat.turns.push({ question: context.question, answer: reply.answer, picks: reply.picks });
        chat.draft = "";
      }
    } catch { message = "No usable recommendation received. Your offline picks are available."; }
    chat.sending = false;
    if (readingChat === chat && dialog.open) chatDialog(message);
  }
}

let candidatePreview: ReturnType<typeof previewCandidates> | undefined;
let visiblePicks: (ReturnType<typeof recommendations>["picks"][number] & {
  lookup: ReturnType<typeof recommendationCatalog>;
})[] = [];
function recommendationScreen() {
  const result = recommendations(state);
  visiblePicks = result.picks.map((pick) => ({
    ...pick,
    lookup: recommendationCatalog(pick.book, pick.editionISBN),
  }));
  const dismissed = state.dismissed || [];
  return `<div class="recToolbar"><div class="actions">${btn("candidateFile", "Import local book list", "primary")}${btn("evaluatePicks", "Check ranking", "link")}${demo ? "" : btn("chatOpen", "Recommendation chat…")}</div>
  <details><summary>Book list format</summary><p>Use a CSV with title and author. Optional columns include ISBN, series, subjects, format, catalogId and recordUrl.</p></details></div>
  ${visiblePicks.length ? `<div class="recShelf">${visiblePicks.map(({ book, reason, source, lookup }, index) => `
    <article class="recPick">
      <div class="recArt">${coverArt(book, true)}</div>
      <div class="recCopy"><small>${esc(source)}</small><h2>${esc(book.title)}</h2><p class="recAuthor">${esc(book.author)}</p>
      <p class="recReason">${esc(reason)}</p>
      <button class="link" data-action="pickCatalog:${index}" aria-label="Open in library catalog: ${esc(book.title)}" aria-describedby="catalogLookup${index}">Open in library catalog</button>
      <small class="recLookup" id="catalogLookup${index}">${esc(lookup.label)}</small>
      <div class="actions">${!demo ? btn("pickCover:" + index, covers[book.work] ? "Replace cover" : "Add cover", "link") : ""}${btn("dismissPick:" + index, "Dismiss", "link")}</div></div>
    </article>`).join("")}</div>` : `<section class="panel"><h2>No picks yet</h2><p>${!result.eligible ? "Add unread books from your Goodreads to-read shelf or import a local book list." : !result.signals ? "Mark a personal read as Finished or import your Goodreads ratings." : "Add more unread books or rate a finished book to find a match."}</p></section>`}
  ${
    dismissed.length
      ? `<section class="panel"><h2>Dismissed picks</h2>${dismissed
          .map((key, index) => {
            const [title, author] = JSON.parse(key);
            return `<p>${esc(title)} · ${esc(author)} ${btn("restorePick:" + index, "Restore")}</p>`;
          })
          .join("")}</section>`
      : ""
  }`;
}
function render() {
  const previousPracticeTitle = document.getElementById("practice-heading")?.textContent;
  const groups = state.loans.map((l) => ({ l, ...inspectLoan(state, l) }));
  const queue = groups.filter(
    (g) => !g.excluded && (!g.d || g.d.choice === "Defer"),
  );
  const excluded = groups.filter((g) => g.excluded),
    approved = groups.filter((g) => g.approved);
  const list = (
    page === 1 ? queue : page === 2 ? excluded : page === 4 ? approved : groups
  ).filter(
    (g) => !filter || norm(g.l.title + " " + g.l.author).includes(norm(filter)),
  );
  const batch = plan(state);
  const savedArt = list.filter((g) => covers[g.l.work]).length;
  const importing = btn(
    "imports",
    icon("M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6") + "Import",
    "import",
  );
  const borrowing = practice?.mode === "borrowing";
  const controls = practice
    ? (borrowing && practice.explained && !state.loans.length ? importing : "") +
      btn(borrowing ? "practiceBorrowing" : "practiceStart", "Start over", "link") +
      btn("practiceExit", "Exit walkthrough")
    : importing + (demo ? btn("demo", "Exit demo", "primary") : "");
  const summary = `<div class="sources"><section><div class="row"><h3>IndyPL</h3>${btn("indy", "Open borrowing history", "link")}</div><p>${state.folder ? "Watching IndyPL PDFs" : state.source ? "Local file connected" : demo ? "Sample returns" : "Import printed PDFs, CSV or JSON"} · ${groups.length} loans</p><small>Last check ${stamp(state.last)} · Next ${stamp(due(state))}</small></section><section><div class="row"><h3>Goodreads</h3>${btn("gr", "Open import / export", "link")}</div><p>${state.books.length} books · ${state.snapshot ? "Snapshot " + stamp(state.snapshot) : "Awaiting CSV"}</p>${state.snapshot ? ["read", "to-read", "currently-reading"].map((s) => '<span class="tag">' + state.books.filter((b) => b["Exclusive Shelf"] === s).length + " " + s + "</span> ").join("") : ""}</section></div>`;
  get("#app").innerHTML =
    `<aside><div class="brand">${'<svg aria-hidden="true" viewBox="0 0 40 40"><rect x="3" y="10" width="8" height="26" rx="2" fill="#c95436"/><rect x="13" y="4" width="9" height="32" rx="2" fill="#226050"/><path d="M23 12l8-3 8 24-8 3Z" fill="#eba530"/><path d="M5 16h4m6 13h5m-5 3h5m8-15 3-1" stroke="white" stroke-width="2"/></svg>'}Relay</div><nav>${sections.map((s, i) => practice && i !== 1 && (borrowing || i !== 4) ? "" : btn("page:" + i, icon(paths[i]) + s + (i === 1 ? "<b>" + queue.length + "</b>" : ""), page === i ? "active" : "").replace("<button ", page === i ? '<button aria-current="page" ' : "<button ")).join("")}</nav><small>● &nbsp; ${demo ? "Demo · in memory" : "Stored on this Mac"}</small>${practice ? "" : btn("sync", icon("M4 11a8 8 0 1 1 1 6M4 4v7h7"), "link").replace("</button>", "Sync now</button>")}</aside>
 <main><header><div>${demo ? '<div class="eyebrow">Sample library · unsaved</div>' : ""}<h1>${sections[page]}</h1></div><div class="actions">${controls}</div></header>
 ${practiceHint()}
 ${state.failures ? '<p class="tag warn">Check failed. Last successful import preserved. See Settings.</p>' : ""}
 ${
   page === 0
     ? `<section class="hero"><div><h2>${groups.length ? (queue.length ? queue.length + (queue.length === 1 ? " book" : " books") + " to review" : "All caught up") : "From returns to reads"}</h2><p>${groups.length ? (queue.length ? "Choose which returns belong on your shelves." : "Your review queue is empty. Time for another chapter.") : "Start with your Goodreads export, then add your library returns. Your reading history stays on this Mac."}</p>${groups.length ? (queue.length ? btn("page:1", "Review returns →", "primary") : btn("page:3", "Browse history →", "primary")) : btn("demo", "Try sample library →", "primary")}</div>${art}</section>
 ${groups.length ? `<div class="totals">${["In history", "Excluded", "Finished"].map((s, i) => btn("page:" + [3, 2, 4][i], "<strong>" + [groups, excluded, approved][i].length + "</strong> " + s)).join("")}</div>` : ""}
 ${queue.length ? "<h2>Up next</h2>" : ""}${queue
   .slice(0, 3)
   .map((g) => card(g.l, batch))
   .join("")}<h2>Sources</h2>${summary}`
     : page === 7
       ? recommendationScreen()
       : page === 6
         ? readingReport(state)
         : page === 5
           ? settings()
           : `
 ${
   page === 4
     ? `<div class="panel"><h3>Goodreads handoff</h3>${batch.conflicts.size ? "<p role=alert>Conflicting ratings omitted. Use Details to set the same rating on duplicate finishes or undo one.</p>" : ""}<p>Export approved books or save another copy of a previous export. For existing books, check the shelf and reread details manually. Import a fresh snapshot to verify changes.</p><div class="actions">${btn("preview", "Export approved (" + batch.rows.length + ")", "primary")}${!practice && state.pubs.some((p) => p.source !== "manual") ? btn("repeatPreview", "Re-export titles…") : ""}${practice ? "" : btn("gr", "Open import page") + btn("practiceStart", "Practice with sample books")}</div>
 ${practice ? "" : exportGuide + `<details><summary>Yearly shelf</summary><label>Yearly shelf URL verified by you <input type="url" id="link" placeholder="Paste your Goodreads shelf URL" value="${esc(state.link)}"></label>${btn("link", "Save verified link")}${state.link ? btn("shelf", "Open Goodreads shelf") + btn("copy", "Copy link") : ""}</details>`}</div>`
     : ""
 }
 <div class="toolbar"><div class="search"><input type="search" id="filter" aria-label="Search title or author" placeholder="Search title or author" value="${esc(filter)}"><button aria-label="Search" data-action="search">${icon("M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0")}</button></div>
 ${page === 1 && !demo ? btn("covers", icon("M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M14 9h2") + "Find covers") : ""}
 ${!practice && (page === 1 || page === 2) ? btn("juniorOpen", "Junior filters") : ""} ${page === 1 && !borrowing ? btn("batch", "Batch review", "primary") : ""}</div>
 <div class="listMeta">${list.length} ${page === 4 ? "finished" : list.length === 1 ? "loan" : "loans"}${page === 1 && !demo ? " · " + savedArt + (savedArt === 1 ? " cover" : " covers") + " saved locally" : ""}</div>
 ${list.map((g) => card(g.l, batch)).join("") || `<div class="empty">${art}<h2>${filter ? "No matching books" : page === 1 && borrowing && !groups.length ? "Ready for sample PDFs" : page === 1 ? "All caught up" : "Nothing on this shelf yet"}</h2><p>${filter ? "Try a different title or author." : "Your books will appear here as you import and review them."}</p></div>`}`
 }</main>`;
  if (practice) {
    const pending = state.loans.findIndex((loan) => !inspectLoan(state, loan).approved);
    let target = "";
    if (borrowing) {
      const index = state.loans.findIndex((loan) => loan.title === borrowingSampleBook);
      if (practice.explained && !state.loans.length) target = "imports";
      if (index >= 0 && !inspectLoan(state, state.loans[index]).approved) target = "review:" + index;
    } else if (pending >= 0) {
      target = page === 1 ? "review:" + pending : "page:1";
    } else if (!state.pubs.some((publication) => publication.source === "csv")) {
      target = page === 4 ? "preview" : "page:4";
    } else if (practice.explained && !state.pubs.some((publication) => publication.source === "manual")) {
      const matched = state.loans.findIndex((loan) => loan.title === practiceExisting);
      target = page === 4 ? "review:" + matched : "page:4";
    }
    const guide = get(".practiceGuide");
    const instructionsChanged = previousPracticeTitle !== get("#practice-heading").textContent;
    guide.classList.toggle("practiceArrival", instructionsChanged);
    // Point to a question's whole answer group so the cue does not reveal the answer.
    const cue = target ? get(`[data-action="${target}"]`) :
      guide.querySelector(".practiceActions .primary") || guide.querySelector(".practiceActions");
    pointPracticeCat(cue);
  } else {
    pointPracticeCat(null);
  }
  if (!demo) void bridge("count", queue.length ? String(queue.length) : "");
}
const choices = [
  "Finished",
  "Currently reading",
  "Did not finish",
  "Kid’s book",
  "Not mine",
  "Defer",
];
function readDateField(l: Loan, id = "date") {
  const decision = state.decisions[l.key];
  // A previously saved blank is intentional. Only suggest dates for new finishes.
  const finished = decision?.choice === "Finished";
  const date = finished ? decision.date : l.checkout || "";
  const estimate = finished
    ? decision.approx
      ? "Saved estimate"
      : ""
    : date
      ? "Checkout estimate"
      : "";
  return `<div class="readDate">
   <label for="${id}">Date read</label>
   <input id="${id}" type="date" aria-label="Date read for ${esc(l.title)}" aria-describedby="${id}-note" value="${esc(date)}" data-estimate="${estimate}">
   <button class="clear" aria-label="Clear date for ${esc(l.title)}" data-use-date="">Clear date</button>
   <small id="${id}-note" aria-live="polite">${estimate}</small>
   ${l.checkout ? `<button class="link" aria-label="Use checkout date for ${esc(l.title)}" data-use-date="Checkout" data-value="${l.checkout}">Use checkout</button>` : ""}
   ${l.returned ? `<button class="link" aria-label="Use return date for ${esc(l.title)}" data-use-date="Return" data-value="${l.returned}">Use return</button>` : ""}
  </div>`;
}
function setReadDate(input: HTMLInputElement, value: string, estimate = "") {
  input.value = value;
  input.dataset.estimate = estimate;
  input.dataset.cleared = value ? "" : "true";
  get("#" + input.id + "-note").textContent = value ? estimate : "Date left blank";
}
function reviewDateValid(field: HTMLInputElement) {
  // WebKit can retain a partially edited native date after an explicit clear.
  return (!field.value && field.dataset.cleared === "true") || field.reportValidity();
}
function updateReadDate(event: Event) {
  const target = event.target as HTMLElement;
  if (busy) return;
  if (event.type === "input") {
    if (target.matches(".readDate input")) {
      target.dataset.estimate = "";
      delete target.dataset.cleared;
      get("#" + target.id + "-note").textContent = "";
    }
    return;
  }
  const button = target.closest<HTMLButtonElement>("button[data-use-date]");
  if (!button) return;
  const source = button.dataset.useDate;
  if (source === "shared") {
    const shared = get<HTMLInputElement>("#sharedDate");
    if (!shared.reportValidity()) return;
    for (const row of dialog.querySelectorAll<HTMLElement>(".batchBook")) {
      if (row.querySelector("input:checked"))
        setReadDate(row.querySelector(".readDate input")!, shared.value);
    }
    return;
  }
  const field = button.closest(".readDate")!.querySelector("input")!;
  setReadDate(
    field,
    button.dataset.value || "",
    source ? source + " estimate" : "",
  );
  if (practice?.mode === "borrowing" && button.matches(".clear") &&
      dialog.querySelector("h2")?.textContent === borrowingSampleBook)
    pointPracticeCat(dialog.querySelector('[data-action$=":0"].primary'));
}
function readDateValues(field: HTMLInputElement, finished: boolean) {
  const date = finished ? day(field.value) : "";
  return { date, approx: Boolean(date && field.dataset.estimate) };
}
function review(l: Loan, i: number) {
  const { m, c, d, p, approved } = inspectLoan(state, l);
  popup(`<div class="bookHead">${coverArt(l, true)}<div><div class="format">${esc(l.format || "Unknown format")} · ${loanDate(l)}</div><h2>${esc(l.title)}</h2><p>${esc(l.author)}</p>
  <small class="${m.ambiguous ? "warn" : ""}">Goodreads · ${m.label}${snapshotStars(m.book)}</small>
  ${c.bucket === "Uncertain" ? `<p class="warn">${c.bucket} · ${esc(c.reason)}</p>` : ""}</div></div>
  ${demo ? "" : '<details class="artTools"><summary>Cover options' + (editions.has(l.work) ? " · Choices available" : "") + '</summary><div class="actions">' + btn("localCover:" + i, covers[l.work] ? "Replace cover" : "Add local cover", "link") + (covers[l.work] ? btn("removeCover:" + i, "Remove cover", "link") : googleButtons(l, i)) + "</div></details>"}
  ${m.book ? `<p>${esc(m.book.Title)} · ${esc(m.book["Exclusive Shelf"])} · ${esc(m.book.Bookshelves || "")}<br>Read count ${esc(m.book["Read Count"] || "—")} · Date ${esc(m.book["Date Read"] || "—")}</p>${approved ? "<p>Check the read date and yearly shelf manually. Preserve reviews and previous reads.</p>" : ""}${btn("book:" + i, "Open existing book")}` : ""}
 ${p ? `<p>Local rating: ${rating(p.rating) || "Unrated"}</p>${p.ratingMismatch ? "<p role=alert>Requested rating missing or different in snapshot.</p>" : ""}<p>${p.stage} · ${p.date || "No date"} · ${p.shelf || "No year"}</p>${p.stage !== "Verified" ? btn("submit:" + i, "Mark submitted") + btn("failed:" + i, "Mark failed") + (["Failed", "Exported"].includes(p.stage) ? btn("revoke:" + i, "Reopen decision") : "") : ""}` : ratingPicker(l) + "<small>Saved with your decision. Existing books require manual updates.</small>" + readDateField(l) + '<div class="actions decisions">' + choices.map((ch, n) => btn("choose:" + i + ":" + n, ch, n === 0 ? "primary" : "")).join("") + "</div>" + (d ? btn("undo:" + i, "Undo decision") : "") + (m.book && approved ? btn("manual:" + i, "Record manual submission") : "")}
 <details class="rules"><summary>Book details &amp; classification rule</summary><p>${esc(l.audience || "Unknown audience")} · ISBN ${l.isbn || "—"}<br>${c.bucket} · ${esc(c.reason)} · ${c.confidence} confidence</p><div class="actions"><select aria-label="Rule field" id="field">${[
   "title",
   "author",
   "series",
 ]
   .filter((k) => l[k as keyof Loan])
   .map((k) => "<option>" + k + "</option>")
   .join(
     "",
   )}</select><select aria-label="Bucket" id="bucket">${buckets.map((k) => "<option>" + k + "</option>").join("")}</select>${btn("rule:" + i, "Preview")}</div></details>`);
  if (practice?.mode === "borrowing" && l.title === borrowingSampleBook && !approved) {
    pointPracticeCat(dialog.querySelector(".readDate .clear"));
  } else if (practice?.mode === "goodreads") {
    const action = m.book && approved ? "manual:" + i : "choose:" + i + ":0";
    pointPracticeCat(dialog.querySelector(`[data-action="${action}"]`));
  }
}
let rule: Rule;
let selection: Loan[] = [];
async function persist(op = "save") {
  if (!demo) await bridge(op, JSON.stringify(state));
}
async function act(action: string) {
  if (action === "stopCovers") {
    if (!leaveCoverSearch()) dialog.close();
    await bridge("googleCancel");
    return;
  }
  if (action === "close" && readingChat?.sending) {
    readingChat = undefined;
    dialog.close();
    await bridge("chatCancel");
    return;
  }
  if (busy) return;
  const [cmd, id, n] = action.split(":"),
    i = Number(id),
    l = state.loans[i];
  const before = structuredClone(state),
    wasDemo = demo,
    practiceMode = practice?.mode;
  busy = true;
  document.body.ariaBusy = "true";
  try {
    let op = "save",
      message = "";
    if (
      [
        "googlePaste",
        "googlePick",
        "googlePreview",
        "googleRemove",
        "localCover",
        "removeCover",
      ].includes(cmd) &&
      dialog.open &&
      get("#stars" + i)
    ) {
      reviewDraft = {
        index: i,
        stars: val("stars" + i),
        date: val("date"),
        estimate: get("#date").dataset.estimate || "",
      };
    }
    if (cmd.startsWith("chat")) {
      await chatAction(cmd);
      return;
    }
    if (cmd.startsWith("google")) {
      await googleAction(cmd, id, n);
      return;
    }
    if (["goodreads", "library", "add"].includes(cmd)) dialog.close();
    switch (cmd) {
      case "evaluatePicks":
        popup(
          "<h2>Ranking check</h2><p>" +
            esc(evaluateRecommendations(state)) +
            "</p>",
        );
        return;
      case "candidateFile": {
        candidatePreview = undefined;
        const csv = await bridge("candidateFile");
        if (!csv) return;
        candidatePreview = previewCandidates(state, csv);
        const { added, duplicates, uncertain, shelfMatches } = candidatePreview;
        popup(`<h2>Preview local book list</h2><p>${added.length} to add · ${duplicates} duplicates · ${uncertain} uncertain · ${shelfMatches} matched to Goodreads</p>
        ${added
          .slice(0, 5)
          .map((book) => `<p>${esc(book.title)} · ${esc(book.author)}</p>`)
          .join("")}
        ${added.length ? btn("candidateApply", "Add books", "primary") : ""}`);
        return;
      }
      case "candidateApply":
        if (!dialog.open || !candidatePreview) return;
        state.candidates = [
          ...(state.candidates || []),
          ...candidatePreview.added,
        ];
        candidatePreview = undefined;
        message = "Book list imported";
        break;
      case "pickCatalog": {
        const lookup = visiblePicks[i]?.lookup;
        if (!lookup) return;
        if (demo) {
          notice("External links disabled in demo");
          return;
        }
        try {
          await bridge("open", lookup.url);
        } catch {
          notice("Could not open the library catalog. Try again.");
        }
        return;
      }
      case "pickCover": {
        const book = visiblePicks[i]?.book;
        if (demo || !book) return;
        const image = await bridge("localCover", JSON.stringify(queryFor(book)));
        if (!image) return;
        covers[book.work] = image;
        render();
        get('[data-action="pickCover:' + i + '"]').focus();
        return;
      }
      case "dismissPick":
        if (!visiblePicks[i]) return;
        state.dismissed = [
          ...new Set([...(state.dismissed || []), visiblePicks[i].book.work]),
        ];
        message = "Pick dismissed";
        break;
      case "restorePick":
        state.dismissed = state.dismissed.filter((_, index) => index !== i);
        message = "Pick restored";
        break;
      case "juniorOpen":
        juniorDialog();
        return;
      case "juniorDefault":
      case "juniorClear":
        for (const box of juniorBoxes())
          box.checked =
            cmd === "juniorDefault" && juniorGroups.includes(box.value);
        countJunior();
        return;
      case "juniorApply":
        state.juniorFilters = juniorBoxes()
          .filter((box) => box.checked)
          .map((box) => box.value);
        message = "Junior filters saved";
        break;
      case "imports":
        if (practice?.mode === "borrowing") {
          popup("<h2>Bring in books</h2><p>Use the three bundled practice PDFs.</p>" +
            btn("library", "Import returns", "primary"));
          pointPracticeCat(dialog.querySelector('[data-action="library"]'));
          return;
        }
        popup(
          "<h2>Bring in books</h2>" +
            (demo
              ? "<p>Exit the sample library to import your own files.</p>"
              : `<p>Choose a local file or enter a return by hand.</p><div class="importList">${btn("goodreads", "Import Goodreads<small>Library export · CSV</small>")}${btn("historyPreview", "Import all years<small>Preview historical files</small>")}${btn("library", "Import returns<small>IndyPL print · PDF, CSV or JSON</small>")}${btn("add", "Add return<small>Enter one book manually</small>")}</div>`) +
            btn("practiceBorrowing", "Practice with sample PDFs") + importGuide,
        );
        return;
      case "covers":
        if (!demo && page === 1) previewCovers();
        return;
      case "fetchCovers":
        await fetchCovers();
        return;
      case "localCover":
      case "removeCover": {
        if (demo || !l) return;
        const image = await bridge(cmd, JSON.stringify(queryFor(l)));
        if (image === null) {
          reviewDraft = undefined;
          return;
        }
        editions.delete(l.work);
        googleArt.delete(l.work);
        if (image) covers[l.work] = image;
        else delete covers[l.work];
        render();
        if (reviewDraft) resumeReview(l, i);
        else dialog.close();
        return;
      }
      case "close":
        snapshotPreview = undefined;
        if (!leaveCoverSearch()) dialog.close();
        return;
      case "compare":
        if (val("compareFrom") === val("compareTo")) {
          notice("Choose two different years.");
          return;
        }
        comparisonYears = [val("compareFrom"), val("compareTo")];
        fullYears = checked("fullYears");
        render();
        get("#compareFrom").focus();
        return;
      case "historyPreview": {
        if (demo) return;
        historyPreview = undefined;
        const data = await bridge("historyFiles");
        if (!data) return;
        historyPreview = previewHistory(state, data);
        const { total, added, dates, years, repeated } = historyPreview;
        popup(
          `<h2>Import all years</h2><p>${total} distinct loans · ${added} new · ${total - added} already in History · ${repeated} repeated source rows</p><p>${[
            ...years,
          ]
            .sort()
            .map(([year, count]) => esc(year) + " · " + count)
            .join(
              " / ",
            )}</p><p>${dates.length ? dates[0] + " through " + dates[dates.length - 1] : "Dates unavailable"}</p>` +
            btn("historyApply", "Import all years", "primary"),
        );
        return;
      }
      case "historyApply":
        if (!dialog.open || !historyPreview) return;
        state = historyPreview.result;
        message = historyPreview.added + " new loans from historical files";
        historyPreview = undefined;
        break;
      case "snapshotApply": {
        const preview = snapshotPreview;
        if (
          !dialog.open ||
          !preview ||
          !dialog.querySelector("#completeSnapshot")
        )
          return;
        const selections = Array.from(
          dialog.querySelectorAll<HTMLSelectElement>(
            'select[name="snapshotChoice"]',
          ),
        );
        const unresolved = selections.find((select) => !select.value);
        const complete = get<HTMLInputElement>("#completeSnapshot");
        if (unresolved || !complete.checked) {
          (unresolved || complete).focus();
          get("#snapshotValidation").textContent =
            "Choose an action for every missing book and confirm you exported your complete library.";
          return;
        }
        applySnapshot(
          state,
          preview,
          selections.map((select) => select.value),
        );
        snapshotPreview = undefined;
        message = state.books.length + " books in snapshot";
        break;
      }
      case "page":
        notice("");
        page = i;
        filter = "";
        window.scrollTo(0, 0);
        break;
      case "search":
        filter = val("filter");
        break;
      case "practiceBorrowing": {
        const previous = practice?.previous ?? { state, demo, page, filter };
        practice = { previous, mode: "borrowing", explained: false };
        state = fresh();
        demo = true;
        page = 1;
        filter = "";
        break;
      }
      case "practiceGap":
        if (practice?.mode !== "borrowing") return;
        if (id !== "middle") {
          notice("Check the range between items 1–2 and 5–6.");
          return;
        }
        practice.explained = true;
        break;
      case "practiceStart": {
        const sample = await sampleLibrary();
        sample.loans = sample.loans.filter((loan) =>
          [practiceNew, practiceExisting].includes(loan.title),
        );
        if (sample.loans.length !== 2) {
          notice("The two Goodreads practice books could not be loaded.");
          return;
        }
        const previous = practice?.previous ?? { state, demo, page, filter };
        practice = { previous, mode: "goodreads", explained: false };
        state = sample;
        demo = true;
        page = 1;
        filter = "";
        break;
      }
      case "practiceExit":
        if (!practice) return;
        ({ state, demo, page, filter } = practice.previous);
        practice = undefined;
        break;
      case "practiceAnswer":
        if (!practice) return;
        if (id !== "matched") {
          notice("Look for the Goodreads match on the book card. A missing ISBN alone does not exclude a book.");
          return;
        }
        practice.explained = true;
        break;
      case "practiceSnapshot":
        if (!practice || !state.pubs.some((p) => p.source === "manual")) return;
        importPracticeSnapshot(id === "match");
        page = 4;
        filter = "";
        break;
      case "demo":
        if (!demo) {
          state = await sampleLibrary();
          demo = true;
        } else {
          state = restoreState(await bridge("load"));
          demo = false;
        }
        page = 0;
        filter = "";
        break;
      case "add":
        popup(
          '<h2>Add a returned book</h2><p>Enter details from your IndyPL history. Use the same format for repeat entries.</p><label>Title <input id="title"></label><label>Author <input id="author"></label><label>Returned <input type="date" id="returned"></label><label>Format <select id="format"><option>Book</option><option>Audiobook</option><option>eBook</option><option>Graphic novel</option><option>DVD</option></select></label><label>Audience <select id="audience"><option>Unknown</option><option>Adult</option><option>Young adult</option><option>Juvenile</option><option>Middle grade</option></select></label><label>ISBN (optional) <input id="isbn"></label>' +
            btn("addsave", "Save return", "primary"),
        );
        return;
      case "addsave": {
        const row = Object.fromEntries(
          ["title", "author", "returned", "format", "audience", "isbn"].map(
            (k) => [k, val(k).trim()],
          ),
        );
        if (
          !row.title ||
          !row.author ||
          !row.returned ||
          row.returned < state.start ||
          (row.isbn && !isbn(row.isbn))
        ) {
          popup(
            "<h2>Check your return</h2><p>Enter title, author and a return on or after " +
              state.start +
              ". Check the optional ISBN.</p>" +
              btn("add", "Try again"),
          );
          return;
        }
        const copy = structuredClone(state);
        ingest(copy, JSON.stringify([row]));
        state.loans = copy.loans;
        state.recent = copy.recent;
        message = copy.recent.length
          ? "Return saved"
          : "Existing return updated";
        break;
      }
      case "folder":
      case "library":
      case "sync":
      case "auto":
      case "goodreads": {
        if (cmd === "library" && practice?.mode === "borrowing") {
          notice("Reading sample PDFs…");
          const data = await bridge("practiceHistoryFiles");
          if (!data || data === "INCOMPLETE_SAMPLE_PDFS") {
            render();
            get("#practice-heading").focus();
            notice(data ? "Select all three PDFs in the sample folder to continue." : "");
            return;
          }
          ingest(state, data);
          page = 1;
          message = state.recent.length + " sample loans imported.";
          break;
        }
        if (demo) {
          if (cmd === "sync") {
            ingest(state, (await bridge("demo"))!);
            message = state.recent.length + " new loans";
            break;
          }
          return;
        }
        const type =
          cmd === "folder"
            ? "folder"
            : cmd === "goodreads"
              ? "goodreads"
              : cmd === "library" || !state.source
                ? "library"
                : "sync";
        notice("Reading local file…");
        const data = await bridge(type);
        if (data === null) {
          notice("");
          return;
        }
        if (type === "goodreads") {
          const preview = previewSnapshot(state, data);
          if (preview.missing.length) {
            snapshotPreview = preview;
            reviewSnapshot(preview);
            return;
          }
          applySnapshot(state, preview);
          message = state.books.length + " books in snapshot";
        } else {
          ingest(state, data);
          state.source = true;
          if (type === "library") {
            op = "attach";
            state.folder = false;
          }
          if (type === "folder") {
            op = "watch";
            state.folder = true;
          }
          if (type === "sync" && state.folder) op = "checked";
          message = state.recent.length + " new loans";
        }
        break;
      }
      case "review":
        reviewDraft = undefined;
        review(l, i);
        return;
      case "batch": {
        selection = state.loans.filter(
          (l) =>
            inspectLoan(state, l).eligible &&
            (!filter || norm(l.title + " " + l.author).includes(norm(filter))),
        );
        if (!selection.length) {
          notice("No undecided eligible returns.");
          return;
        }
        popup(
          '<h2>Confirm finished books</h2><p>Only checked books will be finished. Edit or clear each suggested date as needed.</p><details><summary>Use one date for checked books</summary><label>Date read <input type="date" id="sharedDate" required></label><button data-use-date="shared">Apply to checked books</button></details><strong class="selectedCount" aria-live="polite">0 selected</strong>' +
            selection
              .map(
                (l, j) =>
                  `<div class="batchBook"><label><input type="checkbox" id="pick${j}"><span>${esc(l.title)}<small>${esc(l.author)} · ${loanDate(l)} · ${esc(match(state, l).book?.["Exclusive Shelf"] || "No match")}${snapshotStars(match(state, l).book)}</small></span></label>${ratingPicker(l)}${readDateField(l, "date" + state.loans.indexOf(l))}</div>`,
              )
              .join("") +
            '<button class="primary" data-action="approve" disabled>Finish selected</button>',
        );
        return;
      }
      case "choose":
      case "approve": {
        const selected =
          cmd === "choose"
            ? [l]
            : selection.filter((_, j) => checked("pick" + j));
        if (!selected.length) return;
        const choice = cmd === "choose" ? choices[+n] : "Finished";
        const edits = selected.map((row) => {
          const index = state.loans.indexOf(row);
          const field = get<HTMLInputElement>(
            cmd === "choose" ? "#date" : "#date" + index,
          );
          return { row, index, field };
        });
        if (
          choice === "Finished" &&
          edits.some(({ field }) => !reviewDateValid(field))
        )
          return;
        if (practice?.mode === "borrowing" && l?.title === borrowingSampleBook &&
            (choice !== "Finished" || val("date"))) {
          notice("Choose Clear date, then Finished, to keep the unknown read date blank.");
          return;
        }
        for (const { row, index, field } of edits) {
          state.decisions[row.key] = {
            choice,
            rating: rating(val("stars" + index)),
            ...readDateValues(field, choice === "Finished"),
          };
        }
        message = practice ? "Sample decision recorded." : "Saved locally · Undo from History";
        break;
      }
      case "undo":
        delete state.decisions[l.key];
        break;
      case "rule": {
        const field = val("field") as Rule["field"];
        rule = { field, value: l[field], bucket: val("bucket") };
        popup(
          "<h2>" +
            rule.bucket +
            " by " +
            field +
            "</h2><p>Individual decisions stay unchanged. Applies to future matches and these loans.</p>" +
            state.loans
              .filter((x) => norm(x[field]) === norm(rule.value))
              .map((x) => "<p>" + esc(x.title) + "</p>")
              .join("") +
            btn("apply", "Apply rule", "primary"),
        );
        return;
      }
      case "apply":
        state.rules.unshift(rule);
        break;
      case "remove":
        state.rules.splice(i, 1);
        break;
      case "repeatPreview": {
        const loans = new Map(state.loans.map((loan) => [loan.key, loan]));
        const options = state.pubs
          .map((p, index) => {
            const loan = loans.get(p.key);
            if (!loan || p.source === "manual") return "";
            const warning = exportEditionWarning(loan.title, loan.author, p.isbn);
            return `<label><input type="checkbox" name="repeatTitle" ${warning ? 'data-review="required"' : ""} value="${index}"> ${esc(loan.title)} · ${esc(loan.author)} · ${esc(p.stage)} ${esc(warning)}</label>`;
          })
          .join("");
        popup(
          "<h2>Re-export titles</h2><p>Select titles for a new Goodreads CSV. Each row uses the rating and read date from its original handoff.</p>" +
            btn("repeatAll", "Select titles without edition warnings") +
            options +
            btn("repeatSave", "Save selected titles", "primary"),
        );
        return;
      }
      case "repeatAll":
        dialog
          .querySelectorAll<HTMLInputElement>('[name="repeatTitle"]:not([data-review])')
          .forEach((box) => {
            box.checked = true;
          });
        return;
      case "repeatSave": {
        const rows: Row[] = [];
        for (const box of dialog.querySelectorAll<HTMLInputElement>(
          '[name="repeatTitle"]:checked',
        )) {
          const p = state.pubs[Number(box.value)];
          const loan = state.loans.find((item) => item.key === p.key);
          if (loan && p.source !== "manual") rows.push(exportRow(loan, p));
        }
        if (!rows.length) {
          notice("Select at least one title.");
          return;
        }
        if (await bridge("csv", csv(rows))) {
          dialog.close();
          notice(
            "Saved a new CSV with " +
              rows.length +
              (rows.length === 1 ? " title." : " titles."),
          );
        }
        return;
      }
      case "preview": {
        const { rows, pubs } = plan(state);
        if (!rows.length) {
          notice(
            "No new approved books. Check the snapshot and matching status.",
          );
          return;
        }
        popup(
          "<h2>Export manifest</h2><p>Check the edition for each selected book. Rows with an edition warning start unchecked. You can add these books manually on Goodreads.</p>" +
            rows.map((r, index) => {
              const p = pubs[index];
              const warning = exportEditionWarning(r.Title, r.Author, r.ISBN);
              const detail = [
                r.Title, r.Author, r.ISBN || "No ISBN",
                (r["Date Read"] || "No date") + (state.decisions[p.key].approx ? " (estimate)" : ""),
                r.Bookshelves, "My Rating: " + (r["My Rating"] || "Unrated"),
              ].join(" · ");
              return `<label><input type="checkbox" name="exportTitle" value="${esc(p.key)}" ${warning ? "" : "checked"}> ${esc(detail)} ${esc(warning)}</label>`;
            }).join("") +
            (practice
              ? "<p>Use the sample submission to continue to the snapshot check.</p>" +
                btn("export", "Simulate CSV submission", "primary")
              : btn("export", "Save CSV", "primary")),
        );
        if (practice) pointPracticeCat(get('dialog [data-action="export"]'));
        return;
      }
      case "export": {
        const selected = new Set(Array.from(
          dialog.querySelectorAll<HTMLInputElement>('[name="exportTitle"]:checked'), box => box.value,
        ));
        const batch = plan(state);
        const pubs = batch.pubs.filter(p => selected.has(p.key));
        const rows = batch.rows.filter((_, i) => selected.has(batch.pubs[i].key));
        if (!rows.length) {
          notice("Select at least one book after checking its edition.");
          return;
        }
        if (practice) {
          if (state.loans.some((loan) => !inspectLoan(state, loan).approved)) {
            notice("Finish both practice books before simulating the submission.");
            return;
          }
          for (const p of pubs) p.stage = "Submitted";
        } else if (!(await bridge("csv", csv(rows)))) return;
        state.pubs.push(...pubs);
        message = practice ? "Sample submission recorded." : "CSV saved · Not submitted";
        break;
      }
      case "revoke":
        popup(
          "<h2>Reopen this decision?</h2><p>Only continue after confirming this book was never imported and any old CSV containing it will not be used. Check Goodreads first.</p>" +
            btn("reopen:" + i, "Confirmed · reopen", "danger"),
        );
        return;
      case "reopen":
        state.pubs = state.pubs.filter((p) => p.key !== l.key);
        delete state.decisions[l.key];
        break;
      case "manual": {
        const field = get<HTMLInputElement>("#date");
        if (!reviewDateValid(field)) return;
        const decision = state.decisions[l.key];
        if (decision?.choice !== "Finished") return;
        Object.assign(decision, readDateValues(field, true));
        decision.rating = rating(val("stars" + i));
        state.pubs.push({
          source: "manual",
          key: l.key,
          work: l.work,
          stage: "Submitted",
          rating: rating(state.decisions[l.key].rating),
          batch: new Date().toISOString(),
          shelf: inspectLoan(state, l).shelf,
          date: decision.date,
          isbn: l.isbn,
        });
        break;
      }
      case "submit":
      case "failed":
        state.pubs.find((p) => p.key === l.key)!.stage =
          cmd === "submit" ? "Submitted" : "Failed";
        break;
      case "prefs": {
        const hours = Number(val("hours")),
          start = day(val("start"));
        if (
          !start ||
          !val("hours") ||
          !Number.isInteger(hours) ||
          hours < 0 ||
          hours > 8760
        ) {
          notice("Choose a date and whole hours from 0 to 8760");
          return;
        }
        state.start = start;
        state.hours = hours;
        state.notify =
          checked("notify") && (demo || (await bridge("permission")) === "on");
        message =
          checked("notify") && !state.notify
            ? "Notifications denied in macOS"
            : "Settings saved";
        break;
      }
      case "toggle":
        await bridge("toggle");
        startup = (await bridge("startup")) === "on";
        break;
      case "detach":
        op = "detach";
        state.source = false;
        state.folder = false;
        state.failures = 0;
        break;
      case "backupLibrary":
      case "restoreLibrary":
        if (!demo) {
          try {
            if (await bridge(cmd)) {
              if (cmd === "restoreLibrary") window.location.reload();
              else notice("Library backup saved");
            }
          } catch {
            notice(cmd === "restoreLibrary"
              ? "Restore failed. Check the backup format, version, and available storage."
              : "Backup failed. Check the destination and available storage.");
          }
        }
        return;
      case "reset":
        popup(
          "<h2>Delete local records?</h2><p>This removes loans, snapshots, decisions, settings and file connection. Original files, login item and Goodreads stay unchanged.</p>" +
            btn("delete", "Delete local data", "danger"),
        );
        return;
      case "delete":
        state = fresh();
        page = 0;
        op = "reset";
        break;
      case "new":
      case "allcsv":
      case "all": {
        const rows = state.loans
          .filter((l) => cmd !== "new" || state.recent.includes(l.key))
          .map((l) => ({
            ...l,
            choice: state.decisions[l.key]?.choice || "",
            date: state.decisions[l.key]?.date || "",
            approx: state.decisions[l.key]?.approx ? "yes" : "no",
          }));
        if (cmd !== "all" && !rows.length) {
          notice("No loans to export");
          return;
        }
        await bridge(
          cmd === "all" ? "json" : "csv",
          cmd === "all" ? JSON.stringify(state, null, 2) : csv(rows),
        );
        return;
      }
      case "link": {
        const url = val("link").trim();
        if (url) {
          let link: URL;
          try {
            link = new URL(url);
          } catch {
            notice("Paste the yearly shelf URL from Goodreads.");
            return;
          }
          const filters = [...link.searchParams].filter(
            ([key]) => key === "tag" || key === "shelf",
          );
          if (
            link.origin !== "https://www.goodreads.com" ||
            link.username ||
            link.password ||
            !/^\/review\/list\/\d+[\w-]*\/?$/.test(link.pathname) ||
            filters.length !== 1 ||
            !/^read-in-\d{4}$/.test(filters[0][1])
          ) {
            notice(
              "Use a Goodreads list URL with one yearly shelf, such as tag=read-in-2026 or shelf=read-in-2026.",
            );
            return;
          }
          state.link =
            link.origin + link.pathname + "?" + new URLSearchParams(filters);
        } else state.link = "";
        break;
      }
      case "copy":
        await bridge("copy", state.link);
        notice("Shelf URL copied");
        return;
      case "gr":
      case "indy":
      case "shelf":
      case "book":
        if (demo) {
          dialog.close();
          notice("External links disabled in demo");
          return;
        }
        await bridge(
          "open",
          cmd === "gr"
            ? "https://www.goodreads.com/review/import"
            : cmd === "indy"
              ? indyCatalog + "/v2/recentlyreturned"
              : cmd === "book"
                ? "https://www.goodreads.com/book/show/" +
                  match(state, l).book!["Book Id"]
                : state.link,
        );
        return;
      default:
        return;
    }
    if (!cmd.startsWith("practice") && !["page", "search", "demo", "toggle"].includes(cmd))
      await persist(op);
    if (op === "reset" && !demo) {
      covers = {};
      googleEnabled = false;
      googleArt.clear();
      editions.clear();
    }
    const rowIndex = ["choose", "undo"].includes(cmd)
      ? Array.from(document.querySelectorAll(".openBook")).findIndex(
          (b) => b.getAttribute("data-action") === "review:" + id,
        )
      : -1;
    dialog.close();
    render();
    if (cmd === "dismissPick" || cmd === "restorePick") {
      const following = document.querySelector<HTMLButtonElement>(
        cmd === "dismissPick"
          ? '[data-action^="dismissPick:"]'
          : '[data-action^="restorePick:"]',
      );
      (following || get('[data-action="candidateFile"]')).focus();
    }
    if (cmd === "search") get("#filter").focus();
    if (cmd === "page") get("nav .active").focus({ preventScroll: true });
    if (rowIndex >= 0) {
      const actions = document.querySelectorAll<HTMLButtonElement>(".openBook");
      (
        actions[Math.min(rowIndex, actions.length - 1)] ||
        get("#filter") ||
        get("nav .active")
      ).focus();
    }
    if (cmd === "practiceExit")
      get(practiceMode === "borrowing" ? '[data-action="imports"]' : '[data-action="practiceStart"]').focus();
    if (practice && ["practiceBorrowing", "practiceGap", "library", "practiceStart", "practiceAnswer",
      "practiceSnapshot", "choose", "approve", "export", "manual"].includes(cmd))
      get("#practice-heading").focus();
    if (message) notice(message);
    if (cmd === "auto" && state.notify && state.recent.length)
      void bridge("notify", message);
  } catch {
    state = before;
    demo = wasDemo;
    dialog.close();
    if (cmd === "library" && practiceMode === "borrowing") {
      render();
      get("#practice-heading").focus();
      notice("The sample PDFs could not be read. Open Import returns and try again.");
      return;
    }
    if (cmd === "practiceStart") {
      notice("The Goodreads practice books could not be loaded. Try starting the walkthrough again.");
      return;
    }
    const sync = ["sync", "auto"].includes(cmd) && state.source;
    if (sync) {
      state.attempt = Date.now();
      state.failures++;
    }
    const error =
      cmd === "candidateFile"
        ? "Check the CSV file. Each row needs a title and an author."
        : cmd === "historyPreview"
          ? "Choose up to 50 history PDFs or one CSV or JSON file. Check the layout and try again."
          : cmd === "folder"
            ? "Choose a folder with valid Borrowing History or IndyPL PDFs. Check file access and PDF layout."
            : cmd === "goodreads"
              ? "Import failed. Check that you have a complete Goodreads CSV with unique Book IDs. The previous snapshot is still available."
              : cmd === "snapshotApply"
                ? "The snapshot could not be saved. Check local storage and import the file again."
                : ["library", "auto", "sync"].includes(cmd)
                  ? "Check the file format, dates, access and page completeness. No records imported."
                  : cmd === "export"
                    ? "Check the destination and storage. Inspect any saved CSV before retrying."
                    : "Local operation failed. Check file permissions and storage.";
    state.errors.unshift(stamp(Date.now()) + " · " + error);
    state.errors.length = Math.min(20, state.errors.length);
    try {
      await persist();
    } catch {
      notice("Storage unavailable. Changes not saved.");
      return;
    }
    render();
    notice(error);
    if (sync && state.notify) void bridge("notify", "Library check failed");
  } finally {
    busy = false;
    document.body.ariaBusy = "false";
  }
}
async function tick() {
  if (
    !busy &&
    !demo &&
    !dialog.open &&
    due(state) &&
    !get("main").querySelector("input:focus,select:focus")
  ) {
    if (
      due(state) <= Date.now() ||
      (state.folder && !state.failures && (await bridge("changed")) === "yes")
    ) {
      if (!demo && !dialog.open && !busy) void act("auto");
    }
  }
}
async function boot() {
  const raw = await bridge("load");
  state = restoreState(raw);
  if (state.version !== 1) throw Error();
  await reloadCovers();
  googleEnabled = (await bridge("googleStatus")) === "on";
  document.addEventListener("visibilitychange", expireGoogle);
  dialog.addEventListener("close", () => { readingChat = undefined; });
  dialog.addEventListener("cancel", (event) => {
    if (readingChat?.sending) void bridge("chatCancel");
    snapshotPreview = undefined;
    if (leaveCoverSearch()) event.preventDefault();
    if (busy) void bridge("googleCancel");
  });
  dialog.addEventListener("close", () => {
    if (practice && !dialog.open)
      pointPracticeCat(document.querySelector("main .practiceTarget, nav .practiceTarget"));
  });
  window.addEventListener("scroll", () => placePracticeCat(), true);
  window.addEventListener("resize", () => placePracticeCat());
  document.addEventListener("pointermove", aimPracticeCat, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => aimPracticeCat());
  practiceMotion.addEventListener("change", () => {
    catFlight?.cancel();
    placePracticeCat();
    aimPracticeCat();
  });
  startup = (await bridge("startup")) === "on";
  render();
  dialog.addEventListener("click", updateReadDate);
  dialog.addEventListener("input", updateReadDate);
  dialog.addEventListener("click", ratingEvent);
  dialog.addEventListener("keydown", ratingEvent);
  dialog.addEventListener("change", () => {
    const count = dialog.querySelectorAll(".batchBook input:checked").length;
    const total = dialog.querySelector(".selectedCount");
    if (total) {
      total.textContent = count + " selected";
      get<HTMLButtonElement>('[data-action="approve"]').disabled = !count;
    }
  });
  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest("button")?.dataset.action;
    if (a) void act(a);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.target as Element).id === "filter")
      void act("search");
  });
  tick();
}
void boot().catch(() => {
  get("#app").textContent =
    "Cannot load library. Quit and check the local database.";
});
