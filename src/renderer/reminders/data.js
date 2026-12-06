// reminders and tasks loaded from the main process, dates as text, occurrences
import core from '../../core/reminders/parse.js';
import { t, locale } from '../../core/i18n/index.js';
import { areaOf, inArea } from '../areas/areas.js';
import { renderIssuesNav } from '../connections/issues.js';
import { $, api } from '../lib/dom.js';
import { basename, stripExt } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { renderCalendar } from '../views/calendar.js';
import { renderRail } from '../views/rail.js';
import { renderToday } from '../views/today.js';
import { renderBoard } from '../views/board.js';

// ---------------------------------------------------------------- lembretes e calendário
export const DAY = 24 * 3600 * 1000;
// file name of the quick-reminders note: a data path, the same in every language
export const REMINDERS_FILE = 'Lembretes.md';
export const RECUR_ORDER = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const noteName = p => stripExt(basename(p));

S.reminders = [];
S.view = 'notes';
S.cal = { month: new Date(new Date().getFullYear(), new Date().getMonth(), 1), selected: core.ymd(new Date()), rows: [] };

export function whenText(at, time) {
  const d = new Date(at);
  const today = dayStart(new Date()).getTime();
  const day = dayStart(d).getTime();
  const diff = Math.round((day - today) / DAY);
  const hhmm = time || null;
  let label;
  if (diff === 0) label = t('hoje');
  else if (diff === 1) label = t('amanhã');
  else if (diff === -1) label = t('ontem');
  else if (diff > 1 && diff < 7) label = d.toLocaleDateString(locale(), { weekday: 'long' });
  else label = d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  return hhmm ? `${label}, ${hhmm}` : label;
}

export async function loadReminders() {
  try {
    [S.reminders, S.tasks, S.recent] = await Promise.all([api.reminders(), api.tasks(), api.recent()]);
  } catch { S.reminders = []; S.tasks = []; S.recent = []; }
  try { S.issues = await api.issuesList(); } catch { S.issues = []; }
  try { S.content = await api.contentList(); } catch { S.content = []; }
  updateCalBadge();
  renderIssuesNav();
  if (S.view === 'calendar') renderCalendar();
  if (S.view === 'today') renderToday();
  if (S.view === 'board') renderBoard();
}

// pendentes até o fim de hoje (inclui atrasados), por área
export function dueCount(area) {
  const end = dayStart(new Date()).getTime() + DAY;
  return S.reminders.filter(r => !r.done && r.at < end && (area === undefined ? inArea(r.file) : areaOf(r.file) === area)).length;
}

export function updateCalBadge() {
  const n = dueCount();
  const c = $('#cnt-today');
  c.textContent = n ? (n > 99 ? '99+' : String(n)) : '';
  c.classList.toggle('hot', n > 0);
  renderRail();
}

// lembretes do intervalo (da área escolhida), incluindo as próximas repetições
export function occurrences(from, to) {
  const out = [];
  for (const r of S.reminders) {
    if (!inArea(r.file)) continue;
    if (r.at >= from && r.at < to) out.push({ ...r, virtual: false });
    if (!r.recur || r.done) continue;
    let d = core.nextOccurrence(r.date, r.time, r.recur, Math.max(r.at, from - 1));
    for (let guard = 0; d.getTime() < to && guard < 400; guard++) {
      if (d.getTime() >= from && d.getTime() !== r.at) out.push({ ...r, at: d.getTime(), date: core.ymd(d), virtual: true });
      d = core.nextOccurrence(core.ymd(d), r.time, r.recur, d.getTime());
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
