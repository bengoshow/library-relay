const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const notesPath = 'RELEASE_NOTES.md';
const { version } = require('../package.json');
const packaging = readFileSync('package.sh', 'utf8');
const build = packaging.match(/<key>CFBundleVersion<\/key><string>(\d+)<\/string>/)?.[1];
if (!build) fail('Could not read CFBundleVersion from package.sh.');

const heading = `${version} · Build ${build}`;
const sections = readFileSync(notesPath, 'utf8').split(/^## /m).slice(1);
const hasBuildNotes = sections.some(section => {
  const [title, ...lines] = section.split(/\r?\n/);
  const matchesBuild = title === heading || title.startsWith(`${heading} · `);
  return matchesBuild && lines.some(line => /^- \S/.test(line));
});
if (!hasBuildNotes) fail(`Add a “## ${heading}” entry with a release note in ${notesPath}.`);

const base = process.argv[2];
if (base) {
  const fork = execFileSync('git', ['merge-base', '--', base, 'HEAD'], { encoding: 'utf8' }).trim();
  const diff = execFileSync('git', ['diff', '--no-ext-diff', '--unified=0', fork, '--', notesPath], { encoding: 'utf8' });
  if (!/^\+- \S/m.test(diff)) fail(`Add a release-notes bullet for this PR in ${notesPath} before merging.`);
}

console.log(`Release notes checked for ${heading}.`);
