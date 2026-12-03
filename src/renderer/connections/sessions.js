// Coding agent sessions (read-only): what each Claude Code and Codex session on this computer is doing,
// per client area. The main process reads ~/.claude/projects and ~/.codex/sessions
// (src/integrations/claude-sessions.js); this shows it.
import DOMPurify from 'dompurify';
import { t, tn, locale } from '../../core/i18n/index.js';
import { areaMark } from '../areas/areas.js';
import { areaName } from '../assistant/state.js';
import { overlay } from '../dialogs/overlay.js';
import { md } from '../editor/markdown.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { renderOffice } from '../views/office.js';
import { ago, renderToday } from '../views/today.js';

export const ICO_SESSION = '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7.5 9.5 3 2.5-3 2.5M13 15h3.5"/>';
const DAY = 24 * 3600 * 1000;
// how long a session still shows: waiting for you, and finished ("recent")
const WAITING_DAYS = 14;
const RECENT_DAYS = 2;

S.csess = { enabled: false, available: false, sessions: [], folders: {}, agents: {} };

// the agents Morrow reads (names of products: the same in every language)
export const AGENTS = { claude: { name: 'Claude', product: 'Claude Code', dir: 'Claude' }, codex: { name: 'Codex', product: 'Codex', dir: 'Codex' } };
export const agentOf = s => AGENTS[s && s.agent] || AGENTS.claude;
// sessions of more than one agent on screen: each row says whose it is
export const mixedAgents = (list = S.csess.sessions) => new Set((list || []).map(s => s.agent || 'claude')).size > 1;

// ---------- data ----------
export async function loadSessions() {
  try { S.csess = await api.csessionsStatus(); } catch { /* shows as off */ }
  renderSessionsNav();
}
function applyStatus(st) {
  if (!st) return;
  S.csess = st;
  renderSessionsNav();
  if (S.view === 'today') renderToday();
  if (S.view === 'office') renderOffice();
  if (sessionsBox) sessionsBox.paint();
}
api.onCsessionsChanged(applyStatus);

const fresh = (s, days) => Date.now() - s.lastAt < days * DAY;
export const isWaiting = s => s.status === 'waiting' && fresh(s, WAITING_DAYS);
export const waitingSessions = () => (S.csess.enabled ? S.csess.sessions.filter(isWaiting) : []);
// sessions of one area card (g null: the ones without an area; with no areas at all, every session)
export function sessionsFor(g) {
  const all = S.csess.enabled ? S.csess.sessions : [];
  if (!S.areas.length) return all;
  return all.filter(s => (g ? s.area === g.folder : !s.area));
}
// what a card shows: waiting for you first, then working, then recent (recent only when `recent`)
export function pickSessions(list, { recent = true } = {}) {
  const waiting = list.filter(isWaiting);
  const working = list.filter(s => s.status === 'working');
  const done = recent ? list.filter(s => s.status === 'idle' && fresh(s, RECENT_DAYS)) : [];
  return [...waiting, ...working, ...done];
}

