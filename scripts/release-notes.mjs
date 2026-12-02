// Builds a release's notes from CHANGELOG.md.
// Usage: node scripts/release-notes.mjs 0.15.0 > release-notes.md
//        node scripts/release-notes.mjs 0.5.0 --old   (to rewrite old releases; --antiga also works)
// Fails (exit code 1) if the version has no CHANGELOG section, so no release goes out without notes.
// Sections use "### New" / "### Fixes" from 0.15.0 on; older ones keep "### Novidades" / "### Correções".
import fs from 'node:fs';

const version = String(process.argv[2] || '').replace(/^v/, '');
const old = process.argv.includes('--old') || process.argv.includes('--antiga');
if (!version) { console.error('Give the version, e.g. node scripts/release-notes.mjs 0.15.0'); process.exit(1); }

const lines = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/\r?\n/);
const start = lines.findIndex(l => l.startsWith('## ') && l.slice(3).trim().split(/\s/)[0] === version);
if (start < 0) { console.error(`CHANGELOG.md has no "## ${version}" section. Write what's new and what was fixed before creating the tag.`); process.exit(1); }
let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
if (end < 0) end = lines.length;
const section = lines.slice(start + 1, end).join('\n').trim();
if (!/^### /m.test(section)) { console.error(`The ${version} section of CHANGELOG.md is empty.`); process.exit(1); }

const [maj, min] = version.split('.').map(Number);
const atLeast = (a, b) => maj > a || (maj === a && min >= b);
const exe = `${atLeast(0, 4) ? 'Morrow' : 'Notas'}-Setup-${version}.exe`;
const hasUpdater = atLeast(0, 12);

let head;
if (old) {
  head = `## Old version

This is an old version${atLeast(0, 4) ? '' : ', still named Notas'}. To install Morrow, download the newest version from **[Releases → Latest](https://github.com/lucasfbb/morrow/releases/latest)**${hasUpdater ? '' : '; from 0.12 on, the app itself tells you when a new version is out'}.

<sub>This version's installer is \`${exe}\`, under Assets.</sub>`;
} else {
  head = `## How to install

Download **\`${exe}\`** (under Assets, below) and run it. If you already have Morrow 0.12 or newer, the app tells you: "New version ${version}" (or "Nova versão ${version}") shows up in the sidebar footer.

<sub>The \`latest.yml\` and \`.blockmap\` files are for automatic updates, and "Source code" is the source code. You don't need to download any of them. On the first install, Windows may warn that the app isn't recognized: click "More info" and then "Run anyway".</sub>`;
}

process.stdout.write(`${head}

${section}
`);
