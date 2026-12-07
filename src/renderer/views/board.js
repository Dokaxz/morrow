// The board. Content areas get the production board: one column per stage (Idea → Published); drag a
// piece to another column, or focus it and use ← →, to change its stage in the note. Project areas
// get A fazer, Fazendo, Feito, with the tasks of their notes and the issues of their GitHub repos
// (board-project.js).
import { t, tn } from '../../core/i18n/index.js';
import { formatIcon, formatLabel, kindOf, platformIcon, PLATFORMS, STAGES, stageLabel } from '../areas/kinds.js';
import { byDate, newPieceDialog, pieceLate } from '../content/pieces.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { areaOf } from '../areas/areas.js';
import { areaDialog } from '../dialogs/area.js';
import { issuesDialog } from '../connections/issues.js';
import { loadReminders, whenText } from '../reminders/data.js';
import { drawProject, loadProject, moveCard, newTaskField, nextCol, openCard, projectData, showAllDone, syncGithub } from './board-project.js';
import { loadYoutube, markPublished, matches, pieceVideoBits, syncYoutube, unmatched, videoCard, youtubeLine } from './board-youtube.js';
import { setView } from './view.js';

export const ICO_BOARD = '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="16" y="4" width="5" height="7" rx="1.5"/>';
const PUBLISHED_SHOWN = 8;

export const hasBoard = a => !!a && (kindOf(a) === 'content' || kindOf(a) === 'project');
export const boardAreas = () => S.areas.filter(hasBoard);
export const contentAreas = () => S.areas.filter(a => kindOf(a) === 'content');
// the area on the board: the one picked in the bar when it has a board, else the last one seen
export function boardArea() {
  const list = boardAreas();
  if (hasBoard(S.area)) return S.area;
  return list.find(a => a.folder === S.boardArea) || list[0] || null;
}
const isProject = a => kindOf(a) === 'project';
let showAllPublished = false;

