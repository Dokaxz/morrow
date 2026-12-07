'use strict';
// Lógica pura do GitHub: lê a resposta do GraphQL (pull requests e issues) e decide o que mostrar.
// Sem rede e sem Electron, para dar para testar sozinho.
const { t, N_ } = require('./i18n/index.js');

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Busca os PRs abertos que são seus e os que pedem o seu review, numa chamada só.
const PR_FIELDS = `number title url isDraft updatedAt headRefName reviewDecision mergeable
  repository { name nameWithOwner owner { login } }
  comments { totalCount }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }`;

const PULLS_QUERY = `query($mine: String!, $review: String!) {
  viewer { login }
  mine: search(query: $mine, type: ISSUE, first: 50) { nodes { ... on PullRequest { ${PR_FIELDS} } } }
  review: search(query: $review, type: ISSUE, first: 30) { nodes { ... on PullRequest { ${PR_FIELDS} } } }
}`;
const PULLS_VARS = {
  mine: 'is:pr is:open author:@me archived:false sort:updated-desc',
  review: 'is:pr is:open review-requested:@me archived:false sort:updated-desc',
};

// As organizações do usuário, numa chamada à parte (se ela falhar, os PRs vêm do mesmo jeito).
// Uma organização que restringe apps OAuth e não liberou o Morrow some da busca de PRs sem erro
// nenhum; é por esta lista que dá para avisar. "private" conta os repositórios privados que o token
// enxerga (zero numa organização que bloqueou o Morrow).
const ORGS_QUERY = `query {
  viewer { organizations(first: 50) { nodes { login private: repositories(first: 0, privacy: PRIVATE) { totalCount } } } }
}`;

const CI = { SUCCESS: 'ok', FAILURE: 'fail', ERROR: 'fail', PENDING: 'running', EXPECTED: 'running' };

// ---------- issues ----------
// Numa chamada à parte dos PRs: se o GitHub recusar algum campo, os PRs vêm do mesmo jeito.
const ISSUE_FIELDS = `number title url state closedAt updatedAt
  repository { name nameWithOwner owner { login } }
  assignees(first: 5) { nodes { login } }
  labels(first: 6) { nodes { name } }
  closedByPullRequestsReferences(first: 3, includeClosedPrs: false) { totalCount }`;
// as issues abertas atribuídas a você (tela Hoje e bloco Issues)
const ISSUES_QUERY = `query($q: String!) {
  viewer { login }
  issues: search(query: $q, type: ISSUE, first: 50) { nodes { ... on Issue { ${ISSUE_FIELDS} } } }
}`;
const ISSUES_VARS = { q: 'is:issue is:open assignee:@me archived:false sort:updated-desc' };
// o quadro de um projeto: as abertas dos repositórios dele e as fechadas mais recentes
const BOARD_QUERY = `query($open: String!, $closed: String!) {
  viewer { login }
  open: search(query: $open, type: ISSUE, first: 100) { issueCount nodes { ... on Issue { ${ISSUE_FIELDS} } } }
  closed: search(query: $closed, type: ISSUE, first: 20) { nodes { ... on Issue { ${ISSUE_FIELDS} } } }
}`;
function boardVars(repos) {
  const r = repos.map(x => `repo:${x}`).join(' ');
  return { open: `${r} is:issue is:open sort:updated-desc`, closed: `${r} is:issue is:closed sort:updated-desc` };
}

