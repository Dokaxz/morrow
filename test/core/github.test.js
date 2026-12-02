'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const gh = require('../../src/core/github');

const pr = (over = {}) => ({
  number: 7, title: 'TSF-12 split payments', url: 'https://github.com/acme/api/pull/7', isDraft: false,
  updatedAt: '2026-12-01T10:00:00Z', headRefName: 'feat/TSF-12-split', reviewDecision: null, mergeable: 'MERGEABLE',
  repository: { name: 'api', nameWithOwner: 'acme/api', owner: { login: 'acme' } },
  comments: { totalCount: 2 },
  commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
  ...over,
});

test('parsePulls reads your PRs and the ones that need your review, without repeats', () => {
  const json = { data: { viewer: { login: 'lucas' }, mine: { nodes: [pr()] }, review: { nodes: [pr({ number: 9 }), pr()] } } };
  const r = gh.parsePulls(json);
  assert.equal(r.login, 'lucas');
  assert.deepEqual(r.items.map(i => i.key).sort(), ['api#7', 'api#9']);
  assert.deepEqual(r.owners, ['acme']);
  assert.equal(r.warning, null);
});

test('statusText says what matters most (kept in Portuguese as data)', () => {
  const item = over => gh.parsePulls({ data: { mine: { nodes: [pr(over)] } } }).items[0];
  assert.equal(item({ isDraft: true }).status, 'rascunho');
  assert.equal(item({ mergeable: 'CONFLICTING' }).status, 'conflito');
  assert.equal(item({ commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE' } } }] } }).status, 'CI falhou');
  assert.equal(item({ reviewDecision: 'APPROVED' }).status, 'aprovado');
});

test('sortPulls puts review requests first and drafts last', () => {
  const items = [
    { kind: 'mine', draft: true, updated: '3' },
    { kind: 'mine', review: 'APPROVED', updated: '2' },
    { kind: 'review', updated: '1' },
  ];
  assert.deepEqual(gh.sortPulls(items).map(i => i.kind + (i.draft ? '-draft' : '')), ['review', 'mine', 'mine-draft']);
});

test('issueKeyOf finds the issue key in the branch or title', () => {
  assert.equal(gh.issueKeyOf({ branch: 'feat/TSF-12-split', title: '' }, ['TSF-1', 'TSF-12']), 'TSF-12');
  assert.equal(gh.issueKeyOf({ branch: 'main', title: 'Nothing here' }, ['TSF-12']), null);
});

test('suggestOwners matches organizations by the area name', () => {
  assert.deepEqual(gh.suggestOwners(['boltenergy', 'lucasfbb'], 'Bolt'), ['boltenergy']);
});
