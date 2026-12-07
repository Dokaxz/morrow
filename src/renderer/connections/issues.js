// Issues and PRs, Production alerts: rows, connections dialog
import { placeholder } from '@codemirror/view';
import core from '../../core/reminders/parse.js';
import groupsCore from '../../core/issue-groups.js';
import { t, tn, tv, fmtDate, locale } from '../../core/i18n/index.js';
import { areaMark } from '../areas/areas.js';
import { navConn } from './meetings.js';
import { overlay } from '../dialogs/overlay.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { ICO_ALERT, ICO_ISSUES, icoNote, icoTrash, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { loadReminders } from '../reminders/data.js';
import { ago, renderToday } from '../views/today.js';
import { refreshTree } from '../views/tree.js';
import { setView } from '../views/view.js';

// ---------------------------------------------------------------- Jira e Linear (issues por área)
S.issues = [];
S.issuesStatus = { connections: [] };
export const ISSUE_SOURCES = [
  { id: 'jira', name: 'Jira', logo: 'assets/integrations/jira.svg', hint: t('Cada empresa pode ter o próprio Jira: conecte uma conta para cada uma. Para entrar com outra conta, troque de conta na tela da Atlassian. Se as duas empresas estão na mesma conta, conecte de novo e escolha o outro site.') },
  { id: 'linear', name: 'Linear', logo: 'assets/integrations/linear.png', hint: t('Na tela do Linear, escolha o workspace da empresa. Para outro workspace, conecte de novo.') },
  { id: 'github', name: 'GitHub', logo: 'assets/integrations/github.svg', hint: t('Mostra os seus PRs abertos, os que pedem o seu review e as issues atribuídas a você. Usa outra conta do GitHub em outra empresa? Conecte de novo e entre com ela. Se uma conta serve a mais de uma empresa, marque as organizações de cada área.') },
];
export const ALERT_SOURCES = [
  { id: 'sentry', name: 'Sentry', logo: 'assets/integrations/sentry.svg', hint: t('Mostra os erros sem resolver atribuídos a você e os novos das últimas 24 horas, na organização de cada área. Para outra empresa, conecte de novo. O filtro aceita a busca do Sentry, por exemplo project:api environment:production.') },
  { id: 'datadog', name: 'Datadog', logo: 'assets/integrations/datadog.svg', hint: t('Mostra os monitores em alerta ou aviso (os silenciados ficam de fora) e os incidentes em andamento. Para outra empresa, conecte de novo. O filtro aceita a busca de monitores do Datadog, por exemplo team:pagamentos ou service:api.') },
];
export const ALL_SOURCES = () => [...ISSUE_SOURCES, ...ALERT_SOURCES];
export const isAlertItem = i => i.service === 'sentry' || i.service === 'datadog';

