// Windows path helpers and file:// URLs
import { S } from './state.js';

// ---------------------------------------------------------------- caminhos (Windows)
export const lastSep = p => Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
export const dirname = p => p.slice(0, lastSep(p));
export const basename = p => p.slice(lastSep(p) + 1);
export const stripExt = n => n.replace(/\.(md|markdown|mdx)$/i, '');
export const isNote = p => /\.(md|markdown|mdx|txt)$/i.test(p);
export const trimSep = p => p.replace(/[\\/]+$/, '');
export const samePath = (a, b) => !!a && !!b && trimSep(a).toLowerCase() === trimSep(b).toLowerCase();
export const isInside = (child, parent) => !!child && !!parent && child.toLowerCase().startsWith(trimSep(parent).toLowerCase() + '\\');
export const relPath = p => (S.root && isInside(p, S.root) ? p.slice(trimSep(S.root).length + 1) : basename(p));
export function resolvePath(baseDir, rel) {
  const out = [];
  for (const seg of (baseDir + '\\' + rel).split(/[\\/]+/)) {
    if (seg === '..') out.pop();
    else if (seg && seg !== '.') out.push(seg);
  }
  return out.join('\\');
}
export function toFileUrl(p) {
  return 'file:///' + p.split(/[\\/]+/).map((seg, i) => (i === 0 && /^[a-z]:$/i.test(seg) ? seg : encodeURIComponent(seg))).join('/');
}
export const tryDecode = s => { try { return decodeURI(s); } catch { return s; } };
