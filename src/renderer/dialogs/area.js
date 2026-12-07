// new / edit area dialog
import { placeholder } from '@codemirror/view';
import { t } from '../../core/i18n/index.js';
import { AREA_COLORS, areaImgUrl, areaInitials, saveAreas } from '../areas/areas.js';
import { KIND_ICONS, KINDS, kindHint, kindLabel, kindOf, PLATFORMS } from '../areas/kinds.js';
import ghCore from '../../core/github.js';
import { svg } from '../lib/icons.js';
import { overlay } from './overlay.js';
import { api, errMsg, esc, toast } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { setView } from '../views/view.js';

const { normRepo } = ghCore;

export function areaDialog({ edit = null, folder = null } = {}) {
  if (!S.root) return;
  const used = new Set(S.areas.map(a => a.folder.toLowerCase()));
  const dirs = S.tree.filter(n => n.type === 'dir' && !used.has(n.name.toLowerCase()) && n.name.toLowerCase() !== 'diário');
  let color = edit ? edit.color : AREA_COLORS.find(c => !S.areas.some(a => a.color === c)) || AREA_COLORS[0];
  let image = edit ? edit.image || null : null;
  let kind = edit ? kindOf(edit) : 'client';
  const box = document.createElement('div');
  box.className = 'dialog area-dialog';
  box.innerHTML = `<h2>${edit ? t('Editar área') : t('Nova área')}</h2>
    <p class="where">${edit ? '' : t('Uma área para cada empresa, canal, projeto ou para a vida pessoal. Cada uma é uma pasta, com as notas, tarefas e lembretes dela.')}</p>
    <div class="kinds" role="radiogroup" aria-label="${t('Tipo da área')}">${KINDS.map(k => `<button class="kind" data-k="${k}" role="radio">${svg(KIND_ICONS[k], 18)}<b>${esc(kindLabel(k))}</b></button>`).join('')}</div>
    <p class="kind-hint"></p>
    <input class="area-name" placeholder="${t('Nome. Ex.: Empresa X, Pessoal')}" spellcheck="false">
    <div class="kind-content"><div class="fields one"><label>${t('Plataforma')}<select class="area-platform"><option value="">${t('Várias ou nenhuma')}</option>${Object.entries(PLATFORMS).map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join('')}</select></label></div>
      <div class="yt-field"><div class="fields one"><label>${t('Canal do YouTube (opcional)')}<input class="area-channel" placeholder="${t('Ex.: @meucanal ou o link do canal')}" spellcheck="false"></label></div>
      <p class="kind-hint">${t('O Morrow lê os vídeos públicos mais recentes e as visualizações, sem pedir login. Eles aparecem no quadro.')}</p></div></div>
    <div class="kind-project"><div class="fields"><label>${t('Objetivo')}<input class="area-goal" maxlength="200" placeholder="${t('Ex.: 1.000 inscritos até março')}"></label><label>${t('Prazo')}<input class="area-due" type="date"></label></div>
      <div class="fields one"><label>${t('Repositórios do GitHub (opcional)')}<input class="area-repos" placeholder="${t('Ex.: lucasfbb/morrow')}" spellcheck="false"></label></div>
      <p class="kind-hint">${t('As issues deles entram no quadro do projeto. Separe vários com vírgula.')}</p></div>
    <div class="swatches">${AREA_COLORS.map(c => `<button class="sw" data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div>
    <div class="emblem-row">
      <div class="emblem-box" title="${t('Arraste uma imagem para cá')}"></div>
      <div class="emblem-text">
        <div><b>${t('Imagem')}</b> <span class="opt">${t('(opcional)')}</span></div>
        <div class="hint">${t('Um logo, por exemplo. Aparece na barra da esquerda no lugar das iniciais.')}</div>
        <div class="emblem-actions"><button class="btn small" data-a="img">${t('Escolher imagem…')}</button><button class="btn small" data-a="noimg">${t('Tirar')}</button></div>
      </div>
    </div>
    ${edit ? '' : `<div class="fields one"><label>${t('Pasta')}<select class="area-folder"><option value="">${t('Criar uma pasta nova com esse nome')}</option>${dirs.map(d => `<option value="${esc(d.name)}">${t('Usar a pasta “{name}”', { name: esc(d.name) })}</option>`).join('')}</select></label></div>`}
    <div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">${edit ? t('Salvar') : t('Criar área')}</button></div>`;
  const $n = box.querySelector('.area-name');
  const $plat = box.querySelector('.area-platform');
  const $goal = box.querySelector('.area-goal');
  const $due = box.querySelector('.area-due');
  const $repos = box.querySelector('.area-repos');
  const $chan = box.querySelector('.area-channel');
  if (edit) { $plat.value = edit.platform || ''; $goal.value = edit.goal || ''; $due.value = edit.due || ''; $repos.value = (edit.repos || []).join(', '); $chan.value = edit.channel ? edit.channel.input || edit.channel.name : ''; }
  const paintPlat = () => { box.querySelector('.yt-field').hidden = !!$plat.value && $plat.value !== 'youtube'; };
  $plat.addEventListener('change', paintPlat);
  paintPlat();
  const $f = box.querySelector('.area-folder');
  $n.value = edit ? edit.name : (folder || '');
  if ($f && folder) $f.value = folder;
  const $emb = box.querySelector('.emblem-box');
  const paintKind = () => {
    for (const b of box.querySelectorAll('.kind')) { b.classList.toggle('on', b.dataset.k === kind); b.setAttribute('aria-checked', String(b.dataset.k === kind)); }
    box.querySelector('.kinds + .kind-hint').textContent = kindHint(kind);
    box.querySelector('.kind-content').hidden = kind !== 'content';
    box.querySelector('.kind-project').hidden = kind !== 'project';
    $n.placeholder = kind === 'content' ? t('Nome. Ex.: Meu canal, Instagram da loja') : kind === 'project' ? t('Nome. Ex.: Lançamento do curso') : kind === 'personal' ? t('Nome. Ex.: Pessoal') : t('Nome. Ex.: Empresa X');
  };
  box.querySelector('.kinds').addEventListener('click', e => {
    const b = e.target.closest('.kind');
    if (b) { kind = b.dataset.k; paintKind(); $n.focus(); }
  });
  paintKind();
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
    const words = kind === 'project' ? $repos.value.split(/[\s,;]+/).filter(Boolean) : [];
    const bad = words.find(w => !normRepo(w));
    if (bad) { toast(t('Não entendi o repositório “{name}”. Use dono/nome, como lucasfbb/morrow.', { name: bad })); $repos.focus(); return; }
    const repos = [...new Set(words.map(normRepo))];
    // the channel is looked up on YouTube only when it changed
    let channel = null;
    const chanText = kind === 'content' && (!$plat.value || $plat.value === 'youtube') ? $chan.value.trim() : '';
    if (chanText && edit && edit.channel && chanText === (edit.channel.input || edit.channel.name)) channel = edit.channel;
    else if (chanText) {
      const okBtn = box.querySelector('[data-a=ok]');
      okBtn.disabled = true;
      okBtn.textContent = t('Procurando o canal…');
      try { channel = await api.youtubeResolve(chanText); } catch (err) { toast(errMsg(err)); $chan.focus(); okBtn.disabled = false; okBtn.textContent = edit ? t('Salvar') : t('Criar área'); return; }
    }
    close();
    const extra = { kind, platform: kind === 'content' ? $plat.value || null : null, goal: kind === 'project' ? $goal.value.trim() : null, due: kind === 'project' ? $due.value || null : null, repos, channel };
    if (edit) {
      await saveAreas(S.areas.map(a => (a === edit ? { ...a, name, color, image, ...extra } : a)));
    } else {
      const f = ($f && $f.value) || name.replace(/[<>:"/\\|?*]/g, '-');
      await saveAreas([...S.areas, { name, folder: f, color, image, ...extra }], f);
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
