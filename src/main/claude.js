'use strict';
// Claude (MCP): which areas Claude can read or change, the button that adds Morrow's MCP server to
// Claude Code, and the list of what Claude changed. The server itself is src/mcp (dist/mcp.js).
const { app, ipcMain, clipboard } = require('electron');
const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { ctx, ROOT } = require('./context');
const { saveConfigNow } = require('./config');
const { t } = require('../core/i18n');

const NAME = 'morrow';
const LEVELS = ['read', 'write'];

// how any MCP client starts the server: Morrow's own executable running as Node
function serverConfig() {
  return {
    command: process.execPath,
    args: [path.join(ROOT, 'dist', 'mcp.js'), '--data', app.getPath('userData')],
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

// what Claude Code has registered: false, 'ok' or 'old' (points to another Morrow)
function codeState() {
  try {
    const s = (JSON.parse(fs.readFileSync(claudeConfigFile(), 'utf8')).mcpServers || {})[NAME];
    if (!s) return false;
    const want = serverConfig();
    return s.command === want.command && JSON.stringify(s.args) === JSON.stringify(want.args) ? 'ok' : 'old';
  } catch { return false; }
}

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
  if (codeState()) await runClaude(['mcp', 'remove', NAME, '-s', 'user']);
  await runClaude(['mcp', 'add', NAME, '-s', 'user', '-e', 'ELECTRON_RUN_AS_NODE=1', '--', c.command, ...c.args]);
}

// ---------- access per area ----------
const rootKey = () => String(ctx.root || '').toLowerCase();
const access = () => (ctx.config.claudeAreas || {})[rootKey()] || {};
function setAccess(key, level) {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  const cur = { ...access() };
  if (LEVELS.includes(level)) cur[key] = level; else delete cur[key];
  ctx.config.claudeAreas = { ...(ctx.config.claudeAreas || {}), [rootKey()]: cur };
  saveConfigNow(); // the server reads config.json on its next call
}

// ---------- what Claude changed ----------
function history() {
  try {
    const lines = fs.readFileSync(path.join(app.getPath('userData'), 'claude-log.jsonl'), 'utf8').trim().split('\n').slice(-300);
    return lines.map(l => { try { return JSON.parse(l); } catch { return null; } })
      .filter(x => x && ctx.root && String(x.root).toLowerCase() === rootKey())
      .reverse().slice(0, 30)
      .map(x => ({ at: x.at, tool: x.tool, summary: x.summary, before: x.before || '', file: path.join(ctx.root, x.path) }));
  } catch { return []; }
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
