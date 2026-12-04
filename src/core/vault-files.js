'use strict';
// Files of a notes folder: which ones are notes, names, walking the folder, areas.json.
// No Electron: used by the main process (src/main) and by the MCP server (src/mcp).
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { t } = require('./i18n');

const NOTE_EXT = new Set(['.md', '.markdown', '.mdx', '.txt']);
const IGNORED = new Set(['node_modules', '.git', '.obsidian', '.trash']);
const isHidden = name => name.startsWith('.') || IGNORED.has(name);
const isNotePath = p => NOTE_EXT.has(path.extname(p).toLowerCase());

function isInside(p, dir) {
  const rel = path.relative(dir, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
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

// areas of a notes folder, from .morrow/areas.json (.notas/ in old versions).
// strict: throws when the file exists but can't be read (the MCP server must not take that as "no areas")
function readAreas(root, { strict = false } = {}) {
  if (!root) return [];
  let file;
  try {
    const current = path.join(root, '.morrow', 'areas.json');
    file = fs.existsSync(current) ? current : path.join(root, '.notas', 'areas.json');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return (data.areas || []).filter(a => a && a.folder && fs.existsSync(path.join(root, a.folder)));
  } catch (err) {
    if (strict && file && fs.existsSync(file)) throw err;
    return []; // no areas yet
  }
}
// the area a file belongs to (its top folder), or null
function areaOfFile(root, areas, file) {
  const top = path.relative(root, file).split(/[\\/]/)[0].toLowerCase();
  return areas.find(a => a.folder.toLowerCase() === top) || null;
}

module.exports = { NOTE_EXT, isHidden, isNotePath, isInside, cleanName, uniquePath, collectFiles, readAreas, areaOfFile };
