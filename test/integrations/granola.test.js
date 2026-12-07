// Granola sync against a fake Granola MCP server: a meeting caught while still recording must not
// get stuck; once it is final, its title, summary and folder reach Morrow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { z } = require('zod');

const PENDING = 'No summary yet. This meeting is still being recorded, or its transcript and summary are still being processed or synced. Read it again with get_meetings in a few minutes.';
const FOLDERS = { fol_bolt: 'Bolt Energy' };
// what the fake Granola holds; tests change it between syncs
const meetings = new Map();
// transcripts: plan 'free' answers like Granola does on the free plan; 'paid' gives them, 900 chars a page
const fake = { plan: 'free', calls: 0 };
const transcripts = new Map();
const put = (id, m) => meetings.set(id, { id, title: 'New note', at: '2026-12-07T10:12:09-03:00', updated: '2026-12-07T10:20:00-03:00', folder: null, summary: PENDING, ...m });

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function listXml() {
  const ms = [...meetings.values()];
  return `<pagination has_more="false" />
<meetings_data count="${ms.length}">
<folders>${Object.entries(FOLDERS).map(([id, ti]) => `<folder id="${id}" title="${ti}" />`).join('')}</folders>
${ms.map(m => `<meeting id="${m.id}" title="${esc(m.title)}" meeting_at="${m.at}" created_at="${m.at}" updated_at="${m.updated}"${m.folder ? ` folder_ids="${m.folder}"` : ''}>
<note_headers>
</note_headers>
</meeting>`).join('\n')}
</meetings_data>`;
}
function detailXml(ids) {
  return `<meetings_data count="${ids.length}">
${ids.map(id => meetings.get(id)).filter(Boolean).map(m => `<meeting id="${m.id}" title="${esc(m.title)}" meeting_at="${m.at}" created_at="${m.at}" updated_at="${m.updated}" url="https://notes.granola.ai/d/${m.id}?utm_source=mcp">
<known_participants>
Lucas (note creator) (lucas@exemplo.dev)
</known_participants>
${m.folder ? `<folders>\n<folder id="${m.folder}" title="${FOLDERS[m.folder]}" />\n</folders>` : ''}
<private_notes status="empty" />
<summary>
${m.summary}
</summary>
</meeting>`).join('\n')}
</meetings_data>`;
}

function server() {
  const s = new McpServer({ name: 'granola-falso', version: '1.0.0' });
  const text = x => ({ content: [{ type: 'text', text: x }] });
  s.registerTool('get_account_info', {}, async () => text(JSON.stringify({ email: 'lucas@exemplo.dev' })));
  s.registerTool('search_meetings', { inputSchema: { from_date: z.string().optional(), limit: z.number().optional(), max_participants: z.number().optional(), cursor: z.string().optional() } }, async () => text(listXml()));
  s.registerTool('get_meeting_transcript', { inputSchema: { meeting_id: z.string(), include_timestamps: z.boolean().optional(), max_chars: z.number().optional(), offset: z.number().optional() } }, async ({ meeting_id, offset = 0 }) => {
    fake.calls++;
    if (fake.plan === 'free') return { ...text('Transcripts are only available to paid Granola tiers. This is expected on this plan. Upgrade your Granola plan: https://notes.granola.ai/upgrade'), isError: true };
    const full = transcripts.get(meeting_id);
    if (full == null) return text(JSON.stringify({ meeting_id, transcript: null, transcript_unavailable: 'transcript_pending' }));
    const page = full.slice(offset, offset + 900);
    const end = offset + page.length;
    return text(JSON.stringify({ meeting_id, transcript: page, total_chars: full.length, truncated: end < full.length, next_offset: end < full.length ? end : null }));
  });
  s.registerTool('get_meetings', { inputSchema: { meeting_ids: z.array(z.string()), attachments: z.string().optional() } }, async ({ meeting_ids }) => text(detailXml(meeting_ids)));
  return s;
}

let httpServer, granola, root;
const areas = [{ folder: 'Bolt Energy', name: 'Bolt Energy' }];
const files = dir => { try { return fs.readdirSync(path.join(root, dir)).sort(); } catch { return []; } };
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const state = () => JSON.parse(fs.readFileSync(path.join(root, '.morrow', 'granola.json'), 'utf8'));

