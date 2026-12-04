'use strict';
// Shared state of the main process. Every module reads and writes it through `ctx`
// (always `ctx.win`, `ctx.config`… at call time, never copied into a local at load time).
const path = require('path');
const { app } = require('electron');

// repository root (the app folder once installed): assets/, build/ and dist/ live there
const ROOT = path.join(__dirname, '..', '..');
const ICON = path.join(ROOT, 'build', 'icon.png');
// local test script: NOTAS_SMOKE=steps.json (see src/main/smoke.js)
const SMOKE = !app.isPackaged && !!process.env.NOTAS_SMOKE;
const START_HIDDEN = process.argv.includes('--hidden');
const QUICK_KEY = 'CommandOrControl+Alt+L';

const ctx = {
  win: null, // the BrowserWindow (src/main/window.js)
  tray: null, // src/main/tray.js
  quitting: false, // true when the app is really closing (not just hiding to the tray)
  config: {}, // config.json (src/main/config.js)
  root: null, // the notes folder (src/main/vault.js)
  areas: [], // one per client (src/main/areas.js)
  reminders: null, // src/core/reminders/scheduler.js
  granola: null, // integrations (src/main/integrations.js)
  issues: null,
  ai: null,
  claudeSessions: null, // Claude Code and Codex sessions on this computer (read-only)
};

// Windows notifications are kept here while visible, or the garbage collector drops their click handlers
const liveNotes = new Set();

// sends to the window, if it is open
function send(channel, ...args) {
  if (ctx.win && !ctx.win.isDestroyed()) ctx.win.webContents.send(channel, ...args);
}

module.exports = { ctx, ROOT, ICON, SMOKE, START_HIDDEN, QUICK_KEY, liveNotes, send };
