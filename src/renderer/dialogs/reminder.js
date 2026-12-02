// new / edit reminder dialog
import { placeholder } from '@codemirror/view';
import core from '../../core/reminders/parse.js';
import { t } from '../../core/i18n/index.js';
import { areaPath } from '../areas/areas.js';
import { overlay } from './overlay.js';
import { errMsg, esc, toast } from '../lib/dom.js';
import { samePath, trimSep } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { showWelcome } from '../notes/root.js';
import { appendLine, editLine } from '../reminders/actions.js';
import { cap, loadReminders, noteName, RECUR_ORDER, REMINDERS_FILE, whenText } from '../reminders/data.js';
import { flatFiles, refreshTree } from '../views/tree.js';

// ---- caixa de novo lembrete
export function roundUp(date, minutes) {
  const d = new Date(date);
  d.setSeconds(0, 0);
  const r = d.getMinutes() % minutes;
  if (r) d.setMinutes(d.getMinutes() + (minutes - r));
  return d;
}
export const QUICK = [
  { label: t('Em 15 min'), at: () => roundUp(Date.now() + 15 * 60000, 1) },
  { label: t('Em 1 hora'), at: () => roundUp(Date.now() + 60 * 60000, 5) },
  { label: t('Hoje 18:00'), at: () => { const d = new Date(); d.setHours(18, 0, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); return d; } },
  { label: t('Amanhã 09:00'), at: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; } },
  { label: t('Segunda 09:00'), at: () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0); return d; } },
];

export function reminderDialog({ edit = null, date = null, text = '', fromTask = null } = {}) {
  if (!S.root) { showWelcome(true); toast(t('Escolha uma pasta de notas primeiro.')); return; }
  // "fromTask": uma tarefa sem data que ganha data na mesma linha
  const target = edit || fromTask;
  let when;
  if (edit) when = { date: edit.date, time: edit.time || '09:00' };
  else if (date && date !== core.ymd(new Date())) when = { date, time: '09:00' };
  else { const d = roundUp(Date.now() + 60 * 60000, 5); when = { date: core.ymd(d), time: core.hm(d) }; }

  const box = document.createElement('div');
  box.className = 'dialog rem-dialog';
  const areaSel = S.areas.length && !target
    ? `<label>${t('Área')}<select class="rem-area"><option value="">${t('Geral')}</option>${S.areas.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join('')}</select></label>`
    : '';
  box.innerHTML = `<h2>${edit ? t('Editar lembrete') : fromTask ? t('Lembrar desta tarefa') : t('Novo lembrete')}</h2>
    <input class="rem-text" placeholder="${t('O que lembrar? Ex.: Ligar pro dentista')}" spellcheck="true">
    <div class="quick">${QUICK.map((q, i) => `<button class="chip-btn" data-q="${i}">${q.label}</button>`).join('')}</div>
    <div class="fields">
      <label>${t('Dia')}<input type="date" class="rem-date"></label>
      <label>${t('Hora')}<input type="time" class="rem-time"></label>
      <label>${t('Repetir')}<select class="rem-recur"><option value="">${t('Não repete')}</option>${RECUR_ORDER.map(id => `<option value="${id}">${cap(core.recurLabel(id))}</option>`).join('')}</select></label>
      ${areaSel}
    </div>
    <p class="where">${target ? t('Na nota <b>{note}</b>.', { note: esc(noteName(target.file)) }) : t('Fica salvo em <b>{file}</b> da área, como uma tarefa com data.', { file: REMINDERS_FILE })}</p>
    <div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">${t('Salvar')}</button></div>`;
  const $t = box.querySelector('.rem-text');
  const $d = box.querySelector('.rem-date');
  const $h = box.querySelector('.rem-time');
  const $r = box.querySelector('.rem-recur');
  const $a = box.querySelector('.rem-area');
  $t.value = target ? target.title : text;
  $d.value = when.date;
  $h.value = when.time;
  $r.value = edit && edit.recur ? edit.recur : '';
  if ($a) $a.value = S.area ? String(S.areas.indexOf(S.area)) : '';
  const close = overlay(box);

  box.querySelector('.quick').addEventListener('click', e => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const d = QUICK[+b.dataset.q].at();
    $d.value = core.ymd(d);
    $h.value = core.hm(d);
    for (const x of box.querySelectorAll('.chip-btn')) x.classList.toggle('on', x === b);
  });

  const ok = async () => {
    const txt = $t.value.trim();
    if (!txt) { $t.focus(); return; }
    if (!$d.value) { $d.focus(); return; }
    let line = core.buildLine({ text: txt, date: $d.value, time: $h.value || null, recur: $r.value || null, done: edit ? edit.done : false });
    try {
      if (target) {
        const prefix = /^(\s*(?:[-*+]|\d+[.)])\s+)/.exec(target.raw);
        if (prefix) line = prefix[1] + line.slice(2);
        if (!(await editLine(target.file, target.line, target.raw, line))) { toast(t('Não achei essa linha. A nota mudou?')); return; }
      } else {
        const area = $a && $a.value !== '' ? S.areas[+$a.value] : null;
        const file = (area ? areaPath(area) : trimSep(S.root)) + '\\' + REMINDERS_FILE;
        const existed = flatFiles().some(f => samePath(f, file));
        await appendLine(file, line, `# ${t('Lembretes')}\n\n`);
        if (!existed) refreshTree();
      }
      close();
      const [y, mo, d] = $d.value.split('-').map(Number);
      const [hh, mi] = ($h.value || '09:00').split(':').map(Number);
      toast(t('Lembrete marcado para {when}', { when: whenText(new Date(y, mo - 1, d, hh, mi).getTime(), $h.value || '09:00') }));
      S.cal.selected = $d.value;
      loadReminders();
    } catch (err) { toast(errMsg(err)); }
  };
  box.querySelector('[data-a=ok]').onclick = ok;
  box.querySelector('[data-a=no]').onclick = () => close();
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); ok(); }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $t.focus();
  $t.select();
}
