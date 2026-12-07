'use strict';
// What Claude can read and change in the notes folder, through the MCP server (src/mcp/index.js).
// Runs outside the app (works with Morrow closed). Every path is checked: inside the notes folder,
// not hidden, a note, and in an area the person shared (<notes folder>/.morrow/claude.json, off by default).
// It never deletes, moves or renames anything.
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const core = require('../core/reminders/parse');
const { t, setLang, resolveLang, locale } = require('../core/i18n');
const { NOTE_EXT, isHidden, isNotePath, isInside, cleanName, collectFiles, readAreas, areaOfFile } = require('../core/vault-files');
const access = require('../core/claude-access');

const GERAL = '__geral__'; // notes outside every area (same key the window uses)
const REMINDERS_FILE = 'Lembretes.md'; // data paths, the same in every language
const DIARY = 'Diário';
const DAY = 24 * 3600e3;
const MAX_TEXT = 60000;
const PAGE = 30000;

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = msg => { throw new Error(msg); };
const NOT_SHARED = 'Not found in the areas shared with Claude. The person chooses the areas in Morrow: Connections > Claude.';
const READ_ONLY = 'This area is read-only for Claude. The person can allow writing in Morrow: Connections > Claude.';

function text(value, name) {
  const s = String(value == null ? '' : value).replace(/\r\n?/g, '\n');
  if (!s.trim()) fail(`${name} is empty`);
  if (s.length > MAX_TEXT) fail(`${name} is too long (max ${MAX_TEXT} characters)`);
  return s;
}
// one line: no line breaks, no date mark or checkbox of its own
const oneLine = (value, name) => text(value, name).replace(/\s+/g, ' ').replace(/^\s*[-*+]\s+(\[[ xX]\]\s+)?/, '').trim();
function validDate(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
  if (!m) fail('date must be YYYY-MM-DD');
  const x = new Date(+m[1], +m[2] - 1, +m[3]);
  if (x.getMonth() !== +m[2] - 1 || x.getDate() !== +m[3]) fail('date does not exist');
  return d;
}
function validTime(h) {
  if (!h) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(h);
  if (!m || +m[1] > 23 || +m[2] > 59) fail('time must be HH:mm');
  return `${core.pad(+m[1])}:${m[2]}`;
}

class Vault {
  // root: the notes folder (--root). dataDir: the app's data folder (--data), only for the language and,
  // in registrations made before --root existed, for the notes folder. A string is the old form (dataDir).
  // Under the Store build of Claude that data folder may be a stale copy (see src/core/claude-access.js):
  // what Claude may see does not depend on it once the notes folder has its .morrow/claude.json.
  constructor(opts) {
    const o = typeof opts === 'string' ? { dataDir: opts } : (opts || {});
    this.dataDir = o.dataDir || '';
    this.rootArg = o.root || '';
  }

  // settings are read again on every call: what the person changes in Morrow is worth at once
  load() {
    let config = {};
    if (this.dataDir) {
      try { config = JSON.parse(fs.readFileSync(path.join(this.dataDir, 'config.json'), 'utf8')) || {}; } catch { /* never opened */ }
    }
    setLang(resolveLang(config.lang, [Intl.DateTimeFormat().resolvedOptions().locale]));
    const root = this.rootArg || config.root;
    if (!root || !fs.existsSync(root)) {
      fail(this.rootArg ? 'The notes folder Morrow was connected with is gone. Open Morrow: it updates the connection.' : 'Morrow has no notes folder yet. Open Morrow and choose one.');
    }
    this.root = fs.realpathSync.native(root);
    try { this.areas = readAreas(this.root, { strict: true }); } catch { fail('The list of areas could not be read. Try again.'); }
    this.access = access.readAccess(root, config);
    return this;
  }

  // ---------- access ----------
  level(key) { const l = this.access[key]; return l === 'read' || l === 'write' ? l : null; }
  groups() {
    return [...this.areas.map(a => ({ key: a.folder, name: a.name, dir: path.join(this.root, a.folder), kind: a.kind || 'client', platform: a.platform })),
      { key: GERAL, name: t('Geral'), dir: this.root }]
      .map(g => ({ ...g, level: this.level(g.key) }));
  }
  shared() { return this.groups().filter(g => g.level); }
  groupOf(abs) {
    const a = areaOfFile(this.root, this.areas, abs);
    return this.groups().find(g => g.key === (a ? a.folder : GERAL));
  }
  group(name, write) {
    const n = norm(name);
    const g = this.shared().find(x => norm(x.name) === n || norm(x.key) === n || (x.key === GERAL && (n === 'geral' || n === 'general')));
    if (!g) fail(NOT_SHARED);
    if (write && g.level !== 'write') fail(READ_ONLY);
    return g;
  }

