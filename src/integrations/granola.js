// Integração com o Granola pelo servidor MCP oficial (https://mcp.granola.ai/mcp).
// Login por OAuth no navegador (o Morrow nunca vê a senha). As credenciais ficam
// criptografadas pelo Windows (safeStorage) na pasta do app. Empacotado por build.mjs em dist/granola.js.
import fs from 'node:fs';
import path from 'node:path';
import core from '../core/granola.js';
import { createMcpConnection, secretStore, friendly, cancelledError } from './mcp-connection.js';
import { t } from '../core/i18n/index.js';

// MORROW_GRANOLA_MCP só é usado nos testes locais (servidor falso)
const SERVER = new URL(process.env.MORROW_GRANOLA_MCP || 'https://mcp.granola.ai/mcp');
// folder names are data paths inside the notes folder: they stay the same in every language
const INBOX = 'Reuniões a classificar';
const NO_AREAS = 'Reuniões';
const DAY = 24 * 3600 * 1000;

export function createGranola({ userData, getRoot, getAreas, safeStorage, openExternal, onStatus, version = '0', testAuth = null }) {
  const conn = createMcpConnection({ service: 'Granola', servers: [SERVER.toString()], store: secretStore(path.join(userData, 'granola-auth.bin'), safeStorage), openExternal, version, testAuth });
  let status = { connected: conn.hasTokens(), busy: false, email: conn.auth.email || null, plan: conn.auth.plan || null, lastSync: null, lastNew: 0, error: null };
  let syncing = null;

  const emit = patch => { status = { ...status, ...patch }; onStatus({ ...status, ...vaultInfo() }); };

  // ---------- estado por pasta de notas (.morrow/granola.json) ----------
  const stateFile = () => path.join(getRoot(), '.morrow', 'granola.json');
  function loadState() {
    try { return { imported: {}, domains: {}, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) }; } catch { return { imported: {}, domains: {}, lastSync: null }; }
  }
  function saveState(st) {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(st, null, 2));
  }
  function vaultInfo() {
    if (!getRoot()) return {};
    const st = loadState();
    let inbox = 0;
    try { inbox = fs.readdirSync(path.join(getRoot(), INBOX)).filter(f => f.endsWith('.md')).length; } catch { /* sem pasta */ }
    return { imported: Object.keys(st.imported).length, inbox, lastSync: st.lastSync || status.lastSync };
  }

  const call = (client, name, args) => conn.call(client, name, args);
  const authorizedClient = () => conn.client();

  async function refreshAccount(client) {
    try {
      const tools = (await client.listTools()).tools.map(x => x.name);
      if (!tools.includes('get_account_info')) return;
      const info = JSON.parse(await call(client, 'get_account_info', {}));
      conn.auth.email = info.email || null;
      conn.auth.plan = info.mcp_plan || null;
      conn.save();
    } catch { /* informativo */ }
  }

  let loginRun = 0; // a cancel moves it on, so a sign-in that finishes later is dropped
  async function connect() {
    if (status.busy) return status;
    const run = ++loginRun;
    emit({ busy: true, error: null, step: 'login' });
    try {
      const client = await conn.login();
      if (run === loginRun) await refreshAccount(client);
      await client.close().catch(() => {});
      if (run !== loginRun) {
        // cancelled just as the sign-in finished: forget it, unless a new sign-in has started since
        if (status.step !== 'login') conn.forget();
        throw cancelledError();
      }
      emit({ connected: true, busy: false, step: null, email: conn.auth.email, plan: conn.auth.plan });
      sync({ reason: 'primeira' }).catch(() => {});
    } catch (e) {
      if (run !== loginRun) throw e.cancelled ? e : cancelledError();
      emit({ busy: false, step: null, error: friendly(e, 'Granola') });
      throw e;
    }
    return status;
  }

  // Cancel button while the browser sign-in is open
  function cancel() {
    if (status.step !== 'login') return status;
    loginRun++;
    conn.cancel();
    emit({ busy: false, step: null, error: null });
    return status;
  }

  function disconnect() {
    conn.forget();
    emit({ connected: false, email: null, plan: null, error: null });
  }

  // ---------- sincronização ----------
  async function listIds(client, fromDate) {
    const tools = (await client.listTools()).tools.map(x => x.name);
    if (!tools.includes('search_meetings') || !tools.includes('get_meetings')) {
      throw new Error(t('O Granola mudou a forma de listar reuniões. Atualize o Morrow para a versão mais nova.'));
    }
    const ids = [];
    let cursor;
    for (let page = 0; page < 15; page++) {
      const args = { from_date: fromDate, limit: 50, max_participants: 0 };
      if (cursor) args.cursor = cursor;
      const r = core.parseMeetings(await call(client, 'search_meetings', args));
      for (const m of r.meetings) if (m.id) ids.push({ id: m.id, updatedAt: m.updatedAt });
      if (!r.cursor) break;
      cursor = r.cursor;
    }
    return ids;
  }

  async function details(client, ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 4) {
      let batch = ids.slice(i, i + 4);
      for (let tries = 0; batch.length && tries < 4; tries++) {
        const r = core.parseMeetings(await call(client, 'get_meetings', { meeting_ids: batch, attachments: 'none' }));
        out.push(...r.meetings);
        const got = new Set(r.meetings.map(m => m.id));
        batch = batch.filter(id => !got.has(id));
      }
    }
    return out;
  }

  function uniquePath(dir, file) {
    let p = path.join(dir, file);
    const ext = path.extname(file), base = file.slice(0, -ext.length);
    for (let i = 2; fs.existsSync(p); i++) p = path.join(dir, `${base} ${i}${ext}`);
    return p;
  }

  async function doSync() {
    const root = getRoot();
    if (!root) return { added: 0 };
    emit({ busy: true, error: null, step: 'sync' });
    const st = loadState();
    const client = await authorizedClient();
    try {
      if (!conn.auth.email) await refreshAccount(client);
      // primeira vez: tudo que o plano permite (30 dias no gratuito); depois, só o recente
      const since = st.lastSync ? new Date(new Date(st.lastSync).getTime() - 3 * DAY) : new Date(Date.now() - 31 * DAY);
      const fromDate = since.toISOString().slice(0, 10);
      const listed = await listIds(client, fromDate);
      const fresh = listed.filter(m => !st.imported[m.id]).map(m => m.id);
      const meetings = fresh.length ? await details(client, fresh) : [];
      const areas = getAreas();
      let added = 0, toInbox = 0;
      for (const m of meetings) {
        if (!m.id || !m.summary) continue; // reunião ainda sem resumo: tenta na próxima vez
        const note = core.meetingToNote(m, conn.auth.email);
        const route = areas.length ? core.routeMeeting(m, areas, st.domains, conn.auth.email) : { area: null };
        const dir = route.area ? path.join(root, route.area, 'Reuniões') : path.join(root, areas.length ? INBOX : NO_AREAS);
        fs.mkdirSync(dir, { recursive: true });
        const file = uniquePath(dir, note.fileName);
        fs.writeFileSync(file, note.content, 'utf8');
        st.imported[m.id] = { file: path.relative(root, file).replace(/\\/g, '/'), at: new Date().toISOString() };
        added++;
        if (!route.area && areas.length) toInbox++;
      }
      st.lastSync = new Date().toISOString();
      saveState(st);
      emit({ busy: false, step: null, lastSync: st.lastSync, lastNew: added, lastInbox: toInbox });
      return { added, toInbox };
    } finally {
      await client.close().catch(() => {});
    }
  }

  async function sync() {
    if (!conn.hasTokens() || !getRoot()) return { added: 0 };
    if (syncing) return syncing;
    syncing = doSync()
      .catch(e => { emit({ busy: false, step: null, error: friendly(e, 'Granola'), connected: !e.needsLogin && conn.hasTokens() }); throw e; })
      .finally(() => { syncing = null; });
    return syncing;
  }

  // Aprendizado: ao mover uma reunião importada para a pasta de um cliente, guarda os domínios dela
  // e leva junto as outras reuniões "a classificar" do mesmo domínio.
  function learnFromMove(dest) {
    try {
      const root = getRoot();
      if (!root || !dest.toLowerCase().endsWith('.md') || !fs.existsSync(dest)) return [];
      const fm = core.readFrontmatter(fs.readFileSync(dest, 'utf8'));
      if (!fm.granola) return [];
      const top = path.relative(root, dest).split(/[\\/]/)[0];
      const area = getAreas().find(a => a.folder.toLowerCase() === top.toLowerCase());
      const st = loadState();
      st.imported[fm.granola] = { ...(st.imported[fm.granola] || {}), file: path.relative(root, dest).replace(/\\/g, '/') };
      const domains = (fm.dominios || '').split(',').map(d => d.trim()).filter(Boolean);
      const moved = [];
      if (area && domains.length) {
        for (const d of domains) st.domains[d] = area.folder;
        const inbox = path.join(root, INBOX);
        let files = [];
        try { files = fs.readdirSync(inbox).filter(f => f.endsWith('.md')); } catch { /* sem pasta */ }
        for (const f of files) {
          const p = path.join(inbox, f);
          const other = core.readFrontmatter(fs.readFileSync(p, 'utf8'));
          const ods = (other.dominios || '').split(',').map(d => d.trim()).filter(Boolean);
          if (!ods.some(d => st.domains[d] === area.folder)) continue;
          const dir = path.join(root, area.folder, 'Reuniões');
          fs.mkdirSync(dir, { recursive: true });
          const target = uniquePath(dir, f);
          fs.renameSync(p, target);
          if (other.granola) st.imported[other.granola] = { ...(st.imported[other.granola] || {}), file: path.relative(root, target).replace(/\\/g, '/') };
          moved.push(target);
        }
      }
      saveState(st);
      // a pasta "a classificar" some quando fica vazia
      try { const inbox = path.join(root, INBOX); if (!fs.readdirSync(inbox).length) fs.rmdirSync(inbox); } catch { /* não existe ou tem arquivos */ }
      if (area && domains.length) emit({});
      return moved.length ? { area: area.name, domains, moved: moved.length } : (area && domains.length ? { area: area.name, domains, moved: 0 } : []);
    } catch (e) { console.error('granola learn', e); return []; }
  }

  return {
    status: () => ({ ...status, ...vaultInfo() }),
    connect,
    cancel,
    disconnect,
    sync,
    learnFromMove,
    inboxName: INBOX,
  };
}
