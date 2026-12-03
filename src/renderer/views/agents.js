// Connections → Agent sessions: a page with the Claude Code and Codex sessions of this computer.
// One tile per agent (on/off and numbers), the sessions grouped by what they need from you, and the
// details of the chosen one in a column on the right (a dialog when the window is narrow).
import { t, tn } from '../../core/i18n/index.js';
import { areaMark } from '../areas/areas.js';
import {
  AGENTS, activityText, agentTag, applyStatus, isWaiting, loadSessions, mountSession, sessionPanel,
  shortPath, statusLabel, waitLabel, ICO_SESSION,
} from '../connections/sessions.js';
import { areaDialog } from '../dialogs/area.js';
import { $, api, errMsg, esc } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { dayStart } from '../reminders/data.js';
import { ago } from './today.js';
import { setView } from './view.js';

const DAY = 24 * 3600 * 1000;
const IDS = ['claude', 'codex'];
// what the page remembers while it is open
let tab = 'all'; // all | claude | codex | folders
let query = '';
let areaSel = ''; // '' every area, '-' without an area, or an area folder
let sel = null; // the session in the right column
let showOld = false;
let busy = false, error = '';

const agentId = s => (s.agent === 'codex' ? 'codex' : 'claude');
const agentState = id => {
  const c = S.csess;
  return (c.agents && c.agents[id]) || (id === 'claude' ? { enabled: c.enabled, available: c.available, dir: c.projectsDir } : { enabled: false, available: false });
};

export function renderAgents() {
  const el = $('#agents');
  if (!el) return;
  if (!S.root) { el.innerHTML = ''; return; }
  if (!el.querySelector('.ag-inner')) {
    el.innerHTML = `<div class="ag-inner">
      <header class="today-head ag-head">
        <div><h1>${t('Sessões dos agentes')}</h1><p class="ag-sum"></p></div>
        <span class="grow"></span>
        <button class="btn small" data-act="office">${t('Abrir o Escritório')}</button>
      </header>
      <div class="ag-tiles"></div>
      <div class="ag-bar">
        <div class="seg ag-tabs" role="tablist"></div>
        <span class="grow"></span>
        <input class="ag-search" type="search" placeholder="${t('Procurar sessão')}" aria-label="${t('Procurar sessão')}">
        <select class="ag-area" aria-label="${t('Área')}"></select>
      </div>
      <div class="ag-body"></div>
      <p class="ag-foot">${t('Só leitura e só neste computador: o Morrow lê o que o Claude Code e o Codex gravam, nunca muda esses arquivos e não manda nada para fora. Senhas, tokens e chaves que aparecem nas conversas ficam escondidos.')}
        ${t('Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.')}</p>
    </div>`;
    el.querySelector('.ag-search').value = query;
  }
  paint();
}

// ---------- what is on screen ----------
function filtered(list) {
  const q = query.trim().toLowerCase();
  return list.filter(s => {
    if ((tab === 'claude' || tab === 'codex') && agentId(s) !== tab) return false;
    if (areaSel === '-' ? s.area : areaSel && s.area !== areaSel) return false;
    if (q && ![s.title, s.branch, s.cwd, s.prompt].some(x => String(x || '').toLowerCase().includes(q))) return false;
    return true;
  });
}

