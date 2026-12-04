'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Vault, GERAL } = require('../../src/mcp/vault');

// a notes folder with two clients: Acme (shared, writable), Beta (not shared)
function setup(access) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-mcp-'));
  const root = path.join(base, 'notes');
  const data = path.join(base, 'data');
  const put = (rel, s) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
  fs.mkdirSync(data);
  put('.morrow/areas.json', JSON.stringify({ areas: [{ name: 'Ácme Corp', folder: 'Acme' }, { name: 'Beta', folder: 'Beta' }] }));
  put('Acme/API.md', '# API\r\n\r\n## Open\r\n\r\n- [ ] Reply to Ana\r\n- [ ] Fix login\r\n\r\n## Done\r\n\r\nnothing\r\n');
  put('Acme/Lembretes.md', '# Lembretes\n\n- [ ] Stand-up (@2020-01-01 09:00) 🔁 todo dia\n- [ ] Invoice (@2020-01-02)\n');
  put('Acme/Reuniões/2026-12-01 Kickoff.md', '# Kickoff\n');
  put('Beta/Secret.md', 'secret plan\n');
  put('Loose.md', 'loose note\n');
  const config = { root, lang: 'pt-BR', claudeAreas: { [path.resolve(root).toLowerCase()]: access || { Acme: 'write' } } };
  fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify(config));
  return { root, data, open: () => new Vault(data).load(), read: rel => fs.readFileSync(path.join(root, rel), 'utf8'), log: () => fs.readFileSync(path.join(root, '.morrow', 'claude-log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) };
}

test('nothing is shared until the person turns an area on', async () => {
  const s = setup({});
  const r = await s.open().listAreas();
  assert.deepEqual(r.areas, []);
  assert.equal(r.not_shared, 3);
  await assert.rejects(s.open().readNote('Acme/API.md'), /not found in the areas shared/i);
  assert.equal((await s.open().search({ query: 'secret' })).total, 0);
});

test('areas that are not shared stay out of every tool', async () => {
  const s = setup();
  assert.deepEqual((await s.open().listAreas()).areas.map(a => a.area), ['Ácme Corp']);
  assert.equal((await s.open().search({ query: 'secret' })).total, 0);
  assert.equal((await s.open().search({ query: 'loose' })).total, 0);
  assert.ok((await s.open().listNotes({})).notes.every(n => n.path.startsWith('Acme/')));
  await assert.rejects(s.open().readNote('Beta/Secret.md'), /shared/);
  await assert.rejects(s.open().overview('Beta'), /shared/);
  await assert.rejects(s.open().createNote({ area: 'Beta', title: 'x', content: 'y' }), /shared/);
});

test('paths that try to leave the area are refused', async () => {
  const s = setup();
  for (const p of ['../data/config.json', 'Acme/../Beta/Secret.md', 'Acme\\..\\Beta\\Secret.md', path.join(s.root, 'Beta/Secret.md'), '.morrow/areas.json', 'Acme/API.md:x.md', 'Acme/./API.md', '', 'Acme']) {
    await assert.rejects(s.open().readNote(p), /shared/, p);
    await assert.rejects(s.open().appendToNote({ path: p, text: 'x' }), /shared/, p);
  }
  await assert.rejects(s.open().createNote({ area: 'Acme', title: 'x', content: 'y', folder: '../Beta' }), /shared/);
});

test('a link inside a shared area does not open a door to another folder', async t => {
  const s = setup();
  try { fs.symlinkSync(path.join(s.root, 'Beta'), path.join(s.root, 'Acme', 'link'), 'junction'); } catch { t.skip('no permission to create links'); return; }
  await assert.rejects(s.open().readNote('Acme/link/Secret.md'), /shared/);
  await assert.rejects(s.open().createNote({ area: 'Acme', title: 'n', content: 'y', folder: 'link' }), /shared/);
  assert.equal((await s.open().search({ query: 'secret' })).total, 0);
});

test('a broken areas.json does not turn every note into "General"', () => {
  const s = setup({ [GERAL]: 'write' });
  fs.writeFileSync(path.join(s.root, '.morrow', 'areas.json'), '{"areas": [');
  assert.throws(() => s.open(), /list of areas/);
});

test('read-only areas can be read but not changed', async () => {
  const s = setup({ Acme: 'read' });
  assert.match((await s.open().readNote('Acme/API.md')).text, /Reply to Ana/);
  for (const run of [
    v => v.addTask({ area: 'Acme', text: 'x' }), v => v.addTask({ path: 'Acme/API.md', text: 'x' }),
    v => v.addReminder({ area: 'Acme', text: 'x', date: '2026-12-10' }), v => v.createNote({ area: 'Acme', title: 'x', content: 'y' }),
    v => v.appendToNote({ path: 'Acme/API.md', text: 'x' }), v => v.editNote({ path: 'Acme/API.md', old_text: 'API', new_text: 'x' }),
    v => v.completeTask({ path: 'Acme/API.md', line: 'Fix login' }), v => v.addToDaily({ area: 'Acme', text: 'x' }),
  ]) await assert.rejects(run(s.open()), /read-only/);
});

test('area names ignore case and accents; General is the notes outside areas', async () => {
  const s = setup({ Acme: 'write', [GERAL]: 'write' });
  assert.equal((await s.open().overview('acme corp')).area, 'Ácme Corp');
  const r = await s.open().createNote({ area: 'General', title: 'Idea', content: 'text' });
  assert.equal(r.path, 'Idea.md');
  assert.equal(s.read('Idea.md'), '# Idea\n\ntext\n');
  await assert.rejects(s.open().createNote({ area: 'General', title: 'x', content: 'y', folder: 'Acme' }), /another area/);
});

test('overview lists what is late, open tasks and meetings', async () => {
  const s = setup();
  const r = await s.open().overview('Acme');
  assert.deepEqual(r.late.map(x => x.title), ['Invoice']);
  assert.deepEqual(r.open_tasks.map(x => x.title).sort(), ['Fix login', 'Reply to Ana']);
  assert.deepEqual(r.last_meetings, ['Acme/Reuniões/2026-12-01 Kickoff.md']);
});

test('tasks and reminders are written in the format Morrow reads', async () => {
  const s = setup();
  assert.equal((await s.open().addTask({ area: 'Acme', text: '- [ ] Send\nproposal' })).line, '- [ ] Send proposal');
  const r = await s.open().addReminder({ area: 'Acme', text: 'Call Ana', date: '2026-12-10', time: '9:30', repeat: 'weekly' });
  assert.equal(r.line, '- [ ] Call Ana (@2026-12-10 09:30) 🔁 toda semana');
  assert.ok(s.read('Acme/Lembretes.md').endsWith('- [ ] Send proposal\n- [ ] Call Ana (@2026-12-10 09:30) 🔁 toda semana\n'));
  const list = await s.open().listTasks({ area: 'Acme' });
  assert.ok(list.tasks.some(x => x.title === 'Send proposal'));
  assert.ok(list.reminders.some(x => x.title === 'Call Ana' && x.repeats === 'weekly'));
  await assert.rejects(s.open().addReminder({ area: 'Acme', text: 'x', date: '2026-02-30' }), /does not exist/);
  await assert.rejects(s.open().addReminder({ area: 'Acme', text: 'x', date: '2026-02-10', time: '25:00' }), /HH:mm/);
});

test('the reminders note is created when the area has none', async () => {
  const s = setup();
  fs.unlinkSync(path.join(s.root, 'Acme', 'Lembretes.md'));
  await s.open().addTask({ area: 'Acme', text: 'First' });
  assert.equal(s.read('Acme/Lembretes.md'), '# Lembretes\n\n- [ ] First\n');
});

test('complete_task marks one line and leaves repeating reminders alone', async () => {
  const s = setup();
  await s.open().completeTask({ path: 'Acme/API.md', line: '- [ ] Fix login' });
  assert.match(s.read('Acme/API.md'), /- \[x\] Fix login\r\n/);
  await assert.rejects(s.open().completeTask({ path: 'Acme/API.md', line: 'Fix login' }), /No open task/);
  await assert.rejects(s.open().completeTask({ path: 'Acme/Lembretes.md', line: 'Stand-up' }), /repeats/);
});

test('append goes to the end or to a section, keeping the line endings', async () => {
  const s = setup();
  await s.open().appendToNote({ path: 'Acme/API.md', heading: 'Open', text: '- [ ] New one' });
  assert.equal(s.read('Acme/API.md'), '# API\r\n\r\n## Open\r\n\r\n- [ ] Reply to Ana\r\n- [ ] Fix login\r\n- [ ] New one\r\n\r\n## Done\r\n\r\nnothing\r\n');
  await s.open().appendToNote({ path: 'Acme/API.md', text: 'end' });
  assert.ok(s.read('Acme/API.md').endsWith('nothing\r\nend\r\n'));
  await s.open().appendToNote({ path: 'Acme/API.md', heading: 'Decisions', text: 'Use JWT' });
  assert.ok(s.read('Acme/API.md').endsWith('end\r\n\r\n## Decisions\r\n\r\nUse JWT\r\n'));
});

test('edit_note replaces one exact piece and the log keeps what was there', async () => {
  const s = setup();
  await s.open().editNote({ path: 'Acme/API.md', old_text: '- [ ] Reply to Ana\n- [ ] Fix login', new_text: '- [ ] Reply to $& Ana' });
  assert.match(s.read('Acme/API.md'), /- \[ \] Reply to \$& Ana\r\n\r\n## Done/);
  await assert.rejects(s.open().editNote({ path: 'Acme/API.md', old_text: 'nope', new_text: 'x' }), /not found/);
  await assert.rejects(s.open().editNote({ path: 'Acme/API.md', old_text: '#', new_text: 'x' }), /appears/);
  const log = s.log();
  assert.equal(log.length, 1);
  assert.equal(log[0].tool, 'edit_note');
  assert.equal(log[0].before, '- [ ] Reply to Ana\n- [ ] Fix login');
});

test('create_note never overwrites; the daily note is reused', async () => {
  const s = setup();
  await assert.rejects(s.open().createNote({ area: 'Acme', title: 'API', content: 'x' }), /already exists/);
  assert.equal((await s.open().createNote({ area: 'Acme', title: 'a/b: c', content: '# T\n\nx', folder: 'Docs' })).path, 'Acme/Docs/a-b- c.md');
  const a = await s.open().addToDaily({ area: 'Acme', text: 'one' });
  const b = await s.open().addToDaily({ area: 'Acme', text: 'two' });
  assert.equal(a.path, b.path);
  assert.ok(s.read(a.path).endsWith('\n\none\ntwo\n'));
});

test('changes made at the same time are all kept', async () => {
  const s = setup();
  await Promise.all(Array.from({ length: 12 }, (_, i) => s.open().addTask({ area: 'Acme', text: `parallel ${i}` })));
  const text = s.read('Acme/Lembretes.md');
  for (let i = 0; i < 12; i++) assert.ok(text.includes(`- [ ] parallel ${i}\n`));
  assert.ok(!fs.existsSync(path.join(s.root, '.morrow', 'claude.lock')));
  assert.ok(!fs.existsSync(path.join(s.data, 'claude.lock')));
});

// ---------- the notes folder is the meeting point (src/core/claude-access.js) ----------
// Under the Store build of Claude the server sees its own copy of the app's data folder: here a "stale"
// config.json that shares Beta and points to another folder. Nothing of it may count once the server
// gets --root and the folder has .morrow/claude.json.
test('with --root, what the notes folder says wins over a stale config.json', async () => {
  const s = setup({ Acme: 'write' });
  fs.writeFileSync(path.join(s.root, '.morrow', 'claude.json'), JSON.stringify({ areas: { Acme: 'read' } }));
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-other-'));
  fs.writeFileSync(path.join(s.data, 'config.json'), JSON.stringify({ root: elsewhere, lang: 'pt-BR', claudeAreas: { [path.resolve(s.root).toLowerCase()]: { Acme: 'write', Beta: 'write' } } }));
  const open = () => new Vault({ root: s.root, dataDir: s.data }).load();
  assert.deepEqual((await open().listAreas()).areas, [{ area: 'Ácme Corp', access: 'read only', notes: 3 }]);
  await assert.rejects(open().readNote('Beta/Secret.md'), /shared/);
  await assert.rejects(open().addTask({ area: 'Acme', text: 'x' }), /read-only/);
});

test('with --root alone (no data folder) the server works and logs inside the notes folder', async () => {
  const s = setup();
  fs.writeFileSync(path.join(s.root, '.morrow', 'claude.json'), JSON.stringify({ areas: { Acme: 'write' } }));
  fs.rmSync(s.data, { recursive: true });
  const r = await new Vault({ root: s.root }).load().addTask({ area: 'Acme', text: 'from root' });
  assert.equal(r.path, 'Acme/Lembretes.md');
  const log = s.log();
  assert.equal(log.length, 1);
  assert.equal(log[0].tool, 'add_task');
  assert.equal(log[0].root, undefined);
});

test('a notes folder passed in --root that is gone says so', () => {
  assert.throws(() => new Vault({ root: path.join(os.tmpdir(), 'morrow-gone-' + Date.now()) }).load(), /connected with is gone/);
});

test('an unreadable claude.json shares nothing, even with the old config still there', async () => {
  const s = setup({ Acme: 'write' });
  fs.writeFileSync(path.join(s.root, '.morrow', 'claude.json'), '{"areas": {');
  assert.deepEqual((await s.open().listAreas()).areas, []);
});
