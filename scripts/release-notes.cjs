const fs = require("node:fs");

function releaseNotes(tag, { version, macBuild }, markdown) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) ||
      tag !== "v" + version || !Number.isInteger(macBuild) || macBuild < 1 || macBuild > 9999) {
    throw Error("Expected a stable tag matching package.json and a macBuild from 1 to 9999.");
  }
  const sections = markdown.split(/^## /m).slice(1);
  const [heading, ...lines] = (sections[0] || "").split("\n");
  if (heading !== version + " · Build " + macBuild || !lines.join("\n").trim()) {
    throw Error("The first release-notes section must describe this version and build.");
  }
  for (const section of sections.slice(1)) {
    const title = section.split("\n", 1)[0];
    const previous = /\bbuild (\d+)\b/i.exec(title);
    if (title.split(" ")[0] === version || (previous && Number(previous[1]) >= macBuild)) {
      throw Error("Version or build conflicts with earlier release notes: " + title);
    }
  }
  return "## " + sections[0].trimEnd() + "\n";
}

module.exports = { releaseNotes };
if (require.main === module) {
  const result = releaseNotes(process.argv[2], require("../package.json"),
    fs.readFileSync("RELEASE_NOTES.md", "utf8"));
  process.stdout.write(result);
}
