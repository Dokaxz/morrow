// Meetings: Granola connection and imported meetings
import { t, tn } from '../../core/i18n/index.js';
import { setArea } from '../areas/areas.js';
import { overlay } from '../dialogs/overlay.js';
import { $, api, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { isInside, trimSep } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { loadReminders } from '../reminders/data.js';
import { ago } from '../views/today.js';
import { flatFiles, refreshTree, renderTree, saveExpanded } from '../views/tree.js';

// ---------------------------------------------------------------- Granola
S.granola = { connected: false };
export let granolaBox = null;

export function navConn(el, { busy = false, error = false, logos = [], count = 0, hot = false } = {}) {
  if (!el) return;
  el.className = 'cnt conn-state';
  if (busy) { el.innerHTML = '<i class="cs-spin"></i>'; return; }
  if (error) { el.innerHTML = `<i class="cs-warn" title="${t('Uma conexão precisa de atenção')}">!</i>`; return; }
  if (!logos.length) { el.innerHTML = `<i class="cs-add" title="${t('Conectar')}">+</i>`; return; }
  const uniq = [...new Set(logos)].slice(0, 3);
  el.innerHTML = `<span class="cs-logos">${uniq.map(l => `<img src="${l}" alt="">`).join('')}</span>${count ? `<i class="cs-count${hot ? ' hot' : ''}">${count}</i>` : ''}`;
}

export function renderGranolaNav() {
  const g = S.granola;
  navConn($('#cnt-meetings'), { busy: g.busy, error: !!g.error, logos: g.connected ? ['assets/integrations/granola.png'] : [], count: g.inbox || 0, hot: !!g.inbox });
}

// Fontes de reunião. Hoje só o Granola; outro app (outro anotador de reuniões) entra nesta lista
// com o próprio logo e as mesmas ações, sem mudar a tela.
export const MEETING_SOURCES = [
  {
    id: 'granola',
    name: 'Granola',
    logo: 'assets/integrations/granola.png',
    state: () => S.granola,
    connect: () => api.granolaConnect(),
    cancel: () => api.granolaCancel(),
    sync: () => api.granolaSync(),
    disconnect: () => api.granolaDisconnect(),
    planNote: g => [g.plan === 'free' ? t('No plano gratuito do Granola, chegam as reuniões dos últimos 30 dias.') : '', g.noTranscripts ? t('A transcrição só vem nos planos pagos do Granola: no seu, chegam o resumo e as suas anotações. Se mudar de plano, ela passa a entrar nas notas sozinha.') : ''].filter(Boolean).join(' '),
  },
];

export function sourceCard(src) {
  const g = src.state() || {};
  const waiting = g.busy && g.step === 'login';
  let line, btns = '', details = '';
  if (waiting) {
    line = t('Esperando o login no navegador…');
    details = `<div class="g-wait"><div class="spin"></div><div>${t('Abrimos o {service} no seu navegador. Entre na sua conta e autorize o Morrow; depois é só voltar para cá.', { service: esc(src.name) })}</div><button class="btn small" data-act="cancel">${t('Cancelar')}</button></div>`;
  } else if (!g.connected) {
    line = t('Não conectado');
    btns = `<button class="btn primary small" data-act="connect">${t('Conectar')}</button>`;
    details = `<p class="src-foot">${t('Usa o conector oficial do {service}. A sua senha fica só no {service}.', { service: esc(src.name) })}</p>`;
  } else {
    line = g.email ? t('Conectado como {email}', { email: esc(g.email) }) : t('Conectado');
    btns = `<button class="btn primary small" data-act="sync"${g.busy ? ' disabled' : ''}>${g.busy ? t('Sincronizando…') : t('Sincronizar agora')}</button>`;
    const last = g.lastSync ? ago(new Date(g.lastSync).getTime()) : t('ainda não');
    const plan = src.planNote ? src.planNote(g) : '';
    details = `<div class="g-stats"><span>${t('<b>{n}</b> reuniões importadas', { n: g.imported || 0 })}</span><span>${t('Última sincronização:')} <b>${g.busy ? t('agora…') : esc(last)}</b></span></div>
      ${plan ? `<p class="g-note">${esc(plan)}</p>` : ''}
      ${g.inbox ? `<div class="g-inbox"><b>${tn(g.inbox, '{n} reunião a classificar.', '{n} reuniões a classificar.')}</b> ${t('Arraste para a pasta do cliente certo e o Morrow aprende: as próximas daquela empresa já vão direto.')}<button class="btn small" data-act="inbox">${t('Ver')}</button></div>` : ''}
      <button class="linkish" data-act="disconnect">${t('Desconectar o {service}', { service: esc(src.name) })}</button>`;
  }
  const err = g.error && !waiting ? `<p class="g-error">${esc(g.error)}</p>` : '';
  return `<section class="src-card${g.connected ? ' on' : ''}" data-src="${src.id}">
    <header>
      <img class="src-logo" src="${src.logo}" alt="">
      <div class="src-id"><b>${esc(src.name)}</b><span class="${g.connected ? 'ok' : ''}">${line}</span></div>
      <div class="src-btns">${btns}</div>
    </header>
    ${details}${err}
  </section>`;
}

export let meetingsBox = null;
export function meetingsDialog() {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = 'dialog meetings-dialog';
  const paint = () => {
    box.innerHTML = `<h2>${svg('<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>', 18)} ${t('Reuniões')}</h2>
      <p class="g-lead">${t('Traga as reuniões do app que você usa para anotar. Elas chegam como notas na pasta do cliente certo, com o resumo e os próximos passos como tarefas.')}</p>
      <div class="src-list dialog-body">${MEETING_SOURCES.map(sourceCard).join('')}</div>
      <div class="actions"><span class="src-legal">${t('Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.')}</span><button class="btn" data-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  meetingsBox = { paint };
  granolaBox = meetingsBox;
  const close = overlay(box, () => { meetingsBox = null; granolaBox = null; });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    const card = b.closest('[data-src]');
    const src = card && MEETING_SOURCES.find(x => x.id === card.dataset.src);
    if (!src) return;
    if (act === 'connect') {
      S.granola = { ...S.granola, busy: true, step: 'login', error: null }; paint(); renderGranolaNav();
      const r = await src.connect();
      if (!r.ok && !r.cancelled) { S.granola = { ...S.granola, busy: false, step: null, error: r.error }; paint(); renderGranolaNav(); }
    } else if (act === 'cancel') {
      S.granola = { ...S.granola, busy: false, step: null, error: null }; paint(); renderGranolaNav();
      await src.cancel();
    } else if (act === 'sync') {
      const r = await src.sync();
      if (r.ok) toast(r.added ? granolaImportedText(r) : t('Nenhuma reunião nova no {service}', { service: src.name }));
    } else if (act === 'disconnect') {
      const ok = await api.confirm(t('Desconectar o {service}?', { service: src.name }), t('As reuniões que já viraram notas continuam no Morrow. Só para de chegar reunião nova.'), t('Desconectar'));
      if (ok) await src.disconnect();
    } else if (act === 'inbox') {
      close();
      openGranolaInbox();
    }
  });
}

export function openGranolaInbox() {
  const dir = trimSep(S.root) + '\\Reuniões a classificar'; // folder name is a data path (see granola.js)
  setArea(null).then(() => {
    S.expanded.add(dir.toLowerCase());
    saveExpanded();
    renderTree();
    const first = flatFiles().find(f => isInside(f, dir));
    if (first) openFile(first);
  });
}

export const granolaImportedText = r => tn(r.added, '{n} reunião nova do Granola', '{n} reuniões novas do Granola') + (r.toInbox ? ' · ' + t('{n} para classificar', { n: r.toInbox }) : '');

api.onGranolaStatus(s => {
  S.granola = s;
  renderGranolaNav();
  if (granolaBox) granolaBox.paint();
});
api.onGranolaImported(r => { toast(granolaImportedText(r)); refreshTree(); loadReminders(); });
api.onGranolaLearned(l => {
  toast(t('Aprendi: reuniões de {domains} vão para {area}', { domains: l.domains.join(', '), area: l.area }) + (l.moved ? ' ' + tn(l.moved, '({n} movida agora)', '({n} movidas agora)') : ''));
  refreshTree();
});