function paint() {
  const el = $('#agents');
  if (!el || !el.querySelector('.ag-inner')) return;
  const c = S.csess;
  const list = c.sessions || [];
  const waiting = list.filter(isWaiting).length;
  const working = list.filter(s => s.status === 'working').length;
  el.querySelector('.ag-sum').textContent = !c.enabled
    ? t('Desligado')
    : [
        waiting ? tn(waiting, '{n} esperando você', '{n} esperando você') : t('ninguém esperando você'),
        working && tn(working, '{n} trabalhando', '{n} trabalhando'),
        tn(list.length, '{n} sessão nos últimos 30 dias', '{n} sessões nos últimos 30 dias'),
      ].filter(Boolean).join(' · ');

  el.querySelector('.ag-tiles').innerHTML = IDS.map(tile).join('') + (error || c.error ? `<p class="g-error ag-error">${esc(error || c.error)}</p>` : '');

  const n = id => list.filter(s => agentId(s) === id).length;
  const loose = looseFolders(list);
  const tabs = [
    ['all', t('Todas'), list.length],
    ['claude', AGENTS.claude.product, agentState('claude').enabled ? n('claude') : null],
    ['codex', AGENTS.codex.product, agentState('codex').enabled ? n('codex') : null],
    ['folders', t('Pastas e áreas'), loose.length || null],
  ];
  el.querySelector('.ag-tabs').innerHTML = tabs.map(([id, label, k]) => `<button role="tab" data-tab="${id}" class="${tab === id ? 'on' : ''}" aria-selected="${tab === id}">${esc(label)}${k != null ? ` <span class="ag-k${id === 'folders' ? ' warn' : ''}">${k}</span>` : ''}</button>`).join('');

  const listTab = tab !== 'folders';
  el.querySelector('.ag-search').hidden = !listTab;
  const areaPick = el.querySelector('.ag-area');
  areaPick.hidden = !listTab || !S.areas.length;
  if (areaSel && areaSel !== '-' && !S.areas.some(a => a.folder === areaSel)) areaSel = '';
  areaPick.innerHTML = `<option value="">${t('Todas as áreas')}</option>${S.areas.map(a => `<option value="${esc(a.folder)}"${areaSel === a.folder ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="-"${areaSel === '-' ? ' selected' : ''}>${t('Sem área')}</option>`;

  paintBody();
}

function paintBody() {
  const body = $('#agents .ag-body');
  if (!body) return;
  if (tab === 'folders') { body.innerHTML = foldersHtml(); return; }
  const c = S.csess;
  const st = tab === 'all' ? null : agentState(tab);
  if (!c.enabled || (st && !st.enabled)) {
    const id = tab === 'all' ? 'claude' : tab;
    const a = AGENTS[id];
    const avail = tab === 'all' ? c.available !== false : agentState(id).available;
    body.innerHTML = `<div class="ag-off"><span class="office-off-ico">${svg(ICO_SESSION, 28)}</span>
      <p>${tab === 'all' ? t('Ligue o Claude Code, o Codex ou os dois para ver aqui o que cada sessão deste computador está fazendo, por cliente.') : avail ? t('As sessões do {product} estão desligadas.', { product: a.product }) : t('{product} não encontrado neste computador', { product: a.product })}</p>
      ${tab !== 'all' && avail ? `<button class="btn primary small" data-act="on" data-agent="${id}"${busy ? ' disabled' : ''}>${t('Ligar')}</button>` : ''}
    </div>`;
    return;
  }
  const all = filtered(c.sessions || []);
  if (!all.length) {
    const none = query || areaSel ? t('Nenhuma sessão com esse filtro.') : tab === 'codex' ? t('Nenhuma sessão do Codex nos últimos 30 dias. Quando você usar o Codex neste computador, as conversas aparecem aqui.') : t('Nenhuma sessão nos últimos 30 dias.');
    body.innerHTML = `<p class="ag-empty">${esc(none)}</p>`;
    sel = null;
    return;
  }
  // grouped by what they need from you; stopped ones by day
  const t0 = dayStart(new Date()).getTime();
  const idle = all.filter(s => !isWaiting(s) && s.status !== 'working');
  const groups = [
    ['wait', t('Esperando você'), all.filter(isWaiting)],
    ['work', t('Trabalhando agora'), all.filter(s => s.status === 'working')],
    ['today', t('Paradas hoje'), idle.filter(s => s.lastAt >= t0)],
    ['yday', t('Ontem'), idle.filter(s => s.lastAt < t0 && s.lastAt >= t0 - DAY)],
    ['week', t('Nesta semana'), idle.filter(s => s.lastAt < t0 - DAY && s.lastAt >= t0 - 7 * DAY)],
    ['old', t('Mais antigas'), idle.filter(s => s.lastAt < t0 - 7 * DAY)],
  ].filter(g => g[2].length);
  if (!sel || !all.some(s => s.id === sel)) sel = groups[0][2][0].id;
  const mixed = tab === 'all';
  body.innerHTML = `<div class="ag-main">
    <div class="ag-lists">${groups.map(([id, title, rows]) => {
      const hide = id === 'old' && !showOld;
      return `<section class="ag-group ag-g-${id}">
        <h3 class="ag-gt">${esc(title)} <span class="ag-k">${rows.length}</span></h3>
        ${hide ? `<button class="btn small ag-more" data-act="old">${tn(rows.length, 'Mostrar {n} sessão mais antiga', 'Mostrar as {n} sessões mais antigas')}</button>` : `<div class="ag-list">${rows.map(s => row(s, mixed)).join('')}</div>`}
      </section>`;
    }).join('')}</div>
    <aside class="ag-detail"><div class="ag-pane"></div></aside>
  </div>`;
  mountSession(body.querySelector('.ag-pane'), sel);
}

function row(s, mixed) {
  const a = s.area ? S.areas.find(x => x.folder === s.area) : null;
  const detail = s.status === 'waiting' ? s.question || waitLabel(s) : s.status === 'working' ? activityText(s) : oneLine(s.recap || s.reply) || oneLine(s.prompt);
  const tags = [
    mixed && agentTag(s, true),
    a && `<span class="ag-areatag">${areaMark(a, 'mark conn-mark')}${esc(a.name)}</span>`,
    s.branch && `<code class="ag-branch">${esc(s.branch)}</code>`,
    !s.branch && s.cwd && `<code class="ag-branch" title="${esc(s.cwd)}">${esc(shortPath(s.cwd))}</code>`,
  ].filter(Boolean).join('');
  return `<div class="ag-row ses-is-${esc(s.status)}${isWaiting(s) ? ' ses-is-waiting' : ''}${s.id === sel ? ' sel' : ''}" data-cs="${esc(s.id)}" tabindex="0" role="button">
    <span class="ag-bar-c ag-${agentId(s)}" aria-hidden="true"></span>
    <div class="ag-row-main">
      <div class="ag-row-top"><b class="ag-title">${esc(s.title)}</b><span class="ag-when">${esc(ago(s.lastAt))}</span></div>
      <div class="ag-row-sub"><span class="iss-st ses-st-${esc(isWaiting(s) ? 'waiting' : s.status)}">${esc(statusLabel(s))}</span>${detail ? `<span class="ag-detail-t">${esc(detail)}</span>` : ''}</div>
      ${tags ? `<div class="ag-row-tags">${tags}</div>` : ''}
    </div>
  </div>`;
}
const oneLine = x => String(x || '').replace(/[#*`>_]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 220);

