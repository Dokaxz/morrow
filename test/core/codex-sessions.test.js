'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const cs = require('../../src/core/claude-sessions');
const cx = require('../../src/core/codex-sessions');

const ts = (min = 0) => new Date(Date.UTC(2026, 11, 3, 12, min)).toISOString();
const rec = (type, payload, min = 1) => ({ timestamp: ts(min), type, payload });
const meta = (extra = {}) => rec('session_meta', { id: '0199aaaa-bbbb-7ccc-8ddd-eeeeffff0001', cwd: 'C:\\work\\acme\\api', originator: 'codex_cli_rs', git: { branch: 'feat/x' }, ...extra }, 0);
const msg = (role, text, extra = {}, min = 1) => rec('response_item', { type: 'message', role, content: [{ type: role === 'assistant' ? 'output_text' : 'input_text', text }], ...extra }, min);
const ev = (type, extra = {}, min = 2) => rec('event_msg', { type, ...extra }, min);
const call = (name, args, id = 'c1', min = 2) => rec('response_item', { type: 'function_call', name, arguments: JSON.stringify(args), call_id: id }, min);
const out = (id = 'c1', min = 3) => rec('response_item', { type: 'function_call_output', call_id: id, output: 'ok' }, min);
const run = recs => recs.reduce((st, r) => cx.fold(st, r), cx.newState());
const NOW = Date.parse(ts(5));
const sum = (recs, opts = {}) => cs.summarize('t1', run(recs), { now: NOW, mtimeMs: NOW, ...opts });
const lines = recs => recs.map(r => JSON.stringify(r)).join('\n') + '\n';

test('parseLine never throws and skips what it does not read', () => {
  assert.equal(cx.parseLine(''), null);
  assert.equal(cx.parseLine('{"timestamp":"x","type":"event_msg","payload":{"type":"task_comp'), null);
  assert.equal(cx.parseLine('not json'), null);
  assert.equal(cx.parseLine(JSON.stringify(rec('world_state', { full: true }))), null);
  assert.equal(cx.parseLine(JSON.stringify(ev('token_count', { info: {} }))), null);
  assert.equal(cx.parseLine(JSON.stringify(rec('response_item', { type: 'reasoning', encrypted_content: 'x' }))), null);
  assert.equal(cx.parseLine(JSON.stringify(meta())).type, 'session_meta');
});

test('fold reads folder, branch and the last request; instructions and the environment are not requests', () => {
  const s = sum([
    meta(),
    ev('task_started', {}, 1),
    msg('developer', '<permissions instructions>…'),
    msg('user', '<environment_context>\n  <cwd>C:\\work</cwd>'),
    msg('user', '# AGENTS.md instructions for C:\\work\n\n<INSTRUCTIONS>…'),
    msg('user', 'Fix the login bug'),
    msg('assistant', 'Done: the token was read before the refresh.', {}, 3),
    ev('task_complete', { last_agent_message: 'Done: the token was read before the refresh.' }, 4),
  ]);
  assert.equal(s.cwd, 'C:\\work\\acme\\api');
  assert.equal(s.branch, 'feat/x');
  assert.equal(s.prompt, 'Fix the login bug');
  assert.equal(s.title, 'Fix the login bug');
  assert.equal(s.status, 'idle');
  assert.match(s.reply, /token was read/);
});

test('the new format: only the person\'s own text counts (content_item_kinds)', () => {
  const kinds = k => ({ internal_chat_message_metadata_passthrough: { content_item_kinds: [k] } });
  const s = sum([meta(), msg('user', 'Context the app adds', kinds('environments.environment_context')), msg('user', 'Crie uma tarefa', kinds('user.text'))]);
  assert.equal(s.prompt, 'Crie uma tarefa');
});

test('working while a turn runs; stopped after a while without the end of the turn', () => {
  const recs = [meta(), ev('task_started', {}, 1), msg('user', 'Run the tests'), call('shell', { command: ['bash', '-lc', 'npm test'] })];
  const s = sum(recs);
  assert.equal(s.status, 'working');
  assert.deepEqual(s.activity, { kind: 'run', file: '' });
  assert.equal(sum(recs, { now: NOW + cs.WORKING_MS + 60000, mtimeMs: NOW }).status, 'idle');
});

test('activity: reading and searching through the shell, editing through a patch (file name only)', () => {
  const act = (name, args, input) => cx.toolActivity(name, args, input);
  assert.equal(act('shell', { command: ['bash', '-lc', 'rg -n "token" src'] }).kind, 'search');
  assert.equal(act('exec_command', { cmd: 'sed -n 1,80p src/auth/login.ts' }).kind, 'read');
  assert.equal(act('exec_command', { cmd: 'npm run build' }).kind, 'run');
  assert.deepEqual(act('apply_patch', {}, '*** Begin Patch\n*** Update File: C:\\work\\acme\\src\\checkout.ts\n@@'), { kind: 'edit', file: 'checkout.ts' });
  assert.equal(act('web_search', {}).kind, 'web');
  assert.equal(act('github__get_pr', {}).kind, 'tool');
  const s = sum([meta(), ev('task_started'), msg('user', 'go'), rec('response_item', { type: 'custom_tool_call', name: 'apply_patch', call_id: 'p1', input: '*** Begin Patch\n*** Add File: docs/notes.md\n+hi' }, 3)]);
  assert.deepEqual(s.activity, { kind: 'edit', file: 'notes.md' });
});

