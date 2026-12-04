// Coding agent sessions on this computer, read-only: what each Claude Code and Codex session is doing, per
// client area. Reads ~/.claude/projects and ~/.codex/sessions (never writes there), keeps byte offsets per
// file in .morrow/claude-sessions-cache.json and follows changes with folder watchers plus a periodic check.
// Each agent is turned on separately. Nothing leaves the machine.
// Parsing lives in src/core/claude-sessions.js and src/core/codex-sessions.js.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import core from '../core/claude-sessions.js';
import codex from '../core/codex-sessions.js';
import desktop from '../core/desktop-sessions.js';

const DAY = 24 * 3600 * 1000;
const KEEP_DAYS = 30; // sessions older than this are not read or listed
const CHECK_MS = 60 * 1000; // periodic check (the watcher can miss events)
const DEBOUNCE_MS = 1500;
// bump when the cached session state changes shape: old entries are read again
const CACHE_V = 3;
export const AGENT_IDS = ['claude', 'codex'];

export function defaultProjectsDir() {
  return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
}
export function defaultCodexHome() {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
}

// Codex keeps titles (and which threads are archived or belong to a subagent) in a SQLite index next to the
// conversations. Optional: its name and columns change between versions, so any failure just means "no titles".
let sqlite;
async function codexThreads(home) {
  try {
    if (sqlite === undefined) sqlite = await import('node:sqlite').catch(() => null);
    if (!sqlite) return null;
    const dbs = fs.readdirSync(home).map(n => /^state_(\d+)\.sqlite$/.exec(n)).filter(Boolean).sort((a, b) => b[1] - a[1]);
    if (!dbs.length) return null;
    const db = new sqlite.DatabaseSync(path.join(home, dbs[0][0]), { readOnly: true, timeout: 300 });
    try {
      const cols = new Set(db.prepare('PRAGMA table_info(threads)').all().map(r => r.name));
      if (!cols.has('id')) return null;
      const pick = ['name', 'title', 'git_branch', 'archived', 'agent_role', 'attached_thread_parent_id'].filter(c => cols.has(c));
      const out = new Map();
      for (const r of db.prepare(`SELECT id${pick.map(c => ', ' + c).join('')} FROM threads`).all()) {
        out.set(String(r.id).toLowerCase(), {
          title: String(r.name || r.title || '').replace(/\s+/g, ' ').trim().slice(0, 160),
          branch: typeof r.git_branch === 'string' ? r.git_branch : '',
          hidden: !!r.archived || !!r.agent_role || !!r.attached_thread_parent_id,
        });
      }
      try { for (const r of db.prepare('SELECT child_thread_id FROM thread_spawn_edges').all()) { const t = out.get(String(r.child_thread_id).toLowerCase()); if (t) t.hidden = true; } } catch { /* older index */ }
      return out;
    } finally { db.close(); }
  } catch { return null; }
}

