'use strict';
// config.json in the app's data folder: window size, notes folder, theme, language, toggles.
const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const { ctx } = require('./context');

const configPath = () => path.join(app.getPath('userData'), 'config.json');

function loadConfig() {
  try { ctx.config = JSON.parse(fs.readFileSync(configPath(), 'utf8')) || {}; } catch { ctx.config = {}; }
}

let configTimer = null;
function saveConfig() { clearTimeout(configTimer); configTimer = setTimeout(saveConfigNow, 300); }
function saveConfigNow() {
  clearTimeout(configTimer);
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(ctx.config, null, 2));
  } catch (e) { console.error('config', e); }
}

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

module.exports = { loadConfig, saveConfig, saveConfigNow, migrateFromNotas, configPath };
