'use strict';
// Integrations in the main process: creates Granola, issues/PRs/alerts and the ChatGPT Assistant
// (code in src/integrations, bundled to dist/integrations.js), keeps them in sync and answers the window.
const { app, ipcMain, shell, Notification, clipboard, safeStorage, powerMonitor } = require('electron');
const path = require('path');
const { ctx, send, ROOT, ICON, SMOKE, liveNotes } = require('./context');
const { t, tv } = require('../core/i18n');
const { createGranola, createIssues, createAI, createClaudeSessions } = require(path.join(ROOT, 'dist', 'integrations.js'));
const { saveConfigNow } = require('./config');

function setupIntegrations() {
  const userData = app.getPath('userData');
  ctx.granola = createGranola({
    userData,
    getRoot: () => ctx.root,
    getAreas: () => ctx.areas,
    safeStorage,
    openExternal: url => shell.openExternal(url),
    onStatus: s => send('granola:status', s),
    version: app.getVersion(),
    // só em teste local, contra o servidor falso
    testAuth: !app.isPackaged && process.env.MORROW_GRANOLA_MCP ? { tokens: { access_token: 'teste', token_type: 'Bearer' }, email: 'lucas@gmail.com', plan: 'free' } : null,
  });
  ctx.issues = createIssues({
    userData,
    getRoot: () => ctx.root,
    getAreas: () => ctx.areas,
    safeStorage,
    openExternal: url => (SMOKE ? null : shell.openExternal(url)),
    copyText: text => clipboard.writeText(String(text)),
    onStatus: s => send('issues:status', s),
    onChanged: () => send('issues:changed'),
    onAlerts: notifyAlerts,
    version: app.getVersion(),
  });
  ctx.ai = createAI({
    userData,
    safeStorage,
    // teste local: o "navegador" só segue o redirecionamento do servidor falso
    openExternal: url => (!app.isPackaged && process.env.MORROW_OPENAI_AUTH ? fetch(url).catch(() => {}) : shell.openExternal(url)),
    onStatus: s => send('ai:status', s),
    version: app.getVersion(),
  });
  // Claude Code and Codex sessions on this computer: each off until the person turns it on
  // (config.claudeSessions, config.codexSessions)
  ctx.claudeSessions = createClaudeSessions({
    getRoot: () => ctx.root,
    getAreas: () => ctx.areas,
    isEnabled: agent => (agent === 'codex' ? !!ctx.config.codexSessions : !!ctx.config.claudeSessions),
    // local tests: a fake ~/.claude/projects and ~/.codex
    ...(!app.isPackaged && process.env.MORROW_CLAUDE_PROJECTS ? { projectsDir: process.env.MORROW_CLAUDE_PROJECTS } : {}),
    ...(!app.isPackaged && process.env.MORROW_CODEX_HOME ? { codexHome: process.env.MORROW_CODEX_HOME } : {}),
    onChanged: s => send('csessions:changed', s),
  });
  ctx.claudeSessions.start();
  // issues every 20 min, production alerts every 5 min, meetings every 20 min; again after the PC wakes up
  setInterval(() => syncIssues(true), 20 * 60 * 1000);
  setInterval(syncAlerts, 5 * 60 * 1000);
  setInterval(syncGranola, 20 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(() => syncIssues(true), 20000));
  powerMonitor.on('resume', () => setTimeout(syncGranola, 15000));
}

// ---------- Granola (reuniões viram notas na área do cliente) ----------
function syncGranola() {
  if (!ctx.granola || SMOKE) return;
  ctx.granola.sync()
    .then(r => { if (r && r.added) send('granola:imported', r); })
    .catch(() => { /* o estado com o erro já foi enviado para a janela */ });
}
ipcMain.handle('granola:status', () => (ctx.granola ? ctx.granola.status() : { connected: false }));
ipcMain.handle('granola:connect', async () => {
  try { await ctx.granola.connect(); return { ok: true }; } catch (e) { return { ok: false, cancelled: !!e.cancelled, error: String(e.message || e) }; }
});
ipcMain.handle('granola:cancel', () => ctx.granola.cancel());
ipcMain.handle('granola:sync', async () => {
  try { const r = await ctx.granola.sync(); return { ok: true, ...r }; } catch (e) { return { ok: false, error: String(e.message || e) }; }
});
ipcMain.handle('granola:disconnect', () => { ctx.granola.disconnect(); return true; });

