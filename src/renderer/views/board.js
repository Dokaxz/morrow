// Production board of a content area: one column per stage (Idea → Published). Drag a piece to
// another column, or focus it and use ← →, to change its stage in the note.
import { t, tn } from '../../core/i18n/index.js';
import { formatIcon, formatLabel, kindOf, platformIcon, PLATFORMS, STAGES, stageLabel } from '../areas/kinds.js';
import { byDate, newPieceDialog, pieceLate } from '../content/pieces.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { areaOf } from '../areas/areas.js';
import { loadReminders, whenText } from '../reminders/data.js';
import { setView } from './view.js';

export const ICO_BOARD = '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="16" y="4" width="5" height="7" rx="1.5"/>';
const PUBLISHED_SHOWN = 8;

export const contentAreas = () => S.areas.filter(a => kindOf(a) === 'content');
// the area on the board: the one picked in the bar when it is a content area, else the last one seen
export function boardArea() {
  const list = contentAreas();
  if (S.area && kindOf(S.area) === 'content') return S.area;
  return list.find(a => a.folder === S.boardArea) || list[0] || null;
}
let showAllPublished = false;

function card(p) {
  const meta = [formatLabel(p.format), p.date ? whenText(p.at, p.time) : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="bcard${pieceLate(p) ? ' late' : ''}" draggable="true" tabindex="0" data-file="${esc(p.file)}" title="${t('Arraste para outra coluna, ou use ← →')}">
    <span class="bcard-ico">${formatIcon(p.format, 14)}</span>
    <div class="bcard-body"><b>${esc(p.title)}</b>${meta ? `<span>${meta}</span>` : ''}</div>
  </div>`;
}

export function renderBoard() {
  const el = $('#board');
  if (!el) return;
  const area = boardArea();
  if (!S.root || !area) { el.innerHTML = ''; return; }
  S.boardArea = area.folder;
  const pieces = S.content.filter(p => areaOf(p.file) === area).sort(byDate);
  const tabs = !S.area && contentAreas().length > 1
    ? `<div class="board-tabs">${contentAreas().map(a => `<button class="chip-btn${a === area ? ' on' : ''}" data-board-area="${esc(a.folder)}">${platformIcon(a.platform, 13)} ${esc(a.name)}</button>`).join('')}</div>`
    : '';
  const cols = STAGES.map(s => {
    let list = pieces.filter(p => p.stage === s);
    let more = '';
    if (s === 'published') {
      list = list.sort((a, b) => (b.at ?? b.mtime) - (a.at ?? a.mtime));
      if (!showAllPublished && list.length > PUBLISHED_SHOWN) {
        more = `<button class="bcol-more" data-more-published>${t('+ {n} publicadas', { n: list.length - PUBLISHED_SHOWN })}</button>`;
        list = list.slice(0, PUBLISHED_SHOWN);
      }
    }
    const count = pieces.filter(p => p.stage === s).length;
    return `<section class="bcol s-${s}" data-stage="${s}">
      <header><span>${esc(stageLabel(s))}</span><em>${count || ''}</em>${s !== 'published' ? `<button class="icon-btn" data-new-stage="${s}" title="${t('Nova peça em {stage}', { stage: esc(stageLabel(s)) })}">${svg('<path d="M12 5v14M5 12h14"/>', 14)}</button>` : ''}</header>
      <div class="bcol-list">${list.map(card).join('')}${more}</div>
    </section>`;
  }).join('');
  const total = pieces.filter(p => p.stage !== 'published').length;
  // the card with the keyboard focus keeps it when the board is drawn again
  const focused = document.activeElement && document.activeElement.closest && document.activeElement.closest('#board .bcard');
  const keep = focused ? focused.dataset.file : null;
  el.innerHTML = `<div class="board-inner">
    <header class="today-head">
      <div><h1>${t('Quadro')}</h1><p>${area.platform ? `${platformIcon(area.platform, 13)} ` : ''}<b style="color:${area.color}">${esc(area.name)}</b>${area.platform ? ` · ${esc(PLATFORMS[area.platform].name)}` : ''} · ${tn(total, '{n} peça em andamento', '{n} peças em andamento')}</p></div>
      <span class="grow"></span>
      <button class="btn primary small" data-new-stage="idea">${t('+ Peça')}</button>
    </header>
    ${tabs}
    <div class="board-cols">${cols}</div>
  </div>`;
  if (keep) { const again = [...el.querySelectorAll('.bcard')].find(x => x.dataset.file === keep); if (again) again.focus(); }
}

async function moveTo(file, stage) {
  const p = S.content.find(x => x.file === file);
  if (!p || p.stage === stage) return;
  p.stage = stage; // shows at once; the note is written next
  renderBoard();
  try {
    await api.contentSet(file, { stage });
    if (stage === 'published') toast(t('Publicado! Boa.'));
  } catch (err) { toast(errMsg(err)); }
  await loadReminders();
}

const board = $('#board');
board.addEventListener('click', async e => {
  const tab = e.target.closest('[data-board-area]');
  if (tab) { S.boardArea = tab.dataset.boardArea; renderBoard(); return; }
  const nw = e.target.closest('[data-new-stage]');
  if (nw) { newPieceDialog(boardArea(), { stage: nw.dataset.newStage, open: false }); return; }
  if (e.target.closest('[data-more-published]')) { showAllPublished = true; renderBoard(); return; }
  const c = e.target.closest('.bcard');
  if (c) { await openFile(c.dataset.file); setView('notes'); }
});
board.addEventListener('keydown', e => {
  const c = e.target.closest('.bcard');
  if (!c) return;
  if (e.key === 'Enter') { e.preventDefault(); c.click(); return; }
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const p = S.content.find(x => x.file === c.dataset.file);
  const i = STAGES.indexOf(p && p.stage) + (e.key === 'ArrowRight' ? 1 : -1);
  if (!p || i < 0 || i >= STAGES.length) return;
  moveTo(p.file, STAGES[i]);
});
// drag and drop between columns
let dragging = null;
board.addEventListener('dragstart', e => {
  const c = e.target.closest('.bcard');
  if (!c) return;
  dragging = c.dataset.file;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragging);
  requestAnimationFrame(() => c.classList.add('dragging'));
});
board.addEventListener('dragend', () => {
  dragging = null;
  for (const x of board.querySelectorAll('.dragging, .drop')) x.classList.remove('dragging', 'drop');
});
board.addEventListener('dragover', e => {
  const col = dragging && e.target.closest('.bcol');
  if (!col) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  for (const x of board.querySelectorAll('.bcol.drop')) if (x !== col) x.classList.remove('drop');
  col.classList.add('drop');
});
board.addEventListener('drop', e => {
  const col = dragging && e.target.closest('.bcol');
  if (!col) return;
  e.preventDefault();
  const file = dragging;
  dragging = null;
  col.classList.remove('drop');
  moveTo(file, col.dataset.stage);
});
