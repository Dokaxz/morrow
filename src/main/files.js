'use strict';
// IPC for the notes folder and its files: open/pick a folder, read/write/create/rename/move/trash,
// search, links and pasted images. Every path from the window goes through guard() (src/main/vault.js).
const { app, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { ctx, send } = require('./context');
const vault = require('./vault');
const { guard, cleanName, uniquePath, isInside, NOTE_EXT, BLOCKED_OPEN } = vault;
const { welcomeMd } = require('./welcome');
const { t } = require('../core/i18n');

// a note opened by double-click before the window existed
let pendingFile = vault.fileFromArgv(process.argv);

ipcMain.handle('app:init', async () => {
  const f = pendingFile;
  pendingFile = null;
  if (f && (!ctx.root || !isInside(f, ctx.root))) vault.setRoot(path.dirname(f));
  return vault.rootPayload(f);
});

ipcMain.handle('root:pick', async () => {
  const r = await dialog.showOpenDialog(ctx.win, { title: t('Escolha a pasta das notas'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  vault.setRoot(r.filePaths[0]);
  return vault.rootPayload();
});

ipcMain.handle('root:set', async (e, p) => {
  if (!fs.existsSync(p)) throw new Error(t('Essa pasta não existe mais'));
  vault.setRoot(p);
  return vault.rootPayload();
});

ipcMain.handle('root:default', async () => {
  // a "Morrow" folder in the person's user folder (C:\Users\<name>\Morrow), same name in every language;
  // the welcome note is "Bem-vindo.md" in Portuguese, "Welcome.md" in English (only for a brand-new folder)
  const p = path.join(app.getPath('home'), 'Morrow');
  await fsp.mkdir(p, { recursive: true });
  const welcome = path.join(p, `${t('Bem-vindo')}.md`);
  if (!fs.existsSync(welcome)) await fsp.writeFile(welcome, welcomeMd(), 'utf8');
  vault.setRoot(p);
  return vault.rootPayload(welcome);
});

ipcMain.handle('tree:get', async () => (ctx.root ? vault.readTree(ctx.root) : []));

ipcMain.handle('file:read', async (e, p) => fsp.readFile(guard(p), 'utf8'));

ipcMain.handle('file:write', async (e, p, content) => {
  await fsp.writeFile(guard(p), String(content), 'utf8');
  return true;
});

// last save when the window is closing
ipcMain.on('file:writeSync', (e, p, content) => {
  try { fs.writeFileSync(guard(p), String(content), 'utf8'); e.returnValue = true; } catch { e.returnValue = false; }
});

ipcMain.handle('file:create', async (e, dir, name, content) => {
  dir = guard(dir);
  let n = cleanName(name);
  let ext = path.extname(n).toLowerCase();
  if (NOTE_EXT.has(ext)) n = n.slice(0, -ext.length); else ext = '.md';
  const p = uniquePath(dir, n, ext);
  await fsp.writeFile(p, content || '', { encoding: 'utf8', flag: 'wx' });
  return p;
});

ipcMain.handle('dir:create', async (e, dir, name) => {
  dir = guard(dir);
  const p = uniquePath(dir, cleanName(name), '');
  await fsp.mkdir(p);
  return p;
});

ipcMain.handle('path:rename', async (e, p, newName) => {
  const src = guard(p);
  if (src === ctx.root) throw new Error(t('Não dá para renomear a pasta principal por aqui'));
  const st = await fsp.stat(src);
  let n = cleanName(newName);
  if (st.isFile() && !NOTE_EXT.has(path.extname(n).toLowerCase())) n += path.extname(src);
  const dest = path.join(path.dirname(src), n);
  if (dest === src) return src;
  if (fs.existsSync(dest) && dest.toLowerCase() !== src.toLowerCase()) throw new Error(t('Já existe um item com esse nome'));
  await fsp.rename(src, dest);
  return dest;
});

ipcMain.handle('path:move', async (e, p, destDir) => {
  const src = guard(p);
  const dir = guard(destDir);
  if (src === ctx.root) throw new Error(t('Não dá para mover a pasta principal'));
  if (isInside(dir, src)) throw new Error(t('Não dá para mover uma pasta para dentro dela mesma'));
  const dest = path.join(dir, path.basename(src));
  if (dest.toLowerCase() === src.toLowerCase()) return src;
  if (fs.existsSync(dest)) throw new Error(t('Já existe um item com esse nome lá'));
  await fsp.rename(src, dest);
  // reunião do Granola movida para a pasta de um cliente: aprende o domínio dela
  if (ctx.granola && dest.toLowerCase().endsWith('.md')) {
    const learned = ctx.granola.learnFromMove(dest);
    if (learned && learned.area) send('granola:learned', learned);
  }
  return dest;
});

ipcMain.handle('path:duplicate', async (e, p) => {
  const src = guard(p);
  const ext = path.extname(src);
  const dest = uniquePath(path.dirname(src), t('{name} (cópia)', { name: path.basename(src, ext) }), ext);
  await fsp.copyFile(src, dest, fs.constants.COPYFILE_EXCL);
  return dest;
});

ipcMain.handle('path:trash', async (e, p) => {
  const src = guard(p);
  if (src === ctx.root) throw new Error(t('Não dá para apagar a pasta principal'));
  await shell.trashItem(src);
  return true;
});

ipcMain.handle('path:reveal', async (e, p) => {
  const abs = guard(p || ctx.root);
  if (abs === ctx.root) await shell.openPath(ctx.root); else shell.showItemInFolder(abs);
});

ipcMain.handle('path:open', async (e, p) => {
  const abs = guard(p);
  if (BLOCKED_OPEN.has(path.extname(abs).toLowerCase())) throw new Error(t('Por segurança, esse tipo de arquivo não abre por link'));
  if (!fs.existsSync(abs)) throw new Error(t('Arquivo não encontrado'));
  const err = await shell.openPath(abs);
  if (err) throw new Error(err);
});

ipcMain.handle('link:open', async (e, url) => {
  if (/^(https?:|mailto:)/i.test(String(url))) await shell.openExternal(url);
});

ipcMain.handle('file:openOutside', async (e, p) => vault.openOutside(path.resolve(p)));

// text search in every note (Ctrl+Shift+F)
ipcMain.handle('search', async (e, query) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !ctx.root) return [];
  const root = ctx.root;
  const files = await vault.collectFiles(root, [], true);
  const results = [];
  for (const f of files) {
    const rel = path.relative(root, f);
    let text;
    try { text = await fsp.readFile(f, 'utf8'); } catch { continue; }
    const hits = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length && hits.length < 6; i++) {
      if (lines[i].toLowerCase().includes(q)) hits.push({ line: i, text: lines[i].trim().slice(0, 240) });
    }
    if (hits.length || rel.toLowerCase().includes(q)) results.push({ path: f, rel, hits });
    if (results.length >= 80) break;
  }
  results.sort((a, b) => (b.rel.toLowerCase().includes(q) - a.rel.toLowerCase().includes(q)) || b.hits.length - a.hits.length);
  return results;
});

ipcMain.handle('file:find', (e, name, fromDir) => vault.findByName(name, fromDir));

// pasted or dropped image: saved next to the note, in anexos/ (a data path, same in every language)
ipcMain.handle('image:save', async (e, notePath, ext, bytes) => {
  const note = guard(notePath);
  const safeExt = ['png', 'jpg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext) ? ext : 'png';
  const dir = path.join(path.dirname(note), 'anexos');
  await fsp.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const p = uniquePath(dir, `imagem-${stamp}`, '.' + safeExt);
  await fsp.writeFile(p, Buffer.from(bytes));
  return 'anexos/' + path.basename(p);
});

ipcMain.handle('file:editLine', (e, p, line, expected, newText) => vault.editLineOnDisk(guard(p), line, expected, newText));

ipcMain.handle('file:appendLine', async (e, p, text, header) => {
  const file = guard(p);
  let cur;
  try { cur = await fsp.readFile(file, 'utf8'); } catch { cur = header || ''; }
  const eol = cur.includes('\r\n') ? '\r\n' : '\n';
  if (cur && !/\n$/.test(cur)) cur += eol;
  await fsp.writeFile(file, cur + text + eol, 'utf8');
  if (ctx.reminders) await ctx.reminders.scanFile(file);
  return file;
});
