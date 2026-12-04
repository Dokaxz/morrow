'use strict';
// Claude Code sessions, read-only. Claude Code writes every session to
// ~/.claude/projects/<folder-slug>/<sessionId>.jsonl, one JSON object per line. The format is internal and
// undocumented, so this reads only a handful of fields, ignores every record type it doesn't know and never
// throws on a bad line. Files can be hundreds of MB: the scanner reads the end of a file once and then only
// what was appended, from a remembered byte offset. No Electron, no network.
const fs = require('fs');
const path = require('path');
const { t, locale } = require('./i18n/index.js');

const TRIM_PROMPT = 400;
const TRIM_REPLY = 700;
const TRIM_SUMMARY = 800;
// a session is "working" while its file keeps changing; after this, an unfinished turn counts as stopped
const WORKING_MS = 15 * 60 * 1000;
// tools that stop and wait for the person
const ASK_TOOLS = { AskUserQuestion: 'question', ExitPlanMode: 'plan' };
// the next-step box of the Claude desktop app: { recap, ask }
const WRAP_UP = /(^|__)wrap_up$/;
// what a tool call says about the work, without its input: the kind and, for files, only the file name
const TOOL_KIND = [
  [/^(Edit|MultiEdit|Write|NotebookEdit)$/, 'edit'],
  [/^(Read|NotebookRead)$/, 'read'],
  [/^(Grep|Glob|LS|ToolSearch)$/, 'search'],
  [/^(Bash|PowerShell|BashOutput|Monitor)$/, 'run'],
  [/^(WebSearch|WebFetch)$|browser|chrome|navigate/i, 'web'],
  [/^(Agent|Task)$/, 'agent'],
  [/^mcp__/, 'tool'],
];
const FILE_KINDS = new Set(['edit', 'read']);
function toolActivity(name, input) {
  const hit = TOOL_KIND.find(([re]) => re.test(name));
  const kind = hit ? hit[1] : 'other';
  const raw = FILE_KINDS.has(kind) && input && typeof (input.file_path || input.notebook_path) === 'string' ? (input.file_path || input.notebook_path) : '';
  return { kind, file: raw ? path.basename(raw.replace(/\\/g, '/')).slice(0, 80) : '' };
}

// record types worth parsing; everything else is skipped before JSON.parse (some lines are many MB)
const WANTED_TYPES = new Set(['user', 'assistant', 'system', 'custom-title', 'ai-title', 'last-prompt', 'pr-link', 'relocated']);
const WANTED = /"type":"(user|assistant|system|custom-title|ai-title|last-prompt|pr-link|relocated)"/;
// messages typed by the app or by another session, not by the person
const AUTOMATED = /^\s*<(command-[a-z-]+|local-command-[a-z-]+|task-notification|side-sessions-event|ci-monitor-event|system-reminder|bash-[a-z-]+|user-prompt-submit-hook|pasted_content)\b/;

// ---------------------------------------------------------------- secrets
// Hides obvious secrets in anything stored or shown: tokens, keys, passwords, connection strings.
const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g, '[private key hidden]'],
  [/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[token hidden]'],
  [/\bsk-(ant-)?[A-Za-z0-9_-]{16,}/g, '[key hidden]'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/g, '[token hidden]'],
  [/\bglpat-[A-Za-z0-9_-]{16,}/g, '[token hidden]'],
  [/\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, '[key hidden]'],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, '[key hidden]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[token hidden]'],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{16,}/gi, '$1 [hidden]'],
  // scheme://user:password@host
  [/\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+):[^\s@/]+@/gi, '$1:[hidden]@'],
  // password=..., "api_key": "...", Password=...; (ADO strings), export TOKEN=...
  [/((?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY))["']?\s*[:=]\s*["']?)(?!\[hidden\])[^\s"',;&]{4,}/gi, '$1[hidden]'],
];
function redact(text) {
  let s = String(text == null ? '' : text);
  for (const [re, to] of SECRET_PATTERNS) s = s.replace(re, to);
  return s;
}

