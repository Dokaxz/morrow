'use strict';
// Two changes to the same note at the same time: the person typing and something outside the editor
// (Claude, a sync app, another editor). All texts use \n.

// the smallest single change that turns a into b
function minimalChange(a, b) {
  let s = 0;
  const max = Math.min(a.length, b.length);
  while (s < max && a.charCodeAt(s) === b.charCodeAt(s)) s++;
  let e = 0;
  while (e < max - s && a.charCodeAt(a.length - 1 - e) === b.charCodeAt(b.length - 1 - e)) e++;
  return { from: s, to: a.length - e, insert: b.slice(s, b.length - e) };
}

// base: last text both sides had; mine: the editor; theirs: the disk.
// Returns the change to apply to `mine` so it has both, or null if they touch the same piece.
function mergeChange(base, mine, theirs) {
  const m = minimalChange(base, mine);
  const o = minimalChange(base, theirs);
  const shift = m.insert.length - (m.to - m.from);
  if (o.from === m.from && o.from === o.to && m.from === m.to) { // both only added text at the same place
    const sep = m.insert && !m.insert.endsWith('\n') && !o.insert.startsWith('\n') ? '\n' : '';
    const at = m.from + m.insert.length;
    return { from: at, to: at, insert: sep + o.insert };
  }
  if (o.to <= m.from) return o;
  if (o.from >= m.to) return { from: o.from + shift, to: o.to + shift, insert: o.insert };
  return null;
}

module.exports = { minimalChange, mergeChange };
