'use strict';
// What Claude may see in a notes folder and what it changed there, kept inside the folder itself
// (<notes folder>/.morrow/claude.json and claude-log.jsonl). No Electron: used by the app (src/main/claude.js)
// and by the MCP server (src/mcp).
//
// Why inside the notes folder and not in the app's data folder (%APPDATA%\Morrow): the MCP server runs
// as a child of the Claude app, and on Windows the Store (MSIX) build of Claude sees its own copy of
// %APPDATA%. Its writes land in %LOCALAPPDATA%\Packages\<package>\LocalCache\Roaming, and its reads prefer
// that copy when it exists. So the server and the app would each read and write a different config.json
// and log. The notes folder is a normal folder: both see the same files.
const path = require('path');
const fs = require('fs');

const DIR = '.morrow';
const ACCESS_FILE = 'claude.json';
const LOG_FILE = 'claude-log.jsonl';
const LOCK_FILE = 'claude.lock';
const LEVELS = ['read', 'write'];
const LOG_MAX = 2 * 1024 * 1024;
const LOG_KEEP = 300;

const fileIn = (root, name) => path.join(root, DIR, name);
// the key the old versions used in config.claudeAreas
const rootKey = root => path.resolve(String(root || '')).toLowerCase();

function cleanAreas(areas) {
  const out = {};
  for (const [k, v] of Object.entries(areas && typeof areas === 'object' ? areas : {})) if (LEVELS.includes(v)) out[k] = v;
  return out;
}

// areas shared with Claude: { <area folder or __geral__>: 'read' | 'write' }.
// Before the first open of this version the folder has no claude.json yet: then the old place
// (config.claudeAreas of the app) still counts. A claude.json that exists but can't be read shares nothing.
function readAccess(root, legacyConfig) {
  const file = fileIn(root, ACCESS_FILE);
  if (fs.existsSync(file)) {
    try { return cleanAreas(JSON.parse(fs.readFileSync(file, 'utf8')).areas); } catch { return {}; }
  }
  return cleanAreas(((legacyConfig && legacyConfig.claudeAreas) || {})[rootKey(root)]);
}

function writeAccess(root, areas) {
  const file = fileIn(root, ACCESS_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ areas: cleanAreas(areas) }, null, 2));
  fs.renameSync(tmp, file); // the server never reads half a file
}

function setLevel(root, key, level, legacyConfig) {
  const cur = { ...readAccess(root, legacyConfig) };
  if (LEVELS.includes(level)) cur[key] = level; else delete cur[key];
  writeAccess(root, cur);
  return cur;
}

// ---------- what Claude changed ----------
const parseLines = s => String(s || '').split('\n').map(l => { try { return l.trim() ? JSON.parse(l) : null; } catch { return null; } }).filter(x => x && x.at);

function appendLog(root, entry) {
  const file = fileIn(root, LOG_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.statSync(file).size > LOG_MAX) {
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').trim().split('\n').slice(-LOG_KEEP).join('\n') + '\n');
  }
  fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

// newest first
function readLog(root, limit = 30) {
  try { return parseLines(fs.readFileSync(fileIn(root, LOG_FILE), 'utf8')).slice(-LOG_KEEP).reverse().slice(0, limit); } catch { return []; }
}

// ---------- moving from the app's data folder ----------
// logs the old versions wrote: the app's own and the copies the Store build of an MCP client made
// (%LOCALAPPDATA%\Packages\<package>\LocalCache\Roaming\<app folder>\claude-log.jsonl)
function legacyLogFiles(userData, localAppData = process.env.LOCALAPPDATA) {
  const out = [path.join(userData, LOG_FILE)];
  if (localAppData) {
    const pkgs = path.join(localAppData, 'Packages');
    let names = [];
    try { names = fs.readdirSync(pkgs); } catch { /* not Windows, or no packages */ }
    for (const n of names) out.push(path.join(pkgs, n, 'LocalCache', 'Roaming', path.basename(userData), LOG_FILE));
  }
  return out.filter(f => fs.existsSync(f));
}

// entries of this folder from the old logs, merged with what is already in the folder's log
function mergeLogs(root, current, legacy) {
  const key = rootKey(root);
  const seen = new Set();
  const out = [];
  for (const e of [...current, ...legacy.filter(x => x.root && rootKey(x.root) === key)]) {
    const { root: _drop, ...rest } = e;
    const id = `${rest.at}|${rest.tool}|${rest.path}|${rest.summary}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(rest);
  }
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-LOG_KEEP);
}

// Once per notes folder, on opening it: brings its shared areas out of config.claudeAreas and its
// entries out of the old logs. Returns true when config changed (the caller saves it).
function migrate(root, config, legacyLogs = []) {
  if (!root || fs.existsSync(fileIn(root, ACCESS_FILE))) return false;
  const key = rootKey(root);
  const areas = ((config && config.claudeAreas) || {})[key];
  const legacy = [];
  for (const f of legacyLogs) { try { legacy.push(...parseLines(fs.readFileSync(f, 'utf8'))); } catch { /* unreadable: skip */ } }
  const logFile = fileIn(root, LOG_FILE);
  let current = [];
  try { current = parseLines(fs.readFileSync(logFile, 'utf8')); } catch { /* none yet */ }
  const merged = mergeLogs(root, current, legacy);
  if (merged.length > current.length) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.writeFileSync(logFile, merged.map(e => JSON.stringify(e)).join('\n') + '\n');
  }
  writeAccess(root, areas); // also marks the folder as moved
  if (!areas) return false;
  const rest = { ...config.claudeAreas };
  delete rest[key];
  if (Object.keys(rest).length) config.claudeAreas = rest; else delete config.claudeAreas;
  return true;
}

// ---------- how the MCP server is started ----------
// mcp.js --root <notes folder> [--data <app data folder>]. Old registrations pass only --data.
function parseServerArgs(argv) {
  const get = name => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : ''; };
  return { root: get('--root'), data: get('--data') };
}

// how a registered server ({ command, args }) compares with the one this Morrow would register:
// false (none), 'ok', 'folder' (this same Morrow, but another notes folder or the old form without --root:
// the app may fix it by itself) or 'old' (another installation of Morrow: left alone)
function registrationState(registered, wanted) {
  if (!registered) return false;
  const args = registered.args || [];
  if (registered.command !== wanted.command || args[0] !== wanted.args[0]) return 'old';
  return JSON.stringify(args) === JSON.stringify(wanted.args) ? 'ok' : 'folder';
}

module.exports = {
  DIR, ACCESS_FILE, LOG_FILE, LOCK_FILE, LEVELS, fileIn, rootKey,
  readAccess, writeAccess, setLevel, appendLog, readLog, legacyLogFiles, mergeLogs, migrate, parseServerArgs, registrationState,
};
