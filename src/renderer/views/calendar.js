// the calendar view and reminder rows
import core from '../../core/reminders/parse.js';
import { t, locale } from '../../core/i18n/index.js';
import { areaStyle, inArea } from '../areas/areas.js';
import { areaByFolder, issueClick, issueInArea, issueRow } from '../connections/issues.js';
import { reminderDialog } from '../dialogs/reminder.js';
import { pieceChange, pieceRow } from '../content/pieces.js';
import { $, esc, toast } from '../lib/dom.js';
import { icoEdit, icoRepeat, icoTrash, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openDailyNote } from '../notes/daily.js';
import { openFile } from '../notes/open.js';
import { deleteReminder, editLine, reminderSettings, toggleReminderDone } from '../reminders/actions.js';
import { cap, DAY, dayStart, loadReminders, noteName, occurrences, parseYmd, whenText } from '../reminders/data.js';
import { setView } from './view.js';

export function reminderRow(o, i) {
  const late = !o.done && o.at < Date.now();
  const meta = [
    esc(whenText(o.at, o.time || (o.virtual ? null : '09:00'))),
    o.recur ? `${icoRepeat} ${esc(core.recurLabel(o.recur))}` : '',
    o.snoozed ? esc(t('adiado até {time}', { time: core.hm(new Date(o.snoozed)) })) : '',
  ].filter(Boolean).join(' · ');
  return `<div class="rem${o.done ? ' done' : ''}${late ? ' late' : ''}" data-idx="${i}">
    ${o.virtual ? `<span class="rep" title="${t('Próxima repetição')}" aria-label="${t('Próxima repetição')}">${icoRepeat}</span>` : `<input type="checkbox" title="${o.done ? t('Reabrir') : t('Concluir')}" aria-label="${o.done ? t('Reabrir') : t('Concluir')}: ${esc(o.title)}"${o.done ? ' checked' : ''}>`}
    <div class="rem-body">
      <div class="rem-title">${esc(o.title)}</div>
      <div class="rem-meta">${meta} · <a data-act="open" title="${t('Abrir a nota')}">${esc(noteName(o.file))}</a></div>
    </div>
    <button class="icon-btn" data-act="edit" title="${t('Editar')}">${icoEdit}</button>
    <button class="icon-btn" data-act="del" title="${t('Apagar')}">${icoTrash}</button>
  </div>`;
}

export function renderCalendar() {
  const el = $('#calendar');
  const m = S.cal.month;
  const start = new Date(m.getFullYear(), m.getMonth(), 1 - m.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 42);
  const occ = occurrences(start.getTime(), end.getTime());
  const by = new Map();
  for (const o of occ) {
    const k = core.ymd(new Date(o.at));
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(o);
  }
  const now = Date.now();
  const today = core.ymd(new Date());
  const issBy = new Map();
  for (const i of S.issues) {
    if (!i.due || !issueInArea(i)) continue;
    if (!issBy.has(i.due)) issBy.set(i.due, []);
    issBy.get(i.due).push(i);
  }
  // content pieces by publish day
  const pubBy = new Map();
  for (const p of S.content) {
    if (!p.date || !inArea(p.file)) continue;
    if (!pubBy.has(p.date)) pubBy.set(p.date, []);
    pubBy.get(p.date).push(p);
  }
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const k = core.ymd(d);
    const list = by.get(k) || [];
    const issDay = issBy.get(k) || [];
    const pubDay = pubBy.get(k) || [];
    const cls = ['cell', d.getMonth() !== m.getMonth() && 'out', k === today && 'today', k === S.cal.selected && 'sel', (d.getDay() === 0 || d.getDay() === 6) && 'weekend'].filter(Boolean).join(' ');
    const chips = list.slice(0, 3).map(o =>
      `<div class="chip${o.done ? ' done' : ''}${!o.done && o.at < now ? ' late' : ''}${o.virtual ? ' virtual' : ''}"${areaStyle(o.file)}>${o.time ? `<b>${o.time}</b> ` : ''}${esc(o.title)}</div>`).join('');
    const pubRoom = Math.max(0, 3 - Math.min(list.length, 3));
    const pubChips = pubDay.slice(0, pubRoom).map(p => `<div class="chip pub${p.stage === 'published' ? ' done' : ''}${p.stage !== 'published' && p.at < now ? ' late' : ''}"${areaStyle(p.file)}>${p.time ? `<b>${p.time}</b> ` : ''}${esc(p.title)}</div>`).join('');
    const room = Math.max(1, 3 - Math.min(list.length + Math.min(pubDay.length, pubRoom), 3));
    const issChips = issDay.slice(0, room).map(i => `<div class="chip issue${i.due < today ? ' late' : ''}"${areaByFolder(i.area) ? ` style="--c:${areaByFolder(i.area).color}"` : ''}><b>${esc(i.key)}</b> ${esc(i.title)}</div>`).join('');
    const extra = Math.max(0, list.length - 3) + Math.max(0, pubDay.length - pubRoom) + Math.max(0, issDay.length - room);
    cells += `<div class="${cls}" data-day="${k}"><span class="num">${d.getDate()}</span>${chips}${pubChips}${issChips}${extra > 0 ? `<div class="more">+${extra}</div>` : ''}</div>`;
  }

  const sel = parseYmd(S.cal.selected);
  const dayList = occurrences(sel.getTime(), sel.getTime() + DAY);
  const overdue = S.cal.selected === today
    ? S.reminders.filter(r => !r.done && !r.recur && r.at < dayStart(new Date()).getTime() && inArea(r.file)).map(r => ({ ...r, virtual: false }))
    : [];
  S.rows = [...overdue, ...dayList];
  const title = cap(sel.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }));
  const monthTitle = cap(m.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }));

  el.innerHTML = `
    <div class="cal-main">
      <header class="cal-head">
        <button class="icon-btn" data-nav="-1" title="${t('Mês anterior')}">${svg('<path d="m15 6-6 6 6 6"/>')}</button>
        <h2>${monthTitle}</h2>
        <button class="icon-btn" data-nav="1" title="${t('Próximo mês')}">${svg('<path d="m9 6 6 6-6 6"/>')}</button>
        <button class="btn small" data-act="today">${t('Hoje')}</button>
        <span class="grow"></span>
        <button class="icon-btn" data-act="settings" title="${t('Opções dos lembretes')}">${svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')}</button>
        <button class="btn primary small" data-act="new">${t('+ Lembrete')} <kbd>Ctrl Shift L</kbd></button>
      </header>
      <div class="cal-grid">
        ${[t('Dom'), t('Seg'), t('Ter'), t('Qua'), t('Qui'), t('Sex'), t('Sáb')].map(w => `<div class="wd">${w}</div>`).join('')}
        ${cells}
      </div>
    </div>
    <aside class="cal-day">
      <h3>${esc(title)}</h3>
      <div class="day-actions">
        <button class="btn small" data-act="new-day">${t('+ Lembrete neste dia')}</button>
        <button class="btn small" data-act="daily-note">${t('Nota do dia')}</button>
      </div>
      ${overdue.length ? `<div class="sec late">${t('Atrasados')}</div>${overdue.map((o, i) => reminderRow(o, i)).join('')}` : ''}
      ${overdue.length && dayList.length ? `<div class="sec">${t('Hoje')}</div>` : ''}
      ${dayList.map((o, i) => reminderRow(o, i + overdue.length)).join('') || ((pubBy.get(S.cal.selected) || []).length ? '' : `<p class="none">${t('Nada marcado para este dia.')}<br>${t('Clique duas vezes num dia para criar um lembrete.')}</p>`)}
      ${(pubBy.get(S.cal.selected) || []).length ? `<div class="sec">${t('Publicações')}</div>${pubBy.get(S.cal.selected).map(pieceRow).join('')}` : ''}
      ${(issBy.get(S.cal.selected) || []).length ? `<div class="sec">${t('Prazos de issues')}</div>${issBy.get(S.cal.selected).map(issueRow).join('')}` : ''}
      <p class="tip">${t('Dica: qualquer tarefa com data numa nota vira lembrete, assim:')} <code>- [ ] ${t('Pagar a luz')} (@${esc(S.cal.selected)} 10:00)</code></p>
    </aside>`;
}

