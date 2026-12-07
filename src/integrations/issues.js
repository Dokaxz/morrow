// Issues do Jira e do Linear, pull requests do GitHub e alertas de produção (Sentry, Datadog) no Morrow. Cada conexão tem o próprio login e
// fica ligada a uma área (uma empresa), então dá para ter dois Jiras de empresas diferentes. Só leitura:
// o Morrow mostra o que é seu e nunca muda nada no Jira, no Linear ou no GitHub.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import core from '../core/issues.js';
import { createMcpConnection, secretStore, friendly, cancelledError, isCancelled } from './mcp-connection.js';
import gh from '../core/github.js';
import { createGithubConnection, GITHUB_CLIENT_ID } from './github.js';
import al from '../core/alerts.js';
import { t } from '../core/i18n/index.js';

// MORROW_JIRA_MCP e MORROW_LINEAR_MCP só são usados nos testes locais (servidor falso)
export const SERVICES = {
  jira: {
    name: 'Jira',
    servers: process.env.MORROW_JIRA_MCP ? [process.env.MORROW_JIRA_MCP] : ['https://mcp.atlassian.com/v1/mcp', 'https://mcp.atlassian.com/v2/mcp'],
    // se o servidor anunciar permissões, pede só as de leitura do Jira
    scopes: ['read:me', 'read:account', 'offline_access', 'read:jira-work', 'read:jira-user', 'read:jira:agent-interface', 'search:jira:agent-interface'],
    askScope: false,
  },
  linear: {
    name: 'Linear',
    servers: process.env.MORROW_LINEAR_MCP ? [process.env.MORROW_LINEAR_MCP] : ['https://mcp.linear.app/mcp/readonly', 'https://mcp.linear.app/mcp'],
    scopes: ['read'],
    askScope: true,
  },
  github: { name: 'GitHub' },
  // alertas de produção
  sentry: {
    name: 'Sentry',
    alerts: true,
    servers: process.env.MORROW_SENTRY_MCP ? [process.env.MORROW_SENTRY_MCP] : ['https://mcp.sentry.dev/mcp'],
    scopes: null,
    askScope: false,
  },
  datadog: {
    name: 'Datadog',
    alerts: true,
    // o servidor muda com a região da conta (US1, US5, EU...)
    serversFor: site => (process.env.MORROW_DATADOG_MCP ? [process.env.MORROW_DATADOG_MCP] : [al.datadogMcp(site || 'datadoghq.com')]),
    scopes: null,
    askScope: false,
  },
};
const isAlert = service => !!(SERVICES[service] && SERVICES[service].alerts);
const DD_TELEMETRY = { intent: 'Morrow desktop app: list triggered monitors and live incidents for the user (read-only)' };
export const githubReady = () => !!GITHUB_CLIENT_ID;
const MAX_PAGES = 3;

