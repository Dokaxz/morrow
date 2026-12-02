'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeTheme, screen, session, Notification, Tray, nativeImage, globalShortcut, safeStorage, powerMonitor, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
// repository root (the app folder once installed): assets/, build/, dist/ live there
const ROOT = path.join(__dirname, '..', '..');
const { Reminders } = require('../core/reminders/scheduler');
const { recurLabel } = require('../core/reminders/parse');
const { t, tn, tv, setLang, getLang, locale, resolveLang } = require('../core/i18n');
const { createGranola, createIssues, createAI } = require(path.join(ROOT, 'dist', 'integrations.js'));
let granola = null;
let issues = null;
let ai = null;

// ---------- atualização automática (releases do GitHub, via electron-updater) ----------
// Baixa a versão nova em segundo plano e avisa a janela; instala ao clicar em "Reiniciar"
// ou quando o app fecha. MORROW_UPDATE_URL aponta para um feed local nos testes.
let updater = null;
let updateState = { state: 'idle' };
let updateNotesRaw = null; // release notes as they came; shown in the current language
// the window gets the notes in the language it is showing (it may change after the update was found)
const updatePayload = () => ({ ...updateState, notes: updateNotesRaw == null ? updateState.notes : releaseNotesText(updateNotesRaw, getLang()) });
function sendUpdate(patch) {
  updateState = { ...updateState, ...patch };
  if (win && !win.isDestroyed()) win.webContents.send('update:status', updatePayload());
  if (typeof updateTrayMenu === 'function') try { updateTrayMenu(); } catch { /* bandeja ainda não existe */ }
}
// What changed, as text, from the release notes (HTML). Since 0.15.2 each CHANGELOG section has the
// English part ("### New" / "### Fixes") first and the Portuguese part ("### Novidades" /
// "### Correções") last; the Portuguese part is last so apps up to 0.14 (which cut from the first
// "Novidades"/"Correções") show only Portuguese. Older releases have only one of the two.
function releaseNotesText(notes, lang = 'pt-BR') {
  let t = Array.isArray(notes) ? notes.map(n => n.note || '').join('\n') : String(notes || '');
  t = t.replace(/<h\d[^>]*>/gi, '\n\n### ').replace(/<\/h\d>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '- ').replace(/<\/li>/gi, '\n').replace(/<\/(ul|ol|p)>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)>/gi, '**').replace(/<\/(strong|b)>/gi, '**').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  t = t.replace(/(\*\*)?Full Changelog[\s\S]*$/i, '');
  const pt = t.search(/### (Novidades|Correções)/);
  const en = t.search(/### (New|Fixes)\b/);
  if (lang === 'en' && en >= 0) t = t.slice(en, pt > en ? pt : undefined);
  else if (pt >= 0) t = t.slice(pt);
  else if (en >= 0) t = t.slice(en);
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  return t.slice(0, 1200);
}
function setupUpdater() {
  const testFeed = process.env.MORROW_UPDATE_URL;
  if (!app.isPackaged && !testFeed) return;
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch (e) { console.error('updater', e); return; }
  updater.autoDownload = false; // só baixa quando a pessoa clica em "Baixar e instalar"
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.logger = null;
  if (testFeed) { updater.forceDevUpdateConfig = true; updater.setFeedURL({ provider: 'generic', url: testFeed }); }
  updater.on('checking-for-update', () => sendUpdate({ state: 'checking', error: null }));
  updater.on('update-not-available', () => sendUpdate({ state: 'idle', checkedAt: new Date().toISOString() }));
  updater.on('update-available', info => { updateNotesRaw = info.releaseNotes || ''; sendUpdate({ state: 'available', version: info.version, size: (info.files && info.files[0] && info.files[0].size) || null, error: null }); });
  updater.on('download-progress', p => sendUpdate({ state: 'downloading', percent: Math.round(p.percent || 0) }));
  updater.on('update-downloaded', info => {
    sendUpdate({ state: 'ready', version: info.version });
    // a pessoa já pediu para instalar: reinicia na versão nova
    if (process.env.MORROW_UPDATE_URL) { console.log('[update] baixado e conferido; no teste não instala'); return; }
    quitting = true;
    setTimeout(() => updater.quitAndInstall(true, true), 1200);
  });
  updater.on('error', err => sendUpdate({ state: updateState.state === 'downloading' ? 'available' : updateState.state === 'available' ? 'available' : 'error', error: String((err && err.message) || err).split('\n')[0].slice(0, 200) }));
  const check = () => { if (config.autoUpdate === false || ['available', 'downloading', 'ready'].includes(updateState.state)) return; updater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 15000);
  setInterval(check, 4 * 3600e3);
}
ipcMain.handle('update:status', () => ({ ...updatePayload(), current: app.getVersion(), enabled: !!updater, auto: config.autoUpdate !== false }));
ipcMain.handle('update:check', async () => {
  if (!updater) return { ok: false, error: t('A atualização automática só funciona no app instalado.') };
  try {
    const r = await updater.checkForUpdates();
    const version = r && r.updateInfo && r.updateInfo.version;
    // newer than the installed one? (the 'update-available' event also fills updateState)
    const available = updateState.state === 'available' || isNewer(version, app.getVersion());
    return { ok: true, version, current: app.getVersion(), available };
  } catch (e) { return { ok: false, error: String(e.message || e).split('\n')[0].slice(0, 200) }; }
});
// '0.15.2' > '0.15.1'
function isNewer(a, b) {
  const pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}
// baixa a versão nova (só quando a pessoa pede) e reinicia nela ao terminar
ipcMain.handle('update:install', async () => {
  if (!updater || !['available', 'error'].includes(updateState.state)) return false;
  sendUpdate({ state: 'downloading', percent: 0, error: null });
  try { await updater.downloadUpdate(); return true; } catch (e) { sendUpdate({ state: 'available', error: String(e.message || e).split('\n')[0].slice(0, 200) }); return false; }
});
ipcMain.handle('update:setAuto', (e, on) => { config.autoUpdate = !!on; saveConfig(); return true; });

if (!app.isPackaged && process.env.NOTAS_USERDATA) app.setPath('userData', process.env.NOTAS_USERDATA);
// A language picked by hand also sets Chromium's locale (date and time inputs); 'auto' keeps the
// system locale. It has to be set before the app is ready, so config.json is read early here.
try {
  const pref = (!app.isPackaged && process.env.MORROW_LANG) || JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8')).lang;
  if (pref === 'en' || pref === 'pt-BR') app.commandLine.appendSwitch('lang', pref === 'en' ? 'en-US' : 'pt-BR');
} catch { /* no config yet: follow the system */ }
// Instalado, o atalho do menu Iniciar usa este id e as notificações aparecem com o nome do app.
app.setAppUserModelId(app.isPackaged ? 'local.morrow.app' : process.execPath);

// O app se chamava "Notas": na primeira abertura como Morrow, traz as configurações e o estado dos lembretes.
function migrateFromNotas() {
  if (process.env.NOTAS_USERDATA) return; // testes usam uma pasta própria
  try {
    const dest = app.getPath('userData');
    if (fs.existsSync(path.join(dest, 'config.json'))) return;
    const old = path.join(app.getPath('appData'), 'Notas');
    if (!fs.existsSync(path.join(old, 'config.json'))) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const f of ['config.json', 'lembretes-estado.json']) {
      if (fs.existsSync(path.join(old, f))) fs.copyFileSync(path.join(old, f), path.join(dest, f));
    }
  } catch (e) { console.error('migração', e); }
}