// ---------- labels ----------
export const statusLabel = s => (s.status === 'waiting' ? t('Esperando você') : s.status === 'working' ? t('Trabalhando') : t('Parada'));
function waitLabel(s) {
  if (s.status !== 'waiting') return '';
  if (s.waitKind === 'plan') return t('Plano para aprovar');
  if (s.waitKind === 'reply') return t('Terminou com uma pergunta');
  if (s.waitKind === 'approval') return t('Pedindo aprovação');
  return t('Pergunta para você');
}
const shortPath = p => String(p || '').replace(/^[a-z]:\\users\\[^\\]+\\/i, '~\\').replace(/^\/(home|Users)\/[^/]+\//, '~/');
// one line of context for the AI
export const sessionLine = s => [
  `${agentOf(s).name}: ${s.title} (${statusLabel(s)}${s.branch ? ', ' + s.branch : ''}, ${ago(s.lastAt)})`,
  s.question && t('pergunta: {text}', { text: s.question }),
  s.prompt && t('meu último pedido: {text}', { text: s.prompt.replace(/\s+/g, ' ').slice(0, 240) }),
  (s.recap || s.reply) && t('onde parou: {text}', { text: (s.recap || s.reply).replace(/\s+/g, ' ').slice(0, 400) }),
].filter(Boolean).join(' · ');

// ---------- rows ----------
export function sessionRow(s, { mixed = mixedAgents() } = {}) {
  const meta = [mixed && `<span class="ses-agent">${esc(agentOf(s).name)}</span>`, waitLabel(s) && `<span class="ses-wait">${esc(s.question || waitLabel(s))}</span>`, s.branch && `<span class="ses-branch">${esc(s.branch)}</span>`, esc(ago(s.lastAt))].filter(Boolean).join(' · ');
  return `<div class="rem issue ses-row ses-is-${esc(s.status)}" data-cs="${esc(s.id)}">
    <span class="ses-ico" aria-hidden="true">${svg(ICO_SESSION, 16)}</span>
    <div class="rem-body">
      <div class="rem-title"><a class="ses-title" data-act="ses-open" title="${t('Ver a sessão')}">${esc(s.title)}</a></div>
      <div class="rem-meta"><span class="iss-st ses-st-${esc(s.status)}">${esc(statusLabel(s))}</span>${meta ? ' · ' + meta : ''}</div>
    </div>
  </div>`;
}
// clicks on rows anywhere (Today, the dialog): true when handled
export function sessionClick(e) {
  const row = e.target.closest('[data-cs]');
  if (!row) return false;
  sessionPanel(row.dataset.cs);
  return true;
}

// ---------- sidebar ----------
export function renderSessionsNav() {
  const el = $('#cnt-csessions');
  if (!el) return;
  el.className = 'cnt conn-state';
  const c = S.csess;
  if (!c.enabled) { el.innerHTML = c.available === false ? '' : `<i class="cs-add" title="${t('Ligar')}">+</i>`; return; }
  if (c.error) { el.innerHTML = `<i class="cs-warn" title="${esc(c.error)}">!</i>`; return; }
  const n = waitingSessions().length;
  el.innerHTML = n ? `<i class="cs-count hot" title="${esc(tn(n, '{n} sessão esperando você', '{n} sessões esperando você'))}">${n}</i>` : '';
}

// ---------- one session ----------
export function sessionPanel(id) {
  const s = S.csess.sessions.find(x => x.id === id);
  if (!s) return;
  const box = document.createElement('div');
  box.className = 'dialog ses-panel';
  let busy = false;
  const paint = () => {
    const cur = S.csess.sessions.find(x => x.id === id) || s;
    const a = cur.area ? S.areas.find(x => x.folder === cur.area) : null;
    const when = cur.lastAt ? new Date(cur.lastAt).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const where = cur.recap || cur.reply;
    const ag = agentOf(cur);
    const areaPick = S.areas.length ? `<select data-act="area" aria-label="${t('Área desta pasta')}"${busy ? ' disabled' : ''}>
        <option value="">${t('Sem área')}</option>${S.areas.map(x => `<option value="${esc(x.folder)}"${cur.area === x.folder ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}
      </select>` : '';
    box.innerHTML = `<h2>${svg(ICO_SESSION, 18)} <span>${esc(cur.title)}</span></h2>
      <p class="ses-line"><span class="iss-st ses-st-${esc(cur.status)}">${esc(statusLabel(cur))}</span> <span class="ses-agent">${esc(ag.product)}</span> ${esc(when)} · ${esc(ago(cur.lastAt))}</p>
      <dl class="ses-meta">
        <dt>${t('Pasta')}</dt><dd><code title="${esc(cur.cwd)}">${esc(shortPath(cur.cwd) || '—')}</code><button class="linkish" data-act="copy">${t('Copiar')}</button></dd>
        ${cur.branch ? `<dt>${t('Branch')}</dt><dd><code>${esc(cur.branch)}</code></dd>` : ''}
        ${S.areas.length ? `<dt>${t('Área')}</dt><dd class="ses-area">${a ? areaMark(a, 'mark conn-mark') : ''}${areaPick}</dd>` : ''}
      </dl>
      ${cur.status === 'waiting' ? `<div class="ses-sec ses-ask"><div class="ai-sec-t">${esc(waitLabel(cur))}</div>${cur.question ? `<p>${esc(cur.question)}</p>` : `<p class="ses-faint">${cur.waitKind === 'approval' ? t('O {agent} quer rodar um comando ou mudar arquivos e espera a sua aprovação.', { agent: ag.name }) : t('A última resposta do {agent} termina com uma pergunta.', { agent: ag.name })}</p>`}</div>` : ''}
      ${cur.prompt ? `<div class="ses-sec"><div class="ai-sec-t">${t('Seu último pedido')}</div><blockquote class="ses-quote">${esc(cur.prompt)}</blockquote></div>` : ''}
      ${where ? `<div class="ses-sec"><div class="ai-sec-t">${t('Onde o {agent} parou', { agent: ag.name })}</div><div class="ses-text md">${DOMPurify.sanitize(md.render(where))}</div></div>` : ''}
      ${cur.prs.length ? `<div class="ses-sec"><div class="ai-sec-t">${t('Pull requests')}</div><ul class="ses-prs">${cur.prs.map(u => `<li><a data-link="${esc(u)}">${esc(u.replace(/^https:\/\/github\.com\//, ''))}</a></li>`).join('')}</ul></div>` : ''}
      <label class="ses-note"><input type="checkbox" data-act="note"${cur.note ? ' checked' : ''}${!cur.area || busy ? ' disabled' : ''}>
        <span>${cur.area ? t('Manter a nota “Onde parei” desta sessão em {path}', { path: `<code>${esc(cur.area)}/${ag.dir}</code>` }) : t('Escolha a área para manter a nota “Onde parei” desta sessão.')}</span>
        ${typeof cur.note === 'string' ? `<button class="linkish" data-act="open-note">${t('Abrir a nota')}</button>` : ''}
      </label>
      <div class="actions"><span class="src-legal">${t('Só leitura: o Morrow nunca muda a sessão.')}</span><button class="btn" data-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  const close = overlay(box);
  box.addEventListener('change', async e => {
    const act = e.target.dataset.act;
    const cur = S.csess.sessions.find(x => x.id === id) || s;
    busy = true;
    let r;
    if (act === 'area') r = await api.csessionsAssign(cur.choices && cur.choices[0] ? cur.choices[0] : cur.cwd, e.target.value || null);
    else if (act === 'note') r = await api.csessionsNote(id, e.target.checked);
    busy = false;
    if (r && r.ok) applyStatus(r); else if (r) toast(r.error);
    if (r && r.ok && act === 'note' && e.target.checked) toast(t('Nota “Onde parei” criada na área'));
    paint();
  });
  box.addEventListener('click', async e => {
    const link = e.target.closest('[data-link]');
    if (link) { api.openLink(link.dataset.link); return; }
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    const cur = S.csess.sessions.find(x => x.id === id) || s;
    if (b.dataset.act === 'close') close();
    else if (b.dataset.act === 'copy') { try { await navigator.clipboard.writeText(cur.cwd); toast(t('Caminho copiado')); } catch (err) { toast(errMsg(err)); } }
    else if (b.dataset.act === 'open-note') { close(); openFile(S.root.replace(/[\\/]+$/, '') + '\\' + cur.note.replace(/\//g, '\\')); }
  });
}

// ---------- Connections → Agent sessions ----------
export let sessionsBox = null;
export function sessionsDialog() {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = 'dialog meetings-dialog ses-dialog';
  let busy = false, error = '';
  const paint = () => {
    const c = S.csess;
    const on = c.enabled;
    const list = c.sessions || [];
    // one card per agent, each turned on by itself
    const agentCard = id => {
      const a = AGENTS[id];
      const st = (c.agents && c.agents[id]) || (id === 'claude' ? { enabled: c.enabled, available: c.available, dir: c.projectsDir } : { enabled: false, available: false });
      const n = list.filter(s => (s.agent || 'claude') === id).length;
      const line = !st.available && !st.enabled ? t('{product} não encontrado neste computador', { product: a.product }) : st.enabled ? tn(n, '{n} sessão nos últimos 30 dias', '{n} sessões nos últimos 30 dias') : t('Desligado');
      const btn = st.available || st.enabled ? `<button class="btn${st.enabled ? '' : ' primary'} small" data-act="${st.enabled ? 'off' : 'on'}" data-agent="${id}"${busy ? ' disabled' : ''}>${st.enabled ? t('Desligar') : t('Ligar')}</button>` : '';
      const dir = st.dir || (id === 'codex' ? '~/.codex/sessions' : '~/.claude/projects');
      return `<section class="src-card${st.enabled ? ' on' : ''}">
          <header><div class="src-id"><b>${a.product}</b><span class="${st.enabled ? 'ok' : ''}">${esc(line)}</span></div><div class="src-btns">${btn}</div></header>
          <p class="src-foot">${t('Só leitura e só neste computador: o Morrow lê o que o {product} grava em {dir}, nunca muda esses arquivos e não manda nada para fora. Senhas, tokens e chaves que aparecem nas conversas ficam escondidos.', { product: a.product, dir: `<code>${esc(shortPath(dir))}</code>` })}</p>
        </section>`;
    };
    // working folders without an area, one line per project (worktrees count as the repo)
    const loose = new Map();
    for (const s of list) {
      if (s.area || !s.cwd) continue;
      const key = (s.choices && s.choices[0]) || s.cwd;
      const cur = loose.get(key.toLowerCase());
      if (cur) cur.n++; else loose.set(key.toLowerCase(), { folder: key, choices: s.choices && s.choices.length ? s.choices : [s.cwd], n: 1, title: s.title });
    }
    const rules = Object.entries(c.folders || {});
    const areaSelect = (attrs, sel) => `<select ${attrs}><option value="">${t('Sem área')}</option>${S.areas.map(a => `<option value="${esc(a.folder)}"${sel === a.folder ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`;
    const shown = [...list.filter(isWaiting), ...list.filter(s => !isWaiting(s))].slice(0, 12);
    const mixed = mixedAgents(list);
    box.innerHTML = `<h2>${svg(ICO_SESSION, 18)} ${t('Sessões dos agentes')}</h2>
      <p class="g-lead">${t('Mostra em cada cliente as sessões do Claude Code e do Codex deste computador: o que está esperando você, o que está rodando e onde cada uma parou.')}</p>
      <div class="src-list">
        ${agentCard('claude')}
        ${agentCard('codex')}
        ${error || c.error ? `<p class="g-error">${esc(error || c.error)}</p>` : ''}
        ${on && S.areas.length ? `<section class="src-card">
          <div class="ai-sec-t">${t('Pastas de cada área')}</div>
          <p class="src-foot ses-tight">${t('Uma sessão entra na área da pasta em que o agente está trabalhando (e das subpastas).')}</p>
          ${rules.length ? `<ul class="ses-rules">${rules.map(([f, a]) => { const ar = S.areas.find(x => x.folder === a); return `<li><code title="${esc(f)}">${esc(shortPath(f))}</code><span class="ses-arrow">→</span><span class="ses-area">${ar ? areaMark(ar, 'mark conn-mark') : ''}${esc(ar ? ar.name : a)}</span><button class="icon-btn" data-unassign="${esc(f)}" title="${t('Tirar a pasta da área')}"${busy ? ' disabled' : ''}>${svg('<path d="M6 6l12 12M18 6 6 18"/>', 13)}</button></li>`; }).join('')}</ul>` : ''}
          ${loose.size ? `<div class="ses-loose-t">${t('Sem área')}</div><ul class="ses-loose">${[...loose.values()].map((x, i) => `<li data-i="${i}">
              <select data-pick aria-label="${t('Pasta')}">${x.choices.map(f => `<option value="${esc(f)}">${esc(shortPath(f))}</option>`).join('')}</select>
              <span class="ses-n" title="${esc(x.title)}">${esc(tn(x.n, '{n} sessão', '{n} sessões'))}</span>
              ${areaSelect(`data-assign aria-label="${t('Área desta pasta')}"${busy ? ' disabled' : ''}`, '')}
            </li>`).join('')}</ul>` : `<p class="src-foot">${t('Todas as sessões já têm área.')}</p>`}
        </section>` : ''}
        ${on && shown.length ? `<section class="src-card ses-list">
          <div class="ai-sec-t">${t('Sessões')}</div>
          ${shown.map(s => sessionRow(s, { mixed }).replace('class="rem-meta">', `class="rem-meta">${s.area ? esc(areaName(S.areas.find(a => a.folder === s.area))) + ' · ' : ''}`)).join('')}
        </section>` : ''}
      </div>
      <div class="actions"><span class="src-legal">${t('Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.')}</span><button class="btn" data-act="close">${t('Fechar')}</button></div>`;
    box._loose = [...loose.values()];
  };
  sessionsBox = { paint };
  paint();
  const close = overlay(box, () => { sessionsBox = null; });
  loadSessions().then(paint);
  const run = async fn => {
    busy = true; error = ''; paint();
    try { const r = await fn(); if (r && r.ok === false) error = r.error; else if (r) S.csess = r; } catch (err) { error = errMsg(err); }
    busy = false;
    applyStatus(S.csess);
    paint();
  };
  box.addEventListener('change', e => {
    if (!e.target.hasAttribute('data-assign') || !e.target.value) return;
    const li = e.target.closest('li');
    const folder = li.querySelector('[data-pick]').value;
    run(() => api.csessionsAssign(folder, e.target.value));
  });
  box.addEventListener('click', async e => {
    if (sessionClick(e)) return;
    const un = e.target.closest('[data-unassign]');
    if (un) { run(() => api.csessionsAssign(un.dataset.unassign, null)); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    const agent = b.dataset.agent === 'codex' ? 'codex' : 'claude';
    if (act === 'on') run(() => api.csessionsEnable(true, agent));
    if (act === 'off') {
      const ok = await api.confirm(t('Desligar as sessões do {agent}?', { agent: AGENTS[agent].name }), t('O Morrow para de ler as sessões e apaga o que guardou delas. As notas “Onde parei” que já existem continuam nas áreas.'), t('Desligar'));
      if (ok) run(() => api.csessionsEnable(false, agent));
    }
  });
}
