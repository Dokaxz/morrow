'use strict';
// Tray icon (next to the clock) and its menu; "start with Windows".
const { app, Menu, Tray, nativeImage } = require('electron');
const { ctx, ICON, QUICK_KEY } = require('./context');
const { saveConfig } = require('./config');
const { showWindow, command } = require('./window');
const { t } = require('../core/i18n');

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
  if (!ctx.tray) return;
  const { getUpdateState, hasUpdater } = require('./updater');
  const update = getUpdateState();
  ctx.tray.setContextMenu(Menu.buildFromTemplate([
    { label: t('Abrir o Morrow'), click: showWindow },
    { label: t('Hoje'), click: () => command('today') },
    { label: t('Novo lembrete…  ({key})', { key: QUICK_KEY.replace('CommandOrControl', 'Ctrl') }), click: () => command('new-reminder') },
    { label: t('Calendário'), click: () => command('calendar') },
    { type: 'separator' },
    { label: t('Abrir junto com o Windows'), type: 'checkbox', checked: loginEnabled(), enabled: app.isPackaged, click: mi => { setLogin(mi.checked); updateTrayMenu(); } },
    { label: t('Fechar a janela deixa na bandeja'), type: 'checkbox', checked: ctx.config.closeToTray !== false, click: mi => { ctx.config.closeToTray = mi.checked; saveConfig(); } },
    { type: 'separator' },
    ...(update.state === 'available'
      ? [{ label: t('Nova versão {version} disponível…', { version: update.version }), click: () => { showWindow(); command('update'); } }]
      : [{ label: t('Procurar atualizações'), enabled: hasUpdater() && update.state !== 'downloading', click: () => command('check-update') }]),
    { label: t('Sobre o Morrow'), click: () => { showWindow(); command('about'); } },
    { label: t('Sair'), click: () => { ctx.quitting = true; app.quit(); } },
  ]));
}

function createTray() {
  ctx.tray = new Tray(trayImage());
  ctx.tray.setToolTip('Morrow');
  ctx.tray.on('click', showWindow);
  updateTrayMenu();
}

module.exports = { createTray, updateTrayMenu, loginEnabled, setLogin };