// "owner/nome", aceitando o link do repositório; null se não parecer um repositório
function normRepo(s) {
  let v = String(s || '').trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  const m = v.match(/github\.com[/:]([^/\s]+\/[^/\s#?]+)/i);
  if (m) v = m[1];
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/.test(v) ? v : null;
}

// etiqueta que diz que alguém está trabalhando na issue
const DOING_LABEL = /in[\s_-]?progress|doing|\bwip\b|andamento|fazendo|working/i;
// fechada: feito; com PR aberto ou etiqueta de andamento: fazendo; o resto: a fazer (estar atribuída
// a você não quer dizer que já começou)
function issueStage(n) {
  if (n.state === 'CLOSED') return 'done';
  const labels = ((n.labels || {}).nodes || []).map(l => l && l.name).filter(Boolean);
  const prs = (n.closedByPullRequestsReferences || {}).totalCount || 0;
  return prs > 0 || labels.some(l => DOING_LABEL.test(l)) ? 'doing' : 'todo';
}
// kept in Portuguese as data; the screen shows t(status)
const ISSUE_STATUS = { todo: N_('aberta'), doing: N_('em andamento'), done: N_('fechada') };

function toIssue(n) {
  const repo = n.repository || {};
  const stage = issueStage(n);
  return {
    key: `${repo.name || '?'}#${n.number}`,
    title: n.title || '',
    url: n.url || '',
    kind: 'issue',
    status: ISSUE_STATUS[stage],
    stage,
    due: null,
    repo: repo.nameWithOwner || '',
    owner: (repo.owner || {}).login || '',
    updated: n.updatedAt || null,
    closed: n.closedAt || null,
    labels: ((n.labels || {}).nodes || []).map(l => l && l.name).filter(Boolean),
    assignees: ((n.assignees || {}).nodes || []).map(a => a && a.login).filter(Boolean),
    prs: (n.closedByPullRequestsReferences || {}).totalCount || 0,
  };
}

// o que fazer no GitHub para a issue ir para a coluna "to" do quadro: fechar, reabrir, pôr a etiqueta
// de andamento ou tirar as que ela tem. Fechar não mexe nas etiquetas.
function issueMoves(item, to) {
  const ops = [];
  const closed = item.stage === 'done';
  const doing = (item.labels || []).filter(l => DOING_LABEL.test(l));
  if (to === 'done') { if (!closed) ops.push({ op: 'close' }); return ops; }
  if (closed) ops.push({ op: 'reopen' });
  if (to === 'doing' && !doing.length) ops.push({ op: 'label' });
  if (to === 'todo') for (const name of doing) ops.push({ op: 'unlabel', name });
  return ops;
}
// a etiqueta de andamento que o repositório já tem; null se não tiver (o Morrow cria "in progress")
const doingLabelOf = names => (names || []).find(n => DOING_LABEL.test(n)) || null;
const DOING_LABEL_NEW = 'in progress';
// a issue depois de mudar: com PR aberto ela continua em Fazendo mesmo sem a etiqueta
function movedIssue(item, to, label) {
  let labels = (item.labels || []).slice();
  if (to === 'doing' && label && !labels.some(l => DOING_LABEL.test(l))) labels.push(label);
  if (to === 'todo') labels = labels.filter(l => !DOING_LABEL.test(l));
  const stage = to === 'done' ? 'done' : to === 'doing' || item.prs > 0 || labels.some(l => DOING_LABEL.test(l)) ? 'doing' : 'todo';
  return { ...item, labels, stage, status: ISSUE_STATUS[stage], closed: stage === 'done' ? item.closed || new Date().toISOString() : null };
}

// { login, items } de uma ou mais buscas de issues (campos da resposta), sem repetir
function parseIssues(json, fields = ['issues']) {
  const data = (json && json.data) || {};
  const login = (data.viewer || {}).login || null;
  const seen = new Set();
  const items = [];
  for (const f of fields) {
    for (const n of ((data[f] || {}).nodes || [])) {
      if (!n || !n.number || !n.repository) continue;
      const it = toIssue(n);
      const id = `${it.repo}#${n.number}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push(it);
    }
  }
  return { login, items, total: ((data.open || {}).issueCount) || null };
}

function toItem(pr, kind) {
  const repo = pr.repository || {};
  const commit = (((pr.commits || {}).nodes || [])[0] || {}).commit || {};
  const rollup = commit.statusCheckRollup || null;
  return {
    key: `${repo.name || '?'}#${pr.number}`,
    title: pr.title || '',
    url: pr.url || '',
    kind, // 'mine' (seu PR) ou 'review' (pedem o seu review)
    draft: !!pr.isDraft,
    review: pr.reviewDecision || null, // APPROVED, CHANGES_REQUESTED, REVIEW_REQUIRED
    ci: rollup ? CI[rollup.state] || null : null,
    conflict: pr.mergeable === 'CONFLICTING',
    comments: (pr.comments || {}).totalCount || 0,
    branch: pr.headRefName || '',
    repo: repo.nameWithOwner || '',
    owner: (repo.owner || {}).login || '',
    updated: pr.updatedAt || null,
    status: '',
    stage: 'doing',
    due: null,
  };
}

// { login, items, owners, blocked, warning }
function parsePulls(json) {
  const data = (json && json.data) || {};
  const seen = new Set();
  const items = [];
  for (const [field, kind] of [['review', 'review'], ['mine', 'mine']]) {
    for (const pr of ((data[field] || {}).nodes || [])) {
      if (!pr || !pr.number || !pr.repository) continue; // nós nulos: organização com SSO não autorizado
      const it = toItem(pr, kind);
      const id = `${it.repo}#${pr.number}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push(it);
    }
  }
  for (const it of items) it.status = statusText(it);
  const owners = [...new Set(items.map(i => i.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const errs = (json && json.errors) || [];
  const blocked = new Set();
  let sso = null;
  for (const e of errs) {
    const org = oauthBlockedOrg(e, []);
    if (org) blocked.add(org);
    else if (!sso && (/saml|sso/i.test(e.message || '') || e.type === 'FORBIDDEN')) sso = e;
  }
  return {
    login: (data.viewer || {}).login || null,
    items,
    owners,
    blocked: [...blocked].sort((a, b) => a.localeCompare(b)),
    warning: sso ? t('Uma organização usa SSO e não liberou o Morrow: os PRs dela não aparecem. Autorize o app “Morrow” na página da organização no GitHub.') : null,
  };
}

// { orgs, noPrivate, blocked }: organizações do usuário, as em que o token não vê nenhum repositório
// privado (bloqueadas ou só com repositórios públicos) e as que o GitHub disse que bloqueiam o Morrow
function parseOrgs(json) {
  const nodes = ((((json && json.data) || {}).viewer || {}).organizations || {}).nodes || [];
  const blocked = new Set();
  for (const e of (json && json.errors) || []) { const org = oauthBlockedOrg(e, nodes); if (org) blocked.add(org); }
  const byName = (a, b) => a.localeCompare(b);
  return {
    orgs: [...new Set(nodes.map(o => o && o.login).filter(Boolean))].sort(byName),
    noPrivate: nodes.filter(o => o && o.login && !((o.private || {}).totalCount > 0)).map(o => o.login).sort(byName),
    blocked: [...blocked].sort(byName),
  };
}

// Erro de uma organização que restringe apps OAuth e não liberou o Morrow. O GitHub diz
// "the `ACME` organization has enabled OAuth App access restrictions"; sem o nome na mensagem,
// vale o caminho do erro dentro de viewer.organizations. SAML/SSO fica de fora (tem aviso próprio).
function oauthBlockedOrg(e, orgNodes) {
  const msg = String((e && e.message) || '');
  if (/oauth app access restrictions/i.test(msg)) {
    const m = msg.match(/the `([^`]+)` organization/i) || msg.match(/`([^`]+)`/);
    if (m) return m[1];
  } else if (/saml|sso/i.test(msg)) return null;
  const p = (e && e.path) || [];
  if (p[0] === 'viewer' && p[1] === 'organizations' && p[2] === 'nodes' && Number.isInteger(p[3]) && (e.type === 'FORBIDDEN' || /oauth/i.test(msg))) {
    const node = orgNodes[p[3]];
    if (node && node.login) return node.login;
  }
  return null;
}

// Organizações cujos PRs provavelmente faltam porque não liberaram o Morrow:
// - as que o GitHub disse que restringem apps OAuth (certeza);
// - as marcadas para a área que não trouxeram nenhum PR e em que o token não vê nenhum repositório
//   privado (é o que sobra quando o acesso é negado em silêncio).
// Com organizações marcadas, só interessam as da área.
function blockedOwners(pulls, orgs, chosen = []) {
  const low = s => String(s || '').toLowerCase();
  const pick = new Set((chosen || []).map(low));
  const withPrs = new Set(((pulls || {}).items || []).map(i => low(i.owner)));
  const noPriv = new Set(((orgs || {}).noPrivate || []).map(low));
  const out = new Map();
  for (const o of [...((pulls || {}).blocked || []), ...((orgs || {}).blocked || [])]) if (!pick.size || pick.has(low(o))) out.set(low(o), o);
  for (const o of chosen || []) {
    const k = low(o);
    if (!out.has(k) && !withPrs.has(k) && noPriv.has(k)) out.set(k, o);
  }
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

// resposta REST de uma organização que restringe apps OAuth e não liberou o Morrow (403 com essa frase).
// Serve sem a permissão read:org, que o login do Morrow não pede.
function oauthRestricted(res) {
  return !!res && res.status === 403 && /oauth app access restrictions/i.test(String((res.json || {}).message || ''));
}

// página do GitHub em que o usuário pede (ou, se for dono, concede) o acesso da organização ao Morrow
const accessUrl = clientId => `https://github.com/settings/connections/applications/${encodeURIComponent(clientId)}`;

function accessWarning(orgs) {
  if (!orgs || !orgs.length) return null;
  return orgs.length === 1
    ? t('A organização {orgs} não liberou o Morrow: os PRs dela não aparecem.', { orgs: orgs[0] })
    : t('As organizações {orgs} não liberaram o Morrow: os PRs delas não aparecem.', { orgs: orgs.join(', ') });
}

// o que mais importa no PR, numa frase curta (kept in Portuguese as data; the screen shows t(status))
function statusText(it) {
  if (it.kind === 'review') return N_('pede o seu review');
  if (it.draft) return N_('rascunho');
  if (it.conflict) return N_('conflito');
  if (it.ci === 'fail') return N_('CI falhou');
  if (it.review === 'CHANGES_REQUESTED') return N_('pediram mudanças');
  if (it.review === 'APPROVED') return it.ci === 'running' ? N_('aprovado, CI rodando') : N_('aprovado');
  if (it.ci === 'running') return N_('CI rodando');
  return N_('esperando review');
}

// prioridade: review pedido a você, PR seu com problema, aprovado (pronto para merge), o resto
function prRank(it) {
  if (it.kind === 'review') return 0;
  if (it.conflict || it.ci === 'fail' || it.review === 'CHANGES_REQUESTED') return 1;
  if (it.review === 'APPROVED') return 2;
  if (it.draft) return 4;
  return 3;
}
const sortPulls = items => items.slice().sort((a, b) => prRank(a) - prRank(b) || String(b.updated || '').localeCompare(String(a.updated || '')));

// chave de issue (TSF-4674, L-1334) citada no branch ou no título do PR
function issueKeyOf(pr, keys) {
  const hay = `${pr.branch} ${pr.title}`.toUpperCase();
  return keys.find(k => new RegExp(`(^|[^A-Z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^0-9])`).test(hay)) || null;
}

// donos (organizações/contas) que parecem ser da área, pelo nome: "Bolt" -> "boltenergy"
function suggestOwners(owners, areaName) {
  const words = norm(areaName).split(/[^a-z0-9]+/).filter(w => w.length >= 3);
  if (!words.length) return [];
  return owners.filter(o => { const n = norm(o).replace(/[^a-z0-9]/g, ''); return words.some(w => n.includes(w) || (n.length >= 3 && w.includes(n))); });
}

module.exports = { PULLS_QUERY, PULLS_VARS, ORGS_QUERY, ISSUES_QUERY, ISSUES_VARS, BOARD_QUERY, boardVars, normRepo, issueStage, issueMoves, doingLabelOf, DOING_LABEL_NEW, movedIssue, parseIssues, parsePulls, parseOrgs, statusText, sortPulls, prRank, issueKeyOf, suggestOwners, blockedOwners, oauthRestricted, accessUrl, accessWarning };