function card(p, video) {
  const meta = [formatLabel(p.format), p.date ? whenText(p.at, p.time) : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="bcard${pieceLate(p) ? ' late' : ''}" draggable="true" tabindex="0" data-file="${esc(p.file)}" title="${t('Arraste para outra coluna, ou use ← →')}">
    <span class="bcard-ico">${formatIcon(p.format, 14)}</span>
    <div class="bcard-body"><b>${esc(p.title)}</b>${meta ? `<span>${meta}</span>` : ''}${pieceVideoBits(p, video)}</div>
  </div>`;
}

function tabsOf(area) {
  const list = boardAreas();
  if (S.area || list.length < 2) return '';
  const face = a => (isProject(a) ? `<i class="tab-dot" style="background:${a.color}"></i>` : platformIcon(a.platform, 13));
  return `<div class="board-tabs">${list.map(a => `<button class="chip-btn${a === area ? ' on' : ''}" data-board-area="${esc(a.folder)}">${face(a)} ${esc(a.name)}</button>`).join('')}</div>`;
}

// the project board is drawn at once from what it has, then again once the tasks and issues arrive
const redrawProject = () => {
  const el = $('#board');
  const area = boardArea();
  if (el && area && isProject(area) && S.view === 'board') drawProject(el, area, tabsOf(area));
};

export function renderBoard() {
  const el = $('#board');
  if (!el) return;
  const area = boardArea();
  if (!S.root || !area) { el.innerHTML = ''; return; }
  S.boardArea = area.folder;
  const tabs = tabsOf(area);
  if (isProject(area)) {
    if (projectData().folder === area.folder) drawProject(el, area, tabs);
    else el.innerHTML = `<div class="board-inner project"><header class="today-head"><div><h1>${t('Quadro')}</h1><p><b style="color:${area.color}">${esc(area.name)}</b> · ${t('Carregando…')}</p></div></header>${tabs}</div>`;
    loadProject(area).then(redrawProject);
    return;
  }
  const pieces = S.content.filter(p => areaOf(p.file) === area).sort(byDate);
  // the channel's videos: views on the pieces that match one, the others in Published
  const vids = matches(area, pieces);
  const loose = unmatched(area, vids).map(v => ({ loose: v, at: Date.parse(v.published) || 0 }));
  const cardOf = x => (x.loose ? videoCard(x.loose) : card(x, vids.get(x.file)));
  const cols = STAGES.map(s => {
    let list = pieces.filter(p => p.stage === s);
    let more = '';
    if (s === 'published') {
      list = [...list, ...loose].sort((a, b) => (b.at ?? b.mtime) - (a.at ?? a.mtime));
      if (!showAllPublished && list.length > PUBLISHED_SHOWN) {
        more = `<button class="bcol-more" data-more-published>${t('+ {n} publicadas', { n: list.length - PUBLISHED_SHOWN })}</button>`;
        list = list.slice(0, PUBLISHED_SHOWN);
      }
    }
    const count = pieces.filter(p => p.stage === s).length + (s === 'published' ? loose.length : 0);
    return `<section class="bcol s-${s}" data-stage="${s}">
      <header><span>${esc(stageLabel(s))}</span><em>${count || ''}</em>${s !== 'published' ? `<button class="icon-btn" data-new-stage="${s}" title="${t('Nova peça em {stage}', { stage: esc(stageLabel(s)) })}">${svg('<path d="M12 5v14M5 12h14"/>', 14)}</button>` : ''}</header>
      <div class="bcol-list">${list.map(cardOf).join('')}${more}</div>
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
    ${youtubeLine(area)}
    <div class="board-cols">${cols}</div>
  </div>`;
  if (keep) { const again = [...el.querySelectorAll('.bcard')].find(x => x.dataset.file === keep); if (again) again.focus(); }
  // the videos come after the first drawing; drawn again only when something new arrived
  loadYoutube(area).then(changed => { if (changed && S.view === 'board' && boardArea() === area) renderBoard(); });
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

// a card's id: the note of a piece, or the task/issue id on the project board
const cardId = c => c.dataset.card || c.dataset.file;
function move(id, where) {
  if (id.startsWith('t|') || id.startsWith('g|')) return moveCard(id, where, redrawProject);
  return moveTo(id, where);
}

const board = $('#board');
board.addEventListener('click', async e => {
  const tab = e.target.closest('[data-board-area]');
  if (tab) { S.boardArea = tab.dataset.boardArea; renderBoard(); return; }
  const area = boardArea();
  const nw = e.target.closest('[data-new-stage]');
  if (nw) { newPieceDialog(area, { stage: nw.dataset.newStage, open: false }); return; }
  const nt = e.target.closest('[data-new-task]');
  if (nt) {
    const col = board.querySelector(`.bcol[data-col="${nt.dataset.newTask}"]`);
    if (col) newTaskField(col, area, redrawProject);
    return;
  }
  if (e.target.closest('[data-more-published]')) { showAllPublished = true; renderBoard(); return; }
  if (e.target.closest('[data-more-done]')) { showAllDone(); redrawProject(); return; }
  if (e.target.closest('[data-board-sync]')) { syncGithub(area, redrawProject); return; }
  if (e.target.closest('[data-edit-area]')) { areaDialog({ edit: area }); return; }
  if (e.target.closest('[data-open-issues]')) { issuesDialog(); return; }
  if (e.target.closest('[data-yt-sync]')) { syncYoutube(area, renderBoard); return; }
  const mark = e.target.closest('[data-mark-pub]');
  if (mark) {
    const pc = mark.closest('.bcard');
    try { if (await markPublished(area, pc.dataset.file, mark.dataset.markPub)) await loadReminders(); } catch (err) { toast(errMsg(err)); }
    return;
  }
  const c = e.target.closest('.bcard');
  if (!c) return;
  if (c.dataset.video) { api.openLink(c.dataset.video); return; }
  if (c.dataset.card) {
    const task = await openCard(c.dataset.card);
    if (task) await openFile(task.file, { line: task.line });
    return;
  }
  await openFile(c.dataset.file);
  setView('notes');
});
board.addEventListener('keydown', e => {
  const c = e.target.closest('.bcard');
  if (!c) return;
  if (e.key === 'Enter') { e.preventDefault(); c.click(); return; }
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const dir = e.key === 'ArrowRight' ? 1 : -1;
  if (c.dataset.card) {
    const col = nextCol(c.dataset.card, dir);
    if (col) moveCard(c.dataset.card, col, redrawProject);
    return;
  }
  const p = S.content.find(x => x.file === c.dataset.file);
  const i = STAGES.indexOf(p && p.stage) + dir;
  if (!p || i < 0 || i >= STAGES.length) return;
  moveTo(p.file, STAGES[i]);
});
// drag and drop between columns (GitHub issues drag only when the account lets Morrow change them)
let dragging = null;
board.addEventListener('dragstart', e => {
  const c = e.target.closest('.bcard');
  if (!c || c.getAttribute('draggable') !== 'true') return;
  dragging = cardId(c);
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
  const id = dragging;
  dragging = null;
  col.classList.remove('drop');
  move(id, col.dataset.col || col.dataset.stage);
});
