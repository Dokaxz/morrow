'use strict';
// Lógica pura das issues (Jira e Linear): lê as respostas dos servidores MCP e monta a nota "Onde parei".
// Sem rede e sem Electron, para dar para testar sozinho.
const { safeFileName } = require('./granola.js');
const { t, fmtDate } = require('./i18n/index.js');

const parse = text => { try { return JSON.parse(text); } catch { return null; } };

// procura a primeira chave com esse nome em qualquer nível
function deepFind(obj, key, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 5) return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] != null) return obj[key];
  for (const v of Object.values(obj)) {
    const f = deepFind(v, key, depth + 1);
    if (f !== undefined) return f;
  }
  return undefined;
}

const ymd = s => (s && /^\d{4}-\d{2}-\d{2}/.test(String(s)) ? String(s).slice(0, 10) : null);
const name = v => (v == null ? '' : typeof v === 'string' ? v : v.name || v.displayName || v.value || '');

// ---------- Jira (servidor MCP da Atlassian) ----------
// sites a que a conta tem acesso: [{ id, url, name }]
function parseSites(text) {
  const obj = parse(text);
  const list = Array.isArray(obj) ? obj : (obj && (deepFind(obj, 'resources') || deepFind(obj, 'sites'))) || [];
  return (Array.isArray(list) ? list : [])
    .filter(r => {
      const prods = (r.products || []).map(p => (typeof p === 'string' ? p : p.id));
      const scopes = r.scopes || [];
      return !prods.length && !scopes.length ? true : prods.includes('jira') || scopes.some(s => /jira/.test(s));
    })
    .map(r => {
      const url = String(r.url || '').replace(/\/+$/, '');
      return { id: r.cloudId || r.id, url, name: r.name || url.replace(/^https?:\/\//, '').replace(/\.atlassian\.net$/, '') };
    })
    .filter(s => s.id);
}

const JIRA_STAGE = { new: 'todo', undefined: 'todo', indeterminate: 'doing', done: 'done' };

// a parent or subtask as Jira nests it inside an issue: { key, title, type, status, stage, url }
function jiraRef(r, site) {
  if (!r || !r.key) return null;
  const f = r.fields || {};
  const st = f.status || {};
  return {
    key: r.key,
    title: f.summary || '',
    type: name(f.issuetype),
    status: name(st),
    stage: JIRA_STAGE[(st.statusCategory || {}).key] || 'todo',
    url: site && site.url ? `${site.url}/browse/${r.key}` : '',
  };
}

function parseJira(text, site) {
  const obj = parse(text) || {};
  let list = obj.issues;
  if (list && !Array.isArray(list)) list = list.nodes || list.items || [];
  if (!Array.isArray(list)) list = deepFind(obj, 'nodes') || [];
  const items = list.filter(i => i && i.key).map(i => {
    const f = i.fields || {};
    const st = f.status || {};
    const cat = (st.statusCategory || {}).key;
    return {
      key: i.key,
      title: f.summary || i.summary || '',
      status: name(st) || '',
      stage: JIRA_STAGE[cat] || 'todo',
      due: ymd(f.duedate),
      priority: name(f.priority),
      updated: f.updated || null,
      project: name(f.project),
      url: i.webUrl || (site && site.url ? `${site.url}/browse/${i.key}` : ''),
      type: name(f.issuetype),
      subtask: !!(f.issuetype && f.issuetype.subtask),
      parent: jiraRef(f.parent, site),
      subtasks: Array.isArray(f.subtasks) ? f.subtasks.map(s => jiraRef(s, site)).filter(Boolean) : [],
    };
  });
  const pi = obj.pageInfo || (obj.issues && obj.issues.pageInfo) || {};
  const next = obj.nextPageToken || (pi.hasNextPage ? pi.endCursor : null) || null;
  return { items, next: obj.isLast === true ? null : next };
}

// ---------- Linear ----------
const LINEAR_STAGE = { started: 'doing', unstarted: 'todo', backlog: 'todo', triage: 'todo', completed: 'done', canceled: 'done' };

function parseLinear(text) {
  const obj = parse(text) || {};
  const list = Array.isArray(obj) ? obj : obj.issues || obj.nodes || [];
  const items = (Array.isArray(list) ? list : []).filter(i => i && (i.identifier || i.id)).map(i => ({
    key: i.identifier || i.id,
    title: i.title || '',
    status: name(i.status || i.state),
    stage: LINEAR_STAGE[i.statusType || (i.state && i.state.type)] || 'todo',
    due: ymd(i.dueDate),
    priority: name(i.priority),
    updated: i.updatedAt || null,
    project: name(i.project) || name(i.team),
    url: i.url || '',
  }));
  return { items, next: obj.hasNextPage ? obj.cursor || null : null };
}

// quem está conectado (texto curto para o cartão)
function parseWho(text) {
  const obj = parse(text);
  if (!obj) return {};
  const email = deepFind(obj, 'email');
  const person = deepFind(obj, 'displayName') || deepFind(obj, 'name');
  const org = obj.organization || obj.workspace || (obj.data && (obj.data.organization || obj.data.workspace));
  return { email: typeof email === 'string' ? email : null, person: typeof person === 'string' ? person : null, workspace: org ? name(org) || org.urlKey || null : null };
}

// ordem: atrasadas, vencem logo, em andamento, o resto pela última atualização
function sortIssues(items, today) {
  const rank = i => (i.due && i.due < today ? 0 : i.due && i.due <= today ? 1 : i.stage === 'doing' ? 2 : 3);
  return items.slice().sort((a, b) => rank(a) - rank(b) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || String(b.updated || '').localeCompare(String(a.updated || '')));
}

// ---------- nota "Onde parei" ----------
function issueNote(issue, serviceName) {
  const fm = [
    '---',
    `issue: ${issue.key}`,
    `fonte: ${serviceName}`,
    issue.url ? `link: ${issue.url}` : null,
    '---',
  ].filter(Boolean).join('\n');
  const meta = [t('Status no {service}: **{status}**', { service: serviceName, status: issue.status || '—' }), issue.due ? t('prazo {date}', { date: fmtDate(issue.due) }) : null, issue.project || null].filter(Boolean).join(' · ');
  const open = issue.url ? `[${t('Abrir no {service}', { service: serviceName })}](${issue.url}) · ` : '';
  const content = `${fm}\n# ${issue.key} · ${issue.title}\n\n${open}${meta}\n\n## ${t('Onde parei')}\n\n\n\n## ${t('Próximos passos')}\n\n\n\n## ${t('Anotações')}\n\n`;
  return { fileName: safeFileName(safeFileName(`${issue.key} ${issue.title}`).slice(0, 90)) + '.md', content };
}

module.exports = { parseSites, parseJira, parseLinear, parseWho, sortIssues, issueNote, deepFind };
