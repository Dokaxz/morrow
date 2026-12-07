'use strict';
// Lembretes são tarefas com data dentro das notas, no formato do plugin Reminder do Obsidian:
//   - [ ] Ligar pro dentista (@2026-12-02 14:30)
//   - [ ] Tomar remédio (@2026-12-02 08:00) 🔁 todo dia
// Sem hora, o aviso sai às 09:00. Usado pelo processo principal e pela interface.
// The recurrence after 🔁 is read in Portuguese or English ("todo dia" / "every day");
// new lines are written in the app's current language.
const { t, N_ } = require('../i18n/index.js');

const LINE_RE = /^(\s*(?:[-*+]|\d+[.)])\s+\[( |x|X|\/)\]\s+)(.*?)\(@(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?\)(.*)$/;
const RECUR_RE = /🔁\s*([^\n(]*)/u;
const DEFAULT_HOUR = 9;

// order matters: "every weekday" must win over "every day" and "every week"
const RECURS = [
  { id: 'weekdays', label: N_('dias úteis'), re: /dias? [úu]te(is|l)|week ?days?|work ?days?|business days?/i },
  { id: 'daily', label: N_('todo dia'), re: /todos? (os )?dias?|diári|every ?day|daily/i },
  { id: 'weekly', label: N_('toda semana'), re: /toda semana|semanal|every week|weekly/i },
  { id: 'monthly', label: N_('todo mês'), re: /todo m[êe]s|mensal|every month|monthly/i },
  { id: 'yearly', label: N_('todo ano'), re: /todo ano|anual|every year|yearly|annually/i },
];

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// label in the current language (the Portuguese label is the translation key)
const recurLabel = id => { const r = RECURS.find(x => x.id === id); return r ? t(r.label) : ''; };

function cleanTitle(s) {
  return s
    .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseLine(raw, file, line) {
  if (!raw || raw.indexOf('(@') < 0) return null;
  const m = LINE_RE.exec(raw);
  if (!m) return null;
  const [, , mark, before, y, mo, d, hh, mm, after] = m;
  const hasTime = hh != null;
  const at = new Date(+y, +mo - 1, +d, hasTime ? +hh : DEFAULT_HOUR, hasTime ? +mm : 0);
  if (isNaN(at.getTime()) || at.getMonth() !== +mo - 1) return null;
  let rest = `${before} ${after}`;
  let recur = null;
  const rm = RECUR_RE.exec(rest);
  if (rm) {
    const r = RECURS.find(x => x.re.test(rm[1]));
    if (r) recur = r.id;
    rest = rest.replace(RECUR_RE, '');
  }
  const title = cleanTitle(rest) || t('(sem título)');
  const date = `${y}-${mo}-${d}`;
  const time = hasTime ? `${pad(+hh)}:${mm}` : null;
  return {
    file, line, raw, title, date, time,
    at: at.getTime(),
    done: mark === 'x' || mark === 'X',
    doing: mark === '/',
    recur,
    key: `${String(file).toLowerCase()}|${title}|${date} ${time || ''}`,
  };
}

function parseText(text, file) {
  const out = [];
  if (text.indexOf('(@') < 0) return out;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const it = parseLine(lines[i], file, i);
    if (it) out.push(it);
  }
  return out;
}

// Tarefas abertas sem data: "- [ ] fazer tal coisa" ou "- [/] fazendo" (em andamento).
// Ignora as que estão dentro de blocos de código.
const TASK_RE = /^\s*(?:[-*+]|\d+[.)])\s+\[( |\/)\]\s+(.*\S.*)$/;
function parseTasks(text, file) {
  const out = [];
  if (text.indexOf('[ ]') < 0 && text.indexOf('[/]') < 0) return out;
  const lines = text.split(/\r?\n/);
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence || l.indexOf('(@') >= 0) continue;
    const m = TASK_RE.exec(l);
    if (!m) continue;
    const title = cleanTitle(m[2]);
    if (title) out.push({ file, line: i, raw: l, title, doing: m[1] === '/' });
  }
  return out;
}

// Todas as caixinhas de uma nota, com e sem data, para o quadro de projeto:
// "[ ]" a fazer, "[/]" fazendo, "[x]" feito. Ignora blocos de código.
const CHECK_RE = /^\s*(?:[-*+]|\d+[.)])\s+\[( |x|X|\/)\]\s+(.*\S.*)$/;
const STATE_OF = { ' ': 'todo', '/': 'doing', x: 'done', X: 'done' };
const MARK_OF = { todo: ' ', doing: '/', done: 'x' };
function parseChecks(text, file) {
  const out = [];
  if (!/\[( |x|X|\/)\]/.test(text)) return out;
  const lines = text.split(/\r?\n/);
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence) continue;
    const m = CHECK_RE.exec(l);
    if (!m) continue;
    const state = STATE_OF[m[1]];
    const rem = l.indexOf('(@') >= 0 ? parseLine(l, file, i) : null;
    if (rem) out.push({ file, line: i, raw: l, title: rem.title, state, date: rem.date, time: rem.time, recur: rem.recur });
    else {
      const title = cleanTitle(m[2]);
      if (title) out.push({ file, line: i, raw: l, title, state, date: null, time: null, recur: null });
    }
  }
  return out;
}
// a mesma linha com a caixinha do estado pedido
const withState = (raw, state) => raw.replace(/\[( |x|X|\/)\]/, `[${MARK_OF[state] || ' '}]`);

function addMonths(dt, n, day0) {
  const t = new Date(dt.getFullYear(), dt.getMonth() + n, 1, dt.getHours(), dt.getMinutes());
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day0, last));
  return t;
}

// Primeira ocorrência depois de `after` (ms), partindo da data da linha.
function nextOccurrence(date, time, recur, after) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || `${DEFAULT_HOUR}:00`).split(':').map(Number);
  let dt = new Date(y, m - 1, d, hh, mm);
  let guard = 0;
  while (dt.getTime() <= after && guard++ < 20000) {
    if (recur === 'daily') dt.setDate(dt.getDate() + 1);
    else if (recur === 'weekdays') { do dt.setDate(dt.getDate() + 1); while (dt.getDay() === 0 || dt.getDay() === 6); }
    else if (recur === 'weekly') dt.setDate(dt.getDate() + 7);
    else if (recur === 'monthly') dt = addMonths(dt, 1, d);
    else if (recur === 'yearly') dt = addMonths(dt, 12, d);
    else break;
  }
  return dt;
}

const withDate = (raw, date) => raw.replace(/\(@\d{4}-\d{2}-\d{2}/, `(@${date}`);

function buildLine({ text, date, time, recur, done }) {
  const clean = String(text).replace(/[\r\n]+/g, ' ').replace(/\(@[^)]*\)/g, '').replace(/🔁.*$/u, '').replace(/\s+/g, ' ').trim() || t('Lembrete');
  return `- [${done ? 'x' : ' '}] ${clean} (@${date}${time ? ' ' + time : ''})${recur ? ' 🔁 ' + recurLabel(recur) : ''}`;
}

module.exports = { parseLine, parseText, parseTasks, parseChecks, withState, nextOccurrence, withDate, buildLine, recurLabel, RECURS, ymd, hm, pad };