export function createIssues({ userData, getRoot, getAreas, safeStorage, openExternal, copyText = () => {}, onStatus, onChanged, onAlerts = () => {}, version = '0' }) {
  const conns = new Map(); // id -> conexão MCP (com o login)
  const live = {}; // id -> { busy, error, step }
  let syncing = null;

  // ---------- lista de conexões (na pasta de notas) e cache das issues ----------
  const vaultFile = name => path.join(getRoot(), '.morrow', name);
  function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
  function writeJson(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 2)); }
  const loadList = () => (getRoot() ? readJson(vaultFile('connections.json'), []) : []);
  const saveList = list => writeJson(vaultFile('connections.json'), list);
  const loadCache = () => (getRoot() ? { byConn: {}, notes: {}, ...readJson(vaultFile('issues.json'), {}) } : { byConn: {}, notes: {} });
  const saveCache = c => writeJson(vaultFile('issues.json'), c);

  function connFor(rec) {
    if (!conns.has(rec.id)) {
      const svc = SERVICES[rec.service];
      const store = secretStore(path.join(userData, 'connections', `${rec.id}.bin`), safeStorage);
      if (rec.service === 'github') { conns.set(rec.id, createGithubConnection({ store, openExternal, version })); return conns.get(rec.id); }
      conns.set(rec.id, createMcpConnection({
        service: svc.name, servers: svc.serversFor ? svc.serversFor(rec.region) : svc.servers, scopes: svc.scopes, askScope: svc.askScope, openExternal, version,
        store: secretStore(path.join(userData, 'connections', `${rec.id}.bin`), safeStorage),
      }));
    }
    return conns.get(rec.id);
  }

  function status() {
    const cache = loadCache();
    const areas = getAreas();
    return {
      githubReady: githubReady(),
      datadogSites: al.DATADOG_SITES,
      connections: loadList().map(rec => {
        const c = cache.byConn[rec.id] || {};
        const area = areas.find(a => a.folder === rec.area);
        return {
          id: rec.id, service: rec.service, name: SERVICES[rec.service].name, label: rec.label || '', area: rec.area || null, areaName: area ? area.name : null,
          site: rec.site || null, sites: rec.sites || [], needsSite: (rec.service === 'jira' || rec.service === 'sentry') && !rec.site && (rec.sites || []).length > 1,
          alerts: isAlert(rec.service), region: rec.region || null, filter: rec.filter || '',
          owners: rec.owners || [], ownersSeen: rec.ownersSeen || [], write: !!rec.write, warning: c.warning || null, access: c.access || null,
          connected: connFor(rec).hasTokens(), lastSync: c.lastSync || null, count: (c.items || []).filter(i => i.kind !== 'issue').length,
          issues: (c.items || []).filter(i => i.kind === 'issue').length, ...(live[rec.id] || {}),
        };
      }),
    };
  }
  const emit = () => { try { onStatus(status()); } catch { /* janela fechada */ } };
  const setLive = (id, patch) => { live[id] = { ...(live[id] || {}), ...patch }; emit(); };

  // todas as issues abertas, com a área e o serviço de cada uma
  function list() {
    const cache = loadCache();
    const out = [];
    for (const rec of loadList()) {
      for (const it of (cache.byConn[rec.id] || {}).items || []) {
        const note = cache.notes[`${rec.id}:${it.key}`];
        out.push({ ...it, conn: rec.id, service: rec.service, serviceName: SERVICES[rec.service].name, area: rec.area || null, note: note && fs.existsSync(path.join(getRoot(), note)) ? path.join(getRoot(), note) : null });
      }
    }
    return out;
  }

  // ---------- leitura em cada serviço ----------
  async function whoAndSites(rec, conn, client) {
    const tools = (await client.listTools()).tools.map(x => x.name);
    const has = n => tools.includes(n);
    if (rec.service === 'jira') {
      if (!has('searchJiraIssuesUsingJql')) throw new Error(t('O Jira mudou a forma de buscar issues. Atualize o Morrow para a versão mais nova.'));
      const who = has('atlassianUserInfo') ? core.parseWho(await conn.call(client, 'atlassianUserInfo')) : {};
      const sites = has('getAccessibleAtlassianResources') ? core.parseSites(await conn.call(client, 'getAccessibleAtlassianResources')) : [];
      rec.sites = sites;
      if (sites.length === 1) rec.site = sites[0];
      else if (rec.site && !sites.some(s => s.id === rec.site.id)) rec.site = null;
      rec.label = who.email || who.person || rec.label || '';
    } else if (rec.service === 'sentry') {
      if (!has('search_issues')) throw new Error(t('O Sentry mudou a forma de buscar erros. Atualize o Morrow para a versão mais nova.'));
      const wt = has('whoami') ? (await conn.callFull(client, 'whoami')).text : '';
      const who = { ...core.parseWho(wt) };
      if (!who.email) who.email = (String(wt).match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [])[0] || null;
      const orgs = has('find_organizations') ? al.parseSentryOrgs(await conn.callFull(client, 'find_organizations')) : [];
      rec.sites = orgs;
      if (orgs.length === 1) rec.site = orgs[0];
      else if (rec.site && !orgs.some(o => o.id === rec.site.id)) rec.site = null;
      rec.label = who.email || who.person || rec.label || '';
    } else if (rec.service === 'datadog') {
      if (!has('search_datadog_monitors')) throw new Error(t('O Datadog mudou a forma de listar monitores. Atualize o Morrow para a versão mais nova.'));
      rec.label = rec.label || `Datadog ${(al.DATADOG_SITES.find(x => x.id === (rec.region || 'datadoghq.com')) || {}).name || ''}`.trim();
      rec.sites = [];
    } else {
      if (!has('list_issues')) throw new Error(t('O Linear mudou a forma de listar issues. Atualize o Morrow para a versão mais nova.'));
      const who = has('whoami') ? core.parseWho(await conn.call(client, 'whoami')) : {};
      rec.label = [who.workspace, who.email].filter(Boolean).join(' · ') || rec.label || '';
    }
  }

  async function fetchJira(rec, conn, client) {
    if (!rec.site) return [];
    const items = [];
    let token = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const args = {
        cloudId: rec.site.id,
        jql: 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC',
        maxResults: 50,
        fields: ['summary', 'status', 'duedate', 'priority', 'updated', 'project', 'issuetype', 'parent', 'subtasks'],
      };
      if (token) args.nextPageToken = token;
      const r = core.parseJira(await conn.call(client, 'searchJiraIssuesUsingJql', args), rec.site);
      items.push(...r.items);
      if (!r.next || !r.items.length) break;
      token = r.next;
    }
    // a subtask of yours whose story isn't yours: one more search brings the story's subtasks,
    // so the list can show how far along it is. Without it the subtask still shows, with less detail.
    const mine = new Set(items.map(i => i.key));
    const parents = [...new Set(items.filter(i => i.subtask && i.parent && !mine.has(i.parent.key)).map(i => i.parent.key))]
      .filter(k => /^[A-Z][A-Z0-9_]*-\d+$/.test(k)).slice(0, 50);
    if (parents.length) {
      try {
        const r = core.parseJira(await conn.call(client, 'searchJiraIssuesUsingJql', {
          cloudId: rec.site.id, jql: `key in (${parents.join(',')})`, maxResults: 50, fields: ['summary', 'status', 'issuetype', 'subtasks'],
        }), rec.site);
        const byKey = new Map(r.items.map(p => [p.key, p]));
        for (const i of items) {
          const p = i.parent && byKey.get(i.parent.key);
          if (p) i.parent = { ...i.parent, title: p.title || i.parent.title, type: p.type || i.parent.type, status: p.status, stage: p.stage, subtasks: p.subtasks };
        }
      } catch { /* the list works without the parents' details */ }
    }
    return items;
  }

  async function fetchLinear(rec, conn, client) {
    const items = [];
    for (const state of ['started', 'unstarted']) {
      let cursor = null;
      for (let page = 0; page < MAX_PAGES; page++) {
        const args = { assignee: 'me', state, limit: 100 };
        if (cursor) args.cursor = cursor;
        const r = core.parseLinear(await conn.call(client, 'list_issues', args));
        items.push(...r.items);
        if (!r.next) break;
        cursor = r.next;
      }
    }
    const seen = new Set();
    return items.filter(i => i.stage !== 'done' && !seen.has(i.key) && seen.add(i.key));
  }

  // Sentry: erros sem resolver atribuídos a você e os novos das últimas 24 h, na organização da área
  async function fetchSentry(rec, conn, client) {
    if (!rec.site) return [];
    const extra = (rec.filter || '').trim();
    const ask = async (query, why, limit) => al.parseSentryIssues(await conn.callFull(client, 'search_issues', {
      organizationSlug: rec.site.id, regionUrl: rec.site.regionUrl || null, query: `${query}${extra ? ' ' + extra : ''}`, sort: 'date', limit, period: '14d',
    }), why);
    const mine = await ask('is:unresolved assigned:me', 'mine', 25);
    const fresh = await ask('is:unresolved firstSeen:-24h', 'new', 15);
    return al.sortAlerts(al.mergeAlerts(mine, fresh));
  }

  // Datadog: monitores em alerta ou aviso (sem os silenciados) e incidentes em andamento
  async function fetchDatadog(rec, conn, client) {
    const site = rec.region || 'datadoghq.com';
    const extra = (rec.filter || '').trim();
    const mons = al.parseDatadogMonitors(await conn.call(client, 'search_datadog_monitors', {
      query: `status:(alert OR warn)${extra ? ' ' + extra : ''}`, sort: '-status', max_tokens: 6000, telemetry: DD_TELEMETRY,
    }), site);
    let incs = [];
    try {
      incs = al.parseDatadogIncidents(await conn.call(client, 'search_datadog_incidents', { query: 'state_category:live', max_tokens: 3000, telemetry: DD_TELEMETRY }), site);
    } catch { /* conta sem incidentes habilitados */ }
    return al.sortAlerts(al.mergeAlerts(incs, mons)).slice(0, 40);
  }

  // PRs abertos seus e os que pedem o seu review, e as issues abertas atribuídas a você;
  // filtra pelas organizações escolhidas para a área
  async function fetchGithub(rec, conn) {
    const r = gh.parsePulls(await conn.graphql(gh.PULLS_QUERY, gh.PULLS_VARS));
    // organizações do usuário: entram na lista para marcar mesmo sem PR visível (a que bloqueou o
    // Morrow não traz PR nenhum). Se a consulta falhar, os PRs seguem sem esse aviso.
    let orgs = { orgs: [], noPrivate: [], blocked: [] };
    try { orgs = gh.parseOrgs(await conn.graphql(gh.ORGS_QUERY, {})); } catch (e) { if (e && e.needsLogin) throw e; }
    if (r.login) rec.label = r.login;
    rec.ownersSeen = [...new Set([...(rec.ownersSeen || []), ...r.owners, ...orgs.orgs, ...orgs.blocked, ...r.blocked])].sort((a, b) => a.localeCompare(b));
    if (!rec.owners) {
      // primeira vez: escolhe sozinho as organizações com o nome da área (Bolt -> boltenergy)
      const area = getAreas().find(a => a.folder === rec.area);
      const guess = area ? gh.suggestOwners(rec.ownersSeen, area.name) : [];
      if (guess.length) rec.owners = guess;
    }
    updateRec(rec);
    const owners = rec.owners && rec.owners.length ? new Set(rec.owners.map(o => o.toLowerCase())) : null;
    const blocked = gh.blockedOwners(r, orgs, rec.owners || []);
    // A lista de organizações acima pede read:org, que o login do Morrow não tem: sem ela, as
    // organizações marcadas para a área que não trouxeram PR são conferidas uma a uma pela API REST.
    const low = s => String(s || '').toLowerCase();
    const withPrs = new Set(r.items.map(i => low(i.owner)));
    const toCheck = (rec.owners || []).filter(o => low(o) !== low(r.login) && !withPrs.has(low(o)) && !blocked.some(b => low(b) === low(o))).slice(0, 10);
    for (const o of toCheck) {
      try { if (gh.oauthRestricted(await conn.rest(`/user/memberships/orgs/${encodeURIComponent(o)}`))) blocked.push(o); } catch (e) { if (e && e.needsLogin) throw e; }
    }
    blocked.sort((a, b) => a.localeCompare(b));
    const access = blocked.length ? { orgs: blocked, text: gh.accessWarning(blocked), url: gh.accessUrl(GITHUB_CLIENT_ID) } : null;
    // issues atribuídas a você, numa busca à parte: se ela falhar, os PRs seguem
    let issues = [];
    try { issues = gh.parseIssues(await conn.graphql(gh.ISSUES_QUERY, gh.ISSUES_VARS)).items; } catch (e) { if (e && e.needsLogin) throw e; }
    const mineOwner = i => !owners || owners.has(i.owner.toLowerCase());
    return { items: [...gh.sortPulls(r.items.filter(mineOwner)), ...issues.filter(mineOwner)], warning: r.warning, access };
  }

  async function syncOne(rec) {
    const conn = connFor(rec);
    if (!conn.hasTokens()) return 0;
    setLive(rec.id, { busy: true, error: null, step: 'sync' });
    let client;
    try {
      let items, warning = null, access = null;
      if (rec.service === 'github') ({ items, warning, access } = await fetchGithub(rec, conn));
      else {
        client = await conn.client();
        if ((rec.service === 'jira' || rec.service === 'sentry') && !rec.sites) { await whoAndSites(rec, conn, client); updateRec(rec); }
        items = rec.service === 'jira' ? await fetchJira(rec, conn, client)
          : rec.service === 'sentry' ? await fetchSentry(rec, conn, client)
            : rec.service === 'datadog' ? await fetchDatadog(rec, conn, client)
              : await fetchLinear(rec, conn, client);
      }
      const cache = loadCache();
      const prev = cache.byConn[rec.id] || {};
      const before = new Set((prev.items || []).map(i => i.key));
      cache.byConn[rec.id] = { items, warning, access, lastSync: new Date().toISOString() };
      saveCache(cache);
      setLive(rec.id, { busy: false, step: null, error: null });
      const fresh = items.filter(i => !before.has(i.key));
      // alerta novo vira notificação (na primeira sincronização só registra o que já existia)
      if (isAlert(rec.service) && prev.lastSync && fresh.length) {
        const area = getAreas().find(a => a.folder === rec.area);
        try { onAlerts({ service: SERVICES[rec.service].name, area: area ? area.name : null, items: fresh }); } catch { /* aviso é extra */ }
      }
      return fresh.length;
    } catch (e) {
      setLive(rec.id, { busy: false, step: null, error: friendly(e, SERVICES[rec.service].name) });
      throw e;
    } finally {
      if (client) await client.close().catch(() => {});
    }
  }

  function updateRec(rec) {
    const listNow = loadList();
    const i = listNow.findIndex(x => x.id === rec.id);
    if (i >= 0) { listNow[i] = rec; saveList(listNow); }
  }

  // only: 'alerts' sincroniza só os alertas de produção (rodam mais vezes que as issues)
  // ids: só essas conexões (o botão de atualizar de cada conta), em paralelo; pula a que já está sincronizando
  async function sync({ only = null, ids = null } = {}) {
    if (!getRoot()) return { added: 0 };
    if (ids) {
      const want = new Set(ids.map(String));
      const recs = loadList().filter(rec => want.has(rec.id) && !(live[rec.id] && live[rec.id].busy));
      const counts = await Promise.all(recs.map(rec => syncOne(rec).catch(() => 0)));
      onChanged && onChanged();
      return { added: counts.reduce((a, b) => a + b, 0) };
    }
    if (syncing) return syncing;
    syncing = (async () => {
      let added = 0;
      for (const rec of loadList()) {
        if (only === 'alerts' && !isAlert(rec.service)) continue;
        try { added += await syncOne(rec); } catch { /* o erro fica no cartão daquela conexão */ }
      }
      onChanged && onChanged();
      return { added };
    })().finally(() => { syncing = null; });
    return syncing;
  }

  // ---------- conectar, trocar área/site, desconectar ----------
  async function connect(service, area, opts = {}) {
    if (!SERVICES[service]) throw new Error(t('Serviço desconhecido'));
    if (!getRoot()) throw new Error(t('Escolha a pasta de notas primeiro'));
    const rec = { id: crypto.randomBytes(6).toString('hex'), service, area: area || null, label: '' };
    if (service === 'datadog') rec.region = al.DATADOG_SITES.some(x => x.id === opts.region) ? opts.region : 'datadoghq.com';
    const conn = connFor(rec);
    live[rec.id] = { busy: true, step: 'login' };
    // aparece na lista já durante o login, para o cartão mostrar "esperando o navegador"
    saveList([...loadList(), rec]);
    emit();
    try {
      if (service === 'github') {
        await conn.login(({ userCode, url }) => { copyText(userCode); setLive(rec.id, { busy: true, step: 'code', userCode, verifyUrl: url }); });
      } else {
        const client = await conn.login();
        try { await whoAndSites(rec, conn, client); } finally { await client.close().catch(() => {}); }
      }
      // cancelled (the card is gone) while the sign-in was finishing: drop what arrived
      if (!loadList().some(x => x.id === rec.id)) throw cancelledError();
      updateRec(rec);
      setLive(rec.id, { busy: false, step: null, error: null });
      const needsSite = (rec.service === 'jira' || rec.service === 'sentry') && !rec.site;
      if (!needsSite) { await syncOne(rec).catch(() => {}); onChanged && onChanged(); }
      return { ok: true, id: rec.id, needsSite, sites: rec.sites || [] };
    } catch (e) {
      // login não concluído: some da lista
      const cancelled = isCancelled(e) || !loadList().some(x => x.id === rec.id);
      saveList(loadList().filter(x => x.id !== rec.id));
      conn.forget();
      if (conns.get(rec.id) === conn) conns.delete(rec.id);
      delete live[rec.id];
      emit();
      if (cancelled) return { ok: false, cancelled: true };
      throw new Error(friendly(e, SERVICES[service].name));
    }
  }

  async function update(id, patch) {
    const rec = loadList().find(x => x.id === id);
    if (!rec) return status();
    if ('area' in patch) rec.area = patch.area || null;
    if ('site' in patch) rec.site = (rec.sites || []).find(s => s.id === patch.site) || null;
    if ('owners' in patch) rec.owners = Array.isArray(patch.owners) ? patch.owners : [];
    if ('filter' in patch) rec.filter = String(patch.filter || '').slice(0, 300);
    if ('write' in patch && rec.service === 'github') { if (patch.write) rec.write = true; else delete rec.write; }
    updateRec(rec);
    if ('site' in patch || 'owners' in patch || 'filter' in patch) { await syncOne(rec).catch(() => {}); onChanged && onChanged(); }
    emit();
    return status();
  }

  // also the Cancel button of a sign-in under way: it stops the sign-in and nothing of it is kept
  function disconnect(id) {
    const rec = loadList().find(x => x.id === id);
    if (rec) connFor(rec).forget();
    conns.delete(id);
    delete live[id];
    saveList(loadList().filter(x => x.id !== id));
    const cache = loadCache();
    delete cache.byConn[id];
    saveCache(cache);
    emit();
    onChanged && onChanged();
  }

  // nota "Onde parei" da issue, na pasta da área (Bolt/Issues/TSF-1234 ....md); abre a que já existe
  function note(id, key) {
    const root = getRoot();
    const rec = loadList().find(x => x.id === id);
    const cache = loadCache();
    const issue = ((cache.byConn[id] || {}).items || []).find(i => i.key === key);
    if (!root || !rec || !issue) throw new Error(t('Issue não encontrada'));
    const known = cache.notes[`${id}:${key}`];
    if (known && fs.existsSync(path.join(root, known))) return path.join(root, known);
    const dir = path.join(root, ...(rec.area ? [rec.area] : []), 'Issues');
    fs.mkdirSync(dir, { recursive: true });
    // já existe uma nota com a mesma chave (o cache foi apagado)? usa ela
    const existing = fs.readdirSync(dir).find(f => f.toLowerCase().startsWith(key.toLowerCase() + ' ') && f.endsWith('.md'));
    let file;
    if (existing) file = path.join(dir, existing);
    else {
      const n = core.issueNote(issue, SERVICES[rec.service].name);
      file = path.join(dir, n.fileName);
      fs.writeFileSync(file, n.content, 'utf8');
    }
    cache.notes[`${id}:${key}`] = path.relative(root, file).replace(/\\/g, '/');
    saveCache(cache);
    return file;
  }

  // ---------- quadro de projeto: issues dos repositórios ligados à área ----------
  // Usa a conta do GitHub da área ou, se ela não tiver, qualquer conta conectada. Guarda por 3 min.
  const boards = new Map();
  async function boardIssues(folder, repos, { force = false } = {}) {
    const list = [...new Set((repos || []).map(gh.normRepo).filter(Boolean))].slice(0, 10);
    if (!list.length) return { items: [], at: null, error: null };
    const key = boardKey(folder, list);
    const hit = boards.get(key);
    if (hit && !force && (hit.pending || Date.now() - hit.t < 3 * 60 * 1000)) return hit.pending || hit.value;
    const rec = boardRec(folder);
    if (!rec) return { items: [], at: null, error: null, needsGithub: true };
    const pending = (async () => {
      try {
        const r = gh.parseIssues(await connFor(rec).graphql(gh.BOARD_QUERY, gh.boardVars(list)), ['open', 'closed']);
        return { items: r.items, total: r.total, at: new Date().toISOString(), error: null, account: rec.label || null, write: !!rec.write };
      } catch (e) {
        return { items: hit ? hit.value.items : [], at: hit ? hit.value.at : null, error: friendly(e, 'GitHub'), account: rec.label || null, write: !!rec.write };
      }
    })();
    boards.set(key, { t: Date.now(), pending, value: hit ? hit.value : null });
    const value = await pending;
    boards.set(key, { t: value.error ? 0 : Date.now(), value });
    return value;
  }

  const boardKey = (folder, list) => `${folder}|${list.join(',').toLowerCase()}`;
  // a conta do GitHub do quadro: a da área ou, se ela não tiver, qualquer conta conectada
  function boardRec(folder) {
    const recs = loadList().filter(r => r.service === 'github' && connFor(r).hasTokens());
    return recs.find(r => r.area === folder) || recs[0] || null;
  }

  // Move uma issue do quadro no GitHub (fecha, reabre, põe ou tira a etiqueta de andamento). Só com
  // "Mover issues no quadro" ligado na conta. id = "dono/repo#número", como está no quadro.
  async function moveIssue(folder, repos, id, to) {
    if (!['todo', 'doing', 'done'].includes(to)) throw new Error('coluna?');
    const list = [...new Set((repos || []).map(gh.normRepo).filter(Boolean))].slice(0, 10);
    const rec = boardRec(folder);
    if (!rec) throw new Error(t('Conecte uma conta do GitHub para ver as issues.'));
    if (!rec.write) throw Object.assign(new Error(t('Para mover issues por aqui, ligue “Mover issues no quadro” na conta do GitHub (Issues e PRs).')), { readOnly: true });
    const key = boardKey(folder, list);
    const hit = boards.get(key);
    const items = (hit && hit.value && hit.value.items) || [];
    const at = items.findIndex(i => `${i.repo}#${i.key.slice(i.key.lastIndexOf('#') + 1)}` === id);
    if (at < 0) throw new Error(t('Essa issue não está mais no quadro. Sincronize e tente de novo.'));
    const item = items[at];
    const num = item.key.slice(item.key.lastIndexOf('#') + 1);
    const conn = connFor(rec);
    const base = `/repos/${item.repo}/issues/${num}`;
    const call = async (method, p, body, okStatus = []) => {
      const r = await conn.rest(p, { method, body });
      if (r.status >= 200 && r.status < 300) return r.json;
      if (okStatus.includes(r.status)) return null;
      if (r.status === 401) throw new Error(t('O acesso ao GitHub foi revogado ou expirou. Conecte de novo.'));
      if (r.status === 403 || r.status === 404) throw new Error(t('O GitHub não deixou mudar {key}: a sua conta precisa poder escrever no repositório {repo}.', { key: item.key, repo: item.repo }));
      throw new Error((r.json && r.json.message) || t('O GitHub respondeu {status}', { status: r.status }));
    };
    let label = null;
    for (const o of gh.issueMoves(item, to)) {
      if (o.op === 'close') await call('PATCH', base, { state: 'closed', state_reason: 'completed' });
      else if (o.op === 'reopen') await call('PATCH', base, { state: 'open' });
      else if (o.op === 'unlabel') await call('DELETE', `${base}/labels/${encodeURIComponent(o.name)}`, null, [404]);
      else if (o.op === 'label') {
        const names = ((await call('GET', `/repos/${item.repo}/labels?per_page=100`)) || []).map(l => l && l.name);
        label = gh.doingLabelOf(names);
        if (!label) {
          label = gh.DOING_LABEL_NEW;
          await call('POST', `/repos/${item.repo}/labels`, { name: label, color: 'fbca04', description: 'Someone is working on it' }, [422]);
        }
        await call('POST', `${base}/labels`, { labels: [label] });
      }
    }
    // a busca do GitHub demora uns segundos para ver a mudança: o quadro guarda a issue já movida
    const moved = gh.movedIssue(item, to, label);
    items[at] = moved;
    boards.set(key, { t: Date.now(), value: { ...hit.value, items } });
    return { item: moved, stuck: to === 'todo' && moved.stage === 'doing' };
  }

  return { status, list, sync, connect, update, disconnect, note, boardIssues, moveIssue, services: Object.fromEntries(Object.entries(SERVICES).map(([k, v]) => [k, v.name])) };
}
