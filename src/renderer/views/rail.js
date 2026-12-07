// the area bar on the left
import { t } from '../../core/i18n/index.js';
import { areaImgUrl, areaInitials, areaPath, saveAreas, setArea } from '../areas/areas.js';
import { areaDialog } from '../dialogs/area.js';
import { $, api, esc } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { platformIcon } from '../areas/kinds.js';
import { hasBoard, renderBoard } from './board.js';
import { setView } from './view.js';
import { S } from '../lib/state.js';
import { dueCount } from '../reminders/data.js';

export const rail = $('#rail');
export function renderRail() {
  if (!rail) return;
  const anyBoard = S.areas.some(hasBoard);
  $('#nav-board').hidden = !anyBoard;
  if (S.view === 'board') { if (anyBoard) renderBoard(); else setView('today'); }
  const items = S.areas.map((a, i) => {
    const n = dueCount(a);
    const url = areaImgUrl(a);
    const face = url ? `<span class="emb"><img src="${url}" alt=""></span>` : `<span>${esc(areaInitials(a.name))}</span>`;
    return `<button class="area-btn${url ? ' has-img' : ''}${S.area === a ? ' on' : ''}" data-i="${i}" draggable="true" style="--c:${a.color}" title="${esc(a.name)} (Alt+${i + 1})">${face}${a.kind === 'content' ? `<i class="plat">${platformIcon(a.platform, 10)}</i>` : ''}${n ? `<i class="cnt">${n > 9 ? '9+' : n}</i>` : ''}</button>`;
  }).join('');
  rail.innerHTML = `<button class="area-btn all${S.area ? '' : ' on'}" data-i="-1" title="${t('Todas as áreas (Alt+0)')}">${svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 18)}</button>
    <div class="rail-sep"></div>${items}
    <button class="area-btn add" data-act="add" title="${t('Nova área (uma por empresa, por exemplo)')}">${svg('<path d="M12 5v14M5 12h14"/>', 18)}</button>`;
}
rail.addEventListener('click', e => {
  const b = e.target.closest('.area-btn');
  if (!b || !S.root) return;
  if (b.dataset.act === 'add') { areaDialog({}); return; }
  const i = +b.dataset.i;
  setArea(i < 0 ? null : S.areas[i]);
});
rail.addEventListener('contextmenu', async e => {
  const b = e.target.closest('.area-btn[data-i]');
  e.preventDefault();
  if (!b || +b.dataset.i < 0) return;
  const a = S.areas[+b.dataset.i];
  const act = await api.contextMenu([
    { id: 'edit', label: t('Editar nome, tipo, cor e imagem…') },
    ...(a.image ? [{ id: 'noimg', label: t('Tirar a imagem') }] : []),
    { id: 'reveal', label: t('Mostrar pasta no Explorer') },
    '-',
    { id: 'up', label: t('Mover para cima'), enabled: S.areas.indexOf(a) > 0 },
    { id: 'down', label: t('Mover para baixo'), enabled: S.areas.indexOf(a) < S.areas.length - 1 },
    '-',
    { id: 'remove', label: t('Deixar de ser área (as notas ficam)') },
  ]);
  if (act === 'edit') areaDialog({ edit: a });
  if (act === 'noimg') saveAreas(S.areas.map(x => (x === a ? { ...x, image: null } : x)));
  if (act === 'reveal') api.reveal(areaPath(a));
  if (act === 'up' || act === 'down') { const i = S.areas.indexOf(a); moveArea(i, act === 'up' ? i - 1 : i + 2); }
  if (act === 'remove') {
    const ok = await api.confirm(t('Tirar “{name}” das áreas?', { name: a.name }), t('A pasta e as notas continuam onde estão. Só deixa de aparecer como área separada.'), t('Tirar'));
    if (ok) saveAreas(S.areas.filter(x => x !== a));
  }
});

// ---------------------------------------------------------------- reordering
// Drag an area up or down the bar; the new order is saved with the areas (in the notes folder),
// so it stays after restarting and Alt+1, Alt+2… follow it. While dragging, the other areas
// slide out of the way and the dragged one leaves a faint gap where it will land.

// to: the slot it goes before (0..length), as the context menu's up/down use it
export function moveArea(from, to) {
  return placeArea(from, to > from ? to - 1 : to);
}
// at: the area's final position in the list
async function placeArea(from, at) {
  if (from < 0 || from >= S.areas.length) return;
  at = Math.max(0, Math.min(S.areas.length - 1, at));
  if (at === from) return;
  const list = S.areas.slice();
  const [a] = list.splice(from, 1);
  list.splice(at, 0, a);
  await saveAreas(list);
  // a little landing, so the eye follows where it went
  const b = rail.querySelector(`.area-btn[data-i="${S.areas.indexOf(S.areas.find(x => x.folder === a.folder))}"]`);
  if (b) { b.classList.add('landed'); b.addEventListener('animationend', () => b.classList.remove('landed'), { once: true }); }
}

const DRAG = 'application/x-morrow-area';
let drag = null; // { from, centers, step, at }
const areaBtns = () => [...rail.querySelectorAll('.area-btn[data-i]')].filter(b => +b.dataset.i >= 0);

// final position for the pointer's height, from where the areas were before anything moved
const targetAt = y => drag.centers.filter((cy, i) => i !== drag.from && cy < y).length;
function preview(at) {
  if (at === drag.at) return;
  drag.at = at;
  for (const b of areaBtns()) {
    const i = +b.dataset.i;
    let dy = 0;
    if (i === drag.from) dy = (at - drag.from) * drag.step;
    else if (drag.from < at && i > drag.from && i <= at) dy = -drag.step;
    else if (drag.from > at && i >= at && i < drag.from) dy = drag.step;
    b.style.transform = dy ? `translateY(${dy}px)` : '';
  }
}
function endDrag() {
  if (!drag) return;
  drag = null;
  rail.classList.remove('sorting');
  for (const b of areaBtns()) { b.style.transform = ''; b.classList.remove('dragging'); }
}

rail.addEventListener('dragstart', e => {
  const b = e.target.closest('.area-btn[data-i]');
  if (!b || +b.dataset.i < 0) { e.preventDefault(); return; }
  const bs = areaBtns();
  const rects = bs.map(x => x.getBoundingClientRect());
  drag = {
    from: +b.dataset.i,
    centers: rects.map(r => r.top + r.height / 2),
    step: rects.length > 1 ? rects[1].top - rects[0].top : rects[0].height + 6,
    at: +b.dataset.i,
  };
  e.dataTransfer.setData(DRAG, String(drag.from));
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setDragImage(b, b.offsetWidth / 2, b.offsetHeight / 2);
  // after the browser takes its picture of the button, it turns into the gap
  requestAnimationFrame(() => { if (drag) { rail.classList.add('sorting'); b.classList.add('dragging'); } });
});
rail.addEventListener('dragover', e => {
  if (!drag) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  preview(targetAt(e.clientY));
});
rail.addEventListener('drop', e => {
  if (!drag) return;
  e.preventDefault();
  const { from } = drag;
  const at = targetAt(e.clientY);
  if (at === from) { endDrag(); return; }
  // keep the slid positions until the bar redraws in the new order, so nothing jumps
  drag = null;
  placeArea(from, at).finally(() => rail.classList.remove('sorting'));
});
rail.addEventListener('dragend', () => { if (drag) endDrag(); });
