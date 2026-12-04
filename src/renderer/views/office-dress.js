// Customize the office: how the people of each area's room dress (everyday clothes, suit and tie, lab coat
// or a uniform) and in what colour. Each change is saved in the area (outfit: { style, color }) and shows in
// the Office right away; the previews are drawn with the Office's own sprites.
import { t } from '../../core/i18n/index.js';
import { AREA_COLORS, areaMark, saveAreas } from '../areas/areas.js';
import { overlay } from '../dialogs/overlay.js';
import { esc } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { dressOfArea, dressPreview, renderOffice } from './office.js';

const STYLES = () => [
  { id: 'casual', label: t('Do dia a dia') },
  { id: 'suit', label: t('Terno e gravata') },
  { id: 'coat', label: t('Jaleco') },
  { id: 'uniform', label: t('Uniforme') },
];
// besides the area colours, a few sober ones (navy, wine, graphite, white)
const EXTRA = ['#1f3a68', '#7a1f3d', '#4a4f5c', '#f2f0ea'];
const PREVIEW_SCALE = 3;

function previewHtml(dress) {
  return `<span class="dress-people" data-dress="${esc(JSON.stringify(dress || null))}"></span>`;
}
// fills each preview slot with copies of the cached sprites (a canvas can't be in two places at once)
function paintPreviews(root) {
  for (const slot of root.querySelectorAll('.dress-people')) {
    const dress = JSON.parse(slot.dataset.dress);
    slot.innerHTML = '';
    for (const spr of dressPreview(dress, 2)) {
      const c = document.createElement('canvas');
      c.width = spr.width; c.height = spr.height;
      c.style.width = `${spr.width * PREVIEW_SCALE}px`;
      c.style.height = `${spr.height * PREVIEW_SCALE}px`;
      c.getContext('2d').drawImage(spr, 0, 0);
      slot.appendChild(c);
    }
  }
}

export function dressDialog() {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = 'dialog dress-dialog';
  let saving = null;
  const outfitOf = a => {
    const d = dressOfArea(a);
    return d || { style: 'casual', color: a.color };
  };
  const section = a => {
    const cur = outfitOf(a);
    const colors = [...new Set([a.color, ...AREA_COLORS, ...EXTRA])];
    return `<section class="dress-area" data-f="${esc(a.folder)}">
      <header>${areaMark(a, 'mark conn-mark')}<b>${esc(a.name)}</b></header>
      <div class="dress-styles">${STYLES().map(s => {
        const look = s.id === 'casual' ? null : { style: s.id, color: cur.color };
        return `<button class="dress-style${cur.style === s.id ? ' on' : ''}" data-style="${s.id}">${previewHtml(look)}<span>${esc(s.label)}</span></button>`;
      }).join('')}</div>
      <div class="dress-colors"${cur.style === 'casual' ? ' hidden' : ''}>
        <span class="dress-colors-t">${cur.style === 'suit' ? t('Cor da gravata') : t('Cor')}</span>
        ${colors.map(c => `<button class="sw${c.toLowerCase() === String(cur.color).toLowerCase() ? ' on' : ''}" data-color="${c}" style="--c:${c}" title="${c}"></button>`).join('')}
        <label class="dress-pick" title="${t('Outra cor')}"><input type="color" value="${esc(cur.color)}"></label>
      </div>
    </section>`;
  };
  box.innerHTML = `<h2>${t('Personalizar o escritório')}</h2>
    <p class="where">${S.areas.length ? t('Como as pessoas de cada sala se vestem. Muda na hora no Escritório.') : t('Crie uma área para cada cliente e cada uma vira uma sala que dá para personalizar.')}</p>
    <div class="dialog-body dress-list"></div>
    <div class="actions"><button class="btn primary" data-a="ok">${t('Pronto')}</button></div>`;
  const body = box.querySelector('.dress-list');
  // only the body is redrawn, so its scroll position stays where it was
  const paint = () => { body.innerHTML = S.areas.map(section).join(''); paintPreviews(body); };
  // saves one area's outfit and redraws the Office (and this dialog) right away
  const set = (folder, patch) => {
    const list = S.areas.map(a => {
      if (a.folder !== folder) return a;
      const next = { ...outfitOf(a), ...patch };
      return { ...a, outfit: next.style === 'casual' ? null : next };
    });
    // show it now; the file is written right after
    S.areas = list;
    if (S.view === 'office') renderOffice();
    paint();
    saving = Promise.resolve(saving).then(() => saveAreas(list));
  };
  box.addEventListener('click', e => {
    const sec = e.target.closest('.dress-area');
    const st = e.target.closest('[data-style]');
    if (sec && st) { set(sec.dataset.f, { style: st.dataset.style }); return; }
    const sw = e.target.closest('[data-color]');
    if (sec && sw) { set(sec.dataset.f, { color: sw.dataset.color }); return; }
    if (e.target.closest('[data-a=ok]')) close();
  });
  box.addEventListener('change', e => {
    const sec = e.target.closest('.dress-area');
    if (sec && e.target.type === 'color') set(sec.dataset.f, { color: e.target.value });
  });
  paint();
  const close = overlay(box);
}
