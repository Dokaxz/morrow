// Integração com o Granola pelo servidor MCP oficial (https://mcp.granola.ai/mcp).
// Login por OAuth no navegador (o Morrow nunca vê a senha). As credenciais ficam
// criptografadas pelo Windows (safeStorage) na pasta do app. Empacotado por build.mjs em dist/granola.js.
import crypto from 'node:crypto';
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
const hash = text => crypto.createHash('sha1').update(String(text)).digest('hex');
const foldersKey = list => (list || []).map(f => String(f)).sort().join('|');
const samePath = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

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
    return { imported: Object.keys(st.imported).length, inbox, lastSync: st.lastSync || status.lastSync, noTranscripts: !!st.transcriptsLocked };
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
      for (const m of r.meetings) if (m.id) ids.push({ id: m.id, updatedAt: m.updatedAt, folders: foldersKey(m.folders) });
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

  // ---------- transcript ----------
  // Only paid Granola plans give the transcript to apps. On the free plan the server says so: Morrow
  // then writes the note without it and asks again at most once a day, so it starts coming on its
  // own when the plan changes.
  const PAID_ONLY = /only available to paid|paid granola (tier|plan)|upgrade your granola plan/i;
  const transcriptsLocked = st => !!st.transcriptsLocked && Date.now() - new Date(st.transcriptsLocked).getTime() < DAY;

  // the whole transcript, page by page; { text } or { status } ('paid_only', 'transcript_pending', 'no_transcript'…)
  async function transcriptOf(client, id) {
    let text = '', offset = 0;
    for (let page = 0; page < 30; page++) {
      const args = { meeting_id: id, include_timestamps: true, max_chars: 40000 };
      if (offset) args.offset = offset;
      let r;
      try { r = core.parseTranscript(await call(client, 'get_meeting_transcript', args)); } catch (e) {
        if (PAID_ONLY.test(e.message)) return { status: 'paid_only' };
        if (e.needsLogin) throw e;
        return { status: 'error' };
      }
      if (r.unavailable && !text) return { status: r.unavailable };
      text += (text && r.text ? '\n' : '') + r.text;
      if (!r.nextOffset || r.nextOffset <= offset) break;
      offset = r.nextOffset;
    }
    return text.trim() ? { text: text.trim() } : { status: 'no_transcript' };
  }

  // transcripts for the meetings about to be written; updates the state's lock
  async function transcriptsFor(client, st, meetings) {
    const out = new Map();
    if (!meetings.length || transcriptsLocked(st)) return out;
    const tools = (await client.listTools()).tools.map(x => x.name);
    if (!tools.includes('get_meeting_transcript')) return out;
    for (const m of meetings) {
      const r = await transcriptOf(client, m.id);
      if (r.status === 'paid_only') { st.transcriptsLocked = new Date().toISOString(); break; }
      delete st.transcriptsLocked;
      out.set(m.id, r);
    }
    return out;
  }
  // 'yes' it is in the note; 'none' Granola has none (stop asking); missing: ask again next time
  const transcriptFlag = r => (r && r.text ? 'yes' : r && /no_transcript|transcript_deleted/.test(r.status || '') ? 'none' : undefined);

  function uniquePath(dir, file) {
    let p = path.join(dir, file);
    const ext = path.extname(file), base = file.slice(0, -ext.length);
    for (let i = 2; fs.existsSync(p); i++) p = path.join(dir, `${base} ${i}${ext}`);
    return p;
  }

  // ---------- a meeting that changed in Granola after it came in ----------
  // A meeting can come in before it is final: a sync that runs during the meeting used to bring
  // "New note" with no summary, and the title, summary and folder you set afterwards never came.
  // Now an imported meeting is read again when it changes in Granola (updated_at or its folders):
  //   - the note is rewritten only if you haven't touched it (same text Morrow wrote);
  //   - if it is still in "Reuniões a classificar" and now has an area, it moves there (edited or not);
  //   - if you deleted or moved it elsewhere, Morrow leaves it alone (beyond rewriting it in place).
  const readText = file => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
  const inInbox = relFile => { const top = String(relFile || '').split('/')[0]; return top === INBOX || top === NO_AREAS; };
  // what Morrow wrote and nobody changed since; notes from before 0.25 have no hash: then only the
  // stuck "No summary yet" ones count as untouched
  const untouched = (rec, text) => text != null && (rec.hash ? hash(text) === rec.hash : core.isPendingNote(text));

  function needsRefresh(root, rec, listedMeeting, wantTranscript = false) {
    const file = rec.file && path.join(root, rec.file);
    const text = file ? readText(file) : null;
    if (text == null) return false; // apagada pela pessoa: não volta
    const changed = !!listedMeeting.updatedAt && rec.updatedAt !== listedMeeting.updatedAt;
    const folderMoved = !!listedMeeting.folders && listedMeeting.folders !== (rec.folders || '');
    if (!rec.hash && core.isPendingNote(text)) return true;
    // still no transcript in a note nobody touched: try to fill it in (when the plan allows)
    const missing = wantTranscript && !rec.transcript && untouched(rec, text);
    if (inInbox(rec.file)) return changed || folderMoved || missing;
    return (changed || missing) && untouched(rec, text);
  }

  function refresh(root, rec, m, note, route) {
    const oldPath = path.join(root, rec.file);
    const text = readText(oldPath);
    rec.updatedAt = m.updatedAt || rec.updatedAt || null;
    rec.folders = foldersKey(m.folders);
    if (text == null) return false;
    const mine = untouched(rec, text);
    const dir = inInbox(rec.file) && route.area ? path.join(root, route.area, 'Reuniões') : path.dirname(oldPath);
    const moving = !samePath(dir, path.dirname(oldPath));
    if (!mine && !moving) return false;
    fs.mkdirSync(dir, { recursive: true });
    let target;
    if (mine) {
      const wanted = path.join(dir, note.fileName);
      target = samePath(wanted, oldPath) ? oldPath : uniquePath(dir, note.fileName);
      if (text !== note.content || target !== oldPath) fs.writeFileSync(target, note.content, 'utf8');
      if (!samePath(target, oldPath)) fs.unlinkSync(oldPath);
      rec.hash = hash(note.content);
    } else {
      target = uniquePath(dir, path.basename(oldPath));
      fs.renameSync(oldPath, target);
    }
    const changed = !samePath(target, oldPath) || (mine && text !== note.content);
    rec.file = path.relative(root, target).replace(/\\/g, '/');
    return changed;
  }

  // a pasta "a classificar" some quando fica vazia
  function dropEmptyInbox(root) {
    try { const inbox = path.join(root, INBOX); if (!fs.readdirSync(inbox).length) fs.rmdirSync(inbox); } catch { /* não existe ou tem arquivos */ }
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
      const again = listed.filter(m => st.imported[m.id] && needsRefresh(root, st.imported[m.id], m, !transcriptsLocked(st))).map(m => m.id);
      const meetings = fresh.length || again.length ? await details(client, [...fresh, ...again]) : [];
      const transcripts = await transcriptsFor(client, st, meetings.filter(m => m.id && m.summary));
      const areas = getAreas();
      const rel = file => path.relative(root, file).replace(/\\/g, '/');
      let added = 0, toInbox = 0, updated = 0;
      for (const m of meetings) {
        if (!m.id || !m.summary) continue; // reunião ainda sem resumo (ou ainda gravando): tenta na próxima vez
        const said = transcripts.get(m.id);
        const note = core.meetingToNote(m, conn.auth.email, said && said.text);
        const route = areas.length ? core.routeMeeting(m, areas, st.domains, conn.auth.email) : { area: null };
        const rec = st.imported[m.id];
        if (rec) {
          const before = rec.hash;
          if (refresh(root, rec, m, note, route)) updated++;
          // the transcript counts as in only if the note was rewritten with it
          if (rec.hash !== before || !said || !said.text) { const flag = transcriptFlag(said); if (flag) rec.transcript = flag; }
          continue;
        }
        const dir = route.area ? path.join(root, route.area, 'Reuniões') : path.join(root, areas.length ? INBOX : NO_AREAS);
        fs.mkdirSync(dir, { recursive: true });
        const file = uniquePath(dir, note.fileName);
        fs.writeFileSync(file, note.content, 'utf8');
        st.imported[m.id] = { file: rel(file), at: new Date().toISOString(), updatedAt: m.updatedAt || null, folders: foldersKey(m.folders), hash: hash(note.content) };
        const flag = transcriptFlag(said);
        if (flag) st.imported[m.id].transcript = flag;
        added++;
        if (!route.area && areas.length) toInbox++;
      }
      dropEmptyInbox(root);
      st.lastSync = new Date().toISOString();
      saveState(st);
      emit({ busy: false, step: null, lastSync: st.lastSync, lastNew: added, lastInbox: toInbox, lastUpdated: updated, noTranscripts: !!st.transcriptsLocked });
      return { added, toInbox, updated };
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
