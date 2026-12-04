// Coding agent sessions (read-only): what each Claude Code and Codex session on this computer is doing,
// per client area. The main process reads ~/.claude/projects and ~/.codex/sessions
// (src/integrations/claude-sessions.js); this shows it.
import DOMPurify from 'dompurify';
import { t, tn, locale } from '../../core/i18n/index.js';
import { areaMark } from '../areas/areas.js';
import { overlay } from '../dialogs/overlay.js';
import { md } from '../editor/markdown.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { renderAgents } from '../views/agents.js';
import { renderOffice } from '../views/office.js';
import { ago, renderToday } from '../views/today.js';
import { setView } from '../views/view.js';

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
export function applyStatus(st) {
  if (!st) return;
  S.csess = st;
  renderSessionsNav();
  if (S.view === 'today') renderToday();
  if (S.view === 'office') renderOffice();
  if (S.view === 'agents') renderAgents();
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

// the agent's name as a small coloured tag (`product`: "Claude Code" instead of "Claude")
export const agentTag = (s, product = false) => `<span class="ses-agent ag-${s && s.agent === 'codex' ? 'codex' : 'claude'}">${esc(product ? agentOf(s).product : agentOf(s).name)}</span>`;

// ---------- labels ----------
export const statusLabel = s => (s.status === 'waiting' ? t('Esperando você') : s.status === 'working' ? t('Trabalhando') : t('Parada'));
export function waitLabel(s) {
  if (s.status !== 'waiting') return '';
  if (s.waitKind === 'plan') return t('Plano para aprovar');
  if (s.waitKind === 'reply') return t('Terminou com uma pergunta');
  if (s.waitKind === 'approval') return t('Pedindo aprovação');
  return t('Pergunta para você');
}
export function activityText(s) {
  const a = s.activity;
  if (s.helpers > 1) return t('Com {n} ajudantes', { n: s.helpers });
  if (!a) return t('Pensando');
  if (a.kind === 'edit') return a.file ? t('Editando {file}', { file: a.file }) : t('Editando');
  if (a.kind === 'read') return a.file ? t('Lendo {file}', { file: a.file }) : t('Lendo');
  if (a.kind === 'search') return t('Procurando no código');
  if (a.kind === 'run') return t('Rodando um comando');
  if (a.kind === 'web') return t('Pesquisando na web');
  if (a.kind === 'agent') return s.helpers ? t('Com um ajudante') : t('Trabalhando');
  return t('Trabalhando');
}
export const shortPath = p => String(p || '').replace(/^[a-z]:[\\/]users[\\/][^\\/]+[\\/]/i, '~\\').replace(/^\/(home|Users)\/[^/]+\//, '~/');
// one line of context for the AI
export const sessionLine = s => [
  `${agentOf(s).name}: ${s.title} (${statusLabel(s)}${s.branch ? ', ' + s.branch : ''}, ${ago(s.lastAt)})`,
  s.question && t('pergunta: {text}', { text: s.question }),
  s.prompt && t('meu último pedido: {text}', { text: s.prompt.replace(/\s+/g, ' ').slice(0, 240) }),
  (s.recap || s.reply) && t('onde parou: {text}', { text: (s.recap || s.reply).replace(/\s+/g, ' ').slice(0, 400) }),
].filter(Boolean).join(' · ');

// ---------- rows ----------
export function sessionRow(s, { mixed = mixedAgents() } = {}) {
  const meta = [mixed && agentTag(s), waitLabel(s) && `<span class="ses-wait">${esc(s.question || waitLabel(s))}</span>`, s.branch && `<span class="ses-branch">${esc(s.branch)}</span>`, esc(ago(s.lastAt))].filter(Boolean).join(' · ');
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
// the details of one session, in a dialog (`close`) or in the column of the Agent sessions page
export function mountSession(box, id, { close = null } = {}) {
  let busy = false;
  const paint = () => {
    const cur = S.csess.sessions.find(x => x.id === id);
    if (!cur) { box.innerHTML = `<p class="ses-faint ag-empty">${t('Esta sessão não aparece mais.')}</p>`; return; }
    const a = cur.area ? S.areas.find(x => x.folder === cur.area) : null;
    const when = cur.lastAt ? new Date(cur.lastAt).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const where = cur.recap || cur.reply;
    const ag = agentOf(cur);
    // first option: follow the main session's area (a nested session) or the folder's; the others put only
    // this session in an area
    const fa = cur.folderArea ? S.areas.find(x => x.folder === cur.folderArea) : null;
    const pa = cur.parentArea ? S.areas.find(x => x.folder === cur.parentArea) : null;
    const auto = pa ? t('Pela sessão principal: {area}', { area: esc(pa.name) }) : fa ? t('Pela pasta: {area}', { area: esc(fa.name) }) : t('Pela pasta: sem área');
    const areaPick = S.areas.length ? `<select data-act="area" aria-label="${t('Área desta sessão')}"${busy ? ' disabled' : ''}>
        <option value="">${auto}</option>${S.areas.map(x => `<option value="${esc(x.folder)}"${cur.ownArea === x.folder ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}
      </select>` : '';
    box.innerHTML = `<h2>${svg(ICO_SESSION, 18)} <span>${esc(cur.title)}</span></h2>
      <p class="ses-line"><span class="iss-st ses-st-${esc(cur.status)}">${esc(statusLabel(cur))}</span> ${agentTag(cur, true)} ${esc(when)} · ${esc(ago(cur.lastAt))}</p>
      ${cur.status === 'working' ? `<p class="ses-doing">${esc(activityText(cur))}</p>` : ''}
      <dl class="ses-meta">
        <dt>${t('Pasta')}</dt><dd><code title="${esc(cur.cwd)}">${esc(shortPath(cur.cwd) || '—')}</code><button class="linkish" data-act="copy">${t('Copiar')}</button></dd>
        ${cur.branch ? `<dt>${t('Branch')}</dt><dd><code>${esc(cur.branch)}</code></dd>` : ''}
        ${cur.parent ? `<dt>${t('Aberta a partir de')}</dt><dd>${S.csess.sessions.some(x => x.id === cur.parent) ? `<button class="linkish" data-act="parent">${esc(cur.parentTitle || t('Sessão principal'))}</button>` : esc(cur.parentTitle || t('Sessão principal'))}</dd>` : ''}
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
      ${close ? `<div class="actions"><span class="src-legal">${t('Só leitura: o Morrow nunca muda a sessão.')}</span><button class="btn" data-act="close">${t('Fechar')}</button></div>` : `<p class="src-legal ses-legal">${t('Só leitura: o Morrow nunca muda a sessão.')}</p>`}`;
  };
  paint();
  box.addEventListener('change', async e => {
    const act = e.target.dataset.act;
    const cur = S.csess.sessions.find(x => x.id === id);
    if (!cur || (act !== 'area' && act !== 'note')) return;
    busy = true;
    let r;
    if (act === 'area') r = await api.csessionsAssignSession(id, e.target.value || null);
    else r = await api.csessionsNote(id, e.target.checked);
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
    const cur = S.csess.sessions.find(x => x.id === id);
    if (b.dataset.act === 'close') { if (close) close(); }
    else if (!cur) return;
    else if (b.dataset.act === 'parent') { id = cur.parent; paint(); }
    else if (b.dataset.act === 'copy') { try { await navigator.clipboard.writeText(cur.cwd); toast(t('Caminho copiado')); } catch (err) { toast(errMsg(err)); } }
    else if (b.dataset.act === 'open-note') { if (close) close(); openFile(S.root.replace(/[\\/]+$/, '') + '\\' + cur.note.replace(/\//g, '\\')); }
  });
  return { paint };
}
export function sessionPanel(id) {
  if (!S.csess.sessions.some(x => x.id === id)) return;
  const box = document.createElement('div');
  box.className = 'dialog ses-panel';
  let close = () => {};
  mountSession(box, id, { close: () => close() });
  close = overlay(box);
}

// ---------- Connections → Agent sessions (a page: views/agents.js) ----------
export function sessionsDialog() {
  if (S.root) setView('agents');
}
