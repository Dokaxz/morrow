'use strict';
// The app window: creation, position, close-to-tray, the text context menu, and command() to
// tell the window to do something (open Today, a reminder, the About dialog…).
const { BrowserWindow, Menu, Notification, nativeTheme, screen, shell } = require('electron');
const path = require('path');
const { ctx, ROOT, ICON, SMOKE, START_HIDDEN } = require('./context');
const { saveConfig, saveConfigNow } = require('./config');
const { t } = require('../core/i18n');

// a saved position that is off every screen (monitor unplugged) is dropped
function visibleBounds(b) {
  if (!b || b.x == null) return b;
  const ok = screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80;
  });
  return ok ? b : { width: b.width, height: b.height };
}

function createWindow() {
  const config = ctx.config;
  const theme = config.theme || 'system';
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors) || (config.themeType === 'dark');
  const win = new BrowserWindow({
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
  ctx.win = win;
  if (config.maximized) win.maximize();
  win.once('ready-to-show', () => {
    if (SMOKE) { win.setPosition(-4000, 0); win.showInactive(); } // teste: janela real, fora da tela
    else if (!START_HIDDEN) win.show();
  });
  win.loadFile(path.join(ROOT, 'src', 'renderer', 'index.html'));

  // Fechar a janela só esconde: o app fica na bandeja para avisar dos lembretes.
  win.on('close', e => {
    const cfg = ctx.config;
    if (win.isVisible()) {
      cfg.maximized = win.isMaximized();
      if (!win.isMaximized() && !win.isMinimized()) cfg.bounds = win.getBounds();
    }
    saveConfigNow();
    if (!ctx.quitting && cfg.closeToTray !== false && ctx.tray) {
      e.preventDefault();
      win.hide();
      if (!cfg.trayHintShown && Notification.isSupported()) {
        new Notification({
          title: t('O Morrow continua aberto'),
          body: t('Ele fica no ícone perto do relógio para avisar dos lembretes. Para fechar de vez, clique nele com o botão direito e escolha Sair.'),
          icon: ICON,
        }).show();
        cfg.trayHintShown = true;
        saveConfig();
      }
    }
  });
  win.on('closed', () => { if (ctx.win === win) ctx.win = null; });
  // coming back to the window brings the issues and PRs up to date (at most every 3 minutes)
  win.on('focus', () => require('./integrations').syncIssuesIfStale());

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

  if (SMOKE) require('./smoke').runSmoke(wc);
  return win;
}

function showWindow() {
  if (!ctx.win || ctx.win.isDestroyed()) createWindow();
  const win = ctx.win;
  if (win.isMinimized()) win.restore();
  if (!SMOKE) win.show();
  win.focus();
}

// shows the window and sends it a command (see api.onCommand in the renderer)
function command(name, payload) {
  showWindow();
  const wc = ctx.win.webContents;
  const go = () => wc.send('cmd', name, payload);
  if (wc.isLoading()) wc.once('did-finish-load', () => setTimeout(go, 300)); else go();
}

module.exports = { createWindow, showWindow, command };