// ---------- one tile per agent ----------
function tile(id) {
  const a = AGENTS[id];
  const st = agentState(id);
  const mine = (S.csess.sessions || []).filter(s => agentId(s) === id);
  const w = mine.filter(isWaiting).length;
  const k = mine.filter(s => s.status === 'working').length;
  const dir = shortPath(st.dir || (id === 'codex' ? '~/.codex/sessions' : '~/.claude/projects'));
  const state = st.enabled ? `<span class="ag-state ok">${t('Ligado')}</span>` : !st.available ? `<span class="ag-state">${t('Não encontrado')}</span>` : `<span class="ag-state">${t('Desligado')}</span>`;
  const btn = st.available || st.enabled ? `<button class="btn${st.enabled ? '' : ' primary'} small" data-act="${st.enabled ? 'off' : 'on'}" data-agent="${id}"${busy ? ' disabled' : ''}>${st.enabled ? t('Desligar') : t('Ligar')}</button>` : '';
  const stats = st.enabled
    ? `<div class="ag-stats">
        <span class="${w ? 'hot' : ''}"><b>${w}</b> ${t('esperando você')}</span>
        <span><b>${k}</b> ${t('trabalhando')}</span>
        <span><b>${mine.length}</b> ${t('nos últimos 30 dias')}</span>
      </div>`
    : `<p class="ag-tile-off">${st.available ? t('Ligue para ver as sessões do {product} aqui, na tela Hoje e no Escritório.', { product: a.product }) : t('{product} não encontrado neste computador', { product: a.product })}</p>`;
  return `<section class="ag-tile ag-${id}${st.enabled ? ' on' : ''}${tab === id ? ' cur' : ''}">
    <header><button class="ag-tile-name" data-tab="${id}" title="${t('Ver só as sessões do {product}', { product: a.product })}"><span class="ag-dot" aria-hidden="true"></span><b>${a.product}</b></button>${state}<span class="grow"></span>${btn}</header>
    ${stats}
    <p class="ag-path">${t('Lê {dir}', { dir: `<code title="${esc(st.dir || '')}">${esc(dir)}</code>` })}</p>
  </section>`;
}

