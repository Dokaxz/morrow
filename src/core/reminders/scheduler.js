'use strict';
// Índice dos lembretes da pasta de notas e o relógio que dispara os avisos.
const fs = require('fs');
const fsp = fs.promises;
const { parseText, parseTasks, parseChecks, nextOccurrence, withDate, ymd } = require('./parse');
const { parseContent } = require('../content');

const DAY = 24 * 3600 * 1000;

class Reminders {
  constructor({ statePath, onFire, onAdvance, onChange }) {
    this.statePath = statePath;
    this.onFire = onFire;
    this.onAdvance = onAdvance;
    this.onChange = onChange;
    this.byFile = new Map();
    this.tasksByFile = new Map();
    this.contentByFile = new Map(); // content pieces (notes with a stage in the frontmatter)
    this.checksByFile = new Map(); // every checkbox (to do, doing, done), for the project board
    this.mtimes = new Map();
    this.advancing = new Set();
    this.timer = null;
    this.state = { fired: {}, snooze: {} };
    try { Object.assign(this.state, JSON.parse(fs.readFileSync(statePath, 'utf8'))); } catch { /* primeiro uso */ }
  }

  start() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 15000);
  }

  stop() { clearInterval(this.timer); }

  list() {
    const out = [];
    for (const items of this.byFile.values()) out.push(...items);
    return out.sort((a, b) => a.at - b.at);
  }

  tasks() {
    const out = [];
    for (const [k, items] of this.tasksByFile) {
      const mtime = (this.mtimes.get(k) || {}).mtime || 0;
      for (const t of items) out.push({ ...t, mtime });
    }
    return out.sort((a, b) => b.mtime - a.mtime || a.line - b.line);
  }

  // checkboxes of the notes under a folder (the area's), with the note's mtime
  checks(dir) {
    const pre = String(dir || '').toLowerCase().replace(/[\\/]+$/, '');
    const out = [];
    for (const [k, items] of this.checksByFile) {
      if (!k.startsWith(pre + '\\') && !k.startsWith(pre + '/')) continue;
      const mtime = (this.mtimes.get(k) || {}).mtime || 0;
      for (const c of items) out.push({ ...c, mtime });
    }
    return out;
  }

  content() {
    const out = [];
    for (const [k, piece] of this.contentByFile) out.push({ ...piece, mtime: (this.mtimes.get(k) || {}).mtime || 0 });
    return out;
  }

  recent(sinceMs) {
    const out = [];
    for (const v of this.mtimes.values()) if (v.mtime >= sinceMs) out.push(v);
    return out.sort((a, b) => b.mtime - a.mtime).slice(0, 60);
  }

  async scanAll(files) {
    this.byFile.clear();
    this.tasksByFile.clear();
    this.contentByFile.clear();
    this.checksByFile.clear();
    this.mtimes.clear();
    this.advancing.clear();
    for (const f of files) await this.scanFile(f, false);
    this.onChange();
    this.tick();
  }

  async scanFiles(files) {
    for (const f of files) await this.scanFile(f, false);
    this.onChange();
    this.tick();
  }

  async scanFile(file, notify = true) {
    const k = file.toLowerCase();
    let text = null;
    let mtime = 0;
    try {
      const st = await fsp.stat(file);
      if (st.isFile()) { mtime = st.mtimeMs; text = await fsp.readFile(file, 'utf8'); }
    } catch { text = null; }
    for (const key of [...this.advancing]) if (key.startsWith(k + '|')) this.advancing.delete(key);
    const items = text == null ? [] : parseText(text, file);
    if (items.length) this.byFile.set(k, items); else this.byFile.delete(k);
    const tasks = text == null ? [] : parseTasks(text, file);
    if (tasks.length) this.tasksByFile.set(k, tasks); else this.tasksByFile.delete(k);
    const piece = text == null ? null : parseContent(text, file);
    if (piece) this.contentByFile.set(k, piece); else this.contentByFile.delete(k);
    const checks = text == null ? [] : parseChecks(text, file);
    if (checks.length) this.checksByFile.set(k, checks); else this.checksByFile.delete(k);
    if (text == null) this.mtimes.delete(k); else this.mtimes.set(k, { file, mtime });
    if (notify) { this.onChange(); this.tick(); }
  }

  snooze(key, minutes) {
    this.state.snooze[key] = Date.now() + minutes * 60000;
    this.save();
    this.onChange();
    return this.state.snooze[key];
  }

  dismiss(key) {
    this.state.fired[key] = Date.now();
    delete this.state.snooze[key];
    this.save();
  }

  snoozedUntil(key) {
    const s = this.state.snooze[key];
    return s && s > Date.now() ? s : null;
  }

  tick() {
    const now = Date.now();
    let changed = false;
    for (const it of this.list()) {
      if (it.done) continue;
      const snooze = this.state.snooze[it.key];
      const due = snooze || it.at;
      const fired = this.state.fired[it.key];
      if (due <= now && !(fired && (!snooze || fired >= snooze))) {
        // Avisos perdidos há mais de um dia (PC desligado) não aparecem, só ficam como atrasados.
        if (now - due < DAY) this.onFire(it, !!snooze);
        this.state.fired[it.key] = now;
        changed = true;
      }
      // Repetição: depois de avisar, a data da linha anda para a próxima ocorrência.
      const snoozeActive = this.state.snooze[it.key] && this.state.snooze[it.key] > now;
      if (it.recur && it.at <= now && this.state.fired[it.key] && !snoozeActive && !this.advancing.has(it.key)) {
        const next = nextOccurrence(it.date, it.time, it.recur, now);
        const raw = withDate(it.raw, ymd(next));
        if (raw !== it.raw) {
          this.advancing.add(it.key);
          this.onAdvance(it, raw);
        }
      }
    }
    if (changed) this.save();
  }

  save() {
    const limit = Date.now() - 40 * DAY;
    for (const bag of [this.state.fired, this.state.snooze]) {
      for (const [k, v] of Object.entries(bag)) if (v < limit) delete bag[k];
    }
    try { fs.writeFileSync(this.statePath, JSON.stringify(this.state)); } catch (e) { console.error('reminders state', e); }
  }
}

module.exports = { Reminders };