// ---------------------------------------------------------------- text helpers
const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();
function trimText(s, max) {
  const v = String(s || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (v.length <= max) return v;
  const cut = v.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trimEnd() + '…';
}
// the last paragraph asks the person something
function endsWithQuestion(text) {
  const paras = String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const last = paras.length ? paras[paras.length - 1] : '';
  return last.split('\n').some(l => /\?$/.test(l.replace(/[*_`)\]\s]+$/g, '').trim()));
}
function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(c => c && c.type === 'text' && typeof c.text === 'string').map(c => c.text).join('\n');
}
const tsOf = rec => { const n = Date.parse(rec && rec.timestamp); return Number.isFinite(n) ? n : 0; };

// ---------------------------------------------------------------- records
// one line → record, or null (blank, cut, not JSON, a type we don't read)
function parseLine(line) {
  if (!line) return null;
  const s = typeof line === 'string' ? line : String(line);
  if (s.length < 2 || s[0] !== '{') return null;
  const lead = /^\{"type":"([^"]+)"/.exec(s);
  if (lead ? !WANTED_TYPES.has(lead[1]) : !WANTED.test(s)) return null;
  try {
    const o = JSON.parse(s);
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch { return null; }
}

function newState() {
  return { title: '', aiTitle: '', cwd: '', branch: '', lastAt: 0, prompt: '', summary: '', prs: [], turn: newTurn(), records: 0 };
}
function newTurn() {
  return { ended: false, text: '', ask: '', recap: '', pending: {}, tool: null, agents: {} };
}

// folds one record into the session state (pure: returns the same object, changed)
function fold(st, rec) {
  if (!rec || typeof rec !== 'object') return st;
  const type = rec.type;
  if (type === 'custom-title') { if (typeof rec.customTitle === 'string' && rec.customTitle.trim()) st.title = oneLine(rec.customTitle).slice(0, 160); return st; }
  if (type === 'ai-title') { if (typeof rec.aiTitle === 'string' && rec.aiTitle.trim()) st.aiTitle = oneLine(rec.aiTitle).slice(0, 160); return st; }
  if (type === 'last-prompt') { if (typeof rec.lastPrompt === 'string' && rec.lastPrompt.trim() && !AUTOMATED.test(rec.lastPrompt)) st.prompt = trimText(rec.lastPrompt, TRIM_PROMPT); return st; }
  if (type === 'pr-link') {
    const url = typeof rec.prUrl === 'string' && /^https:\/\//.test(rec.prUrl) ? rec.prUrl : '';
    if (url && !st.prs.includes(url)) st.prs = [...st.prs, url].slice(-5);
    return st;
  }
  if (type === 'relocated') { if (typeof rec.relocatedCwd === 'string') st.cwd = rec.relocatedCwd; return st; }
  if (type !== 'user' && type !== 'assistant' && type !== 'system') return st;
  if (rec.isSidechain) return st; // subagents
  st.records++;
  const at = tsOf(rec);
  if (at > st.lastAt) st.lastAt = at;
  if (typeof rec.cwd === 'string' && rec.cwd) st.cwd = rec.cwd;
  if (typeof rec.gitBranch === 'string' && rec.gitBranch && rec.gitBranch !== 'HEAD') st.branch = rec.gitBranch;
  const msg = rec.message && typeof rec.message === 'object' ? rec.message : null;

  if (type === 'user') {
    if (!msg) return st;
    if (rec.isCompactSummary) { st.summary = trimText(textOf(msg.content), TRIM_SUMMARY); return st; }
    const content = msg.content;
    if (Array.isArray(content)) {
      for (const c of content) {
        if (!c || c.type !== 'tool_result' || !c.tool_use_id) continue;
        delete st.turn.pending[c.tool_use_id];
        if (st.turn.agents) delete st.turn.agents[c.tool_use_id];
      }
    }
    if (rec.isMeta || rec.toolUseResult !== undefined) return st;
    const text = textOf(content);
    if (!text.trim()) return st;
    // a new message to Claude starts a new turn
    st.turn = newTurn();
    if (!AUTOMATED.test(text) && !/^\[Image[:\]]/.test(text.trim())) st.prompt = trimText(text, TRIM_PROMPT);
    return st;
  }

  if (type === 'assistant') {
    if (!msg) return st;
    const content = Array.isArray(msg.content) ? msg.content : [];
    for (const c of content) {
      if (!c || typeof c !== 'object') continue;
      if (c.type === 'text' && typeof c.text === 'string' && c.text.trim()) st.turn.text = c.text;
      if (c.type === 'tool_use' && typeof c.name === 'string') {
        const input = c.input && typeof c.input === 'object' ? c.input : {};
        if (!/(^|__)(update_plan|wrap_up|mark_chapter)$/.test(c.name)) {
          st.turn.tool = toolActivity(c.name, input);
          if (st.turn.tool.kind === 'agent' && c.id) st.turn.agents = { ...(st.turn.agents || {}), [c.id]: 1 };
        }
        if (WRAP_UP.test(c.name)) {
          if (typeof input.recap === 'string') st.turn.recap = input.recap;
          st.turn.ask = typeof input.ask === 'string' ? input.ask : '';
        } else if (ASK_TOOLS[c.name] && c.id) {
          const q = Array.isArray(input.questions) && input.questions[0] && typeof input.questions[0].question === 'string' ? input.questions[0].question : '';
          st.turn.pending[c.id] = { kind: ASK_TOOLS[c.name], question: q };
        }
      }
    }
    const stop = msg.stop_reason;
    if (stop === 'end_turn' || stop === 'stop_sequence') st.turn.ended = true;
    else if (stop === 'tool_use' || content.some(c => c && c.type === 'tool_use')) st.turn.ended = false;
    return st;
  }
  return st;
}

// ---------------------------------------------------------------- summary
// state → what Morrow shows. status: 'waiting' (your turn: a question, a plan or a decision), 'working'
// (the file is still changing), 'idle' (turn over, or stopped). Everything that is text goes through redact().
function summarize(id, st, { mtimeMs = 0, now = Date.now() } = {}) {
  const lastAt = st.lastAt || mtimeMs || 0;
  const turn = st.turn || newTurn();
  const pending = Object.values(turn.pending || {});
  const reply = turn.text || '';
  let status = 'idle', waitKind = null, question = '';
  if (pending.length) {
    status = 'waiting';
    waitKind = pending[pending.length - 1].kind;
    question = pending[pending.length - 1].question || '';
  } else if (turn.ended) {
    if (turn.ask) { status = 'waiting'; waitKind = 'ask'; question = turn.ask; }
    else if (endsWithQuestion(reply)) { status = 'waiting'; waitKind = 'reply'; }
  } else if (now - Math.max(lastAt, mtimeMs || 0) < WORKING_MS) {
    status = 'working';
  }
  const title = st.title || st.aiTitle || trimText(oneLine(st.prompt), 60) || (st.cwd ? path.basename(st.cwd) : id.slice(0, 8));
  return {
    id,
    title: redact(title),
    cwd: st.cwd || '',
    branch: st.branch || '',
    lastAt,
    status,
    waitKind,
    question: redact(trimText(question, TRIM_PROMPT)),
    prompt: redact(st.prompt || ''),
    recap: redact(trimText(turn.recap, TRIM_REPLY)),
    reply: redact(trimText(reply, TRIM_REPLY)),
    summary: redact(st.summary || ''),
    prs: (st.prs || []).slice(),
    // what it is doing now (only while working): { kind, file } and how many subagents are running
    activity: status === 'working' && turn.tool ? { kind: turn.tool.kind, file: redact(turn.tool.file || '') } : null,
    helpers: status === 'working' ? Object.keys(turn.agents || {}).length : 0,
  };
}

// ---------------------------------------------------------------- incremental reading
const MB = 1024 * 1024;
const DEFAULTS = { tail: 1 * MB, maxTail: 16 * MB, chunk: 4 * MB, maxLine: 32 * MB, head: 256 * 1024 };

// Reads `p` from `start` to `end` and folds every complete line. Returns the offset just after the last
// newline read (a line still being written is left for next time). `skipFirst`: start is in the middle of a line.
// `fold`/`parse` default to Claude Code's; the Codex reader passes its own (same state shape).
async function foldRange(fh, st, start, end, { skipFirst = false, chunk, maxLine, fold: foldFn = fold, parse = parseLine }) {
  let pos = start;
  let carry = null; // bytes of a line cut by the chunk boundary
  let skipping = skipFirst; // dropping bytes until the next newline (a partial or oversized line)
  let consumed = start;
  const buf = Buffer.allocUnsafe(chunk);
  while (pos < end) {
    const { bytesRead } = await fh.read(buf, 0, Math.min(chunk, end - pos), pos);
    if (!bytesRead) break;
    let from = 0;
    for (;;) {
      const nl = buf.indexOf(10, from);
      if (nl === -1 || nl >= bytesRead) break;
      if (skipping) skipping = false;
      else {
        const piece = buf.subarray(from, nl);
        const line = carry ? Buffer.concat([carry, piece]) : piece;
        foldFn(st, parse(line.toString('utf8').replace(/\r$/, '')));
      }
      carry = null;
      from = nl + 1;
      consumed = pos + nl + 1;
    }
    if (from < bytesRead && !skipping) {
      const rest = Buffer.from(buf.subarray(from, bytesRead));
      carry = carry ? Buffer.concat([carry, rest]) : rest;
      if (carry.length > maxLine) { carry = null; skipping = true; } // a giant line (pasted images…): skip it
    }
    pos += bytesRead;
  }
  return consumed;
}

// The entry for one file: { size, mtimeMs, offset, state }. With `prev` from the cache it reads only what
// was appended; a file that got smaller (rewritten) or is new is read from its last `tail` bytes, a window
// that grows until it holds at least one message.
async function scanFile(p, prev = null, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const stat = await fs.promises.stat(p);
  if (prev && prev.size === stat.size && prev.mtimeMs === stat.mtimeMs) return prev;
  const fh = await fs.promises.open(p, 'r');
  try {
    if (prev && prev.state && stat.size >= prev.offset && prev.offset > 0) {
      const st = JSON.parse(JSON.stringify(prev.state));
      const offset = await foldRange(fh, st, prev.offset, stat.size, o);
      return { size: stat.size, mtimeMs: stat.mtimeMs, offset, state: st };
    }
    let tail = o.tail;
    for (;;) {
      const start = Math.max(0, stat.size - tail);
      const st = (o.newState || newState)();
      const offset = await foldRange(fh, st, start, stat.size, { ...o, skipFirst: start > 0 });
      if (st.records || start === 0 || tail >= o.maxTail) {
        // the title lives near the end in practice; if not, look at the head once
        if (start > 0 && !st.title && !st.aiTitle) {
          const head = (o.newState || newState)();
          await foldRange(fh, head, 0, Math.min(o.head, start), o);
          st.title = head.title; st.aiTitle = head.aiTitle;
          if (!st.cwd) st.cwd = head.cwd;
        }
        return { size: stat.size, mtimeMs: stat.mtimeMs, offset: Math.max(offset, start), state: st };
      }
      tail *= 4;
    }
  } finally {
    await fh.close();
  }
}

// every <projects>/<folder>/<id>.jsonl changed since `sinceMs` (subfolders hold subagents: not read)
async function listSessionFiles(projectsDir, { sinceMs = 0 } = {}) {
  const out = [];
  let dirs = [];
  try { dirs = await fs.promises.readdir(projectsDir, { withFileTypes: true }); } catch { return out; }
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const dir = path.join(projectsDir, d.name);
    let files = [];
    try { files = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const f of files) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue;
      const p = path.join(dir, f.name);
      try {
        const s = await fs.promises.stat(p);
        if (s.mtimeMs >= sinceMs) out.push({ path: p, id: f.name.slice(0, -6), mtimeMs: s.mtimeMs, size: s.size });
      } catch { /* removed meanwhile */ }
    }
  }
  return out;
}

// ---------------------------------------------------------------- folders → areas
const normFolder = p => String(p || '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
// a worktree of a repo counts as the repo: …/repo/.claude/worktrees/<name>
const projectFolder = cwd => String(cwd || '').replace(/[\\/]\.claude[\\/]worktrees[\\/][^\\/]+.*$/i, '');
// the area of a working folder: the longest mapped folder that contains it
function routeSession(cwd, folders = {}) {
  const c = normFolder(cwd);
  if (!c) return null;
  let best = null, len = -1;
  for (const [f, area] of Object.entries(folders || {})) {
    const n = normFolder(f);
    if (!n || !area) continue;
    if ((c === n || c.startsWith(n + '/')) && n.length > len) { best = area; len = n.length; }
  }
  return best;
}
// the folders someone may pick for a working folder: itself and its parents, up to (not including) `stopAt`
function folderChoices(cwd, stopAt = '') {
  const base = projectFolder(cwd);
  const sep = base.includes('\\') ? '\\' : '/';
  const lead = base.startsWith('/') ? '/' : '';
  const parts = base.split(/[\\/]+/).filter(Boolean);
  const stop = normFolder(stopAt);
  const out = [];
  for (let i = parts.length; i >= 2 && out.length < 6; i--) {
    const f = lead + parts.slice(0, i).join(sep);
    if (stop && normFolder(f) === stop) break;
    out.push(f);
  }
  return out;
}

// ---------------------------------------------------------------- "Where I left off" note
const safeName = s => oneLine(s).replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) || 'Claude';
const quote = s => String(s || '').split('\n').map(l => `> ${l}`.trimEnd()).join('\n');
// the coding agents Morrow reads; `dir` is the folder of the "Where I left off" notes in each area (a data path)
const AGENTS = { claude: { name: 'Claude', product: 'Claude Code', dir: 'Claude' }, codex: { name: 'Codex', product: 'Codex', dir: 'Codex' } };
const agentOf = s => AGENTS[s && s.agent] || AGENTS.claude;
const STATUS = () => ({ waiting: t('Esperando você'), working: t('Trabalhando'), idle: t('Parada') });
const statusLabel = s => STATUS()[s.status] || s.status;

// Markdown with the extracted fields only (never the transcript). Written by Morrow and replaced on update.
function sessionNote(s) {
  const a = agentOf(s);
  const lines = ['---', `${s.agent === 'codex' ? 'codex' : 'claude'}-session: ${s.id}`, '---', '', `# ${s.title}`, ''];
  lines.push(`- **${t('Situação')}:** ${statusLabel(s)}`);
  if (s.cwd) lines.push(`- **${t('Pasta')}:** \`${s.cwd}\``);
  if (s.branch) lines.push(`- **${t('Branch')}:** \`${s.branch}\``);
  if (s.lastAt) lines.push(`- **${t('Última atividade')}:** ${new Date(s.lastAt).toLocaleString(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`);
  if (s.status === 'waiting' && s.question) lines.push('', `## ${t('Pergunta para você')}`, '', quote(s.question));
  if (s.prompt) lines.push('', `## ${t('Seu último pedido')}`, '', quote(s.prompt));
  const where = s.recap || s.reply;
  if (where) lines.push('', `## ${t('Onde o {agent} parou', { agent: a.name })}`, '', where);
  if (s.recap && s.reply && s.reply !== s.recap) lines.push('', `### ${t('Última resposta')}`, '', s.reply);
  if (s.prs.length) lines.push('', `## ${t('Pull requests')}`, '', ...s.prs.map(u => `- ${u}`));
  lines.push('', `*${t('Nota atualizada pelo Morrow a partir da sessão do {product}. O que você escrever aqui é substituído na próxima atualização.', { product: a.product })}*`, '');
  return lines.join('\n');
}
const noteFileName = s => `${safeName(s.title)}.md`;

module.exports = {
  AGENTS, agentOf, newTurn, trimText, oneLine, tsOf,
  redact, parseLine, newState, fold, summarize, endsWithQuestion, scanFile, foldRange, listSessionFiles,
  normFolder, projectFolder, routeSession, folderChoices, sessionNote, noteFileName, safeName, statusLabel, WORKING_MS,
};