// ---------- folders → areas ----------
// working folders without an area, one line per project (worktrees count as the repo)
function looseFolders(list) {
  if (!S.areas.length) return [];
  const loose = new Map();
  for (const s of list) {
    if (s.area || !s.cwd) continue;
    const key = (s.choices && s.choices[0]) || s.cwd;
    const cur = loose.get(key.toLowerCase());
    if (cur) { cur.n++; cur.agents.add(agentId(s)); } else loose.set(key.toLowerCase(), { folder: key, choices: s.choices && s.choices.length ? s.choices : [s.cwd], n: 1, title: s.title, agents: new Set([agentId(s)]) });
  }
  return [...loose.values()].sort((a, b) => b.n - a.n);
}
let looseNow = [];
function foldersHtml() {
  const c = S.csess;
  if (!S.areas.length) {
    return `<div class="ag-off"><p>${t('Crie uma área para cada cliente e diga aqui qual pasta é de qual. As sessões passam a aparecer no cartão do cliente em Hoje e na sala dele no Escritório.')}</p><button class="btn primary small" data-act="area">${t('Criar a primeira área')}</button></div>`;
  }
  const list = c.sessions || [];
  const rules = Object.entries(c.folders || {});
  const per = f => list.filter(s => s.area && (s.cwd || '').toLowerCase().startsWith(f.toLowerCase())).length;
  looseNow = looseFolders(list);
  const areaSelect = attrs => `<select ${attrs}><option value="">${t('Escolher a área…')}</option>${S.areas.map(a => `<option value="${esc(a.folder)}">${esc(a.name)}</option>`).join('')}</select>`;
  return `<p class="ag-lead">${t('Uma sessão entra na área da pasta em que o agente está trabalhando (e das subpastas e worktrees). Vale para o Claude Code e o Codex.')}</p>
    <div class="ag-folders">
      <section class="ag-card">
        <h3 class="ag-gt">${t('Sem área')} <span class="ag-k${looseNow.length ? ' warn' : ''}">${looseNow.length}</span></h3>
        ${looseNow.length ? `<ul class="ses-loose ag-loose">${looseNow.map((x, i) => `<li data-i="${i}">
            <select data-pick aria-label="${t('Pasta')}">${x.choices.map(f => `<option value="${esc(f)}">${esc(shortPath(f))}</option>`).join('')}</select>
            <span class="ses-n" title="${esc(x.title)}">${esc(tn(x.n, '{n} sessão', '{n} sessões'))}</span>
            ${areaSelect(`data-assign aria-label="${t('Área desta pasta')}"${busy ? ' disabled' : ''}`)}
          </li>`).join('')}</ul>` : `<p class="ag-empty">${t('Todas as sessões já têm área.')}</p>`}
      </section>
      <section class="ag-card">
        <h3 class="ag-gt">${t('Pastas de cada área')} <span class="ag-k">${rules.length}</span></h3>
        ${rules.length ? `<ul class="ses-rules">${rules.map(([f, a]) => { const ar = S.areas.find(x => x.folder === a); return `<li><code title="${esc(f)}">${esc(shortPath(f))}</code><span class="ses-arrow">→</span><span class="ses-area">${ar ? areaMark(ar, 'mark conn-mark') : ''}${esc(ar ? ar.name : a)}</span><span class="ses-n">${esc(tn(per(f), '{n} sessão', '{n} sessões'))}</span><button class="icon-btn" data-unassign="${esc(f)}" title="${t('Tirar a pasta da área')}"${busy ? ' disabled' : ''}>${svg('<path d="M6 6l12 12M18 6 6 18"/>', 13)}</button></li>`; }).join('')}</ul>` : `<p class="ag-empty">${t('Nenhuma pasta ligada a uma área ainda.')}</p>`}
      </section>
    </div>`;
}

