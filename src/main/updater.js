'use strict';
// ---------- atualização automática (releases do GitHub, via electron-updater) ----------
// Only checks: the new version is downloaded when the person clicks "Download and install", and the
// app restarts into it. MORROW_UPDATE_URL points to a local feed in tests.
const { app, ipcMain } = require('electron');
const { ctx, send } = require('./context');
const { saveConfig } = require('./config');
const { t, getLang } = require('../core/i18n');

let updater = null;
let updateState = { state: 'idle' };
let updateNotesRaw = null; // release notes as they came; shown in the current language

// the window gets the notes in the language it is showing (it may change after the update was found)
const updatePayload = () => ({ ...updateState, notes: updateNotesRaw == null ? updateState.notes : releaseNotesText(updateNotesRaw, getLang()) });

function sendUpdate(patch) {
  updateState = { ...updateState, ...patch };
  send('update:status', updatePayload());
  try { require('./tray').updateTrayMenu(); } catch { /* bandeja ainda não existe */ }
}

// What changed, as text, from the release notes (HTML). Since 0.15.2 each CHANGELOG section has the
// English part ("### New" / "### Fixes") first and the Portuguese part ("### Novidades" /
// "### Correções") last; the Portuguese part is last so apps up to 0.14 (which cut from the first
// "Novidades"/"Correções") show only Portuguese. Older releases have only one of the two.
function releaseNotesText(notes, lang = 'pt-BR') {
  let text = Array.isArray(notes) ? notes.map(n => n.note || '').join('\n') : String(notes || '');
  text = text.replace(/<h\d[^>]*>/gi, '\n\n### ').replace(/<\/h\d>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '- ').replace(/<\/li>/gi, '\n').replace(/<\/(ul|ol|p)>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)>/gi, '**').replace(/<\/(strong|b)>/gi, '**').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  text = text.replace(/(\*\*)?Full Changelog[\s\S]*$/i, '');
  const pt = text.search(/### (Novidades|Correções)/);
  const en = text.search(/### (New|Fixes)\b/);
  if (lang === 'en' && en >= 0) text = text.slice(en, pt > en ? pt : undefined);
  else if (pt >= 0) text = text.slice(pt);
  else if (en >= 0) text = text.slice(en);
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  return text.slice(0, 1200);
}

// '0.15.2' > '0.15.1'
function isNewer(a, b) {
  const pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

const firstLine = e => String((e && e.message) || e).split('\n')[0].slice(0, 200);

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
    ctx.quitting = true;
    setTimeout(() => updater.quitAndInstall(true, true), 1200);
  });
  updater.on('error', err => sendUpdate({ state: ['downloading', 'available'].includes(updateState.state) ? 'available' : 'error', error: firstLine(err) }));
  const check = () => { if (ctx.config.autoUpdate === false || ['available', 'downloading', 'ready'].includes(updateState.state)) return; updater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 15000);
  setInterval(check, 4 * 3600e3);
}

ipcMain.handle('update:status', () => ({ ...updatePayload(), current: app.getVersion(), enabled: !!updater, auto: ctx.config.autoUpdate !== false }));
ipcMain.handle('update:check', async () => {
  if (!updater) return { ok: false, error: t('A atualização automática só funciona no app instalado.') };
  try {
    const r = await updater.checkForUpdates();
    const version = r && r.updateInfo && r.updateInfo.version;
    // newer than the installed one? (the 'update-available' event also fills updateState)
    const available = updateState.state === 'available' || isNewer(version, app.getVersion());
    return { ok: true, version, current: app.getVersion(), available };
  } catch (e) { return { ok: false, error: firstLine(e) }; }
});
// baixa a versão nova (só quando a pessoa pede) e reinicia nela ao terminar
ipcMain.handle('update:install', async () => {
  if (!updater || !['available', 'error'].includes(updateState.state)) return false;
  sendUpdate({ state: 'downloading', percent: 0, error: null });
  try { await updater.downloadUpdate(); return true; } catch (e) { sendUpdate({ state: 'available', error: firstLine(e) }); return false; }
});
ipcMain.handle('update:setAuto', (e, on) => { ctx.config.autoUpdate = !!on; saveConfig(); return true; });

module.exports = {
  setupUpdater,
  releaseNotesText,
  isNewer,
  getUpdateState: () => updateState,
  hasUpdater: () => !!updater,
};
