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
const { t } = require('../core/i18n');

const AREA_COLORS = ['#5b5bd6', '#e5484d', '#30a46c', '#f76b15', '#0090ff', '#d6409f', '#12a594', '#e2a336'];
const areasPath = () => path.join(ctx.root, '.morrow', 'areas.json');
const legacyAreasPath = () => path.join(ctx.root, '.notas', 'areas.json');

function loadAreas() {
  ctx.areas = [];
  if (!ctx.root) return;
  try {
    const file = fs.existsSync(areasPath()) ? areasPath() : legacyAreasPath();
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    ctx.areas = (data.areas || []).filter(a => a && a.folder && fs.existsSync(path.join(ctx.root, a.folder)));
  } catch { /* sem áreas ainda */ }
}

// the area a file belongs to (its top folder), or null
function areaOf(file) {
  if (!ctx.root) return null;
  const top = path.relative(ctx.root, file).split(/[\\/]/)[0].toLowerCase();
  return ctx.areas.find(a => a.folder.toLowerCase() === top) || null;
}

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
    out.push(item);
  }
  await fsp.mkdir(path.dirname(areasPath()), { recursive: true });
  await fsp.writeFile(areasPath(), JSON.stringify({ areas: out }, null, 2), 'utf8');
  ctx.areas = out;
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