// ---------- Jira, Linear, GitHub, Sentry, Datadog (por área) ----------
let issuesLast = 0;
const resetIssuesTimer = () => { issuesLast = 0; };
function syncIssues(force = true) {
  if (!ctx.issues || SMOKE || !ctx.root) return;
  if (!force && Date.now() - issuesLast < 10 * 60 * 1000) return;
  issuesLast = Date.now();
  ctx.issues.sync().catch(() => {});
}
// the window came back to the front: a PR reviewed meanwhile shows up without waiting for the 20 min
function syncIssuesIfStale() {
  if (issuesLast && Date.now() - issuesLast < 3 * 60 * 1000) return;
  syncIssues(true);
}
function syncAlerts() {
  if (!ctx.issues || SMOKE || !ctx.root) return;
  ctx.issues.sync({ only: 'alerts' }).catch(() => {});
}
// alerta de produção novo: notificação do Windows (clicar abre o alerta no Sentry/Datadog)
function notifyAlerts({ service, area, items }) {
  if (!Notification.isSupported() || !items.length) return;
  if (SMOKE) { console.log('[alerta]', service, area, items.map(i => i.title).join(' | ')); return; }
  const first = items[0];
  const n = new Notification({
    title: `${area ? area + ' · ' : ''}${service}: ${items.length === 1 ? tv(first.status) : t('{n} alertas novos', { n: items.length })}`,
    body: items.slice(0, 3).map(i => i.title).join('\n'),
    icon: ICON,
  });
  liveNotes.add(n);
  n.on('click', () => { if (first.url) shell.openExternal(first.url); liveNotes.delete(n); });
  n.on('close', () => liveNotes.delete(n));
  n.show();
}
ipcMain.handle('issues:status', () => (ctx.issues ? ctx.issues.status() : { connections: [] }));
ipcMain.handle('issues:list', () => (ctx.issues && ctx.root ? ctx.issues.list() : []));
ipcMain.handle('issues:connect', async (e, service, area, opts) => {
  try { return await ctx.issues.connect(service, area, opts || {}); } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
// opts.ids: only those connections (the refresh button of one account); without it, all of them
ipcMain.handle('issues:sync', async (e, opts) => {
  try {
    const ids = opts && Array.isArray(opts.ids) ? opts.ids.map(String) : null;
    if (!ids) issuesLast = Date.now();
    const r = await ctx.issues.sync(ids ? { ids } : {});
    return { ok: true, ...r };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('issues:update', (e, id, patch) => ctx.issues.update(id, patch || {}));
ipcMain.handle('issues:disconnect', (e, id) => { ctx.issues.disconnect(id); return true; });
ipcMain.handle('issues:note', (e, id, key) => ctx.issues.note(id, key));

// ---------- IA opcional com o plano do ChatGPT ("Continuar com o ChatGPT") ----------
const aiErr = err => ({ ok: false, error: String(err.message || err), code: err.code || null, limit: !!err.limit, morrowLimit: err.morrowLimit || null, partial: err.partial || '' });
ipcMain.handle('ai:status', () => (ctx.ai ? ctx.ai.status() : { connected: false }));
ipcMain.handle('ai:connect', async () => { try { return { ok: true, ...(await ctx.ai.connect()) }; } catch (err) { return { ...aiErr(err), cancelled: !!err.cancelled }; } });
ipcMain.handle('ai:cancel', () => ctx.ai.cancelLogin());
ipcMain.handle('ai:disconnect', async () => { try { return { ok: true, ...(await ctx.ai.disconnect()) }; } catch (err) { return aiErr(err); } });
ipcMain.handle('ai:models', async () => { try { return { ok: true, models: await ctx.ai.models() }; } catch (err) { return aiErr(err); } });
ipcMain.handle('ai:setModel', (e, slug) => ctx.ai.setModel(slug));
ipcMain.handle('ai:welcomed', () => ctx.ai.setWelcomed());
ipcMain.handle('ai:setLimits', (e, limits) => ctx.ai.setLimits(limits || {}));
ipcMain.handle('ai:refreshPlan', async (e, force) => { try { await ctx.ai.refreshPlan({ force: !!force }); } catch { /* informativo */ } return ctx.ai.status(); });
ipcMain.handle('ai:usage', () => shell.openExternal(ctx.ai.usageUrl));
// a resposta chega aos pedaços em 'ai:delta' { id, text }
ipcMain.handle('ai:ask', async (e, id, req) => {
  try {
    const text = await ctx.ai.ask({
      instructions: String(req.instructions || ''),
      input: String(req.input || '').slice(0, 120000),
      onDelta: d => { if (!e.sender.isDestroyed()) e.sender.send('ai:delta', { id, text: d }); },
    });
    return { ok: true, text };
  } catch (err) { return aiErr(err); }
});

// ---------- Claude Code and Codex sessions (read-only, per area) ----------
const csErr = err => ({ ok: false, error: String(err.message || err) });
ipcMain.handle('csessions:status', () => (ctx.claudeSessions ? ctx.claudeSessions.status() : { enabled: false, sessions: [] }));
ipcMain.handle('csessions:enable', async (e, on, agent) => {
  const a = agent === 'codex' ? 'codex' : 'claude';
  ctx.config[a === 'codex' ? 'codexSessions' : 'claudeSessions'] = !!on;
  saveConfigNow();
  try {
    const st = await ctx.claudeSessions.setEnabled(!!on, a);
    send('csessions:changed', st); // every view (badge, Today) follows, whoever asked
    return { ok: true, ...st };
  } catch (err) { return csErr(err); }
});
ipcMain.handle('csessions:assign', async (e, folder, area) => {
  try { return { ok: true, ...(await ctx.claudeSessions.assign(String(folder || ''), area ? String(area) : null)) }; } catch (err) { return csErr(err); }
});
ipcMain.handle('csessions:assignSession', async (e, id, area) => {
  try { return { ok: true, ...(await ctx.claudeSessions.assignSession(String(id || ''), area ? String(area) : null)) }; } catch (err) { return csErr(err); }
});
ipcMain.handle('csessions:note', async (e, id, on) => {
  try { return { ok: true, ...(await ctx.claudeSessions.setNote(String(id || ''), !!on)) }; } catch (err) { return csErr(err); }
});
// the notes folder or its areas changed: read again with the new mapping
function refreshClaudeSessions() { if (ctx.claudeSessions) ctx.claudeSessions.refresh(); }

module.exports = { refreshClaudeSessions, setupIntegrations, syncGranola, syncIssues, syncIssuesIfStale, resetIssuesTimer };
