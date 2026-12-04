'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { placeBalloon, unionRect } = require('../../src/core/tour');

const view = { w: 1200, h: 800 };
const pop = { w: 340, h: 200 };

test('the balloon goes to the right of a sidebar item, centered on it', () => {
  const r = placeBalloon({ x: 60, y: 300, w: 240, h: 30 }, pop, view);
  assert.equal(r.side, 'right');
  assert.equal(r.x, 60 + 240 + 12);
  assert.equal(r.y, 315 - 100);
  assert.equal(r.arrow, 100);
});

test('near the bottom edge it is pushed up and the arrow still points at the item', () => {
  const r = placeBalloon({ x: 60, y: 740, w: 240, h: 30 }, pop, view);
  assert.equal(r.side, 'right');
  assert.equal(r.y, 800 - 200 - 12);
  assert.equal(r.arrow, 755 - r.y);
});

test('the arrow never leaves the balloon', () => {
  const r = placeBalloon({ x: 60, y: 2, w: 240, h: 8 }, pop, view);
  assert.equal(r.y, 12);
  assert.equal(r.arrow, 18);
});

test('with no room to the right it tries the left, then below, then above', () => {
  assert.equal(placeBalloon({ x: 900, y: 300, w: 200, h: 30 }, pop, view).side, 'left');
  const below = placeBalloon({ x: 100, y: 100, w: 1000, h: 40 }, pop, view);
  assert.equal(below.side, 'bottom');
  assert.equal(below.y, 152);
  assert.equal(placeBalloon({ x: 100, y: 500, w: 1000, h: 280 }, pop, view).side, 'top');
});

test('when nothing fits, or there is no target, the balloon is centered', () => {
  const small = { w: 560, h: 360 };
  assert.deepEqual(placeBalloon({ x: 0, y: 0, w: 560, h: 360 }, pop, small), { x: 110, y: 80, side: 'center', arrow: null });
  assert.equal(placeBalloon(null, pop, view).side, 'center');
  assert.equal(placeBalloon({ x: 10, y: 10, w: 0, h: 0 }, pop, view).side, 'center');
});

test('a step with several parts highlights the box around the visible ones', () => {
  assert.deepEqual(unionRect([{ x: 10, y: 100, w: 200, h: 30 }, { x: 10, y: 134, w: 220, h: 30 }, { x: 0, y: 0, w: 0, h: 0 }]), { x: 10, y: 100, w: 220, h: 64 });
  assert.equal(unionRect([null, { x: 1, y: 1, w: 0, h: 5 }]), null);
});
