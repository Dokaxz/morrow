'use strict';
// Pure helpers for app updates (no Electron, so they can be tested): the release notes shown in the
// update dialog and version comparison. Used by src/main/updater.js.

// What changed, as text, from the release notes (HTML). Since 0.15.2 each CHANGELOG section has the
// English part ("### New" / "### Fixes") first and the Portuguese part ("### Novidades" /
// "### Correções") last; the Portuguese part is last so apps up to 0.14 (which cut from the first
// "Novidades"/"Correções") show only Portuguese. Older releases have only one of the two.
function releaseNotesText(notes, lang = 'pt-BR') {
  let text = Array.isArray(notes) ? notes.map(n => n.note || '').join('\n') : String(notes || '');
  text = text.replace(/<h\d[^>]*>/gi, '\n\n### ').replace(/<\/h\d>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '- ').replace(/<\/li>/gi, '\n').replace(/<\/(ul|ol|p)>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)>/gi, '**').replace(/<\/(strong|b)>/gi, '**').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  text = text.replace(/(\*\*)?Full Changelog[\s\S]*$/i, '');
  const pt = text.search(/### (Novidades|Correções)/);
  const en = text.search(/### (New|Fixes)\b/);
  if (lang === 'en' && en >= 0) text = text.slice(en, pt > en ? pt : undefined);
  else if (pt >= 0) text = text.slice(pt);
  else if (en >= 0) text = text.slice(en);
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  return text.slice(0, 1200);
}

// '0.15.2' > '0.15.1'
function isNewer(a, b) {
  const pa = String(a || '').split('.').map(Number), pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

module.exports = { releaseNotesText, isNewer };