test.before(async () => {
  httpServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', async () => {
      const s = server();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await s.connect(transport);
      await transport.handleRequest(req, res, body ? JSON.parse(body) : undefined);
      res.on('close', () => { transport.close(); s.close(); });
    });
  });
  await new Promise(r => httpServer.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${httpServer.address().port}/mcp`;
  process.env.MORROW_GRANOLA_MCP = url;
  const { createGranola } = await import('../../src/integrations/granola.js');
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-granola-'));
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-granola-ud-'));
  granola = createGranola({
    userData, getRoot: () => root, getAreas: () => areas, safeStorage: null, openExternal: () => assert.fail('no browser'), onStatus: () => {},
    testAuth: { server: url, tokens: { access_token: 'a' }, email: 'lucas@exemplo.dev' },
  });
});
test.after(() => { httpServer.close(); fs.rmSync(root, { recursive: true, force: true }); });

test('a meeting still recording is not imported; once final it comes, then follows its folder', async () => {
  put('not_live', {});
  let r = await granola.sync();
  assert.equal(r.added, 0);
  assert.deepEqual(files('Reuniões a classificar'), []);

  // the meeting ends: real title and summary, no folder yet -> "a classificar"
  put('not_live', { title: 'Retro do hackathon', updated: '2026-12-07T10:34:00-03:00', summary: '### Recap\n\n- deu certo' });
  r = await granola.sync();
  assert.equal(r.added, 1);
  assert.deepEqual(files('Reuniões a classificar'), ['2026-12-07 Retro do hackathon.md']);

  // put in the Bolt Energy folder in Granola -> moves to the area, the empty inbox goes away
  put('not_live', { title: 'Retro do hackathon', updated: '2026-12-07T10:40:00-03:00', folder: 'fol_bolt', summary: '### Recap\n\n- deu certo' });
  r = await granola.sync();
  assert.equal(r.updated, 1);
  assert.deepEqual(files('Bolt Energy/Reuniões'), ['2026-12-07 Retro do hackathon.md']);
  assert.equal(fs.existsSync(path.join(root, 'Reuniões a classificar')), false);
  assert.equal(state().imported.not_live.file, 'Bolt Energy/Reuniões/2026-12-07 Retro do hackathon.md');

  // a newer summary rewrites the note while nobody touched it...
  put('not_live', { title: 'Retro do hackathon', updated: '2026-12-07T11:00:00-03:00', folder: 'fol_bolt', summary: '### Recap\n\n- deu certo\n- e mais' });
  await granola.sync();
  assert.match(read('Bolt Energy/Reuniões/2026-12-07 Retro do hackathon.md'), /- e mais/);

  // ...but never over your edits
  const rel = 'Bolt Energy/Reuniões/2026-12-07 Retro do hackathon.md';
  fs.appendFileSync(path.join(root, rel), '\nminha anotação\n');
  put('not_live', { title: 'Outro título', updated: '2026-12-07T12:00:00-03:00', folder: 'fol_bolt', summary: '### Novo' });
  r = await granola.sync();
  assert.equal(r.updated, 0);
  assert.match(read(rel), /minha anotação/);
  assert.doesNotMatch(read(rel), /### Novo|Outro título/);
});

test('a note an older Morrow left stuck with "No summary yet" is repaired and routed', async () => {
  // as 0.24 left it: in the inbox, with the notice as summary, no hash in the state
  const inbox = path.join(root, 'Reuniões a classificar');
  fs.mkdirSync(inbox, { recursive: true });
  const stuck = `---\ngranola: not_stuck\ngranola_url: https://notes.granola.ai/d/not_stuck\nreuniao: 2026-12-07 10:12\nparticipantes: "Lucas"\ndominios: \n---\n\n# New note\n\n## Resumo\n\n${PENDING}\n`;
  fs.writeFileSync(path.join(inbox, '2026-12-07 New note.md'), stuck);
  const st = state();
  st.imported.not_stuck = { file: 'Reuniões a classificar/2026-12-07 New note.md', at: '2026-12-07T13:27:45.809Z' };
  fs.writeFileSync(path.join(root, '.morrow', 'granola.json'), JSON.stringify(st));

  put('not_stuck', { title: 'Distribuição de tarefas do CRM', updated: '2026-12-07T10:34:25-03:00', folder: 'fol_bolt', summary: '### Cards\n\n- HNC-77 com o Lucas' });
  const r = await granola.sync();
  assert.equal(r.updated, 1);
  assert.equal(fs.existsSync(path.join(inbox, '2026-12-07 New note.md')), false);
  const note = read('Bolt Energy/Reuniões/2026-12-07 Distribuição de tarefas do CRM.md');
  assert.match(note, /# Distribuição de tarefas do CRM/);
  assert.match(note, /HNC-77 com o Lucas/);
  assert.doesNotMatch(note, /No summary yet/);
});