// ---------- actions ----------
async function run(fn) {
  busy = true; error = ''; paint();
  try { const r = await fn(); if (r && r.ok === false) error = r.error; else if (r) S.csess = r; } catch (err) { error = errMsg(err); }
  busy = false;
  applyStatus(S.csess);
  if (S.view === 'agents') paint();
}

const narrow = () => { const d = $('#agents .ag-detail'); return !d || !d.offsetParent; };
function pick(id) {
  if (narrow()) { sessionPanel(id); return; }
  sel = id;
  for (const r of document.querySelectorAll('#agents .ag-row')) r.classList.toggle('sel', r.dataset.cs === id);
  const pane = document.createElement('div');
  pane.className = 'ag-pane';
  $('#agents .ag-pane').replaceWith(pane);
  mountSession(pane, id);
}

$('#agents').addEventListener('click', async e => {
  const r = e.target.closest('.ag-row');
  if (r) { pick(r.dataset.cs); return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) { tab = tb.dataset.tab; sel = null; paint(); $('#agents').scrollTop = 0; return; }
  const un = e.target.closest('[data-unassign]');
  if (un) { run(() => api.csessionsAssign(un.dataset.unassign, null)); return; }
  const b = e.target.closest('[data-act]');
  if (!b || b.closest('.ag-pane')) return;
  const act = b.dataset.act;
  if (act === 'office') { setView('office'); return; }
  if (act === 'old') { showOld = true; paintBody(); return; }
  if (act === 'area') { areaDialog({}); return; }
  const agent = b.dataset.agent === 'codex' ? 'codex' : 'claude';
  if (act === 'on') run(() => api.csessionsEnable(true, agent));
  if (act === 'off') {
    const ok = await api.confirm(t('Desligar as sessões do {agent}?', { agent: AGENTS[agent].name }), t('O Morrow para de ler as sessões e apaga o que guardou delas. As notas “Onde parei” que já existem continuam nas áreas.'), t('Desligar'));
    if (ok) run(() => api.csessionsEnable(false, agent));
  }
});
$('#agents').addEventListener('keydown', e => {
  const r = e.target.closest('.ag-row');
  if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(r.dataset.cs); }
});
$('#agents').addEventListener('input', e => {
  if (e.target.classList.contains('ag-search')) { query = e.target.value; paintBody(); }
});
$('#agents').addEventListener('change', e => {
  if (e.target.classList.contains('ag-area')) { areaSel = e.target.value; paintBody(); return; }
  if (!e.target.hasAttribute('data-assign') || !e.target.value) return;
  const li = e.target.closest('li');
  const x = looseNow[+li.dataset.i];
  const folder = li.querySelector('[data-pick]').value || (x && x.folder);
  run(() => api.csessionsAssign(folder, e.target.value));
});

// the page opens with fresh numbers
export function openAgents() {
  loadSessions().then(() => { if (S.view === 'agents') paint(); });
}
