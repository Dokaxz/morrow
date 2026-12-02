'use strict';
// App language: config.lang is 'auto' (follows the system), 'pt-BR' or 'en'. See src/core/i18n.
const { app, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { ctx } = require('./context');
const { setLang, getLang, resolveLang } = require('../core/i18n');

// A language picked by hand also sets Chromium's locale (date and time inputs); 'auto' keeps the
// system locale. It has to run before the app is ready, so config.json is read directly here.
function setChromiumLocale() {
  try {
    const pref = (!app.isPackaged && process.env.MORROW_LANG) || JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8')).lang;
    if (pref === 'en' || pref === 'pt-BR') app.commandLine.appendSwitch('lang', pref === 'en' ? 'en-US' : 'pt-BR');
  } catch { /* no config yet: follow the system */ }
}

function systemLocales() {
  try { const l = app.getPreferredSystemLanguages(); if (l && l.length) return l; } catch { /* older Electron */ }
  return [app.getLocale()];
}

// sets the language from config (or from `pref`, saved to config) and rebuilds the menus
function applyLang(pref) {
  if (pref !== undefined) ctx.config.lang = ['pt-BR', 'en'].includes(pref) ? pref : 'auto';
  // MORROW_LANG forces a language in local tests (smoke screenshots)
  const forced = !app.isPackaged && process.env.MORROW_LANG;
  setLang(resolveLang(forced || ctx.config.lang || 'auto', systemLocales()));
  if (app.isReady()) {
    require('./menu').buildAppMenu();
    require('./tray').updateTrayMenu();
  }
}

// the renderer asks for the language synchronously, before it draws anything
ipcMain.on('i18n:lang', e => { e.returnValue = getLang(); });

module.exports = { setChromiumLocale, applyLang };
