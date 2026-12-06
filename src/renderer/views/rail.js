// the area bar on the left
import { t } from '../../core/i18n/index.js';
import { areaImgUrl, areaInitials, areaPath, saveAreas, setArea } from '../areas/areas.js';
import { areaDialog } from '../dialogs/area.js';
import { $, api, esc } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { kindOf, platformIcon } from '../areas/kinds.js';
import { renderBoard } from './board.js';
import { setView } from './view.js';
import { S } from '../lib/state.js';
import { dueCount } from '../reminders/data.js';

export const rail = $('#rail');
export function renderRail() {
  if (!rail) return;
  const hasContent = S.areas.some(a => kindOf(a) === 'content');
  $('#nav-board').hidden = !hasContent;
  if (S.view === 'board') { if (hasContent) renderBoard(); else setView('today'); }
  const items = S.areas.map((a, i) => {
    const n = dueCount(a);
    const url = areaImgUrl(a);
    const face = url ? `<span class="emb"><img src="${url}" alt=""></span>` : `<span>${esc(areaInitials(a.name))}</span>`;
    return `<button class="area-btn${url ? ' has-img' : ''}${S.area === a ? ' on' : ''}" data-i="${i}" style="--c:${a.color}" title="${esc(a.name)} (Alt+${i + 1})">${face}${a.kind === 'content' ? `<i class="plat">${platformIcon(a.platform, 10)}</i>` : ''}${n ? `<i class="cnt">${n > 9 ? '9+' : n}</i>` : ''}</button>`;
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
    { id: 'remove', label: t('Deixar de ser área (as notas ficam)') },
  ]);
  if (act === 'edit') areaDialog({ edit: a });
  if (act === 'noimg') saveAreas(S.areas.map(x => (x === a ? { ...x, image: null } : x)));
  if (act === 'reveal') api.reveal(areaPath(a));
  if (act === 'remove') {
    const ok = await api.confirm(t('Tirar “{name}” das áreas?', { name: a.name }), t('A pasta e as notas continuam onde estão. Só deixa de aparecer como área separada.'), t('Tirar'));
    if (ok) saveAreas(S.areas.filter(x => x !== a));
  }
});
