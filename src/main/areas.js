'use strict';
// ---------- áreas (uma por empresa, mais a pessoal): pastas principais com nome e cor ----------
// Ficam em <pasta de notas>/.morrow/areas.json para irem junto com as notas
// (versões antigas, ainda com o nome Notas, usavam .notas/; ela continua sendo lida).
const { ipcMain, dialog, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { ctx } = require('./context');
const { cleanName } = require('./vault');
const { readAreas, areaOfFile } = require('../core/vault-files');
const { t } = require('../core/i18n');
const { KINDS, PLATFORMS } = require('../core/content');
const { CHANNEL_ID } = require('../core/youtube');
const { normRepo } = require('../core/github');

const AREA_COLORS = ['#5b5bd6', '#e5484d', '#30a46c', '#f76b15', '#0090ff', '#d6409f', '#12a594', '#e2a336'];
const areasPath = () => path.join(ctx.root, '.morrow', 'areas.json');
// { style, color } chosen in Customize the office; 0.19.10 kept just "suit". Everyday clothes are no outfit.
const OUTFITS = ['suit', 'coat', 'uniform'];
function cleanOutfit(o) {
  if (!o) return null;
  if (typeof o === 'string') o = { style: o };
  if (!OUTFITS.includes(o.style)) return null;
  return /^#[0-9a-f]{6}$/i.test(o.color || '') ? { style: o.style, color: o.color } : { style: o.style };
}

function loadAreas() {
  ctx.areas = readAreas(ctx.root);
  require('./integrations').refreshClaudeSessions();
}

// the area a file belongs to (its top folder), or null
const areaOf = file => (ctx.root ? areaOfFile(ctx.root, ctx.areas, file) : null);

ipcMain.handle('areas:get', () => ctx.areas);
ipcMain.handle('areas:set', async (e, list) => {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  const out = [];
  for (const a of list || []) {
    const name = String(a.name || '').trim();
    if (!name) continue;
    const folder = cleanName(a.folder || name);
    if (out.some(x => x.folder.toLowerCase() === folder.toLowerCase())) continue;
    await fsp.mkdir(path.join(ctx.root, folder), { recursive: true });
    const item = { name, folder, color: AREA_COLORS.includes(a.color) ? a.color : AREA_COLORS[out.length % AREA_COLORS.length] };
    if (validIcon(a.image)) item.image = a.image;
    const outfit = cleanOutfit(a.outfit); // how the area's agents dress in the Office
    if (outfit) item.outfit = outfit;
    // what the area is: a client (the default, also for areas from before), a channel or profile, a project, personal life
    if (KINDS.includes(a.kind) && a.kind !== 'client') item.kind = a.kind;
    if (item.kind === 'content' && PLATFORMS.includes(a.platform)) item.platform = a.platform;
    // the YouTube channel whose public videos show on the board (read-only, no sign-in)
    if (item.kind === 'content' && (!item.platform || item.platform === 'youtube') && a.channel && CHANNEL_ID.test(a.channel.id || '')) {
      item.channel = { id: a.channel.id, name: String(a.channel.name || '').trim().slice(0, 100) || a.channel.id, input: String(a.channel.input || '').trim().slice(0, 200) };
    }
    if (item.kind === 'project') {
      const goal = String(a.goal || '').trim().slice(0, 200);
      if (goal) item.goal = goal;
      if (/^\d{4}-\d{2}-\d{2}$/.test(a.due || '')) item.due = a.due;
      // GitHub repositories whose issues go on the project board
      const repos = [...new Set((Array.isArray(a.repos) ? a.repos : []).map(normRepo).filter(Boolean))].slice(0, 10);
      if (repos.length) item.repos = repos;
    }
    out.push(item);
  }
  await fsp.mkdir(path.dirname(areasPath()), { recursive: true });
  await fsp.writeFile(areasPath(), JSON.stringify({ areas: out }, null, 2), 'utf8');
  ctx.areas = out;
  require('./integrations').refreshClaudeSessions();
  // apaga emblemas que nenhuma área usa mais
  try {
    const used = new Set(out.map(x => x.image).filter(Boolean).map(p => path.basename(p).toLowerCase()));
    for (const f of await fsp.readdir(iconsDir())) if (!used.has(f.toLowerCase())) await fsp.unlink(path.join(iconsDir(), f)).catch(() => {});
  } catch { /* sem pasta de emblemas */ }
  return ctx.areas;
});

// ---------- emblema da área (logo da empresa) ----------
// Copiado para <pasta de notas>/.morrow/icons/, reduzido para no máximo 256 px.
const ICON_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.bmp']);
const iconsDir = () => path.join(ctx.root, '.morrow', 'icons');
function validIcon(rel) {
  return typeof rel === 'string' && /^\.morrow\/icons\/[\w.-]+$/.test(rel) && fs.existsSync(path.join(ctx.root, rel));
}
async function importIcon(src) {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  const ext = path.extname(String(src)).toLowerCase();
  if (!ICON_EXT.has(ext)) throw new Error(t('Use uma imagem PNG, JPG, WEBP, GIF, SVG ou ICO'));
  const st = await fsp.stat(src);
  if (!st.isFile() || st.size > 15 * 1024 * 1024) throw new Error(t('Imagem grande demais (máximo 15 MB)'));
  await fsp.mkdir(iconsDir(), { recursive: true });
  const base = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  let img = ext === '.svg' ? null : nativeImage.createFromPath(src);
  if (img && !img.isEmpty()) {
    const { width, height } = img.getSize();
    const max = Math.max(width, height);
    if (max > 256) img = img.resize({ width: Math.round((width * 256) / max), height: Math.round((height * 256) / max), quality: 'best' });
    await fsp.writeFile(path.join(iconsDir(), `${base}.png`), img.toPNG());
    return `.morrow/icons/${base}.png`;
  }
  // SVG, WEBP e outros que o Electron não decodifica: copia como está
  await fsp.copyFile(src, path.join(iconsDir(), base + ext));
  return `.morrow/icons/${base}${ext}`;
}
ipcMain.handle('areas:importImage', (e, src) => importIcon(path.resolve(String(src))));
ipcMain.handle('areas:pickImage', async () => {
  const r = await dialog.showOpenDialog(ctx.win, {
    title: t('Escolha a imagem da área (logo da empresa)'),
    properties: ['openFile'],
    filters: [{ name: t('Imagens'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'bmp'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return importIcon(r.filePaths[0]);
});

module.exports = { loadAreas, areaOf };
