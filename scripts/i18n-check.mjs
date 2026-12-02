// Lists UI strings that have no English translation in src/core/i18n/locales/en.js.
// It reads every t('...'), N_('...') and tn(n, '...', '...') call with literal strings in the app
// sources, plus the text, title, placeholder and alt of src/renderer/index.html (translated at startup).
// Usage: node scripts/i18n-check.mjs            (exits 1 when something is missing)
//        node scripts/i18n-check.mjs --unused   (also lists English keys no longer used)
//        node scripts/i18n-check.mjs --json     (missing keys as a JSON array)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const require = createRequire(import.meta.url);
const en = require(path.join(root, 'src', 'core', 'i18n', 'locales', 'en.js'));

// every .js under src/ (src/core/i18n is skipped: the English table and the usage examples)
const FILES = [];
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(rel);
    else if (e.name.endsWith('.js') && !rel.startsWith('src/core/i18n/')) FILES.push(rel);
  }
})('src');

// reads a JS string literal starting at s[i] (a quote); returns [value, nextIndex] or null
function readString(s, i) {
  const q = s[i];
  if (q !== "'" && q !== '"' && q !== '`') return null;
  let out = '';
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') {
      const n = s[++j];
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'u' ? String.fromCharCode(parseInt(s.slice(j + 1, j + 5), 16)) + ((j += 4), '') : n;
      continue;
    }
    if (q === '`' && c === '$' && s[j + 1] === '{') return null; // template with expressions: not a key
    if (c === q) return [out, j + 1];
    out += c;
  }
  return null;
}
const skipWs = (s, i) => { while (/\s/.test(s[i])) i++; return i; };

const keys = new Map(); // key -> first place it appears
for (const f of FILES) {
  const file = path.join(root, f);
  if (!fs.existsSync(file)) continue;
  const src = fs.readFileSync(file, 'utf8');
  const re = /(?<![\w$.])(t|tn|N_)\(/g;
  let m;
  while ((m = re.exec(src))) {
    let i = skipWs(src, m.index + m[0].length);
    const found = [];
    if (m[1] === 'tn') {
      // skip the count argument
      let depth = 0;
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') depth--;
        else if (c === ',' && depth === 0) break;
      }
      i = skipWs(src, i + 1);
      for (let k = 0; k < 2; k++) {
        const r = readString(src, i);
        if (!r) break;
        found.push(r[0]);
        i = skipWs(src, r[1]);
        if (src[i] === ',') i = skipWs(src, i + 1);
      }
    } else {
      const r = readString(src, i);
      if (r) found.push(r[0]);
    }
    const line = src.slice(0, m.index).split('\n').length;
    for (const k of found) if (!keys.has(k)) keys.set(k, `${f}:${line}`);
  }
}

// index.html: text between tags (not inside <kbd>, <code>, <title>, <script>) and a few attributes
{
  const html = fs.readFileSync(path.join(root, 'src', 'renderer', 'index.html'), 'utf8')
    .replace(/<(kbd|code|title|script|style)\b[^>]*>[\s\S]*?<\/\1>/g, '<x>'); // splits the text around them, like the DOM does
  const add = (k, i) => { k = k.trim(); if (k && /[a-zà-ú]/i.test(k) && !/^Ctrl\+/.test(k) && !keys.has(k)) keys.set(k, `src/renderer/index.html:${html.slice(0, i).split('\n').length}`); };
  for (const m of html.matchAll(/>([^<>]+)</g)) add(m[1], m.index);
  for (const m of html.matchAll(/\s(?:title|placeholder|alt)="([^"]+)"/g)) add(m[1], m.index);
  for (const k of ['Morrow']) keys.delete(k); // brand name, same in every language
}

const missing = [...keys].filter(([k]) => !Object.prototype.hasOwnProperty.call(en, k));
if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(missing.map(([k]) => k), null, 2) + '\n');
} else {
  console.log(`${keys.size} strings, ${keys.size - missing.length} translated, ${missing.length} missing`);
  for (const [k, where] of missing) console.log(`  ${where}  ${JSON.stringify(k)}`);
  if (process.argv.includes('--unused')) {
    const unused = Object.keys(en).filter(k => !keys.has(k));
    console.log(`${unused.length} English keys not found in the code (may be built dynamically):`);
    for (const k of unused) console.log(`  ${JSON.stringify(k)}`);
  }
}
// placeholders must match between Portuguese and English
let bad = 0;
for (const [k] of keys) {
  if (!Object.prototype.hasOwnProperty.call(en, k)) continue;
  const ph = s => (s.match(/\{\w+\}/g) || []).sort().join(',');
  const a = new Set((k.match(/\{\w+\}/g) || [])), b = new Set((en[k].match(/\{\w+\}/g) || []));
  if ([...a].some(x => !b.has(x)) || [...b].some(x => !a.has(x))) { bad++; console.log(`  placeholder mismatch: ${JSON.stringify(k)} -> ${JSON.stringify(en[k])} (${ph(k)} vs ${ph(en[k])})`); }
}
if (missing.length || bad) process.exitCode = 1;
