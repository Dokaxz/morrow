'use strict';
// The notes folder ("vault"): paths, the file tree, watching for changes, and the helpers every
// file operation uses. The current folder is ctx.root.
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { ctx, send } = require('./context');
const { saveConfig } = require('./config');
const { t } = require('../core/i18n');

const NOTE_EXT = new Set(['.md', '.markdown', '.mdx', '.txt']);
const IGNORED = new Set(['node_modules', '.git', '.obsidian', '.trash']);
const BLOCKED_OPEN = new Set(['.exe', '.bat', '.cmd', '.com', '.ps1', '.vbs', '.js', '.jse', '.wsf', '.msi', '.lnk', '.scr', '.reg', '.hta']);
const isHidden = name => name.startsWith('.') || IGNORED.has(name);
const isNotePath = p => NOTE_EXT.has(path.extname(p).toLowerCase());

// ---------- paths ----------
function isInside(p, dir) {
  const rel = path.relative(dir, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
// every path that comes from the window goes through here: it must be inside the notes folder
function guard(p) {
  if (!ctx.root || typeof p !== 'string') throw new Error(t('Nenhuma pasta aberta'));
  const abs = path.resolve(p);
  if (!isInside(abs, ctx.root)) throw new Error(t('Caminho fora da pasta de notas'));
  return abs;
}
function cleanName(name) {
  const n = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '').trim();
  if (!n) throw new Error(t('Nome inválido'));
  return n;
}
function uniquePath(dir, base, ext) {
  let p = path.join(dir, base + ext);
  let i = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${base} ${i++}${ext}`);
  return p;
}
const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' });

// Pastas sem nenhuma nota mas com outros arquivos (imagens, anexos) ficam fora da árvore.
// Pastas totalmente vazias aparecem, porque acabaram de ser criadas para receber notas.
async function readTree(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const dirs = [], files = [];
  for (const e of entries) {
    if (isHidden(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      let children = [];
      try { children = await readTree(full); } catch { /* sem permissão */ }
      if (!children.length && !children.empty) continue;
      dirs.push({ type: 'dir', name: e.name, path: full, children });
    } else if (e.isFile() && isNotePath(e.name)) {
      files.push({ type: 'file', name: e.name, path: full });
    }
  }
  const out = [...dirs.sort(byName), ...files.sort(byName)];
  out.empty = entries.every(e => isHidden(e.name));
  return out;
}

async function collectFiles(dir, out, onlyNotes) {
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (isHidden(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await collectFiles(full, out, onlyNotes);
    else if (e.isFile() && (!onlyNotes || isNotePath(e.name))) out.push(full);
  }
  return out;
}

// a .md passed on the command line (double-click on a note in Explorer)
function fileFromArgv(argv) {
  for (const a of argv.slice(1)) {
    if (!a || a.startsWith('-')) continue;
    try {
      const p = path.resolve(a);
      if (isNotePath(p) && fs.statSync(p).isFile()) return p;
    } catch { /* ignora */ }
  }
  return null;
}

// file name -> paths, for links like ![[image.png]]; rebuilt after renames
let nameIndex = null;
async function findByName(name, fromDir) {
  if (!ctx.root) return null;
  if (!nameIndex) {
    nameIndex = new Map();
    for (const f of await collectFiles(ctx.root, [], false)) {
      const k = path.basename(f).toLowerCase();
      if (!nameIndex.has(k)) nameIndex.set(k, []);
      nameIndex.get(k).push(f);
    }
  }
  const list = nameIndex.get(path.basename(String(name)).toLowerCase()) || [];
  if (!list.length) return null;
  const near = fromDir && list.find(f => isInside(f, fromDir));
  return near || [...list].sort((a, b) => a.length - b.length)[0];
}

// ---------- pasta de notas ----------
function setRoot(p) {
  ctx.root = path.resolve(p);
  nameIndex = null;
  ctx.config.root = ctx.root;
  ctx.config.recentRoots = [ctx.root, ...(ctx.config.recentRoots || []).filter(r => r.toLowerCase() !== ctx.root.toLowerCase())].slice(0, 8);
  saveConfig();
  require('./integrations').resetIssuesTimer();
  require('./areas').loadAreas();
  startWatch();
  require('./reminders').rescanReminders();
}

let watcher = null;
function stopWatch() {
  if (watcher) { try { watcher.close(); } catch { /* já fechado */ } watcher = null; }
}
function startWatch() {
  stopWatch();
  const root = ctx.root;
  const pending = new Set();
  let structural = false;
  let timer = null;
  try {
    watcher = fs.watch(root, { recursive: true }, (evt, filename) => {
      if (!filename) return;
      if (filename.split(/[\\/]/).some(isHidden)) return;
      if (evt === 'rename') { structural = true; nameIndex = null; }
      pending.add(path.join(root, filename));
      clearTimeout(timer);
      timer = setTimeout(() => {
        const files = [...pending];
        const s = structural;
        pending.clear();
        structural = false;
        send('fs:changed', files, s);
        if (ctx.reminders) {
          if (s) require('./reminders').rescanReminders();
          else ctx.reminders.scanFiles(files.filter(isNotePath));
        }
      }, 200);
    });
    watcher.on('error', () => {});
  } catch (e) { console.error('watch', e); }
}

// what the window needs to show a folder: the tree and the note to open
async function rootPayload(preferFile) {
  const config = ctx.config;
  if (!ctx.root) return { root: null, tree: [], file: null, config };
  let tree;
  try { tree = await readTree(ctx.root); } catch {
    ctx.root = null;
    return { root: null, tree: [], file: null, config };
  }
  let file = preferFile || (config.lastFiles || {})[ctx.root.toLowerCase()] || null;
  if (file && !(fs.existsSync(file) && isInside(file, ctx.root))) file = null;
  return { root: ctx.root, tree, file, config };
}

// opens a note from outside the current folder (its folder becomes the notes folder)
async function openOutside(file) {
  if (!ctx.root || !isInside(file, ctx.root)) setRoot(path.dirname(file));
  send('root:changed', await rootPayload(file));
}

// ---------- edição de linhas (lembretes) ----------
async function editLineOnDisk(file, line, expected, newText) {
  const text = await fsp.readFile(file, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const i = lines[line] === expected ? line : lines.indexOf(expected);
  if (i < 0) return false;
  if (newText == null) lines.splice(i, 1); else lines[i] = newText;
  await fsp.writeFile(file, lines.join(eol), 'utf8');
  if (ctx.reminders) await ctx.reminders.scanFile(file);
  return true;
}

module.exports = {
  NOTE_EXT, BLOCKED_OPEN, isHidden, isNotePath, isInside, guard, cleanName, uniquePath,
  readTree, collectFiles, fileFromArgv, findByName, setRoot, startWatch, stopWatch, rootPayload, openOutside, editLineOnDisk,
};
