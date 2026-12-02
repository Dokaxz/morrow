'use strict';
// IPC for app settings and small native pieces the window asks for: confirm dialogs and context menus.
const { app, ipcMain, dialog, Menu, BrowserWindow } = require('electron');
const { ctx, QUICK_KEY } = require('./context');
const { saveConfig, saveConfigNow } = require('./config');
const { applyLang } = require('./language');
const { loginEnabled, setLogin, updateTrayMenu } = require('./tray');
const { t, getLang } = require('../core/i18n');

ipcMain.handle('settings:get', () => ({
  packaged: app.isPackaged,
  openAtLogin: loginEnabled(),
  closeToTray: ctx.config.closeToTray !== false,
  brief: (ctx.config.brief || {}).enabled !== false,
  briefTime: (ctx.config.brief || {}).time || '08:00',
  quickKey: QUICK_KEY.replace('CommandOrControl', 'Ctrl'),
  lang: getLang(),
  langPref: ctx.config.lang || 'auto',
}));

ipcMain.handle('settings:set', (e, key, value) => {
  const config = ctx.config;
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

// any other config key the window keeps (theme, sidebar width, last files…)
ipcMain.handle('config:set', (e, key, value) => {
  ctx.config[key] = value;
  saveConfig();
});

ipcMain.handle('dialog:confirm', async (e, message, detail, okLabel) => {
  const r = await dialog.showMessageBox(ctx.win, {
    type: 'question', message, detail: detail || '', buttons: [okLabel || 'OK', t('Cancelar')], defaultId: 0, cancelId: 1, noLink: true,
  });
  return r.response === 0;
});

// native context menu built from [{ id, label, enabled }, '-'…]; resolves with the chosen id
ipcMain.handle('menu:context', (e, items) => new Promise(resolve => {
  let chosen = null;
  const template = items.map(it => (it === '-' ? { type: 'separator' } : { label: it.label, enabled: it.enabled !== false, click: () => { chosen = it.id; } }));
  Menu.buildFromTemplate(template).popup({
    window: BrowserWindow.fromWebContents(e.sender),
    callback: () => setTimeout(() => resolve(chosen), 0),
  });
}));
