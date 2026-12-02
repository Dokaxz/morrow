'use strict';
// Lógica pura do GitHub: lê a resposta do GraphQL (pull requests) e decide o que mostrar.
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

const CI = { SUCCESS: 'ok', FAILURE: 'fail', ERROR: 'fail', PENDING: 'running', EXPECTED: 'running' };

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

// { login, items, owners, warning }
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
  const sso = errs.find(e => /saml|sso/i.test(e.message || '') || e.type === 'FORBIDDEN');
  return {
    login: (data.viewer || {}).login || null,
    items,
    owners,
    warning: sso ? t('Uma organização usa SSO e não liberou o Morrow: os PRs dela não aparecem. Autorize o app “Morrow” na página da organização no GitHub.') : null,
  };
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

module.exports = { PULLS_QUERY, PULLS_VARS, parsePulls, statusText, sortPulls, prRank, issueKeyOf, suggestOwners };
