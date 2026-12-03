'use strict';
// Codex sessions, read-only. Codex (CLI, IDE extension and desktop app) writes every conversation to
// ~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<id>.jsonl, one JSON object per line: { timestamp, type, payload }.
// Newer versions compress finished ones to .jsonl.zst. The format is internal and changes often, so this
// reads only a handful of fields, ignores every record type it doesn't know and never throws on a bad line.
// It folds into the same state as the Claude Code reader, so summarize(), the notes and the folder rules
// are shared (src/core/claude-sessions.js). No Electron, no network.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const cs = require('./claude-sessions.js');

const TRIM_PROMPT = 400;

// record types worth parsing; everything else is skipped before JSON.parse (instructions can be big)
const WANTED = /"type":"(session_meta|turn_context|event_msg|response_item)"/;
// lines that are not worth parsing even when their type is wanted
const NOISE = /"type":"(token_count|reasoning|agent_reasoning[a-z_]*|item_completed|world_state|token_usage_record)"/;

function parseLine(line) {
  if (!line) return null;
  const s = typeof line === 'string' ? line : String(line);
  if (s.length < 2 || s[0] !== '{') return null;
  if (!WANTED.test(s.slice(0, 400))) return null;
  if (NOISE.test(s.slice(0, 400)) && !/"type":"(session_meta|turn_context)"/.test(s.slice(0, 200))) return null;
  try {
    const o = JSON.parse(s);
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch { return null; }
}

const str = v => typeof v === 'string' && v.trim() !== '';
function newState() {
  return { ...cs.newState(), sub: false, sessionId: '' };
}

// a subagent's thread (its parent shows the work): not listed
function isSubagent(p) {
  const src = p.source;
  if (src && typeof src === 'object' && (src.subagent || src.sub_agent || src.SubAgent)) return true;
  return !!(p.agent_role || p.parent_thread_id || p.attached_thread_parent_id || p.forked_from_id);
}

// text of a message: input_text (person, instructions) and output_text (Codex)
function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(c => c && /^(input_text|output_text|text)$/.test(c.type) && typeof c.text === 'string').map(c => c.text).join('\n');
}
// a message typed by the person (not the environment, the AGENTS.md instructions or the app)
function isPersonText(p, text) {
  const kinds = p.internal_chat_message_metadata_passthrough && p.internal_chat_message_metadata_passthrough.content_item_kinds;
  if (Array.isArray(kinds) && kinds.length && !kinds.includes('user.text')) return false;
  const v = text.trim();
  return !!v && !/^</.test(v) && !/^# AGENTS\.md instructions/i.test(v);
}