const SMOKE = !app.isPackaged && !!process.env.NOTAS_SMOKE;
const startHidden = process.argv.includes('--hidden');
const ICON = path.join(ROOT, 'build', 'icon.png');
const QUICK_KEY = 'CommandOrControl+Alt+L';
let tray = null;
let quitting = false;
let reminders = null;
const liveNotes = new Set();

const NOTE_EXT = new Set(['.md', '.markdown', '.mdx', '.txt']);
const IGNORED = new Set(['node_modules', '.git', '.obsidian', '.trash']);
const BLOCKED_OPEN = new Set(['.exe', '.bat', '.cmd', '.com', '.ps1', '.vbs', '.js', '.jse', '.wsf', '.msi', '.lnk', '.scr', '.reg', '.hta']);
const isHidden = name => name.startsWith('.') || IGNORED.has(name);

let win = null;
let root = null;
let config = {};
let watcher = null;
let nameIndex = null;

// ---------- config ----------
const configPath = () => path.join(app.getPath('userData'), 'config.json');
function loadConfig() {
  try { config = JSON.parse(fs.readFileSync(configPath(), 'utf8')) || {}; } catch { config = {}; }
}
let configTimer = null;
function saveConfig() { clearTimeout(configTimer); configTimer = setTimeout(saveConfigNow, 300); }
function saveConfigNow() {
  clearTimeout(configTimer);
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(config, null, 2));
  } catch (e) { console.error('config', e); }
}

