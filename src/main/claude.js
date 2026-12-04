'use strict';
// Claude (MCP): which areas Claude can read or change, the button that adds Morrow's MCP server to
// Claude Code, and the list of what Claude changed. The server itself is src/mcp (dist/mcp.js).
// The areas and the list live in the notes folder (.morrow/claude.json and claude-log.jsonl), not in
// config.json: why in src/core/claude-access.js.
const { app, ipcMain, clipboard } = require('electron');
const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { ctx, ROOT, SMOKE } = require('./context');
const { saveConfigNow } = require('./config');
const { t } = require('../core/i18n');
const claudeAccess = require('../core/claude-access');

const NAME = 'morrow';

// how any MCP client starts the server: Morrow's own executable running as Node, told the notes folder
function serverConfig() {
  return {
    command: process.execPath,
    args: [path.join(ROOT, 'dist', 'mcp.js'), ...(ctx.root ? ['--root', ctx.root] : []), '--data', app.getPath('userData')],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  };
}

// ---------- Claude Code ----------
function claudeExe() {
  const dirs = [path.join(os.homedir(), '.local', 'bin'), ...String(process.env.PATH || '').split(path.delimiter)];
  for (const d of dirs) {
    // only the .exe: a .cmd (old npm install) would need a shell, so there the person copies the command
    const p = d && path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude');
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}
const claudeConfigFile = () => path.join(process.env.CLAUDE_CONFIG_DIR || os.homedir(), '.claude.json');

// what Claude Code has registered (src/core/claude-access.js registrationState)
function registered() {
  try {
    return claudeAccess.registrationState((JSON.parse(fs.readFileSync(claudeConfigFile(), 'utf8')).mcpServers || {})[NAME], serverConfig());
  } catch { return false; }
}
// for the window: false, 'ok' or 'old' (points to another Morrow or to another notes folder)
const codeState = () => { const r = registered(); return r === 'folder' ? 'old' : r; };

function runClaude(args) {
  const exe = claudeExe();
  if (!exe) return Promise.reject(new Error(t('Não achei o Claude Code neste computador. Copie a configuração e adicione à mão.')));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  return new Promise((resolve, reject) => {
    execFile(exe, args, { timeout: 30000, windowsHide: true, env, cwd: os.homedir() }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || stdout || err.message).trim().slice(0, 300))); else resolve(stdout);
    });
  });
}
async function connectCode() {
  const c = serverConfig();
  if (registered()) await runClaude(['mcp', 'remove', NAME, '-s', 'user']);
  await runClaude(['mcp', 'add', NAME, '-s', 'user', '-e', 'ELECTRON_RUN_AS_NODE=1', '--', c.command, ...c.args]);
}

// ---------- access per area ----------
const access = () => (ctx.root ? claudeAccess.readAccess(ctx.root, ctx.config) : {});
function setAccess(key, level) {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  claudeAccess.setLevel(ctx.root, key, level, ctx.config); // the server reads it on its next call
}

// ---------- what Claude changed ----------
const history = () => (ctx.root ? claudeAccess.readLog(ctx.root, 30) : [])
  .map(x => ({ at: x.at, tool: x.tool, summary: x.summary, before: x.before || '', file: path.join(ctx.root, x.path) }));

// ---------- on opening a notes folder ----------
// brings the areas and the list from the old place (once per folder) and, when Claude Code has this
// Morrow registered for another folder (or in the old form, without --root), points it to this one
let following = null;
function followRoot() {
  if (!ctx.root) return;
  try {
    const legacy = claudeAccess.legacyLogFiles(app.getPath('userData'));
    if (claudeAccess.migrate(ctx.root, ctx.config, legacy)) saveConfigNow();
  } catch (e) { console.error('claude migrate', e); }
  if (SMOKE || following || registered() !== 'folder') return;
  following = connectCode().catch(e => console.error('claude follow folder', e)).finally(() => { following = null; });
}

const status = () => ({ code: codeState(), installed: !!claudeExe(), access: access(), history: history() });

ipcMain.handle('claude:status', () => status());
ipcMain.handle('claude:setAccess', (e, key, level) => { setAccess(String(key), level); return status(); });
ipcMain.handle('claude:connect', async () => {
  try { await connectCode(); return { ok: true, ...status() }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('claude:disconnect', async () => {
  try { await runClaude(['mcp', 'remove', NAME, '-s', 'user']); return { ok: true, ...status() }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('claude:copyConfig', () => { clipboard.writeText(JSON.stringify({ mcpServers: { [NAME]: serverConfig() } }, null, 2)); });

module.exports = { followRoot };
