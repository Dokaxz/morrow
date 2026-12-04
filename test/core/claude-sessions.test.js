'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cs = require('../../src/core/claude-sessions');

const ts = (min = 0) => new Date(Date.UTC(2026, 11, 3, 12, min)).toISOString();
const user = (text, extra = {}) => ({ type: 'user', message: { role: 'user', content: text }, timestamp: ts(1), cwd: 'C:\\work\\acme\\api', gitBranch: 'feat/x', sessionId: 's1', ...extra });
const toolResult = id => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] }, toolUseResult: {}, timestamp: ts(2) });
const said = (text, stop = 'end_turn') => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }], stop_reason: stop }, timestamp: ts(3) });
const tool = (name, input = {}, id = 'tu1') => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }], stop_reason: 'tool_use' }, timestamp: ts(2) });
const run = recs => recs.reduce((st, r) => cs.fold(st, r), cs.newState());
const NOW = Date.parse(ts(5));
const sum = (recs, opts = {}) => cs.summarize('s1', run(recs), { now: NOW, mtimeMs: NOW, ...opts });
const lines = recs => recs.map(r => JSON.stringify(r)).join('\n') + '\n';

test('parseLine never throws: blank, cut, not JSON, arrays and unknown types give null', () => {
  assert.equal(cs.parseLine(''), null);
  assert.equal(cs.parseLine('{"type":"user","message":{"content":"cut in the mid'), null);
  assert.equal(cs.parseLine('not json'), null);
  assert.equal(cs.parseLine('[1,2]'), null);
  assert.equal(cs.parseLine('{"type":"api-request-blob","message":"huge"}'), null);
  assert.equal(cs.parseLine('{"type":"something-new","x":1}'), null);
  assert.equal(cs.parseLine(JSON.stringify(user('hi'))).type, 'user');
  // "type" after other keys (assistant records start with parentUuid)
  assert.equal(cs.parseLine(JSON.stringify({ parentUuid: 'a', ...said('ok') })).type, 'assistant');
});

test('fold reads title, folder, branch, last request and the last reply; ignores what it does not know', () => {
  const s = sum([
    { type: 'ai-title', aiTitle: 'Auto title' },
    user('Fix the login bug'),
    { type: 'weird', foo: 1 },
    tool('Bash', { command: 'npm test' }),
    toolResult('tu1'),
    said('Done: the login works again.'),
    { type: 'custom-title', customTitle: 'Login fix' },
    { type: 'pr-link', prUrl: 'https://github.com/acme/api/pull/7' },
  ], { now: NOW + 60 * 60 * 1000 });
  assert.equal(s.title, 'Login fix');
  assert.equal(s.cwd, 'C:\\work\\acme\\api');
  assert.equal(s.branch, 'feat/x');
  assert.equal(s.prompt, 'Fix the login bug');
  assert.equal(s.reply, 'Done: the login works again.');
  assert.equal(s.status, 'idle');
  assert.deepEqual(s.prs, ['https://github.com/acme/api/pull/7']);
});

test('messages from the app or from subagents are not your last request', () => {
  const s = sum([
    user('Real request'),
    user('<task-notification>agent done</task-notification>'),
    user('Sub-agent prompt', { isSidechain: true }),
    user('[Image: source: x.png]', { isMeta: true }),
    said('ok'),
  ]);
  assert.equal(s.prompt, 'Real request');
});

test('waiting: the next-step box asks something', () => {
  const s = sum([user('Deploy it'), tool('mcp__ccd_turn__wrap_up', { recap: 'Built and tested.', ask: 'Push to main?' }), toolResult('tu1'), said('Ready to push.')]);
  assert.equal(s.status, 'waiting');
  assert.equal(s.waitKind, 'ask');
  assert.equal(s.question, 'Push to main?');
  assert.equal(s.recap, 'Built and tested.');
});

test('waiting: a question tool with no answer yet; answered, it is no longer waiting', () => {
  const q = tool('AskUserQuestion', { questions: [{ question: 'Which database?' }] }, 'q1');
  const waiting = sum([user('Plan the schema'), q]);
  assert.equal(waiting.status, 'waiting');
  assert.equal(waiting.waitKind, 'question');
  assert.equal(waiting.question, 'Which database?');
  const answered = sum([user('Plan the schema'), q, toolResult('q1')]);
  assert.equal(answered.status, 'working');
});

test('waiting: the last reply ends with a question; a new request starts a new turn', () => {
  assert.equal(sum([user('a'), said('I found two options.\n\nShould I go with **A**?')]).status, 'waiting');
  assert.equal(sum([user('a'), said('Done?\n\nYes, all done.')]).status, 'idle');
  assert.equal(sum([user('a'), tool('mcp__ccd_turn__wrap_up', { ask: 'Merge?' }), said('x'), user('yes')]).status, 'working');
});

