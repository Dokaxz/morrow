'use strict';
// Small i18n layer, gettext style: the Portuguese source text is the key and
// locales/en.js maps it to English. Missing keys fall back to Portuguese.
//   t('Nova nota')                      -> "New note"
//   t('{n} min atrás', { n: 5 })        -> "5 min ago"
//   tn(n, '{n} tarefa', '{n} tarefas')  -> picks singular/plural, then translates
// Used by the main process (main.js, reminder-core.js), by the integrations bundle
// (dist/integrations.js) and by the renderer bundle. The active language lives on
// globalThis so every bundled copy of this module shares it.
// `node scripts/i18n-check.mjs` lists keys that have no English translation.

const en = require('./locales/en.js');

const TABLES = { en };
const LANGS = ['pt-BR', 'en'];
const state = globalThis.__morrowI18n || (globalThis.__morrowI18n = { lang: 'pt-BR' });

// 'auto' (or anything unknown) follows the system: pt* -> Portuguese, everything else -> English
function resolveLang(pref, systemLocales) {
  if (LANGS.includes(pref)) return pref;
  const first = [].concat(systemLocales || []).find(Boolean) || '';
  return /^pt\b|^pt[-_]/i.test(first) ? 'pt-BR' : 'en';
}

function setLang(lang) { state.lang = lang === 'en' ? 'en' : 'pt-BR'; return state.lang; }
const getLang = () => state.lang;
// BCP 47 tag for Intl / toLocale*String
const locale = () => (state.lang === 'en' ? 'en-US' : 'pt-BR');

function fill(s, vars) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m)) : s;
}

function t(key, vars) {
  const table = TABLES[state.lang];
  const s = table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : key;
  return fill(s, vars);
}

// marks a Portuguese string as translatable without translating it now: the code keeps the
// Portuguese value as data (e.g. a PR status that is also a lookup key) and the screen shows t(value)
const N_ = s => s;

// a Portuguese value stored as data (PR/alert status marked with N_): "incidente SEV-2" keeps its suffix
function tv(value) {
  const s = String(value == null ? '' : value);
  const m = /^(incidente)( .+)$/.exec(s);
  return m ? t(m[1]) + m[2] : t(s);
}

function tn(n, one, other, vars) {
  return t(n === 1 ? one : other, { n, ...(vars || {}) });
}

// 'YYYY-MM-DD' -> 02/12/2026 (pt-BR) or 12/02/2026 (en)
function fmtDate(ymd, opts) {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return String(ymd || '');
  return new Date(y, m - 1, d).toLocaleDateString(locale(), opts || { day: '2-digit', month: '2-digit', year: 'numeric' });
}

module.exports = { t, tn, tv, N_, fmtDate, setLang, getLang, locale, resolveLang, LANGS };