test('a note you deleted does not come back', async () => {
  const rel = state().imported.not_stuck.file;
  fs.unlinkSync(path.join(root, rel));
  put('not_stuck', { title: 'Distribuição de tarefas do CRM', updated: '2026-12-07T15:00:00-03:00', folder: 'fol_bolt', summary: '### Cards\n\n- mudou' });
  const r = await granola.sync();
  assert.equal(r.added + r.updated, 0);
  assert.equal(fs.existsSync(path.join(root, rel)), false);
});

test('on the free plan the note comes without the transcript, and Morrow stops asking for a day', async () => {
  put('not_free', { title: 'Planning da VendePay', updated: '2026-12-07T16:00:00-03:00', folder: 'fol_bolt', summary: '### Escopo\n\n- checkout' });
  fake.calls = 0;
  let r = await granola.sync();
  assert.equal(r.added, 1);
  const rel = state().imported.not_free.file;
  assert.doesNotMatch(read(rel), /## Transcrição/);
  assert.ok(state().transcriptsLocked);
  assert.equal(granola.status().noTranscripts, true);
  const calls = fake.calls;
  r = await granola.sync();
  assert.equal(fake.calls, calls, 'no new transcript calls while locked');
});

test('with a paid plan the whole transcript comes in, page by page, also into notes made before', async () => {
  fake.plan = 'paid';
  // a day later
  const st = state(); st.transcriptsLocked = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
  fs.writeFileSync(path.join(root, '.morrow', 'granola.json'), JSON.stringify(st));
  const turns = [];
  for (let i = 0; i < 40; i++) turns.push(`[16:${String(i).padStart(2, '0')}:05] ${i % 2 ? 'Ana' : 'Lucas'}: fala número ${i} sobre o checkout`);
  transcripts.set('not_free', turns.join('\n'));
  fake.calls = 0;
  const r = await granola.sync();
  assert.equal(r.updated, 1);
  assert.ok(fake.calls > 1, 'read in pages');
  const note = read(state().imported.not_free.file);
  assert.match(note, /## Transcrição/);
  assert.match(note, /\*\*16:00 · Lucas:\*\* fala número 0 sobre o checkout/);
  assert.match(note, /\*\*16:39 · Ana:\*\* fala número 39 sobre o checkout/);
  assert.equal(state().imported.not_free.transcript, 'yes');
  assert.equal(state().transcriptsLocked, undefined);
  assert.equal(granola.status().noTranscripts, false);

  // a meeting whose transcript is still being processed comes now and gets it on a later sync
  put('not_new', { title: 'Daily', updated: '2026-12-07T17:00:00-03:00', folder: 'fol_bolt', summary: '### Daily\n\n- ok' });
  await granola.sync();
  const daily = state().imported.not_new;
  assert.equal(daily.transcript, undefined);
  assert.doesNotMatch(read(daily.file), /## Transcrição/);
  transcripts.set('not_new', '[17:01:00] Lucas: bom dia');
  await granola.sync();
  assert.match(read(daily.file), /\*\*17:01 · Lucas:\*\* bom dia/);
  assert.equal(state().imported.not_new.transcript, 'yes');
  // and once it is in, nothing asks again
  fake.calls = 0;
  await granola.sync();
  assert.equal(fake.calls, 0);
});