// ---------- paths ----------
function isInside(p, dir) {
  const rel = path.relative(dir, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
function guard(p) {
  if (!root || typeof p !== 'string') throw new Error(t('Nenhuma pasta aberta'));
  const abs = path.resolve(p);
  if (!isInside(abs, root)) throw new Error(t('Caminho fora da pasta de notas'));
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
    } else if (e.isFile() && NOTE_EXT.has(path.extname(e.name).toLowerCase())) {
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
    else if (e.isFile() && (!onlyNotes || NOTE_EXT.has(path.extname(e.name).toLowerCase()))) out.push(full);
  }
  return out;
}

function fileFromArgv(argv) {
  for (const a of argv.slice(1)) {
    if (!a || a.startsWith('-')) continue;
    try {
      const p = path.resolve(a);
      if (NOTE_EXT.has(path.extname(p).toLowerCase()) && fs.statSync(p).isFile()) return p;
    } catch { /* ignora */ }
  }
  return null;
}

// ---------- pasta de notas ----------
function setRoot(p) {
  root = path.resolve(p);
  issuesLast = 0;
  nameIndex = null;
  config.root = root;
  config.recentRoots = [root, ...(config.recentRoots || []).filter(r => r.toLowerCase() !== root.toLowerCase())].slice(0, 8);
  saveConfig();
  loadAreas();
  startWatch();
  rescanReminders();
}

// ---------- áreas (uma por empresa, mais a pessoal): pastas principais com nome e cor ----------
// Ficam em <pasta de notas>/.morrow/areas.json para irem junto com as notas
// (versões antigas, ainda com o nome Notas, usavam .notas/; ela continua sendo lida).
const AREA_COLORS = ['#5b5bd6', '#e5484d', '#30a46c', '#f76b15', '#0090ff', '#d6409f', '#12a594', '#e2a336'];
let areas = [];
const areasPath = () => path.join(root, '.morrow', 'areas.json');
const legacyAreasPath = () => path.join(root, '.notas', 'areas.json');

function loadAreas() {
  areas = [];
  if (!root) return;
  try {
    const file = fs.existsSync(areasPath()) ? areasPath() : legacyAreasPath();
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    areas = (data.areas || []).filter(a => a && a.folder && fs.existsSync(path.join(root, a.folder)));
  } catch { /* sem áreas ainda */ }
}

function areaOf(file) {
  if (!root) return null;
  const top = path.relative(root, file).split(/[\\/]/)[0].toLowerCase();
  return areas.find(a => a.folder.toLowerCase() === top) || null;
}

ipcMain.handle('areas:get', () => areas);
ipcMain.handle('areas:set', async (e, list) => {
  if (!root) throw new Error(t('Nenhuma pasta aberta'));
  const out = [];
  for (const a of list || []) {
    const name = String(a.name || '').trim();
    if (!name) continue;
    const folder = cleanName(a.folder || name);
    if (out.some(x => x.folder.toLowerCase() === folder.toLowerCase())) continue;
    await fsp.mkdir(path.join(root, folder), { recursive: true });
    const item = { name, folder, color: AREA_COLORS.includes(a.color) ? a.color : AREA_COLORS[out.length % AREA_COLORS.length] };
    if (validIcon(a.image)) item.image = a.image;
    out.push(item);
  }
  await fsp.mkdir(path.dirname(areasPath()), { recursive: true });
  await fsp.writeFile(areasPath(), JSON.stringify({ areas: out }, null, 2), 'utf8');
  areas = out;
  // apaga emblemas que nenhuma área usa mais
  try {
    const used = new Set(out.map(x => x.image).filter(Boolean).map(p => path.basename(p).toLowerCase()));
    for (const f of await fsp.readdir(iconsDir())) if (!used.has(f.toLowerCase())) await fsp.unlink(path.join(iconsDir(), f)).catch(() => {});
  } catch { /* sem pasta de emblemas */ }
  return areas;
});

// ---------- emblema da área (logo da empresa) ----------
// Copiado para <pasta de notas>/.morrow/icons/, reduzido para no máximo 256 px.
const ICON_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.bmp']);
const iconsDir = () => path.join(root, '.morrow', 'icons');
function validIcon(rel) {
  return typeof rel === 'string' && /^\.morrow\/icons\/[\w.-]+$/.test(rel) && fs.existsSync(path.join(root, rel));
}
async function importIcon(src) {
  if (!root) throw new Error(t('Nenhuma pasta aberta'));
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
  const r = await dialog.showOpenDialog(win, {
    title: t('Escolha a imagem da área (logo da empresa)'),
    properties: ['openFile'],
    filters: [{ name: t('Imagens'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'bmp'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return importIcon(r.filePaths[0]);
});

ipcMain.handle('tasks:list', () => (reminders ? reminders.tasks() : []));
ipcMain.handle('notes:recent', () => (reminders ? reminders.recent(Date.now() - 4 * 24 * 3600e3) : []));

// ---------- resumo da manhã ----------
function briefSummary() {
  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t1 = t0 + 24 * 3600e3;
  const groups = new Map();
  const bump = (file, k) => {
    const a = areaOf(file);
    const name = a ? a.name : t('Geral');
    if (!groups.has(name)) groups.set(name, { today: 0, late: 0 });
    groups.get(name)[k]++;
  };
  for (const r of reminders.list()) {
    if (r.done) continue;
    if (r.at >= t0 && r.at < t1) bump(r.file, 'today');
    else if (r.at < t0 && !r.recur) bump(r.file, 'late');
  }
  let today = 0, late = 0;
  const lines = [];
  for (const [name, g] of groups) {
    today += g.today;
    late += g.late;
    const parts = [g.today && t('{n} hoje', { n: g.today }), g.late && tn(g.late, '{n} atrasado', '{n} atrasados')].filter(Boolean);
    if (parts.length) lines.push(`${name}: ${parts.join(', ')}`);
  }
  // issues do Jira/Linear com prazo hoje ou vencido
  let issuesDue = 0;
  try {
    const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayYmd = ymd(now);
    const due = issues && root ? issues.list().filter(i => i.due && i.due <= todayYmd) : [];
    issuesDue = due.length;
    const keys = due.slice(0, 3).map(i => i.key).join(', ');
    if (due.length) lines.push(t('Issues com prazo: {list}', { list: due.length > 3 ? t('{list} e mais {n}', { list: keys, n: due.length - 3 }) : keys }));
  } catch { /* sem issues */ }
  return { today, late, tasks: reminders.tasks().length, lines, issuesDue };
}

function briefTick() {
  const b = config.brief || {};
  if (b.enabled === false || !reminders || !root) return;
  const [hh, mm] = String(b.time || '08:00').split(':').map(Number);
  const now = new Date();
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm);
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (config.briefDate === today || now < at || now - at > 4 * 3600e3) return;
  config.briefDate = today;
  saveConfig();
  if (!Notification.isSupported()) return;
  const s = briefSummary();
  const head = s.today || s.late
    ? t('Bom dia! {n} para hoje', { n: s.today }) + (s.late ? tn(s.late, ', {n} atrasado', ', {n} atrasados') : '')
    : t('Bom dia! Nada marcado para hoje');
  const n = new Notification({
    title: head,
    body: [...s.lines, tn(s.tasks, '{n} tarefa aberta nas notas', '{n} tarefas abertas nas notas'), t('Clique para ver o dia.')].join('\n'),
    icon: ICON,
    timeoutType: SMOKE ? 'default' : 'never',
  });
  liveNotes.add(n);
  n.on('show', () => console.log('[resumo] exibido:', head));
  n.on('click', () => { command('today'); liveNotes.delete(n); });
  n.on('close', () => liveNotes.delete(n));
  n.show();
}

async function rescanReminders() {
  if (!reminders || !root) return;
  const current = root;
  const files = await collectFiles(root, [], true);
  if (current === root) await reminders.scanAll(files);
  briefTick();
  syncGranola();
  syncIssues(false);
}

// ---------- Granola (reuniões viram notas na área do cliente) ----------
function syncGranola() {
  if (!granola || SMOKE) return;
  granola.sync()
    .then(r => { if (r && r.added && win && !win.isDestroyed()) win.webContents.send('granola:imported', r); })
    .catch(() => { /* o estado com o erro já foi enviado para a janela */ });
}
ipcMain.handle('granola:status', () => (granola ? granola.status() : { connected: false }));
ipcMain.handle('granola:connect', async () => {
  try { await granola.connect(); return { ok: true }; } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle('granola:sync', async () => {
  try { const r = await granola.sync(); return { ok: true, ...r }; } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle('granola:disconnect', () => { granola.disconnect(); return true; });

// ---------- Jira e Linear (issues atribuídas a você, por área) ----------
let issuesLast = 0;
function syncIssues(force = true) {
  if (!issues || SMOKE || !root) return;
  if (!force && Date.now() - issuesLast < 10 * 60 * 1000) return;
  issuesLast = Date.now();
  issues.sync().catch(() => {});
}
function syncAlerts() {
  if (!issues || SMOKE || !root) return;
  issues.sync({ only: 'alerts' }).catch(() => {});
}
// alerta de produção novo: notificação do Windows (clicar abre o alerta no Sentry/Datadog)
function notifyAlerts({ service, area, items }) {
  if (!Notification.isSupported() || !items.length) return;
  if (SMOKE) { console.log('[alerta]', service, area, items.map(i => i.title).join(' | ')); return; }
  const first = items[0];
  const n = new Notification({
    title: `${area ? area + ' · ' : ''}${service}: ${items.length === 1 ? tv(first.status) : t('{n} alertas novos', { n: items.length })}`,
    body: items.slice(0, 3).map(i => i.title).join('\n'),
    icon: ICON,
  });
  liveNotes.add(n);
  n.on('click', () => { if (first.url) shell.openExternal(first.url); liveNotes.delete(n); });
  n.on('close', () => liveNotes.delete(n));
  n.show();
}
const issuesChanged = () => { if (win && !win.isDestroyed()) win.webContents.send('issues:changed'); };
ipcMain.handle('issues:status', () => (issues ? issues.status() : { connections: [] }));
ipcMain.handle('issues:list', () => (issues && root ? issues.list() : []));
ipcMain.handle('issues:connect', async (e, service, area, opts) => {
  try { return await issues.connect(service, area, opts || {}); } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('issues:sync', async () => {
  try { issuesLast = Date.now(); const r = await issues.sync(); return { ok: true, ...r }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('issues:update', (e, id, patch) => issues.update(id, patch || {}));
ipcMain.handle('issues:disconnect', (e, id) => { issues.disconnect(id); return true; });
ipcMain.handle('issues:note', (e, id, key) => issues.note(id, key));

// ---------- IA opcional com o plano do ChatGPT ("Continuar com o ChatGPT") ----------
const aiErr = err => ({ ok: false, error: String(err.message || err), code: err.code || null, limit: !!err.limit, morrowLimit: err.morrowLimit || null, partial: err.partial || '' });
ipcMain.handle('ai:status', () => (ai ? ai.status() : { connected: false }));
ipcMain.handle('ai:connect', async () => { try { return { ok: true, ...(await ai.connect()) }; } catch (err) { return aiErr(err); } });
ipcMain.handle('ai:disconnect', async () => { try { return { ok: true, ...(await ai.disconnect()) }; } catch (err) { return aiErr(err); } });
ipcMain.handle('ai:models', async () => { try { return { ok: true, models: await ai.models() }; } catch (err) { return aiErr(err); } });
ipcMain.handle('ai:setModel', (e, slug) => ai.setModel(slug));
ipcMain.handle('ai:welcomed', () => ai.setWelcomed());
ipcMain.handle('ai:setLimits', (e, limits) => ai.setLimits(limits || {}));
ipcMain.handle('ai:refreshPlan', async (e, force) => { try { await ai.refreshPlan({ force: !!force }); } catch { /* informativo */ } return ai.status(); });
ipcMain.handle('ai:usage', () => shell.openExternal(ai.usageUrl));
// a resposta chega aos pedaços em 'ai:delta' { id, text }
ipcMain.handle('ai:ask', async (e, id, req) => {
  try {
    const text = await ai.ask({
      instructions: String(req.instructions || ''),
      input: String(req.input || '').slice(0, 120000),
      onDelta: d => { if (!e.sender.isDestroyed()) e.sender.send('ai:delta', { id, text: d }); },
    });
    return { ok: true, text };
  } catch (err) { return aiErr(err); }
});

function startWatch() {
  if (watcher) { try { watcher.close(); } catch {} watcher = null; }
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
        if (win && !win.isDestroyed()) win.webContents.send('fs:changed', files, s);
        if (reminders) {
          if (s) rescanReminders();
          else reminders.scanFiles(files.filter(f => NOTE_EXT.has(path.extname(f).toLowerCase())));
        }
      }, 200);
    });
    watcher.on('error', () => {});
  } catch (e) { console.error('watch', e); }
}

async function rootPayload(preferFile) {
  if (!root) return { root: null, tree: [], file: null, config };
  let tree;
  try { tree = await readTree(root); } catch {
    root = null;
    return { root: null, tree: [], file: null, config };
  }
  let file = preferFile || (config.lastFiles || {})[root.toLowerCase()] || null;
  if (file && !(fs.existsSync(file) && isInside(file, root))) file = null;
  return { root, tree, file, config };
}

async function openOutside(file) {
  if (!root || !isInside(file, root)) setRoot(path.dirname(file));
  const payload = await rootPayload(file);
  if (win && !win.isDestroyed()) win.webContents.send('root:changed', payload);
}

// first note of a new notes folder, in the app's language
const WELCOME_MD = `# Bem-vindo ao Morrow

*Organização do presente e planejamento do amanhã.*

Tudo aqui é arquivo \`.md\` comum, nesta pasta. Dá para abrir em qualquer outro editor.

## Atalhos

| Atalho | O que faz |
| --- | --- |
| Ctrl+N | Nova nota |
| Ctrl+P | Abrir nota pelo nome |
| Ctrl+Shift+F | Buscar em todas as notas |
| Ctrl+E | Alterna entre editar e ler |
| Ctrl+Shift+E | Editor e leitura lado a lado |
| Ctrl+\\\\ | Mostra ou esconde a barra lateral |
| Ctrl+B / Ctrl+I / Ctrl+K | Negrito, itálico, link |
| F2 | Renomear a nota aberta |

## Coisas que funcionam

- [x] Salva sozinho enquanto você escreve
- [ ] Clique numa caixinha no modo leitura para marcar
- Cole uma imagem (Ctrl+V) e ela vai para a pasta \`anexos\`
- Links do jeito do Obsidian também: [[Bem-vindo]]

## Lembretes

Qualquer tarefa com data vira lembrete, e o app avisa com uma notificação do Windows:

- [ ] Exemplo de lembrete (@2030-01-01 09:00)
- [ ] Exemplo que se repete (@2030-01-01 08:00) 🔁 todo dia

Mais fácil: Ctrl+Shift+L aqui dentro, ou **Ctrl+Alt+L de qualquer programa**. O calendário fica em Ctrl+Shift+C.

\`\`\`js
console.log('bloco de código com cor');
\`\`\`

> Clique com o botão direito na barra lateral para criar, renomear, mover para a Lixeira.
`;

const WELCOME_MD_EN = `# Welcome to Morrow

*Organize today. Plan tomorrow.*

Everything here is a plain \`.md\` file in this folder. You can open it in any other editor.

## Shortcuts

| Shortcut | What it does |
| --- | --- |
| Ctrl+N | New note |
| Ctrl+P | Open a note by name |
| Ctrl+Shift+F | Search all notes |
| Ctrl+E | Switch between editing and reading |
| Ctrl+Shift+E | Editor and preview side by side |
| Ctrl+\\\\ | Show or hide the sidebar |
| Ctrl+B / Ctrl+I / Ctrl+K | Bold, italic, link |
| F2 | Rename the open note |

## Things that work

- [x] Saves on its own while you type
- [ ] Click a checkbox in reading mode to tick it
- Paste an image (Ctrl+V) and it goes to the \`anexos\` folder
- Obsidian-style links too: [[Welcome]]

## Reminders

Any task with a date becomes a reminder, and the app tells you with a Windows notification:

- [ ] Example reminder (@2030-01-01 09:00)
- [ ] Example that repeats (@2030-01-01 08:00) 🔁 every day

Easier: Ctrl+Shift+L in here, or **Ctrl+Alt+L from any program**. The calendar is on Ctrl+Shift+C.

\`\`\`js
console.log('code block with colors');
\`\`\`

> Right-click the sidebar to create, rename or move things to the Recycle Bin.
`;
const welcomeMd = () => (getLang() === 'en' ? WELCOME_MD_EN : WELCOME_MD);

// ---------- IPC ----------
let pendingFile = fileFromArgv(process.argv);

ipcMain.handle('app:init', async () => {
  const f = pendingFile;
  pendingFile = null;
  if (f && (!root || !isInside(f, root))) setRoot(path.dirname(f));
  return rootPayload(f);
});

ipcMain.handle('root:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: t('Escolha a pasta das notas'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  setRoot(r.filePaths[0]);
  return rootPayload();
});

ipcMain.handle('root:set', async (e, p) => {
  if (!fs.existsSync(p)) throw new Error(t('Essa pasta não existe mais'));
  setRoot(p);
  return rootPayload();
});

ipcMain.handle('root:default', async () => {
  // "Notas"/"Bem-vindo.md" in Portuguese, "Notes"/"Welcome.md" in English (only for a brand-new folder)
  const p = path.join(app.getPath('documents'), t('Notas'));
  await fsp.mkdir(p, { recursive: true });
  const welcome = path.join(p, `${t('Bem-vindo')}.md`);
  if (!fs.existsSync(welcome)) await fsp.writeFile(welcome, welcomeMd(), 'utf8');
  setRoot(p);
  return rootPayload(welcome);
});

ipcMain.handle('tree:get', async () => (root ? readTree(root) : []));

ipcMain.handle('file:read', async (e, p) => fsp.readFile(guard(p), 'utf8'));

ipcMain.handle('file:write', async (e, p, content) => {
  await fsp.writeFile(guard(p), String(content), 'utf8');
  return true;
});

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
  if (src === root) throw new Error(t('Não dá para renomear a pasta principal por aqui'));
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
  if (src === root) throw new Error(t('Não dá para mover a pasta principal'));
  if (isInside(dir, src)) throw new Error(t('Não dá para mover uma pasta para dentro dela mesma'));
  const dest = path.join(dir, path.basename(src));
  if (dest.toLowerCase() === src.toLowerCase()) return src;
  if (fs.existsSync(dest)) throw new Error(t('Já existe um item com esse nome lá'));
  await fsp.rename(src, dest);
  // reunião do Granola movida para a pasta de um cliente: aprende o domínio dela
  if (granola && dest.toLowerCase().endsWith('.md')) {
    const learned = granola.learnFromMove(dest);
    if (learned && learned.area && win && !win.isDestroyed()) win.webContents.send('granola:learned', learned);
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
  if (src === root) throw new Error(t('Não dá para apagar a pasta principal'));
  await shell.trashItem(src);
  return true;
});

ipcMain.handle('path:reveal', async (e, p) => {
  const abs = guard(p || root);
  if (abs === root) await shell.openPath(root); else shell.showItemInFolder(abs);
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

ipcMain.handle('file:openOutside', async (e, p) => openOutside(path.resolve(p)));

ipcMain.handle('search', async (e, query) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !root) return [];
  const files = await collectFiles(root, [], true);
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

ipcMain.handle('file:find', async (e, name, fromDir) => {
  if (!root) return null;
  if (!nameIndex) {
    nameIndex = new Map();
    for (const f of await collectFiles(root, [], false)) {
      const k = path.basename(f).toLowerCase();
      if (!nameIndex.has(k)) nameIndex.set(k, []);
      nameIndex.get(k).push(f);
    }
  }
  const list = nameIndex.get(path.basename(String(name)).toLowerCase()) || [];
  if (!list.length) return null;
  const near = fromDir && list.find(f => isInside(f, fromDir));
  return near || [...list].sort((a, b) => a.length - b.length)[0];
});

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

ipcMain.handle('menu:context', (e, items) => new Promise(resolve => {
  let chosen = null;
  const template = items.map(it => (it === '-' ? { type: 'separator' } : { label: it.label, enabled: it.enabled !== false, click: () => { chosen = it.id; } }));
  Menu.buildFromTemplate(template).popup({
    window: BrowserWindow.fromWebContents(e.sender),
    callback: () => setTimeout(() => resolve(chosen), 0),
  });
}));

ipcMain.handle('config:set', (e, key, value) => {
  config[key] = value;
  saveConfig();
});

// ---------- edição de linhas (lembretes) ----------
async function editLineOnDisk(file, line, expected, newText) {
  const text = await fsp.readFile(file, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const i = lines[line] === expected ? line : lines.indexOf(expected);
  if (i < 0) return false;
  if (newText == null) lines.splice(i, 1); else lines[i] = newText;
  await fsp.writeFile(file, lines.join(eol), 'utf8');
  if (reminders) await reminders.scanFile(file);
  return true;
}

ipcMain.handle('file:editLine', (e, p, line, expected, newText) => editLineOnDisk(guard(p), line, expected, newText));

ipcMain.handle('file:appendLine', async (e, p, text, header) => {
  const file = guard(p);
  let cur;
  try { cur = await fsp.readFile(file, 'utf8'); } catch { cur = header || ''; }
  const eol = cur.includes('\r\n') ? '\r\n' : '\n';
  if (cur && !/\n$/.test(cur)) cur += eol;
  await fsp.writeFile(file, cur + text + eol, 'utf8');
  if (reminders) await reminders.scanFile(file);
  return file;
});

ipcMain.handle('reminders:list', () => (reminders ? reminders.list().map(it => ({ ...it, snoozed: reminders.snoozedUntil(it.key) })) : []));
ipcMain.handle('reminders:snooze', (e, key, minutes) => reminders.snooze(key, minutes));
ipcMain.handle('reminders:dismiss', (e, key) => reminders.dismiss(key));
ipcMain.handle('settings:get', () => ({
  packaged: app.isPackaged,
  openAtLogin: loginEnabled(),
  closeToTray: config.closeToTray !== false,
  brief: (config.brief || {}).enabled !== false,
  briefTime: (config.brief || {}).time || '08:00',
  quickKey: QUICK_KEY.replace('CommandOrControl', 'Ctrl'),
  lang: getLang(),
  langPref: config.lang || 'auto',
}));
ipcMain.handle('settings:set', (e, key, value) => {
  if (key === 'openAtLogin') setLogin(!!value);
  if (key === 'closeToTray') { config.closeToTray = !!value; saveConfig(); }
  if (key === 'brief') { config.brief = { ...(config.brief || {}), enabled: !!value }; saveConfig(); }
  if (key === 'lang') {
    applyLang(value);
    saveConfigNow();
    // redraw the window in the new language (a reload from the page itself is blocked by will-navigate)
    setTimeout(() => { if (!e.sender.isDestroyed()) e.sender.reload(); }, 50);
  }
  updateTrayMenu();
});

ipcMain.handle('dialog:confirm', async (e, message, detail, okLabel) => {
  const r = await dialog.showMessageBox(win, {
    type: 'question', message, detail: detail || '', buttons: [okLabel || 'OK', t('Cancelar')], defaultId: 0, cancelId: 1, noLink: true,
  });
  return r.response === 0;
});

// ---------- janela ----------
function visibleBounds(b) {
  if (!b || b.x == null) return b;
  const ok = screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80;
  });
  return ok ? b : { width: b.width, height: b.height };
}

function createWindow() {
  const theme = config.theme || 'system';
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors) || (config.themeType === 'dark');
  win = new BrowserWindow({
    ...(visibleBounds(config.bounds) || { width: 1200, height: 800 }),
    minWidth: 560,
    minHeight: 360,
    show: false,
    title: 'Morrow',
    backgroundColor: config.themeBg || (dark ? '#13111B' : '#FBF7F2'),
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
      backgroundThrottling: !process.env.NOTAS_SMOKE,
    },
  });
  if (config.maximized) win.maximize();
  win.once('ready-to-show', () => {
    if (SMOKE) { win.setPosition(-4000, 0); win.showInactive(); } // teste: janela real, fora da tela
    else if (!startHidden) win.show();
  });
  win.loadFile(path.join(ROOT, 'src', 'renderer', 'index.html'));

  // Fechar a janela só esconde: o app fica na bandeja para avisar dos lembretes.
  win.on('close', e => {
    if (win.isVisible()) {
      config.maximized = win.isMaximized();
      if (!win.isMaximized() && !win.isMinimized()) config.bounds = win.getBounds();
    }
    saveConfigNow();
    if (!quitting && config.closeToTray !== false && tray) {
      e.preventDefault();
      win.hide();
      if (!config.trayHintShown && Notification.isSupported()) {
        new Notification({
          title: t('O Morrow continua aberto'),
          body: t('Ele fica no ícone perto do relógio para avisar dos lembretes. Para fechar de vez, clique nele com o botão direito e escolha Sair.'),
          icon: ICON,
        }).show();
        config.trayHintShown = true;
        saveConfig();
      }
    }
  });
  win.on('closed', () => { win = null; });

  const wc = win.webContents;
  wc.on('will-navigate', e => e.preventDefault());
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('context-menu', (e, params) => {
    const items = [];
    if (params.misspelledWord) {
      for (const s of params.dictionarySuggestions.slice(0, 6)) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
      if (!params.dictionarySuggestions.length) items.push({ label: t('Sem sugestões'), enabled: false });
      items.push({ label: t('Adicionar ao dicionário'), click: () => wc.session.addWordToSpellCheckerDictionary(params.misspelledWord) });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      items.push({ role: 'cut', label: t('Recortar') }, { role: 'copy', label: t('Copiar') }, { role: 'paste', label: t('Colar') },
        { type: 'separator' }, { role: 'selectAll', label: t('Selecionar tudo') });
    } else if (params.selectionText) {
      items.push({ role: 'copy', label: t('Copiar') });
    }
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  if (SMOKE) runSmoke(wc);
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  if (!SMOKE) win.show();
  win.focus();
}

function command(name, payload) {
  showWindow();
  const send = () => win.webContents.send('cmd', name, payload);
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', () => setTimeout(send, 300)); else send();
}

// ---------- lembretes: aviso, bandeja, iniciar com o Windows ----------
function describeWhen(it) {
  const d = new Date(it.at);
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const hhmm = it.time || '09:00';
  if (d.toDateString() === today.toDateString()) return t('Hoje, {time}', { time: hhmm });
  if (d.toDateString() === tomorrow.toDateString()) return t('Amanhã, {time}', { time: hhmm });
  return `${d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' })}, ${hhmm}`;
}

function fireReminder(it, snoozed) {
  console.log('[lembrete] disparou:', it.title);
  if (win && !win.isDestroyed()) {
    win.webContents.send('reminders:fired', it);
    if (!win.isFocused()) win.flashFrame(true);
  }
  if (!Notification.isSupported()) return;
  const note = path.basename(it.file, path.extname(it.file));
  const n = new Notification({
    title: `${snoozed ? '⏰ ' : ''}${it.title}`,
    body: `${describeWhen(it)}${it.recur ? ' · ' + recurLabel(it.recur) : ''} · ${note}\n${t('Clique para concluir ou adiar.')}`,
    icon: ICON,
    timeoutType: SMOKE ? 'default' : 'never',
  });
  liveNotes.add(n);
  n.on('show', () => console.log('[lembrete] notificação exibida:', it.title));
  n.on('failed', (e, err) => console.log('[lembrete] notificação falhou:', err));
  n.on('click', () => { command('reminder-alert', it); liveNotes.delete(n); });
  n.on('close', () => liveNotes.delete(n));
  n.show();
}

function advanceReminder(it, raw) {
  if (win && !win.isDestroyed() && !win.webContents.isLoading()) win.webContents.send('reminders:advance', it, raw);
  else editLineOnDisk(it.file, it.line, it.raw, raw).catch(() => {});
}

const loginEnabled = () => app.isPackaged && app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin;
function setLogin(v) {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: v, args: ['--hidden'] });
}

function trayImage() {
  const big = nativeImage.createFromPath(ICON);
  const img = nativeImage.createEmpty();
  for (const [scale, size] of [[1, 16], [1.25, 20], [1.5, 24], [2, 32]]) {
    img.addRepresentation({ scaleFactor: scale, buffer: big.resize({ width: size, height: size, quality: 'best' }).toPNG() });
  }
  return img;
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t('Abrir o Morrow'), click: showWindow },
    { label: t('Hoje'), click: () => command('today') },
    { label: t('Novo lembrete…  ({key})', { key: QUICK_KEY.replace('CommandOrControl', 'Ctrl') }), click: () => command('new-reminder') },
    { label: t('Calendário'), click: () => command('calendar') },
    { type: 'separator' },
    { label: t('Abrir junto com o Windows'), type: 'checkbox', checked: loginEnabled(), enabled: app.isPackaged, click: mi => { setLogin(mi.checked); updateTrayMenu(); } },
    { label: t('Fechar a janela deixa na bandeja'), type: 'checkbox', checked: config.closeToTray !== false, click: mi => { config.closeToTray = mi.checked; saveConfig(); } },
    { type: 'separator' },
    ...(updateState.state === 'available' ? [{ label: t('Nova versão {version} disponível…', { version: updateState.version }), click: () => { showWindow(); command('update'); } }] : [{ label: t('Procurar atualizações'), enabled: !!updater && updateState.state !== 'downloading', click: () => command('check-update') }]),
    { label: t('Sobre o Morrow'), click: () => { showWindow(); command('about'); } },
    { label: t('Sair'), click: () => { quitting = true; app.quit(); } },
  ]));
}

// app menu (Alt shows it); rebuilt when the language changes
function buildAppMenu() {
  const pref = config.lang || 'auto';
  // the window saves the open note and reloads in the new language
  const pick = id => command('set-lang', id);
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: t('Exibir'),
    submenu: [
      { role: 'zoomIn', label: t('Aumentar zoom'), accelerator: 'CmdOrCtrl+=' },
      { role: 'zoomOut', label: t('Diminuir zoom') },
      { role: 'resetZoom', label: t('Zoom normal') },
      { type: 'separator' },
      { role: 'togglefullscreen', label: t('Tela cheia') },
      { role: 'toggleDevTools', label: t('Ferramentas de desenvolvedor') },
      ...(app.isPackaged ? [] : [{ role: 'reload', label: t('Recarregar') }]),
      { type: 'separator' },
      {
        label: t('Idioma'),
        submenu: [
          { label: t('Automático (idioma do Windows)'), type: 'radio', checked: pref === 'auto', click: () => pick('auto') },
          { label: 'Português (Brasil)', type: 'radio', checked: pref === 'pt-BR', click: () => pick('pt-BR') },
          { label: 'English', type: 'radio', checked: pref === 'en', click: () => pick('en') },
        ],
      },
    ],
  }, {
    label: t('Ajuda'),
    submenu: [
      { label: t('Procurar atualizações'), click: () => command('check-update') },
      { label: t('Sobre o Morrow'), click: () => { showWindow(); command('about'); } },
    ],
  }]));
}

