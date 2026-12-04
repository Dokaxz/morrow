// themes and the Theme and language dialog
import { THEMES as THEME_LIST, themeById, themeVars } from './themes.js';
import { t } from '../../core/i18n/index.js';
import { overlay } from '../dialogs/overlay.js';
import { theme } from '../editor/editor.js';
import { save } from '../editor/save.js';
import { $, api, esc } from '../lib/dom.js';
import { I, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';

// ---------------------------------------------------------------- tema, barra lateral, atalhos
// ---------- temas (Morrow, e paletas conhecidas como Dracula, One Dark, Catppuccin...) ----------
export let appliedVars = [];
export function applyTheme(id, { preview = false } = {}) {
  const th = themeById(id || 'system');
  const root = document.documentElement;
  for (const k of appliedVars) root.style.removeProperty(k);
  appliedVars = [];
  if (th.type === 'auto') delete root.dataset.theme;
  else root.dataset.theme = th.type;
  const vars = themeVars(th);
  if (vars) for (const [k, v] of Object.entries(vars)) { root.style.setProperty(k, v); appliedVars.push(k); }
  root.dataset.palette = th.id;
  if (preview) return;
  S.config.theme = th.id;
  const b = $('#btn-theme');
  const dark = th.type === 'dark' || (th.type === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  b.innerHTML = th.type === 'auto' ? I.auto : dark ? I.moon : I.sun;
  b.title = t('Tema e idioma') + ' · ' + t(th.name) + (th.note ? ' (' + t(th.note).toLowerCase() + ')' : '');
}

// cores da miniatura de cada tema
export const MORROW_PREVIEW = {
  light: { bg: '#FBF7F2', side: '#F3ECE3', panel: '#FFFFFF', text: '#1B1824', muted: '#5C5669', accent: '#6A3FD4', kw: '#7A3FD6', str: '#1F7A4D', fn: '#1D5FC0' },
  dark: { bg: '#13111B', side: '#0D0C14', panel: '#1A1724', text: '#EEE6DD', muted: '#A8A3B5', accent: '#895EEE', kw: '#C4A5FF', str: '#8FD6A8', fn: '#8EC5FF' },
};
export function themeThumb(th) {
  const one = c => `<div class="tp" style="--b:${c.bg};--s:${c.side};--p:${c.panel};--t:${c.text};--m:${c.muted};--a:${c.accent};--k:${c.kw};--g:${c.str};--f:${c.fn}">
      <i class="tp-side"><b></b><b></b><b></b></i>
      <div class="tp-main"><i class="tp-l w1"></i><i class="tp-l m w2"></i><div class="tp-card"><i class="tp-k"></i><i class="tp-g"></i><i class="tp-f"></i></div><span class="tp-btn"></span></div>
    </div>`;
  if (th.type === 'auto') return `<div class="tp-split">${one(MORROW_PREVIEW.light)}${one(MORROW_PREVIEW.dark)}</div>`;
  return one(th.c || MORROW_PREVIEW[th.type]);
}

export function themeDialog() {
  const box = document.createElement('div');
  box.className = 'dialog theme-dialog';
  let current = S.config.theme || 'system';
  const groups = ['Morrow', 'Escuros', 'Claros'];
  const langPref = S.langPref || 'auto';
  const langOpts = [['auto', t('Automático (idioma do Windows)')], ['pt-BR', 'Português (Brasil)'], ['en', 'English']];
  const paint = () => {
    box.innerHTML = `<h2>${svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>', 18)} ${t('Tema e idioma')}</h2>
      <div class="fields one theme-lang"><label>${t('Idioma')}<select data-lang>${langOpts.map(([v, label]) => `<option value="${v}"${v === langPref ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></label></div>
      <p class="g-lead">${t('Passe o mouse para ver o tema no app; clique para usar. Os temas seguem as paletas oficiais de cada projeto.')}</p>
      <div class="theme-list dialog-body">${groups.map(g => `<div class="theme-group"><div class="theme-group-t">${esc(t(g))}</div><div class="theme-grid">${THEME_LIST.filter(th => th.group === g).map(th => `
        <button class="theme-card${th.id === current ? ' on' : ''}" data-theme-id="${th.id}">${themeThumb(th)}<span class="theme-name"><b>${esc(t(th.name))}</b><em>${esc(th.note ? t(th.note) : th.by || (th.type === 'dark' ? t('Escuro') : t('Claro')))}</em></span></button>`).join('')}</div></div>`).join('')}</div>
      <div class="actions"><span class="src-legal">${t('Nomes e paletas pertencem aos seus autores; o Morrow só usa as cores publicadas.')}</span><button class="btn primary" data-act="close">${t('Pronto')}</button></div>`;
  };
  paint();
  const close = overlay(box, () => applyTheme(current));
  box.addEventListener('mouseover', e => { const c = e.target.closest('[data-theme-id]'); if (c) applyTheme(c.dataset.themeId, { preview: true }); });
  box.addEventListener('mouseleave', () => applyTheme(current, { preview: true }));
  box.addEventListener('focusin', e => { const c = e.target.closest('[data-theme-id]'); if (c) applyTheme(c.dataset.themeId, { preview: true }); });
  box.addEventListener('change', e => { if (e.target.matches('[data-lang]')) { close(); setLanguage(e.target.value); } });
  box.addEventListener('click', e => {
    const c = e.target.closest('[data-theme-id]');
    if (c) {
      current = c.dataset.themeId;
      applyTheme(current);
      api.setConfig('theme', current);
      const th = themeById(current);
      api.setConfig('themeBg', th.c ? th.c.bg : null);
      api.setConfig('themeType', th.type);
      box.querySelectorAll('.theme-card').forEach(x => x.classList.toggle('on', x.dataset.themeId === current));
      return;
    }
    if (e.target.closest('[data-act=close]')) close();
  });
}
$('#btn-theme').onclick = () => themeDialog();

// language: 'auto' (follows Windows), 'pt-BR' or 'en'. Saves the open note and reloads the window,
// so every screen is drawn again in the new language (main.js reloads it and rebuilds the menus and the tray).
export async function setLanguage(pref) {
  if (!pref || pref === (S.langPref || 'auto')) return;
  await save();
  await api.setSetting('lang', pref);
}
