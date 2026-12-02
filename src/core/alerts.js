'use strict';
// Lógica pura dos alertas de produção (Datadog e Sentry): lê as respostas dos servidores MCP
// e monta a lista que aparece na tela Hoje. Sem rede e sem Electron, para dar para testar sozinho.
// Alert statuses stay in Portuguese as data; the screen translates them with t().
const { t, N_ } = require('./i18n/index.js');

const parse = text => { try { return JSON.parse(text); } catch { return null; } };

// ---------- Datadog ----------
// Regiões do Datadog: o login e o servidor MCP mudam com o site da conta
const DATADOG_SITES = [
  { id: 'datadoghq.com', name: 'US1 (app.datadoghq.com)' },
  { id: 'us3.datadoghq.com', name: 'US3' },
  { id: 'us5.datadoghq.com', name: 'US5' },
  { id: 'datadoghq.eu', name: 'EU' },
  { id: 'ap1.datadoghq.com', name: 'AP1' },
  { id: 'ap2.datadoghq.com', name: 'AP2' },
];
const datadogApp = site => (site === 'datadoghq.com' || site === 'datadoghq.eu' ? `https://app.${site}` : `https://${site}`);
const datadogMcp = site => `https://mcp.${site}/api/unstable/mcp-server/mcp`;

const MUTED_FOREVER = 9e18;
function parseDatadogMonitors(text, site, nowSec = Date.now() / 1000) {
  const obj = parse(text);
  const list = Array.isArray(obj) ? obj : (obj && (obj.monitors || obj.data)) || [];
  return list
    .filter(m => m && m.id != null)
    .filter(m => !(m.muted_until_ts && (m.muted_until_ts >= MUTED_FOREVER || m.muted_until_ts > nowSec)))
    .filter(m => /alert|warn/i.test(String(m.status || '')))
    .map(m => {
      const warn = /warn/i.test(m.status);
      return {
        key: `monitor-${m.id}`,
        title: m.name || t('Monitor {id}', { id: m.id }),
        url: `${datadogApp(site)}/monitors/${m.id}`,
        kind: 'monitor',
        level: warn ? 'warn' : 'alert',
        status: warn ? N_('aviso') : N_('em alerta'),
        detail: m.priority ? `P${m.priority}` : '',
        when: null,
        count: 0,
        stage: 'doing',
        due: null,
      };
    });
}

// incidentes vêm numa tabela (TSV) dentro de <TSV_DATA>
function parseTsv(text) {
  const m = /<TSV_DATA>([\s\S]*?)<\/TSV_DATA>/.exec(String(text || ''));
  const body = (m ? m[1] : String(text || '')).split(/\r?\n/).filter(l => l.trim());
  if (body.length < 2) return [];
  const head = body[0].split('\t').map(h => h.trim().toLowerCase());
  return body.slice(1).map(line => {
    const cells = line.split('\t');
    const row = {};
    head.forEach((h, i) => { row[h] = (cells[i] || '').trim(); });
    return row;
  });
}
function parseDatadogIncidents(text, site) {
  return parseTsv(text).map(r => {
    const id = r.public_id || r['public id'] || r.id || '';
    const sev = r.severity || '';
    return {
      key: `incident-${id}`,
      title: r.title || r.name || t('Incidente {id}', { id }),
      url: id ? `${datadogApp(site)}/incidents/${id}` : datadogApp(site),
      kind: 'incident',
      level: 'alert',
      status: `${N_('incidente')}${sev && !/unknown/i.test(sev) ? ` ${sev}` : ''}`,
      detail: r.state || '',
      when: r.created || r.created_at || r.declared || null,
      count: 0,
      stage: 'doing',
      due: null,
    };
  }).filter(i => i.key !== 'incident-');
}

// ---------- Sentry ----------
const structuredOf = (res, key) => {
  if (res && res.structured && typeof res.structured === 'object') return res.structured;
  const obj = parse(res && res.text);
  return obj && typeof obj === 'object' ? obj : {};
};

// organizações: [{ id (slug), name, regionUrl }]
function parseSentryOrgs(res) {
  const obj = structuredOf(res);
  const list = Array.isArray(obj) ? obj : obj.organizations || obj.items || [];
  return (Array.isArray(list) ? list : []).filter(o => o && o.slug).map(o => ({ id: o.slug, name: o.name || o.slug, regionUrl: o.regionUrl || null, url: o.url || o.webUrl || null }));
}

function parseSentryIssues(res, why) {
  const obj = structuredOf(res);
  const list = Array.isArray(obj.issues) ? obj.issues : [];
  return list.filter(i => i && i.shortId).map(i => ({
    key: i.shortId,
    title: i.title || i.culprit || i.shortId,
    url: i.url || '',
    kind: 'issue',
    level: 'error',
    status: why === 'mine' ? N_('atribuído a você') : N_('novo hoje'),
    mine: why === 'mine',
    detail: i.projectSlug || '',
    when: i.lastSeen || i.firstSeen || null,
    count: i.occurrences || 0,
    users: i.usersImpacted || 0,
    stage: 'doing',
    due: null,
  }));
}

// junta as listas sem repetir; os seus primeiro
function mergeAlerts(...lists) {
  const seen = new Map();
  for (const l of lists) for (const it of l) if (!seen.has(it.key)) seen.set(it.key, it);
  return [...seen.values()];
}

// ordem na tela: incidente, alerta, erro atribuído a você, erro novo, aviso
function alertRank(a) {
  if (a.kind === 'incident') return 0;
  if (a.level === 'alert') return 1;
  if (a.mine) return 2;
  if (a.level === 'error') return 3;
  return 4;
}
const sortAlerts = items => items.slice().sort((a, b) => alertRank(a) - alertRank(b) || String(b.when || '').localeCompare(String(a.when || '')));

module.exports = { DATADOG_SITES, datadogApp, datadogMcp, parseDatadogMonitors, parseDatadogIncidents, parseTsv, parseSentryOrgs, parseSentryIssues, mergeAlerts, sortAlerts };
