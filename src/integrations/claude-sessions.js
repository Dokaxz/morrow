// Claude Code sessions on this computer, read-only: what each one is doing, per client area.
// Reads ~/.claude/projects (never writes there), keeps byte offsets per file in .morrow/claude-sessions-cache.json
// and follows changes with a folder watcher plus a periodic check. Nothing leaves the machine.
// Parsing lives in src/core/claude-sessions.js.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import core from '../core/claude-sessions.js';

const DAY = 24 * 3600 * 1000;
const KEEP_DAYS = 30; // sessions older than this are not read or listed
const CHECK_MS = 60 * 1000; // periodic check (the watcher can miss events)
const DEBOUNCE_MS = 1500;
// folder created inside each area for the "Where I left off" notes (a data path: same in every language)
const NOTES_DIR = 'Claude';
// bump when the cached session state changes shape: old entries are read again
const CACHE_V = 2;

export function defaultProjectsDir() {
  return path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
}

export function createClaudeSessions({ getRoot, getAreas, isEnabled, projectsDir = defaultProjectsDir(), onChanged = () => {} }) {
  let files = new Map(); // path → { size, mtimeMs, offset, state }
  let cacheRoot = null;
  let sessions = []; // summarized, newest first
  let watcher = null, timer = null, debounce = null, running = null, again = false, saveTimer = null;
  let lastScan = null, error = null;

  // ---------- state per notes folder ----------
  const morrowDir = () => path.join(getRoot(), '.morrow');
  const stateFile = () => path.join(morrowDir(), 'claude-sessions.json');
  const cacheFile = () => path.join(morrowDir(), 'claude-sessions-cache.json');
  function loadState() {
    try { return { folders: {}, notes: {}, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) }; } catch { return { folders: {}, notes: {} }; }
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
      if (c && c.v === CACHE_V && c.files) for (const [p, e] of Object.entries(c.files)) files.set(p, e);
    } catch { /* first time */ }
  }
  function saveCacheSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!getRoot() || cacheRoot !== getRoot()) return;
      try {
        fs.mkdirSync(morrowDir(), { recursive: true });
        fs.writeFileSync(cacheFile(), JSON.stringify({ v: CACHE_V, files: Object.fromEntries(files) }));
      } catch { /* the cache is only a speed-up */ }
    }, 3000);
  }

  // ---------- scanning ----------
  async function scan() {
    if (!getRoot() || !isEnabled()) return false;
    loadCache();
    const listed = await core.listSessionFiles(projectsDir, { sinceMs: Date.now() - KEEP_DAYS * DAY });
    const seen = new Set();
    let read = false;
    for (const f of listed) {
      seen.add(f.path);
      const prev = files.get(f.path) || null;
      if (prev && prev.size === f.size && prev.mtimeMs === f.mtimeMs) continue;
      try {
        files.set(f.path, await core.scanFile(f.path, prev));
        read = true;
      } catch { /* locked or removed: next time */ }
    }
    for (const p of [...files.keys()]) if (!seen.has(p)) { files.delete(p); read = true; }
    const now = Date.now();
    const st = loadState();
    const areas = getAreas() || [];
    const known = new Set(areas.map(a => a.folder));
    const next = [];
    for (const [p, e] of files) {
      const s = core.summarize(path.basename(p, '.jsonl'), e.state, { mtimeMs: e.mtimeMs, now });
      const area = core.routeSession(s.cwd, st.folders);
      s.area = area && known.has(area) ? area : null;
      s.note = st.notes[s.id] || null;
      next.push(s);
    }
    next.sort((a, b) => b.lastAt - a.lastAt);
    // what the window shows changed? (statuses also change with time alone: working → idle;
    // the activity time counts by the minute, so a busy session doesn't repaint the window every second)
    const sig = x => x.map(s => `${s.id}:${s.status}:${Math.floor(s.lastAt / 60000)}:${s.area}:${s.note}:${s.title}:${s.question}`).join('|');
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
        const rel = st.notes[s.id] === true ? path.posix.join(s.area, NOTES_DIR, core.noteFileName(s)) : st.notes[s.id];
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
  function start() {
    stop();
    if (!isEnabled()) return;
    try {
      watcher = fs.watch(projectsDir, { recursive: true }, (ev, name) => {
        if (name && !String(name).endsWith('.jsonl')) return;
        clearTimeout(debounce);
        debounce = setTimeout(refresh, DEBOUNCE_MS);
      });
      watcher.on('error', () => { try { watcher.close(); } catch { /* closed */ } watcher = null; });
    } catch { watcher = null; /* folder missing: the periodic check picks it up later */ }
    timer = setInterval(() => { if (!watcher) start(); else refresh(); }, CHECK_MS);
    refresh();
  }
  function stop() {
    clearTimeout(debounce);
    clearInterval(timer);
    timer = null;
    if (watcher) { try { watcher.close(); } catch { /* closed */ } watcher = null; }
  }

  // ---------- what the window asks for ----------
  function status() {
    let available = false;
    try { available = fs.statSync(projectsDir).isDirectory(); } catch { /* no Claude Code here */ }
    const st = getRoot() ? loadState() : { folders: {}, notes: {} };
    return {
      enabled: !!isEnabled(),
      available,
      projectsDir,
      lastScan,
      error,
      folders: st.folders,
      sessions: isEnabled() ? sessions.map(s => ({ ...s, choices: core.folderChoices(s.cwd, os.homedir()) })) : [],
    };
  }

  async function setEnabled(on) {
    if (on) start();
    else {
      stop();
      sessions = [];
      files = new Map();
      cacheRoot = null;
      // the cache holds text from the sessions: it goes away when the integration is turned off
      try { if (getRoot()) fs.rmSync(cacheFile(), { force: true }); } catch { /* not there */ }
    }
    if (on) await settle();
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

  // keeps (or stops keeping) the "Where I left off" note of a session; the note itself stays in the area
  async function setNote(id, on) {
    if (!getRoot()) throw new Error('no folder');
    const st = loadState();
    if (on) st.notes[id] = st.notes[id] || true; else delete st.notes[id];
    saveState(st);
    await settle();
    const s = sessions.find(x => x.id === id);
    return { ...status(), file: s && s.note && typeof s.note === 'string' ? path.join(getRoot(), s.note) : null };
  }

  return { start, stop, refresh, status, setEnabled, assign, setNote, notesDir: NOTES_DIR };
}