// what a tool call says about the work, without its input: the kind and, for patches, only the file name
const TOOL_KIND = [
  [/^(apply_patch|write_file|edit_file|edit)$/, 'edit'],
  [/^(view_image|read_file|read)$/, 'read'],
  [/^(grep|grep_files|list_dir|find|glob|search_files|tool_search)$/, 'search'],
  [/^(shell|exec|exec_command|local_shell|unified_exec|shell_command|write_stdin|container\.exec)$/, 'run'],
  [/^(web_search|web_fetch|open_url|fetch)$|browser/i, 'web'],
  [/^(spawn_agent|create_agent)$/, 'agent'],
  [/__|^mcp/, 'tool'],
];
// a shell command that only searches or reads counts as that (Codex reads files with rg, cat, sed…)
function commandKind(input) {
  const raw = input && (input.command || input.cmd);
  const cmd = Array.isArray(raw) ? raw.join(' ') : typeof raw === 'string' ? raw : '';
  const body = cmd.replace(/^\s*(bash|sh|zsh|pwsh|powershell(\.exe)?)\s+(-[a-zA-Z]+\s+)*["']?/, '');
  if (/^\s*(rg|grep|fd|find|ls|tree|Get-ChildItem|Select-String|dir)\b/i.test(body)) return 'search';
  if (/^\s*(cat|sed\s+-n|head|tail|nl|less|Get-Content|type)\b/i.test(body)) return 'read';
  return 'run';
}
function toolActivity(name, input, rawInput) {
  const hit = TOOL_KIND.find(([re]) => re.test(name));
  let kind = hit ? hit[1] : 'other';
  if (kind === 'run') kind = commandKind(input);
  let file = '';
  if (kind === 'edit') {
    const patch = typeof rawInput === 'string' ? rawInput : input && typeof input.input === 'string' ? input.input : '';
    const m = /\*\*\* (?:Update|Add|Delete) File: ([^\r\n]+)/.exec(patch) || (input && typeof input.path === 'string' ? [0, input.path] : null);
    if (m) file = path.basename(String(m[1]).trim().replace(/\\/g, '/')).slice(0, 80);
  }
  return { kind, file };
}
function argsOf(p) {
  if (p.arguments && typeof p.arguments === 'object') return p.arguments;
  if (typeof p.arguments === 'string') { try { const o = JSON.parse(p.arguments); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
  if (p.action && typeof p.action === 'object') return p.action; // local_shell_call
  if (typeof p.input === 'string') { try { const o = JSON.parse(p.input); if (o && typeof o === 'object') return o; } catch { /* a patch, not JSON */ } }
  return {};
}
function clearApprovals(turn) {
  for (const k of Object.keys(turn.pending || {})) if (turn.pending[k].kind === 'approval') delete turn.pending[k];
}

// folds one record into the session state (pure: returns the same object, changed)
function fold(st, rec) {
  if (!rec || typeof rec !== 'object') return st;
  const p = rec.payload && typeof rec.payload === 'object' ? rec.payload : null;
  if (!p) return st;
  const at = cs.tsOf(rec);
  const bump = () => { st.records++; if (at > st.lastAt) st.lastAt = at; };

  if (rec.type === 'session_meta') {
    if (str(p.id)) st.sessionId = p.id;
    if (str(p.cwd)) st.cwd = p.cwd;
    if (p.git && str(p.git.branch) && p.git.branch !== 'HEAD') st.branch = p.git.branch;
    if (isSubagent(p)) st.sub = true;
    if (at > st.lastAt) st.lastAt = at;
    return st;
  }
  if (rec.type === 'turn_context') { if (str(p.cwd)) st.cwd = p.cwd; return st; }

  if (rec.type === 'event_msg') {
    const k = String(p.type || '');
    if (/^(task|turn)_started$/.test(k)) { st.turn = cs.newTurn(); bump(); return st; }
    if (/^(task|turn)_complete(d)?$/.test(k)) {
      st.turn.ended = true;
      st.turn.tool = null;
      clearApprovals(st.turn);
      if (str(p.last_agent_message)) st.turn.text = p.last_agent_message;
      bump();
      return st;
    }
    if (k === 'turn_aborted') { st.turn.ended = true; st.turn.pending = {}; st.turn.tool = null; bump(); return st; }
    if (/approval_request$/.test(k)) {
      st.turn.pending[`approval:${p.call_id || p.id || k}`] = { kind: 'approval', question: '' };
      st.turn.ended = false;
      bump();
      return st;
    }
    if (k === 'thread_name_updated' && str(p.thread_name)) { st.title = cs.oneLine(p.thread_name).slice(0, 160); return st; }
    // the command or patch started or ended: whatever was waiting for approval was answered
    if (/_(begin|end)$/.test(k)) clearApprovals(st.turn);
    return st;
  }

  if (rec.type !== 'response_item') return st;
  const k = String(p.type || '');
  if (k === 'message') {
    const text = textOf(p.content);
    if (p.role === 'user') {
      if (!isPersonText(p, text)) return st;
      bump();
      // a new message to Codex starts a new turn (if task_started didn't already)
      if (st.turn.text || st.turn.ended || st.turn.tool) st.turn = cs.newTurn();
      st.prompt = cs.trimText(text, TRIM_PROMPT);
      return st;
    }
    if (p.role === 'assistant' && text.trim()) { st.turn.text = text; bump(); }
    return st;
  }
  if (/_call$/.test(k)) {
    bump();
    st.turn.ended = false;
    const name = k === 'local_shell_call' ? 'shell' : k === 'web_search_call' ? 'web_search' : k === 'tool_search_call' ? 'tool_search' : String(p.name || '');
    if (/^(update_plan|wait|send_input|close_agent)$/.test(name)) return st;
    const input = argsOf(p);
    if (name === 'request_user_input' && p.call_id) {
      const q = Array.isArray(input.questions) && input.questions[0] && typeof input.questions[0].question === 'string' ? input.questions[0].question : '';
      st.turn.pending[p.call_id] = { kind: 'question', question: q };
      return st;
    }
    st.turn.tool = toolActivity(name, input, p.input);
    return st;
  }
  if (/_call_output$/.test(k)) {
    if (p.call_id) delete st.turn.pending[p.call_id];
    clearApprovals(st.turn);
    if (at > st.lastAt) st.lastAt = at;
    return st;
  }
  return st;
}

// ---------------------------------------------------------------- files
const ID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl(\.zst)?$/i;
const idOf = name => { const m = ID.exec(name); return m ? m[1].toLowerCase() : name.replace(/\.jsonl(\.zst)?$/, ''); };

// every <sessions>/YYYY/MM/DD/rollout-*.jsonl[.zst] changed since `sinceMs`; a conversation saved both ways
// (while it is being compressed) counts once, the newer file
async function listSessionFiles(sessionsDir, { sinceMs = 0 } = {}) {
  const byId = new Map();
  const since = new Date(sinceMs);
  // month folders older than the month before `sinceMs` can't hold a recent change worth reading
  const oldest = since.getFullYear() * 12 + since.getMonth() - 1;
  const dirs = async d => { try { return (await fs.promises.readdir(d, { withFileTypes: true })).filter(e => e.isDirectory() && /^\d+$/.test(e.name)); } catch { return []; } };
  for (const y of await dirs(sessionsDir)) {
    for (const m of await dirs(path.join(sessionsDir, y.name))) {
      if (sinceMs && Number(y.name) * 12 + Number(m.name) - 1 < oldest) continue;
      for (const d of await dirs(path.join(sessionsDir, y.name, m.name))) {
        const dir = path.join(sessionsDir, y.name, m.name, d.name);
        let files = [];
        try { files = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
        for (const f of files) {
          if (!f.isFile() || !/^rollout-.*\.jsonl(\.zst)?$/.test(f.name)) continue;
          const p = path.join(dir, f.name);
          try {
            const s = await fs.promises.stat(p);
            if (s.mtimeMs < sinceMs) continue;
            const id = idOf(f.name);
            const cur = byId.get(id);
            if (!cur || s.mtimeMs > cur.mtimeMs) byId.set(id, { path: p, id, mtimeMs: s.mtimeMs, size: s.size });
          } catch { /* removed meanwhile */ }
        }
      }
    }
  }
  return [...byId.values()];
}

const MAX_UNZIPPED = 256 * 1024 * 1024;
// The entry for one file: { size, mtimeMs, offset, state }, like the Claude reader. A plain .jsonl is read
// from a remembered offset; a .jsonl.zst is unpacked and read whole when it changes (they are finished
// conversations, compressed, so this is rare).
async function scanFile(p, prev = null, opts = {}) {
  if (!/\.zst$/.test(p)) return cs.scanFile(p, prev, { ...opts, fold, parse: parseLine, newState });
  const stat = await fs.promises.stat(p);
  if (prev && prev.size === stat.size && prev.mtimeMs === stat.mtimeMs) return prev;
  if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd not available');
  const text = zlib.zstdDecompressSync(await fs.promises.readFile(p), { maxOutputLength: MAX_UNZIPPED }).toString('utf8');
  const st = newState();
  for (const line of text.split('\n')) fold(st, parseLine(line.replace(/\r$/, '')));
  return { size: stat.size, mtimeMs: stat.mtimeMs, offset: stat.size, state: st };
}

module.exports = { parseLine, newState, fold, listSessionFiles, scanFile, idOf, toolActivity, isSubagent };
