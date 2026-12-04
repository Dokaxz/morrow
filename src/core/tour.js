'use strict';
// Where the first-run tour puts its balloon next to the highlighted element (pure geometry, no DOM).

// target: { x, y, w, h } of the highlighted element (or null for a centered step)
// pop: { w, h } of the balloon; view: { w, h } of the window
// Returns { x, y, side, arrow }: side is where the balloon sits relative to the target
// ('right', 'left', 'bottom', 'top' or 'center'), and arrow is the arrow's offset along the
// balloon's facing edge (null when centered).
function placeBalloon(target, pop, view, { gap = 12, margin = 12, arrowPad = 18 } = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  const center = () => ({ x: Math.round(Math.max(margin, (view.w - pop.w) / 2)), y: Math.round(Math.max(margin, (view.h - pop.h) / 2)), side: 'center', arrow: null });
  if (!target || !(target.w > 0) || !(target.h > 0)) return center();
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
    if (across) {
      // the balloon must also fit the window's height
      if (pop.h > view.h - 2 * margin) continue;
      const x = side === 'right' ? target.x + target.w + gap : target.x - gap - pop.w;
      const y = clamp(cy - pop.h / 2, margin, view.h - pop.h - margin);
      return { x: Math.round(x), y: Math.round(y), side, arrow: Math.round(clamp(cy - y, arrowPad, pop.h - arrowPad)) };
    }
    if (pop.w > view.w - 2 * margin) continue;
    const y = side === 'bottom' ? target.y + target.h + gap : target.y - gap - pop.h;
    const x = clamp(cx - pop.w / 2, margin, view.w - pop.w - margin);
    return { x: Math.round(x), y: Math.round(y), side, arrow: Math.round(clamp(cx - x, arrowPad, pop.w - arrowPad)) };
  }
  return center();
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

module.exports = { placeBalloon, unionRect };