test('working while the file changes, stopped after a while without a finished turn', () => {
  const recs = [user('long job'), tool('Bash', { command: 'sleep' })];
  assert.equal(sum(recs).status, 'working');
  assert.equal(sum(recs, { now: NOW + cs.WORKING_MS + 1000 }).status, 'idle');
});

test('the summary after compaction is kept, short', () => {
  const s = sum([{ type: 'user', isCompactSummary: true, message: { content: 'x'.repeat(5000) }, timestamp: ts(1) }]);
  assert.ok(s.summary.length <= 801);
});

test('redact hides tokens, keys, passwords and connection strings, and leaves normal text', () => {
  const secrets = [
    'ghp_' + 'a'.repeat(36),
    'github_pat_' + 'B'.repeat(40),
    'sk-ant-api03-' + 'c'.repeat(30),
    'sk-proj-' + 'd'.repeat(30),
    'xoxb-1234567890-abcdefghij',
    'AKIA' + 'ABCDEFGHIJKLMNOP',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
  ];
  for (const sec of secrets) assert.ok(!cs.redact(`use ${sec} now`).includes(sec), sec);
  assert.equal(cs.redact('postgres://app:S3cr3t!@db.local:5432/x'), 'postgres://app:[hidden]@db.local:5432/x');
  assert.equal(cs.redact('password=hunter22 and API_KEY: "abcd1234"'), 'password=[hidden] and API_KEY: "[hidden]"');
  assert.equal(cs.redact('Server=db;User Id=sa;Password=Pa55word;'), 'Server=db;User Id=sa;Password=[hidden];');
  assert.equal(cs.redact('Authorization: Bearer abcdefghijklmnopqrstu'), 'Authorization: Bearer [hidden]');
  assert.ok(!cs.redact('-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----').includes('MIIabc'));
  const plain = 'Commit 3f2a9c1d4e5b6a7c8d9e0f1a2b3c4d5e6f7a8b9c fixed the token refresh; see PR #7 and the password reset flow.';
  assert.equal(cs.redact(plain), plain);
});

test('everything shown goes through redact', () => {
  const tok = 'ghp_' + 'z'.repeat(36);
  const s = sum([user(`deploy with ${tok}`), said(`Used ${tok}. Done.`)]);
  assert.ok(!JSON.stringify(s).includes(tok));
});

// ---------------------------------------------------------------- files
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-cs-'));

