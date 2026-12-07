'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { groupIssues } = require('../../src/core/issue-groups.js');
const { parseJira } = require('../../src/core/issues.js');

const sub = (key, stage) => ({ key, title: key, status: stage, stage, type: 'Subtarefa', url: '' });

test('parseJira reads the type, the parent and the subtasks', () => {
  const site = { id: 's', url: 'https://x.atlassian.net' };
  const text = JSON.stringify({ issues: [
    { key: 'A-2', fields: { summary: 'Backend', status: { name: 'Em andamento', statusCategory: { key: 'indeterminate' } }, issuetype: { name: 'Subtarefa', subtask: true },
      parent: { key: 'A-1', fields: { summary: 'Perfil', issuetype: { name: 'História' }, status: { name: 'Fazendo', statusCategory: { key: 'indeterminate' } } } } } },
    { key: 'A-1', fields: { summary: 'Perfil', status: { name: 'Fazendo', statusCategory: { key: 'indeterminate' } }, issuetype: { name: 'História', subtask: false },
      subtasks: [{ key: 'A-2', fields: { summary: 'Backend', status: { name: 'Feito', statusCategory: { key: 'done' } } } }, { key: 'A-3', fields: { summary: 'Tela' } }] } },
  ] });
  const [a2, a1] = parseJira(text, site).items;
  assert.strictEqual(a2.subtask, true);
  assert.strictEqual(a2.type, 'Subtarefa');
  assert.deepStrictEqual({ key: a2.parent.key, title: a2.parent.title, type: a2.parent.type, stage: a2.parent.stage, url: a2.parent.url },
    { key: 'A-1', title: 'Perfil', type: 'História', stage: 'doing', url: 'https://x.atlassian.net/browse/A-1' });
  assert.strictEqual(a1.subtask, false);
  assert.strictEqual(a1.parent, null);
  assert.deepStrictEqual(a1.subtasks.map(s => [s.key, s.stage]), [['A-2', 'done'], ['A-3', 'todo']]);
});

test('subtasks go under their story, which takes the place of the first of them', () => {
  const story = { conn: 'c', key: 'A-1', subtask: false, subtasks: [sub('A-2', 'done'), sub('A-3', 'doing'), sub('A-4', 'todo')] };
  const s3 = { conn: 'c', key: 'A-3', subtask: true, parent: { key: 'A-1' } };
  const s4 = { conn: 'c', key: 'A-4', subtask: true, parent: { key: 'A-1' } };
  const bug = { conn: 'c', key: 'B-9', subtask: false, subtasks: [] };
  const g = groupIssues([s3, bug, story, s4]);
  assert.deepStrictEqual(g.map(x => x.key), ['A-1', 'B-9']);
  assert.strictEqual(g[0].head, story);
  assert.deepStrictEqual(g[0].children, [s3, s4]);
  assert.deepStrictEqual([g[0].done, g[0].total], [1, 3]);
  assert.deepStrictEqual([g[1].head, g[1].children.length, g[1].total], [bug, 0, 0]);
});

test("a story that isn't yours comes from the subtask, with its subtasks when Jira gave them", () => {
  const p = { key: 'S-1', title: 'Split', subtasks: [sub('S-2', 'done'), sub('S-3', 'doing')] };
  const s3 = { conn: 'c', key: 'S-3', subtask: true, parent: p };
  const [g] = groupIssues([s3]);
  assert.strictEqual(g.head, null);
  assert.strictEqual(g.parent, p);
  assert.deepStrictEqual([g.done, g.total], [1, 2]);
  // without the parent's details, still grouped, with no progress
  const [g2] = groupIssues([{ conn: 'c', key: 'S-3', subtask: true, parent: { key: 'S-1' } }]);
  assert.deepStrictEqual([g2.key, g2.total], ['S-1', 0]);
});

test('same key in two connections stays apart; non-Jira items pass through', () => {
  const a = { conn: 'c1', key: 'X-1', subtask: true, parent: { key: 'X-0' } };
  const b = { conn: 'c2', key: 'X-1', subtask: true, parent: { key: 'X-0' } };
  const gh = { conn: 'g', key: 'repo#4' };
  const g = groupIssues([a, b, gh]);
  assert.strictEqual(g.length, 3);
  assert.strictEqual(g[2].head, gh);
});
