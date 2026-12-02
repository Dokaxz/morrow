// Finds names a module under src/ uses without importing/requiring or declaring them (a missing import would
// only fail at runtime, as a ReferenceError). esbuild's `define` replaces only *free* identifiers,
// so every identifier it replaces that isn't a browser/JS global is a missing import.
// Usage: node scripts/check-free-names.mjs   (exits 1 if something is missing)
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) files.push(p);
  }
})(path.join(root, 'src'));

const RESERVED = new Set(('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof new return super switch this throw try typeof var void while with yield let static enum await implements package protected interface private public null true false undefined NaN Infinity async of get set from as arguments eval').split(' '));
// globals the window can use: JS builtins (from this Node runtime) plus the browser ones the app uses
const BROWSER = new Set(('window document navigator location history localStorage sessionStorage CSS NodeFilter Node Element HTMLElement Event KeyboardEvent MouseEvent DataTransfer File FileReader Blob Image matchMedia getComputedStyle requestAnimationFrame cancelAnimationFrame alert confirm prompt DOMParser MutationObserver ResizeObserver IntersectionObserver DocumentFragment Range Selection').split(' '));
// CommonJS (main process, core) also has these
const NODE = new Set('require module exports __dirname __filename'.split(' '));
const isGlobal = n => BROWSER.has(n) || NODE.has(n) || n in globalThis;

let missing = 0;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const define = {};
  for (const [n] of src.matchAll(/(?<![\w$])[A-Za-z_$][\w$]*/g)) {
    if (RESERVED.has(n) || isGlobal(n)) continue;
    define[n] = `__FREE__${n.replace(/\$/g, 'DOLLAR')}`;
  }
  const out = await esbuild.transform(src, { loader: 'js', define });
  const free = [...new Set([...out.code.matchAll(/__FREE__(\w+)/g)].map(m => m[1].replace(/DOLLAR/g, '$')))];
  if (free.length) { missing += free.length; console.log(`${path.relative(root, f)}: ${free.join(', ')}`); }
}
console.log(missing ? `${missing} names without import` : `${files.length} files, every name is imported or declared`);
if (missing) process.exitCode = 1;
