'use strict';
// Which Claude Code session was started from which, read-only. The Claude desktop app keeps one JSON file per
// session of its Code tab (claude-code-sessions/<account>/<org>/local_<id>.json) and, for a session another
// session started, the one it came from (spawnedFrom). The app shows those nested under their main session;
// Morrow uses it to keep them together, in the main session's area. Claude Code's own session id (the name of
// the .jsonl file under ~/.claude/projects) is cliSessionId; a resumed session lists its earlier ones in
// priorCliSessionIds. The format is internal and undocumented: anything unexpected just means "no link".
const fs = require('fs');
const path = require('path');

// where the desktop app may keep its data on each system (the newer Windows installer uses Claude-Data)
function desktopBases({ env = process.env, home = require('os').homedir(), platform = process.platform } = {}) {
  if (env.MORROW_CLAUDE_DESKTOP) return [env.MORROW_CLAUDE_DESKTOP];
  if (platform === 'darwin') return [path.join(home, 'Library', 'Application Support', 'Claude')];
  if (platform !== 'win32') return [path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Claude')];
  const roaming = env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const out = [path.join(roaming, 'Claude')];
  const kids = dir => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(dir, d.name)); } catch { return []; } };
  out.push(...kids(path.join(local, 'Claude-Data')));
  for (const p of kids(path.join(local, 'Packages'))) if (/^Claude_/i.test(path.basename(p))) out.push(path.join(p, 'LocalCache', 'Roaming', 'Claude'));
  return out;
}

// every session file: <base>/claude-code-sessions/<account>/<org>/local_*.json, with size and date
function listDesktopFiles(bases) {
  const out = [];
  const dirs = dir => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(dir, d.name)); } catch { return []; } };
  for (const base of bases) {
    for (const acct of dirs(path.join(base, 'claude-code-sessions'))) {
      for (const org of dirs(acct)) {
        let names = [];
        try { names = fs.readdirSync(org).filter(n => /^local_[\w-]+\.json$/.test(n)); } catch { continue; }
        for (const n of names) {
          const p = path.join(org, n);
          try { const st = fs.statSync(p); out.push({ path: p, size: st.size, mtimeMs: st.mtimeMs }); } catch { /* gone */ }
        }
      }
    }
  }
  return out;
}

const str = v => (typeof v === 'string' && v ? v : null);
// the few fields Morrow needs from one session file, or null
function linkOf(j) {
  if (!j || typeof j !== 'object') return null;
  const local = str(j.sessionId), cli = str(j.cliSessionId);
  if (!local || !cli) return null;
  const from = j.spawnedFrom && typeof j.spawnedFrom === 'object' ? j.spawnedFrom : null;
  return {
    local,
    cli: cli.toLowerCase(),
    prior: Array.isArray(j.priorCliSessionIds) ? j.priorCliSessionIds.filter(str).map(x => x.toLowerCase()) : [],
    // moved to the top level in the app (lineageDetached): no longer nested
    parent: from && !j.detached && !j.lineageDetached ? str(from.sessionId) : null,
    title: str(j.title) || '',
    cwd: str(j.cwd) || '',
  };
}
function readLink(file) {
  try { return linkOf(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return null; }
}

// By Claude Code session id: `parent` → the main session's Claude Code id, and `info` → { title, cwd } of every
// session the app knows (for a main session too old to be listed). Earlier ids of a resumed session count too.
function desktopTree(links) {
  const byLocal = new Map(links.filter(Boolean).map(l => [l.local, l]));
  const parent = new Map(), info = new Map();
  for (const l of byLocal.values()) {
    for (const id of [l.cli, ...l.prior]) info.set(id, { title: l.title, cwd: l.cwd });
    const p = l.parent && byLocal.get(l.parent);
    if (!p || p === l) continue;
    for (const id of [l.cli, ...l.prior]) parent.set(id, p.cli);
  }
  return { parent, info };
}

// the area of a session given the area rules: its own choice, else its main session's (all the way up),
// else its top session's folder, else its own folder. areaOwn(id) and areaByFolder(id) answer for one session,
// null when they don't decide. A nested session goes with its main session, whatever folder it works in.
function resolveArea(id, { parent, areaOwn, areaByFolder }) {
  const seen = new Set();
  let cur = id, top = id;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const own = areaOwn(cur);
    if (own) return own;
    top = cur;
    cur = parent.get(cur);
  }
  return areaByFolder(top) || (top !== id ? areaByFolder(id) : null);
}

module.exports = { desktopBases, listDesktopFiles, linkOf, readLink, desktopTree, resolveArea };