// ---------- atualizar só algumas contas (o ⟳ de cada conta e de cada bloco da tela Hoje) ----------
export const ICO_SYNC = '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>';
// "hoje às 14:32", "ontem às 09:10", "03/12 às 18:05"
export function syncedAt(when) {
  const d = new Date(when);
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return t('hoje às {time}', { time });
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return t('ontem às {time}', { time });
  return t('{date} às {time}', { date: d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' }), time });
}
// o botão ⟳ destas contas e, com label, quando sincronizaram (a mais antiga delas)
export function syncButton(conns, { label = true } = {}) {
  const usable = conns.filter(c => c.connected && !c.needsSite && !(c.busy && c.step !== 'sync'));
  if (!usable.length) return '';
  const busy = usable.some(c => c.busy);
  const at = Math.min(...usable.map(c => (c.lastSync ? new Date(c.lastSync).getTime() : 0)));
  const when = at ? t('Sincronizado {when}', { when: syncedAt(at) }) : t('Ainda não sincronizou');
  const tip = busy ? t('Sincronizando…') : `${t('Sincronizar agora')} · ${when}`;
  const text = label ? `<span class="sync-at">${esc(busy ? t('Sincronizando…') : when)}</span>` : '';
  return `<span class="sync-ctl">${text}<button class="icon-btn sync-btn${busy ? ' busy' : ''}" data-sync="${esc(usable.map(c => c.id).join(','))}" title="${esc(tip)}" aria-label="${esc(tip)}"${busy ? ' disabled' : ''}>${svg(ICO_SYNC, 13)}</button></span>`;
}
// clique num [data-sync]: sincroniza só aquelas contas; devolve true se era um
export async function syncClick(e) {
  const b = e.target.closest('[data-sync]');
  if (!b) return false;
  if (b.disabled) return true;
  b.disabled = true;
  b.classList.add('busy');
  const r = await api.issuesSync({ ids: b.dataset.sync.split(',') });
  if (r && r.ok === false) toast(r.error);
  await loadReminders();
  return true;
}
export function alertRow(a) {
  const when = a.when ? ago(new Date(a.when).getTime()) : '';
  const meta = [a.detail && esc(a.detail), a.count ? tn(a.count, '{n} evento', '{n} eventos') : '', a.users ? tn(a.users, '{n} usuário', '{n} usuários') : '', when && esc(when)].filter(Boolean).join(' · ');
  return `<div class="rem issue alert lv-${esc(a.level)}" data-issue="${esc(a.conn)}|${esc(a.key)}">
    <img class="iss-logo" src="${issueLogo(a.service)}" alt="" title="${esc(a.serviceName)}">
    <div class="rem-body">
      <div class="rem-title">${a.kind === 'issue' ? `<a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(a.serviceName) })}">${esc(a.key)}</a> ` : ''}<a class="al-title" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(a.serviceName) })}">${esc(a.title)}</a></div>
      <div class="rem-meta"><span class="iss-st al-${esc(a.level)}">${esc(tv(a.status))}</span>${meta ? ' · ' + meta : ''}</div>
    </div>
  </div>`;
}
// GitHub also brings issues (kind 'issue'): those go with the other issues, not with the PRs
export const isPR = i => i.service === 'github' && i.kind !== 'issue';
// PRs que citam a issue (pela chave no branch ou no título)
export const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, c => '\\' + c);
export function prsOfIssue(issue) {
  const re = new RegExp(`(^|[^A-Z0-9])${reEsc(issue.key.toUpperCase())}($|[^0-9])`);
  return S.issues.filter(p => isPR(p) && p.area === issue.area && p.kind === 'mine' && re.test(`${p.branch} ${p.title}`.toUpperCase()));
}
// keys are the Portuguese status values from github-core.js (data); the screen shows tv(status)
export const PR_TONE = { 'pede o seu review': 'ask', conflito: 'bad', 'CI falhou': 'bad', 'pediram mudanças': 'bad', aprovado: 'good', 'aprovado, CI rodando': 'good', rascunho: 'mute' };
// short: inside a repository group the repository name is already in the heading, so only "#743"
export function prRow(p, { short = false } = {}) {
  const issue = S.issues.find(i => !isPR(i) && i.area === p.area && prsOfIssue(i).includes(p));
  return `<div class="rem issue pr" data-issue="${esc(p.conn)}|${esc(p.key)}">
    <img class="iss-logo" src="${issueLogo('github')}" alt="" title="GitHub">
    <div class="rem-body">
      <div class="rem-title"><a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: 'GitHub' })}">${esc(short ? p.key.slice(p.key.lastIndexOf('#')) : p.key)}</a> ${esc(p.title)}</div>
      <div class="rem-meta"><span class="iss-st pr-${PR_TONE[p.status] || 'wait'}">${esc(tv(p.status))}</span>${p.comments ? ` · ${tn(p.comments, '{n} comentário', '{n} comentários')}` : ''}${issue ? ` · ${esc(issue.key)}` : ''}</div>
    </div>
  </div>`;
}
export const issueLogo = svc => (ALL_SOURCES().find(s => s.id === svc) || {}).logo || '';
export const areaByFolder = f => (f ? S.areas.find(a => a.folder === f) || null : null);
export const issueInArea = i => !S.area || i.area === S.area.folder;
export const fmtDue = d => fmtDate(d, { day: '2-digit', month: '2-digit' });

// atrasadas e com prazo primeiro, depois em andamento, depois o resto
export function sortedIssues(list) {
  const today = core.ymd(new Date());
  const rank = i => (i.due && i.due < today ? 0 : i.due === today ? 1 : i.stage === 'doing' ? 2 : i.due ? 3 : 4);
  return list.slice().sort((a, b) => rank(a) - rank(b) || String(a.due || '9').localeCompare(String(b.due || '9')) || String(b.updated || '').localeCompare(String(a.updated || '')));
}

// Jira's issue type as a small colored chip (Story, Bug, Task, Epic, Subtask), in whatever language the site uses
const TYPE_TONE = [[/sub/i, 'sub'], [/bug|defeito|erro/i, 'bug'], [/story|hist[oó]ria/i, 'story'], [/epic|[ée]pico/i, 'epic'], [/task|tarefa/i, 'task']];
const typeChip = n => (n ? `<span class="iss-type ${(TYPE_TONE.find(([re]) => re.test(n)) || [0, 'other'])[1]}">${esc(n)}</span>` : '');
// "3/5" with a bar: how many of the story's subtasks are done
function progress(done, total) {
  if (!total) return '';
  const tip = tn(total, '{done} de {n} subtarefa feita', '{done} de {n} subtarefas feitas', { done, n: total });
  return `<span class="iss-prog" title="${esc(tip)}"><span class="iss-bar"><i style="width:${Math.round((done / total) * 100)}%"></i></span>${done}/${total}</span>`;
}

// opts: { sub } a subtask shown under its story; { prog } the story's progress. Callers that use
// .map(issueRow) pass the index here, so anything that isn't an object means no options.
export function issueRow(i, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const today = core.ymd(new Date());
  const due = i.due ? (i.due < today ? t('venceu {date}', { date: fmtDue(i.due) }) : i.due === today ? t('vence hoje') : t('prazo {date}', { date: fmtDue(i.due) })) : '';
  const late = i.due && i.due <= today;
  return `<div class="rem issue${late ? ' late' : ''}${o.sub ? ' sub' : ''}" data-issue="${esc(i.conn)}|${esc(i.key)}">
    <img class="iss-logo" src="${issueLogo(i.service)}" alt="" title="${esc(i.serviceName)}">
    <div class="rem-body">
      <div class="rem-title">${o.sub ? '' : typeChip(i.type)}<a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(i.serviceName) })}">${esc(i.key)}</a> ${esc(i.title)}</div>
      <div class="rem-meta"><span class="iss-st ${esc(i.stage)}">${esc((i.service === 'github' ? tv(i.status) : i.status) || '—')}</span>${o.prog ? ` · ${o.prog}` : ''}${due ? ` · <span class="iss-due">${due}</span>` : ''}${(() => { const ps = prsOfIssue(i); return ps.length ? ` · PR ${esc(ps.map(p => tv(p.status)).join(', '))}` : ''; })()}${i.note ? ` · <a data-act="iss-note">${t('Onde parei')}</a>` : ''}</div>
    </div>
    <button class="icon-btn" data-act="iss-note" title="${i.note ? t('Abrir a nota “Onde parei”') : t('Criar a nota “Onde parei” desta issue')}">${icoNote}</button>
  </div>`;
}

// the list grouped: Jira subtasks under their story/task (see core/issue-groups.js)
export const issueGroups = list => groupsCore.groupIssues(list);
export function issueGroupRow(g) {
  const prog = progress(g.done, g.total);
  if (!g.children.length) return issueRow(g.head, { prog });
  const p = g.parent || {};
  const top = g.head ? issueRow(g.head, { prog })
    : `<div class="rem issue iss-parent" data-iss-url="${esc(p.url || '')}">
    <img class="iss-logo" src="${issueLogo(g.children[0].service)}" alt="">
    <div class="rem-body">
      <div class="rem-title">${typeChip(p.type)}<a class="iss-key" data-act="iss-parent-open" title="${t('Abrir no {service}', { service: esc(g.children[0].serviceName) })}">${esc(p.key || g.key)}</a> ${esc(p.title || '')}</div>
      <div class="rem-meta">${p.status ? `<span class="iss-st ${esc(p.stage)}">${esc(p.status)}</span> · ` : ''}${prog ? `${prog} · ` : ''}${t('não está com você')}</div>
    </div>
  </div>`;
  return `<div class="iss-group">${top}<div class="iss-subs">${g.children.map(c => issueRow(c, { sub: true })).join('')}</div></div>`;
}

// clique numa linha de issue (tela Hoje e calendário)
export async function issueClick(e) {
  const po = e.target.closest('[data-act=iss-parent-open]');
  if (po) { const u = po.closest('[data-iss-url]')?.dataset.issUrl; if (u) api.openLink(u); return true; }
  const row = e.target.closest('[data-issue]');
  if (!row) return false;
  const [conn, key] = row.dataset.issue.split('|');
  const it = S.issues.find(i => i.conn === conn && i.key === key);
  const act = e.target.closest('[data-act]');
  if (!it || !act) return true;
  if (act.dataset.act === 'iss-open' && it.url) api.openLink(it.url);
  else if (act.dataset.act === 'iss-note') {
    try {
      const p = await api.issuesNote(it.conn, it.key);
      await refreshTree();
      await openFile(p);
      setView('notes');
      loadReminders();
    } catch (err) { toast(errMsg(err)); }
  }
  return true;
}

export function renderIssuesNav() {
  renderAlertsNav();
  const cs = (S.issuesStatus.connections || []).filter(x => !x.alerts);
  const today = core.ymd(new Date());
  const mine = S.issues.filter(i => issueInArea(i) && !isAlertItem(i) && (!isPR(i) || i.kind === 'review' || PR_TONE[i.status] === 'bad'));
  navConn($('#cnt-issues'), {
    busy: cs.some(x => x.busy),
    error: cs.some(x => x.error || x.needsSite || !x.connected),
    logos: cs.map(x => issueLogo(x.service)),
    count: mine.length,
    hot: mine.some(i => (i.due && i.due <= today) || (isPR(i) && i.kind === 'review')),
  });
}

export function renderAlertsNav() {
  const cs = (S.issuesStatus.connections || []).filter(x => x.alerts);
  const mine = S.issues.filter(i => isAlertItem(i) && issueInArea(i));
  navConn($('#cnt-alerts'), {
    busy: cs.some(x => x.busy),
    error: cs.some(x => x.error || x.needsSite || !x.connected),
    logos: cs.map(x => issueLogo(x.service)),
    count: mine.length,
    hot: mine.some(i => i.level === 'alert' || i.mine),
  });
}

// aviso de organização que não liberou o app OAuth do Morrow, com o link para pedir ou conceder acesso
export const accessNote = (c, cls = 'g-note') => (c && c.access && c.access.orgs && c.access.orgs.length
  ? `<p class="${cls} gh-access">${esc(c.access.text || '')} <a data-act="gh-access" data-url="${esc(c.access.url || '')}">${t('Pedir ou conceder acesso')}</a></p>`
  : '');

export let issuesBox = null;
export let issuesPick = null; // serviço escolhendo a área antes do login

export function connRow(c) {
  if (c.busy && c.step === 'code') {
    return `<div class="conn" data-id="${c.id}"><div class="gh-code">
      <div class="gh-code-top"><div class="spin"></div><div>${c.areaName ? t('Abrimos o GitHub no navegador. Cole este código lá (já está copiado) e autorize o Morrow com a conta da <b>{area}</b>:', { area: esc(c.areaName) }) : t('Abrimos o GitHub no navegador. Cole este código lá (já está copiado) e autorize o Morrow:')}</div></div>
      <div class="gh-code-row"><code>${esc(c.userCode || '')}</code><button class="btn small" data-act="copy-code">${t('Copiar')}</button><button class="btn small" data-act="open-code">${t('Abrir o GitHub')}</button><button class="btn small" data-act="remove-now">${t('Cancelar')}</button></div>
    </div></div>`;
  }
  if (c.busy && c.step === 'login') {
    return `<div class="conn" data-id="${c.id}"><div class="g-wait"><div class="spin"></div><div>${c.areaName ? t('Abrimos o {service} no seu navegador. Entre na conta da <b>{area}</b> e autorize o Morrow; depois é só voltar para cá.', { service: esc(c.name), area: esc(c.areaName) }) : t('Abrimos o {service} no seu navegador. Entre na conta e autorize o Morrow; depois é só voltar para cá.', { service: esc(c.name) })}</div><button class="btn small" data-act="remove-now">${t('Cancelar')}</button></div></div>`;
  }
  const line = !c.connected ? t('O acesso expirou')
    : c.busy ? t('Sincronizando…')
      : c.needsSite ? (c.service === 'sentry' ? t('Escolha a organização do Sentry desta empresa') : t('Escolha o site do Jira desta empresa'))
        : `${c.alerts ? tn(c.count, '{n} alerta agora', '{n} alertas agora') : c.service === 'github' ? tn(c.count, '{n} PR aberto', '{n} PRs abertos') + (c.issues ? ` · ${tn(c.issues, '{n} issue', '{n} issues')}` : '') : tn(c.count, '{n} issue aberta', '{n} issues abertas')} · ${c.lastSync ? t('sincronizado {when}', { when: syncedAt(c.lastSync) }) : t('ainda não sincronizou')}`;
  const areaSel = S.areas.length
    ? `<label class="conn-field">${t('Área')} <select data-act="area"><option value="">${t('Geral (sem área)')}</option>${S.areas.map(a => `<option value="${esc(a.folder)}"${a.folder === c.area ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>`
    : '';
  const site = c.sites.length > 1
    ? `<label class="conn-field">${c.service === 'sentry' ? t('Organização') : t('Site')} <select data-act="site"><option value="">${t('Escolha…')}</option>${c.sites.map(s => `<option value="${esc(s.id)}"${c.site && c.site.id === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`
    : c.site ? `<span class="conn-site">${esc(c.site.name)}</span>` : c.region ? `<span class="conn-site">${esc(((S.issuesStatus.datadogSites || []).find(x => x.id === c.region) || {}).name || c.region)}</span>` : '';
  const filter = c.alerts
    ? `<label class="conn-field conn-filter">${t('Filtro')} <input type="text" data-act="filter" value="${esc(c.filter || '')}" placeholder="${c.service === 'sentry' ? t('ex.: project:api environment:production') : t('ex.: team:pagamentos service:api')}" spellcheck="false"></label>`
    : '';
  const owners = c.service === 'github'
    ? (c.ownersSeen.length
      ? `<div class="conn-owners"><span>${t('Organizações desta área')}</span>${c.ownersSeen.map(o => `<label class="own"><input type="checkbox" data-act="owner" value="${esc(o)}"${c.owners.includes(o) ? ' checked' : ''}>${esc(o)}</label>`).join('')}<em>${c.owners.length ? '' : t('Nenhuma marcada: mostra os PRs de todas.')}</em></div>`
      : `<div class="conn-owners"><em>${t('As organizações aparecem aqui depois da primeira sincronização.')}</em></div>`)
    : '';
  const write = c.service === 'github' && c.connected
    ? `<label class="conn-write"><input type="checkbox" data-act="write"${c.write ? ' checked' : ''}><span><b>${t('Mover issues no quadro')}</b>${t('Arrastar uma issue no quadro de projeto fecha, reabre ou põe a etiqueta “in progress” nela no GitHub, com esta conta. Desligado, o Morrow só lê.')}</span></label>`
    : '';
  const area = areaByFolder(c.area);
  return `<div class="conn${c.error || c.needsSite || !c.connected ? ' warn' : ''}" data-id="${c.id}">
    <div class="conn-main">
      ${area ? areaMark(area, 'mark conn-mark') : ''}
      <div class="conn-id"><b>${esc(c.label || c.name)}</b><span>${esc(line)}</span></div>
      ${!c.connected ? `<button class="btn small primary" data-act="reconnect">${t('Conectar de novo')}</button>` : ''}
      ${syncButton([c], { label: false })}
      <button class="icon-btn" data-act="remove" title="${t('Desconectar esta conta')}">${icoTrash}</button>
    </div>
    ${areaSel || site ? `<div class="conn-fields">${areaSel}${site}</div>` : ''}
    ${filter ? `<div class="conn-fields">${filter}</div>` : ''}
    ${owners}
    ${write}
    ${c.warning ? `<p class="g-note">${esc(c.warning)}</p>` : ''}
    ${accessNote(c)}
    ${c.error ? `<p class="g-error">${esc(c.error)}</p>` : ''}
  </div>`;
}

export function issueSourceCard(src) {
  const list = (S.issuesStatus.connections || []).filter(c => c.service === src.id);
  const any = list.length > 0;
  const waiting = list.some(c => c.busy && (c.step === 'login' || c.step === 'code'));
  const unavailable = src.id === 'github' && !S.issuesStatus.githubReady;
  const picking = issuesPick === src.id;
  const picker = picking
    ? `<div class="conn-pick"><span>${src.id === 'sentry' || src.id === 'datadog' ? t('Esses alertas são de qual empresa?') : t('Essas issues são de qual empresa?')}</span>
        ${S.areas.length ? `<select data-pick-area>${S.areas.map(a => `<option value="${esc(a.folder)}"${S.area && S.area.folder === a.folder ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="">${t('Nenhuma (Geral)')}</option></select>` : ''}
        ${src.id === 'datadog' ? `<select data-pick-region title="${t('Região da conta no Datadog (está no endereço que você usa: app.datadoghq.com, us5.datadoghq.com...)')}">${(S.issuesStatus.datadogSites || []).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>` : ''}
        <button class="btn primary small" data-act="go">${t('Entrar no {service}', { service: esc(src.name) })}</button><button class="btn small" data-act="cancel">${t('Cancelar')}</button></div>`
    : '';
  return `<section class="src-card${any ? ' on' : ''}" data-src="${src.id}">
    <header>
      <img class="src-logo" src="${src.logo}" alt="">
      <div class="src-id"><b>${esc(src.name)}</b><span class="${any ? 'ok' : ''}">${any ? tn(list.length, '{n} conta conectada', '{n} contas conectadas') : t('Não conectado')}</span></div>
      <div class="src-btns">${picking || waiting ? '' : unavailable ? `<span class="soon">${t('em breve')}</span>` : `<button class="btn ${any ? '' : 'primary '}small" data-act="add">${any ? t('+ Outra conta') : t('Conectar')}</button>`}</div>
    </header>
    ${picker}
    ${list.length ? `<div class="conn-list">${list.map(connRow).join('')}</div>` : ''}
    <p class="src-foot">${any ? esc(src.hint) : src.id === 'sentry' ? t('Usa o conector oficial do Sentry, só para ler os erros. A senha fica no Sentry.') : src.id === 'datadog' ? t('Usa o conector oficial do Datadog, só para ler monitores e incidentes. A senha fica no Datadog. Escolha a região da conta antes de entrar.') : src.id === 'github' ? t('Login por código no próprio GitHub, só para ler os seus PRs e os reviews pedidos a você. A senha fica no GitHub.') : t('Usa o conector oficial do {service}, só para ler as issues atribuídas a você. A senha fica no {service}.', { service: esc(src.name) })}</p>
  </section>`;
}

export async function connectIssues(service, area, opts) {
  const r = await api.issuesConnect(service, area, opts);
  const alerts = service === 'sentry' || service === 'datadog';
  if (r.cancelled) return r;
  if (!r.ok) toast(r.error || t('Não deu para conectar'));
  else if (r.needsSite) toast(service === 'sentry' ? t('Escolha qual organização do Sentry é desta empresa') : t('Escolha qual site do Jira é desta empresa'));
  else toast(alerts ? t('Conectado! Os alertas aparecem na tela Hoje') : t('Conectado! As issues aparecem na tela Hoje'));
  loadReminders();
  return r;
}

export const ISSUES_DIALOG = {
  cls: 'issues-dialog', icon: ICO_ISSUES, title: t('Issues e PRs'), sources: () => ISSUE_SOURCES,
  lead: t('Veja no Morrow as issues atribuídas a você e os seus pull requests, separados por empresa. Aparecem na tela Hoje e, quando têm prazo, no calendário. Cada issue pode ganhar uma nota “Onde parei”.'),
  legal: t('O Morrow só lê o Jira, o Linear e o GitHub. A exceção é a opção “Mover issues no quadro” de uma conta do GitHub, desligada até você ligar. Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.'),
};
export const ALERTS_DIALOG = {
  cls: 'alerts-dialog', icon: ICO_ALERT, title: t('Produção'), sources: () => ALERT_SOURCES,
  lead: t('Veja no Morrow os alertas de produção de cada empresa: erros do Sentry e monitores e incidentes do Datadog. Aparecem no topo da tela Hoje daquele cliente, e alerta novo vira notificação do Windows (o Morrow confere a cada 5 minutos).'),
  legal: t('Só leitura: o Morrow nunca muda nada no Sentry ou no Datadog. Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.'),
};
export const alertsDialog = () => issuesDialog(ALERTS_DIALOG);
export function issuesDialog(cfg = ISSUES_DIALOG) {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = `dialog meetings-dialog ${cfg.cls}`;
  const paint = () => {
    // não redesenha com uma lista aberta ou um campo em edição
    if (box.contains(document.activeElement) && /^(SELECT|INPUT)$/.test(document.activeElement.tagName)) return;
    const ids = cfg.sources().map(x => x.id);
    const cs = (S.issuesStatus.connections || []).filter(c => ids.includes(c.service));
    box.innerHTML = `<h2>${svg(cfg.icon, 18)} ${esc(cfg.title)}</h2>
      <p class="g-lead">${esc(cfg.lead)}</p>
      <div class="src-list dialog-body">${cfg.sources().map(issueSourceCard).join('')}</div>
      <div class="actions"><span class="src-legal">${esc(cfg.legal)}</span>${cs.length ? `<button class="btn" data-act="sync">${t('Sincronizar tudo')}</button>` : ''}<button class="btn" data-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  issuesBox = { paint };
  const close = overlay(box, () => { issuesBox = null; issuesPick = null; });
  box.addEventListener('change', async e => {
    const row = e.target.closest('[data-id]');
    if (!row) return;
    const id = row.dataset.id;
    const sel = e.target;
    sel.blur();
    if (sel.matches('[data-act=area]')) S.issuesStatus = await api.issuesUpdate(id, { area: sel.value || null });
    else if (sel.matches('[data-act=site]') && sel.value) S.issuesStatus = await api.issuesUpdate(id, { site: sel.value });
    else if (sel.matches('[data-act=owner]')) S.issuesStatus = await api.issuesUpdate(id, { owners: [...row.querySelectorAll('[data-act=owner]:checked')].map(x => x.value) });
    else if (sel.matches('[data-act=filter]')) S.issuesStatus = await api.issuesUpdate(id, { filter: sel.value.trim() });
    else if (sel.matches('[data-act=write]')) {
      S.issuesStatus = await api.issuesUpdate(id, { write: sel.checked });
      toast(sel.checked ? t('Pronto: arrastar uma issue no quadro muda ela no GitHub') : t('O Morrow voltou a só ler o GitHub desta conta'));
    }
    paint();
    loadReminders();
  });
  box.addEventListener('click', async e => {
    if (await syncClick(e)) return;
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    if (act === 'sync') {
      b.disabled = true;
      const r = await api.issuesSync();
      toast(r.ok ? t('Issues atualizadas') : r.error);
      loadReminders();
      return;
    }
    const card = b.closest('[data-src]');
    const svc = card && card.dataset.src;
    const row = b.closest('[data-id]');
    const c = row && (S.issuesStatus.connections || []).find(x => x.id === row.dataset.id);
    if (act === 'add') {
      if (!S.areas.length && svc !== 'datadog') connectIssues(svc, null);
      else { issuesPick = svc; paint(); }
    } else if (act === 'cancel') { issuesPick = null; paint(); }
    else if (act === 'go') {
      const areaSel = card.querySelector('[data-pick-area]');
      const regionSel = card.querySelector('[data-pick-region]');
      const area = areaSel ? areaSel.value || null : null;
      issuesPick = null;
      paint();
      connectIssues(svc, area, regionSel ? { region: regionSel.value } : {});
    } else if (act === 'remove' && c) {
      const ok = await api.confirm(t('Desconectar {name}?', { name: c.label || c.name }), c.alerts ? t('Os alertas desta conta somem do Morrow.') : t('As issues desta conta somem do Morrow. As notas “Onde parei” continuam nas suas pastas.'), t('Desconectar'));
      if (ok) { await api.issuesDisconnect(c.id); loadReminders(); }
    } else if (act === 'copy-code' && c) { navigator.clipboard.writeText(c.userCode || '').then(() => toast(t('Código copiado')), () => {}); }
    else if (act === 'open-code' && c) api.openLink(c.verifyUrl || 'https://github.com/login/device');
    else if (act === 'gh-access' && b.dataset.url) api.openLink(b.dataset.url);
    else if (act === 'remove-now' && c) { await api.issuesDisconnect(c.id); loadReminders(); }
    else if (act === 'reconnect' && c) {
      const r = await connectIssues(c.service, c.area, c.region ? { region: c.region } : {});
      if (r && r.ok) { await api.issuesDisconnect(c.id); loadReminders(); }
    }
  });
}

api.onIssuesStatus(s => {
  S.issuesStatus = s;
  renderIssuesNav();
  if (issuesBox) issuesBox.paint();
  if (S.view === 'today') renderToday(); // o ⟳ dos blocos da tela Hoje gira e mostra a hora nova
});
api.onIssuesChanged(() => loadReminders());
