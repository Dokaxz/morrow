'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeChange } = require('../../src/core/merge');

const merged = (base, mine, theirs) => {
  const c = mergeChange(base, mine, theirs);
  return c && mine.slice(0, c.from) + c.insert + mine.slice(c.to);
};

test('changes in different places are both kept', () => {
  assert.equal(merged('a\nb\nc\n', 'a1\nb\nc\n', 'a\nb\nc\n- [ ] x\n'), 'a1\nb\nc\n- [ ] x\n');
  assert.equal(merged('a\nb\nc\n', 'a\nb\nc3\n', '- [ ] x\na\nb\nc\n'), '- [ ] x\na\nb\nc3\n');
});

test('both adding at the end keeps the two lines apart', () => {
  assert.equal(merged('a\n', 'a\ntyping', 'a\n- [ ] x\n'), 'a\ntyping\n- [ ] x\n');
  assert.equal(merged('a', 'a typing', 'a\n- [ ] x\n'), 'a typing\n- [ ] x\n');
});

test('changes to the same piece are not mixed', () => {
  assert.equal(mergeChange('hello world\n', 'hello there\n', 'hello moon\n'), null);
});
