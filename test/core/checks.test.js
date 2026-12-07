'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../../src/core/reminders/parse');

const NOTE = [
  '# Launch',
  '- [ ] Write the landing page',
  '- [/] Record the demo',
  '* [x] Pick the name',
  '1. [X] Buy the domain',
  '```',
  '- [ ] not a task, it is code',
  '```',
  '- [ ] Send the newsletter @2026-12-10 09:00',
  '- [] broken box',
].join('\n');

test('parseChecks reads every checkbox outside code, with its state', () => {
  const c = p.parseChecks(NOTE, 'C:/v/Launch.md');
  assert.deepEqual(c.map(x => [x.line, x.state]), [[1, 'todo'], [2, 'doing'], [3, 'done'], [4, 'done'], [8, 'todo']]);
  assert.equal(c[1].title, 'Record the demo');
  assert.equal(c[0].file, 'C:/v/Launch.md');
  assert.equal(c[0].raw, '- [ ] Write the landing page');
});

test('withState swaps only the checkbox mark', () => {
  assert.equal(p.withState('- [ ] Write it', 'doing'), '- [/] Write it');
  assert.equal(p.withState('  * [/] Write it [x]', 'done'), '  * [x] Write it [x]');
  assert.equal(p.withState('1. [x] Write it', 'todo'), '1. [ ] Write it');
});

test('a "[/]" task still counts as open, and is marked as in progress', () => {
  const tasks = p.parseTasks(NOTE, 'C:/v/Launch.md');
  const titles = tasks.map(x => x.title);
  assert.ok(titles.includes('Record the demo'));
  assert.ok(!titles.includes('Pick the name'));
  assert.equal(tasks.find(x => x.title === 'Record the demo').doing, true);
  assert.ok(!tasks.find(x => x.title === 'Write the landing page').doing);
});
