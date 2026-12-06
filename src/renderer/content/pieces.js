// content pieces (videos, reels, posts) in the Today cards and the calendar, and the new piece dialog
import { t } from '../../core/i18n/index.js';
import { formatIcon, formatLabel, formatsFor, STAGES, stageLabel } from '../areas/kinds.js';
import { overlay } from '../dialogs/overlay.js';
import { api, errMsg, esc, toast } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { loadReminders, whenText } from '../reminders/data.js';
import { setView } from '../views/view.js';

S.content = [];

export const pieceLate = p => p.at != null && p.stage !== 'published' && p.at < Date.now();
// by publish date (undated last), then the most recently touched
export const byDate = (a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || b.mtime - a.mtime;

export function pieceRow(p) {
  const meta = [formatLabel(p.format), p.date ? whenText(p.at, p.time) : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="piece${pieceLate(p) ? ' late' : ''}${p.stage === 'published' ? ' done' : ''}" data-piece="${esc(p.file)}">
    <span class="piece-ico">${formatIcon(p.format)}</span>
    <div class="rem-body">
      <div class="rem-title"><a data-open="${esc(p.file)}" title="${t('Abrir a nota')}">${esc(p.title)}</a></div>
      ${meta ? `<div class="rem-meta">${meta}</div>` : ''}
    </div>
    <select class="stage-sel s-${p.stage}" title="${t('Etapa')}" aria-label="${t('Etapa de {name}', { name: esc(p.title) })}">${STAGES.map(s => `<option value="${s}"${s === p.stage ? ' selected' : ''}>${esc(stageLabel(s))}</option>`).join('')}</select>
  </div>`;
}

// the stage select of a piece row changed: write it in the note
export async function pieceChange(e) {
  const sel = e.target.closest('.stage-sel');
  const row = sel && sel.closest('[data-piece]');
  if (!row) return false;
  sel.blur();
  try {
    await api.contentSet(row.dataset.piece, { stage: sel.value });
    if (sel.value === 'published') toast(t('Publicado! Boa.'));
  } catch (err) { toast(errMsg(err)); }
  await loadReminders();
  return true;
}

export function newPieceDialog(area, { date = null, stage = 'idea', open = true } = {}) {
  if (!S.root || !area) return;
  const formats = formatsFor(area);
  let format = formats[0];
  const box = document.createElement('div');
  box.className = 'dialog piece-dialog';
  box.innerHTML = `<h2>${t('Nova peça em {area}', { area: esc(area.name) })}</h2>
    <input class="rem-text piece-title" placeholder="${t('Título. Ex.: Como organizo 3 clientes')}" spellcheck="true">
    <div class="quick piece-formats">${formats.map(f => `<button class="chip-btn" data-f="${f}">${formatIcon(f, 14)} ${esc(formatLabel(f))}</button>`).join('')}</div>
    <div class="fields">
      <label>${t('Etapa')}<select class="piece-stage">${STAGES.filter(s => s !== 'published').map(s => `<option value="${s}">${esc(stageLabel(s))}</option>`).join('')}</select></label>
      <label>${t('Publicar em')}<input type="date" class="piece-date"></label>
      <label>${t('Hora')}<input type="time" class="piece-time"></label>
    </div>
    <p class="where">${t('Vira uma nota na pasta <b>{folder}</b> da área, com um roteiro para preencher. A data aparece no calendário.', { folder: esc(`${area.folder}/${t('Conteúdo')}`) })}</p>
    <div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">${open ? t('Criar e abrir') : t('Criar')}</button></div>`;
  const $title = box.querySelector('.piece-title');
  const $date = box.querySelector('.piece-date');
  const $time = box.querySelector('.piece-time');
  if (date) $date.value = date;
  if (STAGES.includes(stage) && stage !== 'published') box.querySelector('.piece-stage').value = stage;
  const paint = () => { for (const b of box.querySelectorAll('[data-f]')) b.classList.toggle('on', b.dataset.f === format); };
  paint();
  box.querySelector('.piece-formats').addEventListener('click', e => {
    const b = e.target.closest('[data-f]');
    if (b) { format = b.dataset.f; paint(); $title.focus(); }
  });
  const close = overlay(box);
  const ok = async () => {
    const title = $title.value.trim();
    if (!title) { $title.focus(); return; }
    close();
    try {
      const file = await api.contentCreate({ folder: area.folder, title, format, stage: box.querySelector('.piece-stage').value, date: $date.value || null, time: $time.value || null });
      await loadReminders();
      if (!open) { toast(t('Peça criada')); return; }
      await openFile(file);
      setView('notes');
    } catch (err) { toast(errMsg(err)); }
  };
  box.querySelector('[data-a=ok]').onclick = ok;
  box.querySelector('[data-a=no]').onclick = () => close();
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); ok(); }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $title.focus();
}
