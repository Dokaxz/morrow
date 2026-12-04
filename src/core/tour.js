'use strict';
// Where the first-run tour puts its balloon next to the highlighted element (pure geometry, no DOM).

// area shared by two boxes
function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// target: { x, y, w, h } of the element the balloon points at (or null)
// pop: { w, h } of the balloon; view: { w, h } of the window
// avoid: other highlighted boxes the balloon must not cover (a dialog, the screen that was opened)
// Returns { x, y, side, arrow }: side is where the balloon sits relative to the target
// ('right', 'left', 'bottom', 'top'), 'corner' when it had to go to a corner of the window
// (the one that covers the least), or 'center' when there is nothing to point at.
// arrow is the arrow's offset along the balloon's facing edge (null without an arrow).
function placeBalloon(target, pop, view, { gap = 12, margin = 12, arrowPad = 18, avoid = [] } = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  const others = avoid.filter(r => r && r.w > 0 && r.h > 0);
  const hasTarget = !!target && target.w > 0 && target.h > 0;
  if (!hasTarget && !others.length) {
    return { x: Math.round(Math.max(margin, (view.w - pop.w) / 2)), y: Math.round(Math.max(margin, (view.h - pop.h) / 2)), side: 'center', arrow: null };
  }
  const free = box => others.every(r => !overlap(box, r));
  if (hasTarget) {
    const cx = target.x + target.w / 2;
    const cy = target.y + target.h / 2;
    const room = {
      right: view.w - (target.x + target.w) - gap - margin,
      left: target.x - gap - margin,
      bottom: view.h - (target.y + target.h) - gap - margin,
      top: target.y - gap - margin,
    };
    for (const side of ['right', 'left', 'bottom', 'top']) {
      const across = side === 'right' || side === 'left';
      if (room[side] < (across ? pop.w : pop.h)) continue;
      let at;
      if (across) {
        // the balloon must also fit the window's height
        if (pop.h > view.h - 2 * margin) continue;
        const x = side === 'right' ? target.x + target.w + gap : target.x - gap - pop.w;
        const y = clamp(cy - pop.h / 2, margin, view.h - pop.h - margin);
        at = { x, y, side, arrow: clamp(cy - y, arrowPad, pop.h - arrowPad) };
      } else {
        if (pop.w > view.w - 2 * margin) continue;
        const y = side === 'bottom' ? target.y + target.h + gap : target.y - gap - pop.h;
        const x = clamp(cx - pop.w / 2, margin, view.w - pop.w - margin);
        at = { x, y, side, arrow: clamp(cx - x, arrowPad, pop.w - arrowPad) };
      }
      if (!free({ x: at.x, y: at.y, w: pop.w, h: pop.h })) continue;
      return { x: Math.round(at.x), y: Math.round(at.y), side, arrow: Math.round(at.arrow) };
    }
  }
  // no room beside the target: the corner of the window that hides the least of what is highlighted
  const lit = hasTarget ? [target, ...others] : others;
  const right = Math.max(margin, view.w - pop.w - margin);
  const bottom = Math.max(margin, view.h - pop.h - margin);
  const corners = [[right, bottom], [margin, bottom], [right, margin], [margin, margin]];
  let best = null;
  for (const [x, y] of corners) {
    const hidden = lit.reduce((n, r) => n + overlap({ x, y, w: pop.w, h: pop.h }, r), 0);
    if (!best || hidden < best.hidden) best = { x, y, hidden };
  }
  return { x: Math.round(best.x), y: Math.round(best.y), side: 'corner', arrow: null };
}

// the smallest box around several element boxes (the parts of one step), skipping hidden ones
function unionRect(rects) {
  const vis = rects.filter(r => r && r.w > 0 && r.h > 0);
  if (!vis.length) return null;
  const x = Math.min(...vis.map(r => r.x));
  const y = Math.min(...vis.map(r => r.y));
  const right = Math.max(...vis.map(r => r.x + r.w));
  const bottom = Math.max(...vis.map(r => r.y + r.h));
  return { x, y, w: right - x, h: bottom - y };
}

module.exports = { placeBalloon, unionRect, overlap };
