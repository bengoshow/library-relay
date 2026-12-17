// Only selected PDF text enters here. The caller persists parsed fields alone.
function printDate(input: string) {
  const raw = input
    .trim()
    .replace(/^(?:returned(?: on)?|date returned|return date)\s*:?\s*/i, "");
  const m = raw.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (!m) return day(raw);
  const month =
    "jan feb mar apr may jun jul aug sep oct nov dec"
      .split(" ")
      .indexOf(m[1].toLowerCase().slice(0, 3)) + 1;
  return day(month + "/" + m[2] + "/" + m[3]);
}
function parsePrints(data: string): Row[] {
  const docs = JSON.parse(data.slice("RELAY_PRINT:".length));
  if (!Array.isArray(docs) || !docs.length) throw Error("print");
  return docs.flatMap((pages: string[]) => {
    if (
      !Array.isArray(pages) ||
      !pages.length ||
      !pages.every((x) => typeof x === "string" && x.trim())
    )
      throw Error("blank");
    if (pages.length === 1 && pages[0].startsWith("INDY_TABLE:"))
      return historyTable(pages[0].slice("INDY_TABLE:".length));
    const all = pages.join("\n");
    if (!/borrowing history|recently returned/i.test(all))
      throw Error("header");
    const lines = pages.flatMap((page, i) => {
      const marker = page.match(
        /^\s*(?:page )?(\d+)\s*(?:of|\/)\s*(\d+)\s*$/im,
      );
      if (marker && (+marker[1] !== i + 1 || +marker[2] !== pages.length))
        throw Error("pagination");
      const content = page
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(
          (l) =>
            l &&
            !/borrowing history|recently returned|^https?:|^(?:page )?\d+\s*(?:of|\/)\s*\d+$|^the indianapolis public library$/i.test(
              l,
            ),
        );
      if (!content.length) throw Error("empty");
      return content;
    });
    const rows: Row[] = [];
    let group: string[] = [];
    for (const line of lines) {
      if (!/^(?:returned(?: on)?|date returned|return date)\b/i.test(line)) {
        group.push(line);
        continue;
      }
      const returned = printDate(line);
      if (!returned) throw Error("date");
      const format = group
        .pop()
        ?.match(
          /^(Book|Large Print|Audiobook(?: CD)?|Downloadable Audiobook|eBook|DVD|Blu-ray|Graphic Novel|Music CD)(?:[, ·-]+\d{4})?$/i,
        )?.[1];
      const by = group.pop()?.match(/^by\s+(.+)$/i)?.[1];
      if (
        !format ||
        !by ||
        group.length !== 1 ||
        /^(?:patron|account|library card|barcode|username)\b|@/i.test(group[0])
      )
        throw Error("layout");
      const author = by
        .replace(/,?\s+\d{4}-\d*$/, "")
        .replace(/^([^,]+),\s*([^,]+)$/, "$2 $1");
      rows.push({ title: group.join(" "), author, returned, format });
      group = [];
    }
    if (group.length || !rows.length) throw Error("partial");
    return rows;
  });
}

function historyTable(raw: string): Row[] {
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || !rows.length) throw Error("empty table");
  return rows.map((cells: string[]) => {
    if (
      !Array.isArray(cells) ||
      cells.length !== 5 ||
      !cells.every((x) => typeof x === "string")
    )
      throw Error("cells");
    const [name, creator, kind, details, date] = cells;
    const title = name.replace(/\s+Page \d+ of \d+$/i, "").trim();
    const format = kind.replace(/,\s*\d{4}$/, "");
    const checkout = printDate(date);
    if (
      !checkout ||
      !title ||
      !format ||
      /^(patron|barcode|account|library card)\b|@/i.test(title)
    )
      throw Error("table");
    const code = details.split(/\s+/)[0];
    const audience =
      code === "J"
        ? "Juvenile (J)"
        : /^(FIC|SF|MYS|LT)$/.test(code)
          ? "Adult (" + code + ")"
          : /^(YA|TEEN)$/.test(code)
            ? "Teen"
            : "";
    return {
      title,
      author: creator.replace(/^([^,]+),\s*([^,]+)$/, "$2 $1"),
      format,
      checkout,
      audience,
      callNumber: details,
    };
  });
}