test('scanFile reads only the end of a big file, then only what was appended', async () => {
  const dir = tmp();
  const p = path.join(dir, 's1.jsonl');
  // ~8 MB of noise the scanner must not need: big records of types it skips
  const noise = JSON.stringify({ type: 'api-request-blob', message: 'n'.repeat(64 * 1024) }) + '\n';
  const fd = fs.openSync(p, 'w');
  fs.writeSync(fd, lines([{ type: 'custom-title', customTitle: 'Head title' }, user('first request')]));
  for (let i = 0; i < 128; i++) fs.writeSync(fd, noise);
  fs.writeSync(fd, lines([user('latest request'), said('Working on it.', 'tool_use'), { type: 'custom-title', customTitle: 'Tail title' }]));
  fs.closeSync(fd);
  const size = fs.statSync(p).size;
  assert.ok(size > 8 * 1024 * 1024);

  const e1 = await cs.scanFile(p, null, { tail: 256 * 1024 });
  assert.equal(e1.state.title, 'Tail title');
  assert.equal(e1.state.prompt, 'latest request');
  assert.equal(e1.offset, size);

  // spoil the old bytes in place: if the next scan read them again, it would lose the title and request
  const spoil = fs.openSync(p, 'r+');
  fs.writeSync(spoil, Buffer.alloc(size - 4096, 0x20), 0, size - 4096, 0);
  fs.closeSync(spoil);
  fs.appendFileSync(p, lines([said('All done.')]));
  const e2 = await cs.scanFile(p, e1, { tail: 256 * 1024 });
  assert.equal(e2.state.title, 'Tail title');
  assert.equal(e2.state.prompt, 'latest request');
  assert.equal(e2.state.turn.text, 'All done.');
  assert.equal(e2.offset, fs.statSync(p).size);
  // nothing changed: the same entry comes back
  assert.equal(await cs.scanFile(p, e2), e2);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('scanFile leaves a line still being written for next time, and finds a title that is only at the start', async () => {
  const dir = tmp();
  const p = path.join(dir, 's1.jsonl');
  const filler = JSON.stringify({ type: 'attachment', attachment: 'a'.repeat(4000) }) + '\n';
  fs.writeFileSync(p, lines([{ type: 'custom-title', customTitle: 'Only at the start' }]) + filler.repeat(100) + lines([user('go')]));
  const half = JSON.stringify(said('finished')).slice(0, 30);
  fs.appendFileSync(p, half);
  const e1 = await cs.scanFile(p, null, { tail: 8 * 1024 });
  assert.equal(e1.state.title, 'Only at the start');
  assert.equal(e1.offset, fs.statSync(p).size - half.length);
  assert.equal(e1.state.turn.ended, false);
  fs.appendFileSync(p, JSON.stringify(said('finished')).slice(30) + '\n');
  const e2 = await cs.scanFile(p, e1, { tail: 8 * 1024 });
  assert.equal(e2.state.turn.text, 'finished');
  assert.equal(e2.state.turn.ended, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('scanFile survives bad lines and giant lines, and reads a rewritten (smaller) file again', async () => {
  const dir = tmp();
  const p = path.join(dir, 's1.jsonl');
  const giant = JSON.stringify(user('x'.repeat(3 * 1024 * 1024)));
  fs.writeFileSync(p, ['{"broken', 'garbage', giant, JSON.stringify(user('after the giant')), ''].join('\n'));
  const e1 = await cs.scanFile(p, null, { maxLine: 1024 * 1024, chunk: 64 * 1024 });
  assert.equal(e1.state.prompt, 'after the giant');
  fs.writeFileSync(p, lines([user('new file')]));
  const e2 = await cs.scanFile(p, e1);
  assert.equal(e2.state.prompt, 'new file');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('listSessionFiles finds the top-level sessions only, changed since a date', async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'C--work-acme', 's1', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'C--work-acme', 's1.jsonl'), '');
  fs.writeFileSync(path.join(dir, 'C--work-acme', 's1', 'subagents', 'a.jsonl'), '');
  fs.writeFileSync(path.join(dir, 'C--work-acme', 'notes.txt'), '');
  const found = await cs.listSessionFiles(dir);
  assert.deepEqual(found.map(f => f.id), ['s1']);
  assert.deepEqual(await cs.listSessionFiles(dir, { sinceMs: Date.now() + 60000 }), []);
  assert.deepEqual(await cs.listSessionFiles(path.join(dir, 'missing')), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------- areas and notes
test('routeSession picks the longest folder that contains the working folder', () => {
  const folders = { 'C:\\work\\acme': 'Acme', 'c:/work/acme/legacy': 'Acme Legacy', 'C:\\work\\lia': 'L.IA' };
  assert.equal(cs.routeSession('C:\\Work\\Acme\\api', folders), 'Acme');
  assert.equal(cs.routeSession('C:\\work\\acme\\legacy\\app', folders), 'Acme Legacy');
  assert.equal(cs.routeSession('C:\\work\\lia\\rag\\.claude\\worktrees\\x', folders), 'L.IA');
  assert.equal(cs.routeSession('C:\\work\\acmecorp', folders), null);
  assert.equal(cs.routeSession('', folders), null);
});

test('folderChoices offers the project folder (worktrees count as the repo) and its parents', () => {
  assert.deepEqual(cs.folderChoices('C:\\Users\\me\\work\\lia\\rag\\.claude\\worktrees\\keen-1', 'C:\\Users\\me'),
    ['C:\\Users\\me\\work\\lia\\rag', 'C:\\Users\\me\\work\\lia', 'C:\\Users\\me\\work']);
  assert.deepEqual(cs.folderChoices('/home/me/acme/api', '/home/me'), ['/home/me/acme/api', '/home/me/acme']);
});

test('the "Where I left off" note has the extracted fields only', () => {
  const s = sum([user('Fix the login'), tool('mcp__ccd_turn__wrap_up', { recap: 'Fixed; tests pass.', ask: 'Open the PR?' }), toolResult('tu1'), said('Login fixed.'), { type: 'custom-title', customTitle: 'Login: fix/bug?' }]);
  const md = cs.sessionNote(s);
  assert.match(md, /^---\nclaude-session: s1\n---\n\n# Login: fix\/bug\?/);
  assert.match(md, /Open the PR\?/);
  assert.match(md, /> Fix the login/);
  assert.match(md, /Fixed; tests pass\./);
  assert.match(md, /`feat\/x`/);
  assert.equal(cs.noteFileName(s), 'Login fix bug.md');
});

test('activity: the last tool says what it is doing, with the file name only, and counts running subagents', () => {
  const s = sum([
    user('refactor'),
    tool('Agent', { prompt: 'look around' }, 'a1'),
    tool('Agent', { prompt: 'and here' }, 'a2'),
    toolResult('a1'),
    tool('Edit', { file_path: 'C:\\work\\acme\\src\\today.js', old_string: 'secret stuff', new_string: 'x' }, 'e1'),
  ]);
  assert.deepEqual(s.activity, { kind: 'edit', file: 'today.js' });
  assert.equal(s.helpers, 1);
  assert.ok(!JSON.stringify(s).includes('secret stuff'));
  const ran = sum([user('test'), tool('Bash', { command: 'TOKEN=abc npm test' }, 'b1')]);
  assert.deepEqual(ran.activity, { kind: 'run', file: '' });
  assert.ok(!JSON.stringify(ran).includes('npm test'));
  // only while working
  assert.equal(sum([user('a'), tool('Read', { file_path: '/x/a.md' }), toolResult('tu1'), said('done')]).activity, null);
});
