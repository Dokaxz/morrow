// new / edit area dialog
import { placeholder } from '@codemirror/view';
import { t } from '../../core/i18n/index.js';
import { AREA_COLORS, areaImgUrl, areaInitials, saveAreas } from '../areas/areas.js';
import { overlay } from './overlay.js';
import { api, errMsg, esc, toast } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { setView } from '../views/view.js';

export function areaDialog({ edit = null, folder = null } = {}) {
  if (!S.root) return;
  const used = new Set(S.areas.map(a => a.folder.toLowerCase()));
  const dirs = S.tree.filter(n => n.type === 'dir' && !used.has(n.name.toLowerCase()) && n.name.toLowerCase() !== 'diário');
  let color = edit ? edit.color : AREA_COLORS.find(c => !S.areas.some(a => a.color === c)) || AREA_COLORS[0];
  let image = edit ? edit.image || null : null;
  const outfit0 = edit && edit.outfit === 'suit' ? 'suit' : '';
  const box = document.createElement('div');
  box.className = 'dialog area-dialog';
  box.innerHTML = `<h2>${edit ? t('Editar área') : t('Nova área')}</h2>
    <p class="where">${edit ? '' : t('Uma área por empresa (e uma para a vida pessoal). Cada uma é uma pasta, com as notas, tarefas e lembretes dela.')}</p>
    <input class="area-name" placeholder="${t('Nome. Ex.: Empresa X, Pessoal')}" spellcheck="false">
    <div class="swatches">${AREA_COLORS.map(c => `<button class="sw" data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div>
    <div class="emblem-row">
      <div class="emblem-box" title="${t('Arraste uma imagem para cá')}"></div>
      <div class="emblem-text">
        <div><b>${t('Imagem')}</b> <span class="opt">${t('(opcional)')}</span></div>
        <div class="hint">${t('O logo da empresa, por exemplo. Aparece na barra da esquerda no lugar das iniciais.')}</div>
        <div class="emblem-actions"><button class="btn small" data-a="img">${t('Escolher imagem…')}</button><button class="btn small" data-a="noimg">${t('Tirar')}</button></div>
      </div>
    </div>
    <div class="fields one"><label>${t('Roupa dos agentes no Escritório')}<select class="area-outfit"><option value="">${t('Do dia a dia')}</option><option value="suit"${outfit0 ? ' selected' : ''}>${t('Terno e gravata')}</option></select></label></div>
    ${edit ? '' : `<div class="fields one"><label>${t('Pasta')}<select class="area-folder"><option value="">${t('Criar uma pasta nova com esse nome')}</option>${dirs.map(d => `<option value="${esc(d.name)}">${t('Usar a pasta “{name}”', { name: esc(d.name) })}</option>`).join('')}</select></label></div>`}
    <div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">${edit ? t('Salvar') : t('Criar área')}</button></div>`;
  const $n = box.querySelector('.area-name');
  const $f = box.querySelector('.area-folder');
  $n.value = edit ? edit.name : (folder || '');
  if ($f && folder) $f.value = folder;
  const $emb = box.querySelector('.emblem-box');
  const paint = () => {
    for (const s of box.querySelectorAll('.sw')) s.classList.toggle('on', s.dataset.c === color);
    $emb.style.setProperty('--c', color);
    const url = areaImgUrl({ image });
    $emb.classList.toggle('has-img', !!url);
    $emb.innerHTML = url ? `<img src="${url}" alt="">` : esc(areaInitials($n.value.trim() || '?'));
    box.querySelector('[data-a=noimg]').style.display = image ? '' : 'none';
  };
  box.querySelector('.swatches').addEventListener('click', e => {
    const s = e.target.closest('.sw');
    if (s) { color = s.dataset.c; paint(); }
  });
  const useImage = async getter => {
    try { const rel = await getter(); if (rel) { image = rel; paint(); } } catch (err) { toast(errMsg(err)); }
  };
  box.querySelector('[data-a=img]').onclick = () => useImage(() => api.pickAreaImage());
  box.querySelector('[data-a=noimg]').onclick = () => { image = null; paint(); };
  $emb.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); $emb.classList.add('drop'); });
  $emb.addEventListener('dragleave', () => $emb.classList.remove('drop'));
  $emb.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    $emb.classList.remove('drop');
    const file = [...(e.dataTransfer?.files || [])][0];
    const p = file && api.pathForFile(file);
    if (p) useImage(() => api.importAreaImage(p));
  });
  $emb.addEventListener('click', () => useImage(() => api.pickAreaImage()));
  paint();
  $n.addEventListener('input', () => { if (!image) paint(); });
  if ($f) $f.addEventListener('change', () => { if ($f.value && !$n.value.trim()) $n.value = $f.value; });
  const close = overlay(box);
  const ok = async () => {
    const name = $n.value.trim();
    if (!name) { $n.focus(); return; }
    const outfit = box.querySelector('.area-outfit').value || null;
    close();
    if (edit) {
      await saveAreas(S.areas.map(a => (a === edit ? { ...a, name, color, image, outfit } : a)));
    } else {
      const f = ($f && $f.value) || name.replace(/[<>:"/\\|?*]/g, '-');
      await saveAreas([...S.areas, { name, folder: f, color, image, outfit }], f);
      toast(t('Área “{name}” criada', { name }));
      if (S.view === 'notes' && !S.file) setView('today');
    }
  };
  box.querySelector('[data-a=ok]').onclick = ok;
  box.querySelector('[data-a=no]').onclick = () => close();
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); ok(); }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $n.focus();
  $n.select();
}