export const cal = $('#calendar');
cal.addEventListener('click', async e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    S.cal.month = new Date(S.cal.month.getFullYear(), S.cal.month.getMonth() + +nav.dataset.nav, 1);
    renderCalendar();
    return;
  }
  if (await issueClick(e)) return;
  const op = e.target.closest('[data-open]');
  if (op) { await openFile(op.dataset.open); setView('notes'); return; }
  if (e.target.closest('.stage-sel')) return;
  if (await rowAction(e)) return;
  const act = e.target.closest('[data-act]');
  if (act) {
    const a = act.dataset.act;
    if (a === 'today') {
      const n = new Date();
      S.cal.month = new Date(n.getFullYear(), n.getMonth(), 1);
      S.cal.selected = core.ymd(n);
      renderCalendar();
    } else if (a === 'new') reminderDialog({ date: S.cal.selected });
    else if (a === 'new-day') reminderDialog({ date: S.cal.selected });
    else if (a === 'daily-note') openDailyNote(S.cal.selected);
    else if (a === 'settings') reminderSettings();
    return;
  }
  const cell = e.target.closest('.cell');
  if (cell) {
    S.cal.selected = cell.dataset.day;
    const d = parseYmd(cell.dataset.day);
    if (d.getMonth() !== S.cal.month.getMonth()) S.cal.month = new Date(d.getFullYear(), d.getMonth(), 1);
    renderCalendar();
  }
});
cal.addEventListener('change', e => { pieceChange(e); });
cal.addEventListener('dblclick', e => {
  const cell = e.target.closest('.cell');
  if (cell) reminderDialog({ date: cell.dataset.day });
});

// ações das linhas de lembrete/tarefa (usadas no calendário e na tela Hoje)
export async function rowAction(e) {
  const row = e.target.closest('.rem');
  if (!row) return false;
  const item = S.rows[+row.dataset.idx];
  if (!item) return false;
  if (e.target.matches('input[type=checkbox]')) {
    e.preventDefault();
    if (item.kind === 'task') toggleTaskDone(item); else toggleReminderDone(item);
    return true;
  }
  const act = e.target.closest('[data-act]');
  if (!act) return false;
  const a = act.dataset.act;
  if (a === 'open') { await openFile(item.file, item.line != null ? { line: item.line } : {}); setView('notes'); }
  else if (a === 'edit') reminderDialog({ edit: item });
  else if (a === 'del') deleteReminder(item);
  else if (a === 'remind') reminderDialog({ fromTask: item });
  else return false;
  return true;
}

export async function toggleTaskDone(task) {
  if (await editLine(task.file, task.line, task.raw, task.raw.replace(/\[[ /]\]/, '[x]'))) toast(t('Tarefa concluída'));
  loadReminders();
}