  // ---------- paths ----------
  rel(abs) { return path.relative(this.root, abs).split(path.sep).join('/'); }
  // real path (links and short names resolved) of a file that may not exist yet
  real(abs) {
    const rest = [];
    let cur = abs;
    for (;;) {
      try { return path.join(fs.realpathSync.native(cur), ...rest); } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        const up = path.dirname(cur);
        if (up === cur) throw err;
        rest.unshift(path.basename(cur));
        cur = up;
      }
    }
  }
  resolve(rel, write) {
    const raw = String(rel || '').replace(/\\/g, '/').trim();
    const parts = raw.split('/');
    if (!raw || path.isAbsolute(raw) || parts.some(p => !p || p === '.' || p === '..' || isHidden(p) || /[<>:"|?*\x00-\x1f]/.test(p) || /[. ]$/.test(p))) fail(NOT_SHARED);
    const abs = this.real(path.join(this.root, ...parts));
    if (!isInside(abs, this.root) || this.rel(abs).split('/').some(isHidden) || !isNotePath(abs)) fail(NOT_SHARED);
    const g = this.groupOf(abs);
    if (!g || !g.level) fail(NOT_SHARED);
    if (write && g.level !== 'write') fail(READ_ONLY);
    return abs;
  }
  existing(rel, write) {
    const abs = this.resolve(rel, write);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) fail(NOT_SHARED);
    return abs;
  }
  // notes of the shared areas (or of one)
  async files(g) {
    const all = await collectFiles(this.root, [], true);
    const ok = new Set(this.shared().map(x => x.key));
    return all.filter(f => { const k = this.groupOf(f).key; return g ? k === g.key : ok.has(k); });
  }
  async read(abs) { return fsp.readFile(abs, 'utf8'); }

  // ---------- reading ----------
  async listAreas() {
    const hidden = this.groups().length - this.shared().length;
    const out = [];
    for (const g of this.shared()) out.push({ area: g.name, ...(g.kind && g.kind !== 'client' ? { kind: g.kind } : {}), ...(g.platform ? { platform: g.platform } : {}), access: g.level === 'write' ? 'read and write' : 'read only', notes: (await this.files(g)).length });
    return { areas: out, not_shared: hidden, ...(out.length ? {} : { how_to_share: 'In Morrow: Connections > Claude.' }) };
  }

  async items(g) {
    const reminders = [], tasks = [];
    for (const f of await this.files(g)) {
      const s = await this.read(f).catch(() => '');
      reminders.push(...core.parseText(s, f));
      tasks.push(...core.parseTasks(s, f));
    }
    return { reminders: reminders.sort((a, b) => a.at - b.at), tasks };
  }
  remOut(r) { return { title: r.title, date: r.date, time: r.time, repeats: r.recur, done: r.done, ...(r.doing ? { in_progress: true } : {}), path: this.rel(r.file), line: r.raw }; }
  taskOut(x) { return { title: x.title, ...(x.doing ? { in_progress: true } : {}), path: this.rel(x.file), line: x.raw }; }
  async notesOut(files, limit) {
    const rows = files.map(f => { let m = 0; try { m = fs.statSync(f).mtimeMs; } catch { /* gone */ } return { f, m }; });
    return rows.sort((a, b) => b.m - a.m).slice(0, limit).map(x => ({ path: this.rel(x.f), changed: new Date(x.m).toISOString() }));
  }
  isMeeting(f) { return /(^|\/)reunioes( a classificar)?\//.test(norm(this.rel(f))); }

  async overview(area) {
    const g = this.group(area);
    const files = await this.files(g);
    const { reminders, tasks } = await this.items(g);
    const now = new Date();
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const open = reminders.filter(r => !r.done);
    const meetings = files.filter(f => this.isMeeting(f)).sort((a, b) => path.basename(b).localeCompare(path.basename(a)));
    return {
      area: g.name,
      access: g.level === 'write' ? 'read and write' : 'read only',
      today: core.ymd(now),
      late: open.filter(r => r.at < t0 && !r.recur).map(r => this.remOut(r)).slice(0, 30),
      reminders_today: open.filter(r => r.at >= t0 && r.at < t0 + DAY).map(r => this.remOut(r)),
      reminders_next_7_days: open.filter(r => r.at >= t0 + DAY && r.at < t0 + 8 * DAY).map(r => this.remOut(r)).slice(0, 40),
      open_tasks: tasks.slice(0, 50).map(x => this.taskOut(x)),
      open_tasks_total: tasks.length,
      recent_notes: await this.notesOut(files, 12),
      last_meetings: meetings.slice(0, 8).map(f => this.rel(f)),
    };
  }

  async listNotes({ area, kind, limit }) {
    let files = await this.files(area ? this.group(area) : null);
    if (kind === 'meetings') files = files.filter(f => this.isMeeting(f));
    return { total: files.length, notes: await this.notesOut(files, limit || 60) };
  }

  async readNote(rel, offset = 0) {
    const abs = this.existing(rel);
    const s = (await this.read(abs)).replace(/\r\n/g, '\n');
    const part = s.slice(offset, offset + PAGE);
    const next = offset + part.length;
    return { path: this.rel(abs), text: part, ...(next < s.length ? { next_offset: next, total: s.length } : {}) };
  }

  async search({ query, area }) {
    const q = norm(text(query, 'query'));
    const out = [];
    for (const f of await this.files(area ? this.group(area) : null)) {
      const s = await this.read(f).catch(() => '');
      const hits = [];
      s.split(/\r?\n/).forEach((l, i) => { if (hits.length < 4 && norm(l).includes(q)) hits.push({ line: i + 1, text: l.trim().slice(0, 240) }); });
      if (hits.length || norm(this.rel(f)).includes(q)) out.push({ path: this.rel(f), hits });
    }
    out.sort((a, b) => b.hits.length - a.hits.length);
    return { total: out.length, results: out.slice(0, 40) };
  }

  async listTasks({ area, include_done: done }) {
    const { reminders, tasks } = await this.items(area ? this.group(area) : null);
    return {
      reminders: reminders.filter(r => done || !r.done).slice(0, 150).map(r => this.remOut(r)),
      tasks: tasks.slice(0, 150).map(x => this.taskOut(x)),
      tasks_total: tasks.length,
    };
  }

  // ---------- writing ----------
  // several Claude sessions may write at once, each with its own server: one change at a time
  async locked(fn) {
    const file = access.fileIn(this.root, access.LOCK_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (let i = 0; ; i++) {
      try { fs.closeSync(fs.openSync(file, 'wx')); break; } catch (err) {
        if (err.code !== 'EEXIST' && err.code !== 'EPERM') throw err;
        try { if (Date.now() - fs.statSync(file).mtimeMs > 10000) fs.unlinkSync(file); } catch { /* released now */ }
        if (i > 100) fail('Another change is in progress. Try again.');
        await sleep(50);
      }
    }
    try { return await fn(); } finally { try { fs.unlinkSync(file); } catch { /* already gone */ } }
  }
  log(entry) {
    try { access.appendLog(this.root, entry); } catch { /* the change itself was already made */ }
  }
  // change(text with \n) -> new text; keeps the line endings the note already uses
  async change(abs, tool, summary, change, header = '') {
    return this.locked(async () => {
      let cur = null;
      try { cur = await this.read(abs); } catch (err) { if (err.code !== 'ENOENT') throw err; }
      const eol = cur && cur.includes('\r\n') ? '\r\n' : '\n';
      const before = cur == null ? header : cur.replace(/\r\n/g, '\n');
      const r = change(before);
      await fsp.mkdir(path.dirname(abs), { recursive: true });
      await fsp.writeFile(abs, r.text.replace(/\n/g, eol), { encoding: 'utf8', flag: cur == null ? 'wx' : 'w' });
      const g = this.groupOf(abs);
      this.log({ tool, area: g.key, path: this.rel(abs), summary: String(summary).slice(0, 300), ...(r.before ? { before: r.before } : {}) });
      return { ok: true, area: g.name, path: this.rel(abs) };
    });
  }
  append(abs, tool, summary, add, header) {
    return this.change(abs, tool, summary, cur => ({ text: cur + (cur && !cur.endsWith('\n') ? '\n' : '') + add.replace(/\n+$/, '') + '\n' }), header);
  }
  listFile(g) {
    const abs = this.real(path.join(g.dir, REMINDERS_FILE));
    return this.resolve(this.rel(abs), true);
  }

  async createNote({ area, title, content, folder }) {
    const g = this.group(area, true);
    let name = cleanName(title);
    const ext = path.extname(name).toLowerCase();
    if (NOTE_EXT.has(ext)) name = name.slice(0, -ext.length);
    name = name.slice(0, 120).trim();
    const body = text(content, 'content').replace(/\n+$/, '') + '\n';
    const dir = folder ? `${this.rel(g.dir)}/${String(folder).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')}` : this.rel(g.dir);
    const abs = this.resolve(`${dir}/${name}.md`.replace(/^\/+/, ''), true);
    // a folder of "General" may be another area: the note has to land in the area that was asked for
    if (this.groupOf(abs).key !== g.key) fail('folder belongs to another area');
    if (fs.existsSync(abs)) fail(`This note already exists: ${this.rel(abs)}. Use append_to_note or edit_note.`);
    const full = /^(---\n|#\s)/.test(body) ? body : `# ${name}\n\n${body}`;
    return this.change(abs, 'create_note', name, () => ({ text: full }));
  }

  async appendToNote({ path: rel, text: add, heading }) {
    const abs = this.existing(rel, true);
    const body = text(add, 'text').replace(/\n+$/, '');
    if (!heading) return this.append(abs, 'append_to_note', body.split('\n')[0], body);
    const h = oneLine(heading, 'heading').replace(/^#+\s*/, '');
    return this.change(abs, 'append_to_note', `${h}: ${body.split('\n')[0]}`, cur => {
      const lines = cur.split('\n');
      let fence = false, start = -1, level = 0, end = lines.length;
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*(```|~~~)/.test(lines[i])) { fence = !fence; continue; }
        const m = fence ? null : /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
        if (!m) continue;
        if (start < 0) { if (norm(m[2]) === norm(h)) { start = i; level = m[1].length; } } else if (m[1].length <= level) { end = i; break; }
      }
      if (start < 0) return { text: `${cur.replace(/\n+$/, '')}\n\n## ${h}\n\n${body}\n` };
      let at = end;
      while (at > start + 1 && !lines[at - 1].trim()) at--;
      const tail = lines.slice(end);
      const head = lines.slice(0, at);
      const gap = at === start + 1 ? [''] : [];
      return { text: [...head, ...gap, ...body.split('\n'), '', ...tail].join('\n').replace(/\n+$/, '\n') };
    });
  }

  async editNote({ path: rel, old_text: oldText, new_text: newText }) {
    const abs = this.existing(rel, true);
    const from = text(oldText, 'old_text');
    const to = String(newText == null ? '' : newText).replace(/\r\n?/g, '\n');
    if (to.length > MAX_TEXT) fail('new_text is too long');
    if (from === to) fail('old_text and new_text are the same');
    return this.change(abs, 'edit_note', (to.trim() || from.trim()).split('\n')[0], cur => {
      const n = cur.split(from).length - 1;
      if (!n) fail('old_text was not found in the note. Read it again: it may have changed.');
      if (n > 1) fail(`old_text appears ${n} times. Include more of the text around it.`);
      const i = cur.indexOf(from);
      return { text: cur.slice(0, i) + to + cur.slice(i + from.length), before: from };
    });
  }

  async addTask({ area, text: what, path: rel }) {
    const g = rel ? null : this.group(area || '', true);
    const abs = rel ? this.existing(rel, true) : this.listFile(g);
    const title = oneLine(what, 'text').replace(/\(@[^)]*\)/g, '').trim();
    if (!title) fail('text is empty');
    const line = `- [ ] ${title}`;
    return { ...(await this.append(abs, 'add_task', title, line, `# ${t('Lembretes')}\n\n`)), line };
  }

  async addReminder({ area, text: what, date, time, repeat }) {
    const g = this.group(area, true);
    const line = core.buildLine({ text: oneLine(what, 'text'), date: validDate(date), time: validTime(time), recur: repeat || null, done: false });
    const abs = this.listFile(g);
    return { ...(await this.append(abs, 'add_reminder', line.slice(6), line, `# ${t('Lembretes')}\n\n`)), line };
  }

  async completeTask({ path: rel, line }) {
    const abs = this.existing(rel, true);
    const want = String(line || '').trim();
    if (!want) fail('line is empty');
    return this.change(abs, 'complete_task', want, cur => {
      const found = [...core.parseText(cur, abs).filter(r => !r.done), ...core.parseTasks(cur, abs)].filter(x => x.raw.trim() === want || x.title === want);
      if (!found.length) fail('No open task with this line. Read it again: it may be done already.');
      if (found.length > 1) fail('More than one open task matches. Pass the whole line.');
      const it = found[0];
      if (it.recur) fail('This reminder repeats: Morrow moves it to the next date by itself. Only end it if the person asked, with edit_note.');
      const lines = cur.split('\n');
      lines[it.line] = it.raw.replace(/\[[ /]\]/, '[x]');
      return { text: lines.join('\n'), before: it.raw };
    });
  }

  async addToDaily({ area, text: add }) {
    const g = this.group(area, true);
    const body = text(add, 'text').replace(/\n+$/, '');
    const now = new Date();
    const day = core.ymd(now);
    let dirs = [];
    try { dirs = fs.readdirSync(g.dir); } catch { /* first one */ }
    const dir = dirs.find(d => norm(d) === norm(DIARY)) || DIARY;
    const abs = this.resolve(this.rel(path.join(g.dir, dir, `${day}.md`)), true);
    const long = now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return this.append(abs, 'add_to_daily', body.split('\n')[0], body, `# ${long.charAt(0).toUpperCase()}${long.slice(1)}\n\n`);
  }
}

module.exports = { Vault, GERAL };