// language: config.lang is 'auto' (follows the system), 'pt-BR' or 'en'
function systemLocales() {
  try { const l = app.getPreferredSystemLanguages(); if (l && l.length) return l; } catch { /* older Electron */ }
  return [app.getLocale()];
}
function applyLang(pref) {
  if (pref !== undefined) config.lang = ['pt-BR', 'en'].includes(pref) ? pref : 'auto';
  // MORROW_LANG forces a language in local tests (smoke screenshots)
  const forced = !app.isPackaged && process.env.MORROW_LANG;
  setLang(resolveLang(forced || config.lang || 'auto', systemLocales()));
  if (app.isReady()) { buildAppMenu(); updateTrayMenu(); }
}
// the renderer asks for the language synchronously, before it draws anything
ipcMain.on('i18n:lang', e => { e.returnValue = getLang(); });

function createTray() {
  tray = new Tray(trayImage());
  tray.setToolTip('Morrow');
  tray.on('click', showWindow);
  updateTrayMenu();
}

// Roteiro de teste local: NOTAS_SMOKE=arquivo.json com [{ js, wait, shot }]
function runSmoke(wc) {
  wc.on('console-message', (...args) => {
    const ev = args[0];
    const msg = ev && ev.message !== undefined ? ev.message : args[2];
    console.log('[renderer]', msg);
  });
  wc.once('did-finish-load', async () => {
    const steps = JSON.parse(fs.readFileSync(process.env.NOTAS_SMOKE, 'utf8'));
    await new Promise(r => setTimeout(r, 900));
    for (const s of steps) {
      try {
        if (s.js) {
          const out = await wc.executeJavaScript(s.js, true);
          if (out !== undefined) console.log('[smoke]', JSON.stringify(out));
        }
        if (s.wait) await new Promise(r => setTimeout(r, s.wait));
        if (s.shot) {
          // janela oculta não redesenha sozinha: força um quadro novo antes do print
          wc.invalidate();
          await new Promise(r => setTimeout(r, 250));
          const img = await wc.capturePage();
          fs.writeFileSync(s.shot, img.toPNG());
          console.log('[smoke] shot', s.shot);
        }
      } catch (err) { console.log('[smoke] erro', err.message); }
    }
    app.quit();
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (e, argv) => {
    if (argv.includes('--hidden')) return;
    showWindow();
    const f = fileFromArgv(argv);
    if (f) openOutside(f);
  });

  app.whenReady().then(() => {
    migrateFromNotas();
    loadConfig();
    applyLang();
    reminders = new Reminders({
      statePath: path.join(app.getPath('userData'), 'lembretes-estado.json'),
      onFire: fireReminder,
      onAdvance: advanceReminder,
      onChange: () => { if (win && !win.isDestroyed()) win.webContents.send('reminders:changed'); },
    });
    reminders.start();
    setInterval(briefTick, 60000);
    granola = createGranola({
      userData: app.getPath('userData'),
      getRoot: () => root,
      getAreas: () => areas,
      safeStorage,
      openExternal: url => shell.openExternal(url),
      onStatus: s => { if (win && !win.isDestroyed()) win.webContents.send('granola:status', s); },
      version: app.getVersion(),
      // só em teste local, contra o servidor falso
      testAuth: !app.isPackaged && process.env.MORROW_GRANOLA_MCP ? { tokens: { access_token: 'teste', token_type: 'Bearer' }, email: 'lucas@gmail.com', plan: 'free' } : null,
    });
    issues = createIssues({
      userData: app.getPath('userData'),
      getRoot: () => root,
      getAreas: () => areas,
      safeStorage,
      openExternal: url => (SMOKE ? null : shell.openExternal(url)),
      copyText: t => clipboard.writeText(String(t)),
      onStatus: s => { if (win && !win.isDestroyed()) win.webContents.send('issues:status', s); },
      onChanged: issuesChanged,
      onAlerts: notifyAlerts,
      version: app.getVersion(),
    });
    ai = createAI({
      userData: app.getPath('userData'),
      safeStorage,
      // teste local: o "navegador" só segue o redirecionamento do servidor falso
      openExternal: url => (!app.isPackaged && process.env.MORROW_OPENAI_AUTH ? fetch(url).catch(() => {}) : shell.openExternal(url)),
      onStatus: s => { if (win && !win.isDestroyed()) win.webContents.send('ai:status', s); },
      version: app.getVersion(),
    });
    setInterval(() => syncIssues(true), 20 * 60 * 1000);
    setupUpdater();
    setInterval(syncAlerts, 5 * 60 * 1000);
    powerMonitor.on('resume', () => setTimeout(() => syncIssues(true), 20000));
    setInterval(syncGranola, 20 * 60 * 1000);
    powerMonitor.on('resume', () => setTimeout(syncGranola, 15000));
    if (config.root && fs.existsSync(config.root)) setRoot(config.root);
    createTray();
    if (!SMOKE) {
      try { globalShortcut.register(QUICK_KEY, () => command('new-reminder')); } catch { /* atalho ocupado */ }
    }
    try { session.defaultSession.setSpellCheckerLanguages(['pt-BR', 'en-US']); } catch { /* idioma indisponível */ }
    buildAppMenu();
    createWindow();
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); if (reminders) reminders.stop(); });

  app.on('window-all-closed', () => {
    if (watcher) try { watcher.close(); } catch {}
    saveConfigNow();
    app.quit();
  });
}