test('waiting: the last reply ends with a question', () => {
  const s = sum([meta(), ev('task_started'), msg('user', 'Clean up the old flags'), ev('task_complete', { last_agent_message: 'I found 3 flags.\n\nShould I remove them all?' }, 4)]);
  assert.equal(s.status, 'waiting');
  assert.equal(s.waitKind, 'reply');
});

test('waiting: a command waits for approval until it starts; a question tool until it is answered', () => {
  const asked = [meta(), ev('task_started'), msg('user', 'Deploy'), call('shell', { command: ['bash', '-lc', 'git push'] }), ev('exec_approval_request', { call_id: 'c1' }, 3)];
  assert.equal(sum(asked).status, 'waiting');
  assert.equal(sum(asked).waitKind, 'approval');
  assert.equal(sum([...asked, ev('exec_command_begin', { call_id: 'c1' }, 4)]).status, 'working');
  const q = [meta(), ev('task_started'), msg('user', 'Plan it'), call('request_user_input', { questions: [{ question: 'Which database?' }] }, 'q1')];
  assert.equal(sum(q).status, 'waiting');
  assert.equal(sum(q).question, 'Which database?');
  assert.equal(sum([...q, out('q1')]).status, 'working');
});

test('an interrupted turn is stopped, not waiting', () => {
  const s = sum([meta(), ev('task_started'), msg('user', 'Go'), call('shell', { command: ['ls'] }), ev('turn_aborted', { reason: 'interrupted' }, 4)]);
  assert.equal(s.status, 'idle');
  assert.equal(s.activity, null);
});

test('subagent threads are marked so they are not listed', () => {
  assert.equal(run([meta({ source: { subagent: 'review' } })]).sub, true);
  assert.equal(run([meta({ agent_role: 'worker' })]).sub, true);
  assert.equal(run([meta()]).sub, false);
});

test('everything shown goes through redact', () => {
  const s = sum([meta(), ev('task_started'), msg('user', 'use token ghp_abcdefghijklmnopqrstuvwxyz0123 please'), ev('task_complete', { last_agent_message: 'Set password=hunter2secret in .env' }, 4)]);
  assert.doesNotMatch(s.prompt, /ghp_abc/);
  assert.doesNotMatch(s.reply, /hunter2/);
});

test('listSessionFiles walks YYYY/MM/DD, reads .jsonl and .jsonl.zst, and counts a conversation once', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-'));
  const day = path.join(dir, '2026', '12', '03');
  const old = path.join(dir, '2025', '01', '02');
  fs.mkdirSync(day, { recursive: true });
  fs.mkdirSync(old, { recursive: true });
  const a = '0199aaaa-bbbb-7ccc-8ddd-eeeeffff0001', b = '0199aaaa-bbbb-7ccc-8ddd-eeeeffff0002';
  fs.writeFileSync(path.join(day, `rollout-2026-12-03T10-00-00-${a}.jsonl`), lines([meta()]));
  fs.writeFileSync(path.join(day, `rollout-2026-12-03T11-00-00-${b}.jsonl.zst`), 'x');
  fs.writeFileSync(path.join(day, `rollout-2026-12-03T11-00-00-${b}.jsonl`), 'x');
  fs.writeFileSync(path.join(day, 'notes.txt'), 'x');
  fs.writeFileSync(path.join(old, `rollout-2025-01-02T10-00-00-${a.replace('0001', '0003')}.jsonl`), 'x');
  const oldTime = new Date(Date.UTC(2025, 0, 2));
  fs.utimesSync(path.join(old, fs.readdirSync(old)[0]), oldTime, oldTime);
  const found = await cx.listSessionFiles(dir, { sinceMs: Date.now() - 30 * 24 * 3600 * 1000 });
  assert.deepEqual(found.map(f => f.id).sort(), [a, b]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('scanFile reads a plain file incrementally and a compressed one whole', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-'));
  const plain = path.join(dir, 'rollout-a.jsonl');
  fs.writeFileSync(plain, lines([meta(), ev('task_started'), msg('user', 'First')]));
  const e1 = await cx.scanFile(plain);
  assert.equal(cs.summarize('a', e1.state, { now: NOW, mtimeMs: NOW }).prompt, 'First');
  fs.appendFileSync(plain, lines([ev('task_complete', { last_agent_message: 'All good.' }, 4)]));
  const e2 = await cx.scanFile(plain, e1);
  assert.equal(e2.state.turn.ended, true);
  assert.equal(e2.state.sessionId, '0199aaaa-bbbb-7ccc-8ddd-eeeeffff0001');
  if (typeof zlib.zstdCompressSync !== 'function') { t.diagnostic('no zstd in this Node'); fs.rmSync(dir, { recursive: true, force: true }); return; }
  const packed = path.join(dir, 'rollout-b.jsonl.zst');
  fs.writeFileSync(packed, zlib.zstdCompressSync(Buffer.from(lines([meta(), msg('user', 'Packed'), ev('task_complete', { last_agent_message: 'Done?' }, 4)]))));
  const e3 = await cx.scanFile(packed);
  const s = cs.summarize('b', e3.state, { now: NOW, mtimeMs: NOW });
  assert.equal(s.prompt, 'Packed');
  assert.equal(s.status, 'waiting');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the "Where I left off" note names the agent', () => {
  const s = { ...cs.summarize('t1', run([meta(), msg('user', 'Ship it'), ev('task_complete', { last_agent_message: 'Shipped.' }, 4)]), { now: NOW, mtimeMs: NOW }), agent: 'codex' };
  const md = cs.sessionNote(s);
  assert.match(md, /^---\ncodex-session: t1\n---/);
  assert.match(md, /Codex/);
  assert.doesNotMatch(md, /Claude/);
});