export function createClaudeSessions({ getRoot, getAreas, isEnabled, projectsDir = defaultProjectsDir(), codexHome = defaultCodexHome(), desktopBases = desktop.desktopBases(), onChanged = () => {} }) {
  // isEnabled(agent): each agent is turned on separately
  const on = a => !!isEnabled(a);
  const anyOn = () => AGENT_IDS.some(on);
  const AG = {
    claude: { dir: projectsDir, list: dir => core.listSessionFiles(dir, { sinceMs: Date.now() - KEEP_DAYS * DAY }), scan: core.scanFile, watch: /\.jsonl$/ },
    codex: { dir: path.join(codexHome, 'sessions'), list: dir => codex.listSessionFiles(dir, { sinceMs: Date.now() - KEEP_DAYS * DAY }), scan: codex.scanFile, watch: /\.jsonl(\.zst)?$/ },
  };
  let files = new Map(); // path → { agent, size, mtimeMs, offset, state }
  let cacheRoot = null;
  let sessions = []; // summarized, newest first
  let watchers = {}, timer = null, debounce = null, running = null, again = false, saveTimer = null;
  let lastScan = null, error = null, threads = null;
  // the Claude desktop app's session files: which session was started from which (path → { size, mtimeMs, link })
  let links = new Map();
  function readDesktop() {
    const seen = new Set();
    for (const f of desktop.listDesktopFiles(desktopBases)) {
      seen.add(f.path);
      const prev = links.get(f.path);
      if (prev && prev.size === f.size && prev.mtimeMs === f.mtimeMs) continue;
      links.set(f.path, { size: f.size, mtimeMs: f.mtimeMs, link: desktop.readLink(f.path) });
    }
    for (const p of [...links.keys()]) if (!seen.has(p)) links.delete(p);
    return desktop.desktopTree([...links.values()].map(e => e.link));
  }

  // ---------- state per notes folder ----------
  const morrowDir = () => path.join(getRoot(), '.morrow');
  const stateFile = () => path.join(morrowDir(), 'claude-sessions.json');
  const cacheFile = () => path.join(morrowDir(), 'claude-sessions-cache.json');
  function loadState() {
    try { return { folders: {}, notes: {}, sessions: {}, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) }; } catch { return { folders: {}, notes: {}, sessions: {} }; }
  }
  function saveState(st) {
    fs.mkdirSync(morrowDir(), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(st, null, 2));
  }
  function loadCache() {
    const root = getRoot();
    if (cacheRoot === root) return;
    cacheRoot = root;
    files = new Map();
    try {
      const c = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
      if (c && c.v === CACHE_V && c.files) for (const [p, e] of Object.entries(c.files)) if (e && AG[e.agent]) files.set(p, e);
    } catch { /* first time */ }
  }
  function writeCache() {
    if (!getRoot() || cacheRoot !== getRoot()) return;
    try {
      if (!files.size) { fs.rmSync(cacheFile(), { force: true }); return; }
      fs.mkdirSync(morrowDir(), { recursive: true });
      fs.writeFileSync(cacheFile(), JSON.stringify({ v: CACHE_V, files: Object.fromEntries(files) }));
    } catch { /* the cache is only a speed-up */ }
  }
  function saveCacheSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeCache, 3000);
  }

  // ---------- scanning ----------
  async function scan() {
    if (!getRoot() || !anyOn()) return false;
    loadCache();
    const seen = new Set();
    let read = false, codexRead = false;
    for (const agent of AGENT_IDS) {
      if (!on(agent)) continue;
      for (const f of await AG[agent].list(AG[agent].dir)) {
        seen.add(f.path);
        const prev = files.get(f.path) || null;
        if (prev && prev.size === f.size && prev.mtimeMs === f.mtimeMs) continue;
        try {
          files.set(f.path, { ...(await AG[agent].scan(f.path, prev)), agent });
          read = true;
          if (agent === 'codex') codexRead = true;
        } catch { /* locked, half-written or removed: next time */ }
      }
    }
    for (const p of [...files.keys()]) if (!seen.has(p)) { files.delete(p); read = true; }
    if (on('codex') && (codexRead || !threads)) threads = (await codexThreads(codexHome)) || threads;
    const now = Date.now();
    const st = loadState();
    const areas = getAreas() || [];
    const known = new Set(areas.map(a => a.folder));
    const next = [];
    const tree = on('claude') ? readDesktop() : { parent: new Map(), info: new Map() };
    for (const [p, e] of files) {
      if (e.agent === 'codex' && e.state.sub) continue; // a subagent: its parent shows the work
      const id = e.agent === 'codex' ? (e.state.sessionId || codex.idOf(path.basename(p))).toLowerCase() : path.basename(p, '.jsonl');
      const th = e.agent === 'codex' && threads ? threads.get(id) : null;
      if (th && th.hidden) continue;
      if (th && th.title && !e.state.title) e.state.aiTitle = th.title;
      if (th && th.branch && !e.state.branch) e.state.branch = th.branch;
      // a compressed Codex file is a finished write: its date says when it was packed, not when Codex worked
      const s = core.summarize(id, e.state, { mtimeMs: /\.zst$/.test(p) ? 0 : e.mtimeMs, now });
      s.agent = e.agent;
      const byFolder = core.routeSession(s.cwd, st.folders);
      s.folderArea = byFolder && known.has(byFolder) ? byFolder : null;
      const own = (st.sessions || {})[s.id];
      s.ownArea = own && known.has(own) ? own : null;
      s.note = st.notes[s.id] || null;
      next.push(s);
    }
    // the area: chosen by hand for this session (one that works on a project from another client's folder),
    // else the one of the session it was started from in the Claude desktop app (shown nested under it there),
    // else its folder's
    const byId = new Map(next.map(s => [s.id.toLowerCase(), s]));
    const pick = a => (a && known.has(a) ? a : null);
    const areaOwn = id => (byId.has(id) ? byId.get(id).ownArea : pick((st.sessions || {})[id]));
    const areaByFolder = id => (byId.has(id) ? byId.get(id).folderArea : pick(core.routeSession((tree.info.get(id) || {}).cwd || '', st.folders)));
    for (const s of next) {
      const id = s.id.toLowerCase();
      const parent = s.agent === 'claude' ? tree.parent.get(id) : null;
      s.parent = parent || null;
      s.parentTitle = parent ? (byId.has(parent) ? byId.get(parent).title : (tree.info.get(parent) || {}).title || '') : null;
      s.parentArea = parent ? desktop.resolveArea(parent, { parent: tree.parent, areaOwn, areaByFolder }) : null;
      s.area = s.ownArea || s.parentArea || s.folderArea;
    }
    next.sort((a, b) => b.lastAt - a.lastAt);
    // what the window shows changed? (statuses also change with time alone: working → idle;
    // the activity time counts by the minute, so a busy session doesn't repaint the window every second)
    const sig = x => x.map(s => `${s.id}:${s.status}:${Math.floor(s.lastAt / 60000)}:${s.area}:${s.parent}:${s.note}:${s.title}:${s.question}`).join('|');
    const changed = sig(next) !== sig(sessions);
    sessions = next;
    lastScan = new Date().toISOString();
    error = null;
    writeNotes(st);
    if (read) saveCacheSoon();
    return changed;
  }

  function refresh() {
    if (running) { again = true; return running; }
    running = scan()
      .then(changed => { if (changed) onChanged(status()); })
      .catch(e => { error = String(e.message || e); onChanged(status()); })
      .finally(() => {
        running = null;
        if (again) { again = false; refresh(); }
      });
    return running;
  }

  // waits for the scan in progress and the one queued after it
  async function settle() {
    refresh();
    while (running) await running;
  }

  // ---------- "Where I left off" notes ----------
  function writeNotes(st) {
    const root = getRoot();
    let dirty = false;
    for (const s of sessions) {
      if (!st.notes[s.id] || !s.area) continue;
      try {
        const rel = st.notes[s.id] === true ? path.posix.join(s.area, core.agentOf(s).dir, core.noteFileName(s)) : st.notes[s.id];
        const file = path.join(root, rel);
        // only inside the area's own folder
        if (!path.resolve(file).toLowerCase().startsWith(path.resolve(root, s.area).toLowerCase() + path.sep)) continue;
        const content = core.sessionNote(s);
        let old = null;
        try { old = fs.readFileSync(file, 'utf8'); } catch { /* new */ }
        if (old !== content) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, content, 'utf8');
        }
        if (st.notes[s.id] !== rel) { st.notes[s.id] = rel; s.note = rel; dirty = true; }
      } catch { /* try again on the next change */ }
    }
    if (dirty) saveState(st);
  }

  // ---------- watching ----------
  function watch(agent) {
    try {
      const w = fs.watch(AG[agent].dir, { recursive: true }, (ev, name) => {
        if (name && !AG[agent].watch.test(String(name))) return;
        clearTimeout(debounce);
        debounce = setTimeout(refresh, DEBOUNCE_MS);
      });
      w.on('error', () => { try { w.close(); } catch { /* closed */ } if (watchers[agent] === w) delete watchers[agent]; });
      watchers[agent] = w;
    } catch { /* folder missing: the periodic check tries again */ }
  }
  function start() {
    stop();
    if (!anyOn()) return;
    for (const a of AGENT_IDS) if (on(a)) watch(a);
    timer = setInterval(() => { for (const a of AGENT_IDS) if (on(a) && !watchers[a]) watch(a); refresh(); }, CHECK_MS);
    refresh();
  }
  function stop() {
    clearTimeout(debounce);
    clearInterval(timer);
    timer = null;
    for (const w of Object.values(watchers)) { try { w.close(); } catch { /* closed */ } }
    watchers = {};
  }

  // ---------- what the window asks for ----------
  function status() {
    const st = getRoot() ? loadState() : { folders: {}, notes: {} };
    const agents = {};
    for (const a of AGENT_IDS) {
      let available = false;
      try { available = fs.statSync(AG[a].dir).isDirectory(); } catch { /* not installed here */ }
      agents[a] = { enabled: on(a), available, dir: AG[a].dir };
    }
    return {
      enabled: anyOn(),
      available: AGENT_IDS.some(a => agents[a].available),
      agents,
      projectsDir,
      lastScan,
      error,
      folders: st.folders,
      sessions: anyOn() ? sessions.filter(s => on(s.agent)).map(s => ({ ...s, choices: core.folderChoices(s.cwd, os.homedir()) })) : [],
    };
  }

  // turns one agent on or off; off forgets what Morrow kept from its sessions (the cache holds their text)
  async function setEnabled(on_, agent = 'claude') {
    if (!AG[agent]) throw new Error('unknown agent');
    stop();
    if (!on_) {
      loadCache();
      for (const [p, e] of [...files]) if (e.agent === agent) files.delete(p);
      sessions = sessions.filter(s => s.agent !== agent);
      if (agent === 'codex') threads = null;
      clearTimeout(saveTimer);
      writeCache();
    }
    start();
    if (anyOn()) await settle();
    return status();
  }

  // a working folder (and everything under it) belongs to an area; area null removes the rule
  async function assign(folder, area) {
    if (!getRoot()) throw new Error('no folder');
    const st = loadState();
    const key = core.normFolder(folder);
    if (!key) return status();
    for (const f of Object.keys(st.folders)) if (core.normFolder(f) === key) delete st.folders[f];
    if (area) st.folders[String(folder).replace(/[\\/]+$/, '')] = String(area);
    saveState(st);
    await settle();
    return status();
  }

  // one session in an area regardless of its folder; area null goes back to the folder's area
  async function assignSession(id, area) {
    if (!getRoot()) throw new Error('no folder');
    const st = loadState();
    st.sessions = st.sessions || {};
    if (area) st.sessions[String(id)] = String(area); else delete st.sessions[String(id)];
    saveState(st);
    await settle();
    return status();
  }

  // keeps (or stops keeping) the "Where I left off" note of a session; the note itself stays in the area
  async function setNote(id, on_) {
    if (!getRoot()) throw new Error('no folder');
    const st = loadState();
    if (on_) st.notes[id] = st.notes[id] || true; else delete st.notes[id];
    saveState(st);
    await settle();
    const s = sessions.find(x => x.id === id);
    return { ...status(), file: s && s.note && typeof s.note === 'string' ? path.join(getRoot(), s.note) : null };
  }

  return { start, stop, refresh, status, setEnabled, assign, assignSession, setNote };
}
