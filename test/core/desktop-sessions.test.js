'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ds = require('../../src/core/desktop-sessions');

const rec = (local, cli, extra = {}) => ({ recordKind: 'ccd', sessionId: `local_${local}`, cliSessionId: cli, title: `T ${local}`, cwd: `C:/work/${local}`, ...extra });

test('linkOf keeps only what Morrow needs and ignores anything unexpected', () => {
  assert.equal(ds.linkOf(null), null);
  assert.equal(ds.linkOf({ sessionId: 'local_a' }), null);
  const l = ds.linkOf(rec('b', 'CLI-B', { spawnedFrom: { sessionId: 'local_a', title: 'x' }, priorCliSessionIds: ['OLD', 3] }));
  assert.deepEqual(l, { local: 'local_b', cli: 'cli-b', prior: ['old'], parent: 'local_a', title: 'T b', cwd: 'C:/work/b' });
  assert.equal(ds.linkOf(rec('c', 'c', { spawnedFrom: { sessionId: 'local_a' }, detached: true })).parent, null);
  assert.equal(ds.linkOf(rec('d', 'd', { spawnedFrom: { sessionId: 'local_a' }, lineageDetached: true })).parent, null);
});

test('desktopTree maps Claude Code ids (and earlier ones) to the main session', () => {
  const links = [rec('a', 'ca'), rec('b', 'cb', { spawnedFrom: { sessionId: 'local_a' }, priorCliSessionIds: ['cb0'] }), rec('x', 'cx', { spawnedFrom: { sessionId: 'local_gone' } })].map(ds.linkOf);
  const { parent, info } = ds.desktopTree(links);
  assert.equal(parent.get('cb'), 'ca');
  assert.equal(parent.get('cb0'), 'ca');
  assert.equal(parent.has('ca'), false);
  assert.equal(parent.has('cx'), false); // its main session is not known
  assert.equal(info.get('ca').title, 'T a');
});

test('resolveArea: own choice, then the top session, then the own folder', () => {
  const parent = new Map([['c', 'b'], ['b', 'a']]);
  const own = {}, folder = { a: 'LIA', b: 'Pessoal', c: 'Bolt' };
  const r = id => ds.resolveArea(id, { parent, areaOwn: x => own[x] || null, areaByFolder: x => folder[x] || null });
  assert.equal(r('c'), 'LIA');
  own.b = 'VendePay';
  assert.equal(r('c'), 'VendePay');
  own.c = 'Bolt';
  assert.equal(r('c'), 'Bolt');
  delete own.c; delete own.b; delete folder.a;
  assert.equal(r('c'), 'Bolt'); // the top session has no area: the session's own folder
  parent.set('a', 'c'); // a loop never hangs
  assert.equal(typeof r('c'), 'string');
});

test('listDesktopFiles finds local_*.json two folders under claude-code-sessions', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-desk-'));
  const org = path.join(base, 'claude-code-sessions', 'acct', 'org');
  fs.mkdirSync(path.join(org, 'backlog'), { recursive: true });
  fs.writeFileSync(path.join(org, 'local_a.json'), JSON.stringify(rec('a', 'ca')));
  fs.writeFileSync(path.join(org, 'backlog', 'tasks.json'), '{}');
  fs.writeFileSync(path.join(org, 'notes.json'), '{}');
  const files = ds.listDesktopFiles([base, path.join(base, 'missing')]);
  assert.deepEqual(files.map(f => path.basename(f.path)), ['local_a.json']);
  assert.equal(ds.readLink(files[0].path).cli, 'ca');
  assert.deepEqual(ds.desktopBases({ env: { MORROW_CLAUDE_DESKTOP: base } }), [base]);
  fs.rmSync(base, { recursive: true, force: true });
});
