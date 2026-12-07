// Markdown -> HTML (markdown-it): wiki links, task boxes, reminder pills, frontmatter
import { markdown } from '@codemirror/lang-markdown';
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/common';
import core from '../../core/reminders/parse.js';
import { highlight } from './editor.js';
import { t } from '../../core/i18n/index.js';
import { esc } from '../lib/dom.js';
import { icoClock, svg } from '../lib/icons.js';
import { whenText } from '../reminders/data.js';

// ---------------------------------------------------------------- markdown -> HTML
export const md = new MarkdownIt({
  html: true,
  linkify: true,
  highlight(code, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try { return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value; } catch { /* sem cor */ }
    }
    return '';
  },
});

// [[Nota]], [[Nota|apelido]], ![[imagem.png]] (estilo Obsidian)
md.inline.ruler.before('link', 'wikilink', (state, silent) => {
  const src = state.src;
  const embed = src.charCodeAt(state.pos) === 0x21;
  const start = embed ? state.pos + 1 : state.pos;
  if (src.charCodeAt(start) !== 0x5b || src.charCodeAt(start + 1) !== 0x5b) return false;
  const end = src.indexOf(']]', start + 2);
  if (end < 0) return false;
  const inner = src.slice(start + 2, end);
  if (!inner.trim() || inner.includes('\n') || inner.includes('[')) return false;
  if (!silent) {
    const [target, alias = ''] = inner.split('|');
    const tok = state.push(embed ? 'wiki_embed' : 'wiki_link', '', 0);
    tok.meta = { target: target.trim(), alias: alias.trim() };
  }
  state.pos = end + 2;
  return true;
});
md.renderer.rules.wiki_link = (toks, i) => {
  const { target, alias } = toks[i].meta;
  return `<a class="wikilink" data-wikilink="${esc(target)}">${esc(alias || target.split('#')[0])}</a>`;
};
md.renderer.rules.wiki_embed = (toks, i) => {
  const { target, alias } = toks[i].meta;
  if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(target)) {
    const width = /^\d+$/.test(alias) ? ` width="${alias}"` : '';
    return `<img data-wiki-src="${esc(target)}" alt="${esc(/^\d+$/.test(alias) ? target : alias || target)}"${width}>`;
  }
  return `<a class="wikilink" data-wikilink="${esc(target)}">${esc(alias || target)}</a>`;
};

// - [ ] e - [x] viram caixinhas clicáveis; - [/] (fazendo) vira uma caixinha meio cheia
md.core.ruler.after('inline', 'task_lists', state => {
  const toks = state.tokens;
  for (let i = 2; i < toks.length; i++) {
    const inline = toks[i];
    if (inline.type !== 'inline' || toks[i - 1].type !== 'paragraph_open' || toks[i - 2].type !== 'list_item_open') continue;
    const first = inline.children && inline.children[0];
    const m = first && first.type === 'text' && /^\[([ xX/])\](?:\s|$)/.exec(first.content);
    if (!m) continue;
    first.content = first.content.slice(m[0].length);
    const box = new state.Token('html_inline', '', 0);
    const line = toks[i - 2].map ? toks[i - 2].map[0] : -1;
    box.content = m[1] === '/'
      ? `<span class="task doing" role="checkbox" aria-checked="mixed" tabindex="0" data-task-line="${line}" title="${esc(t('Fazendo'))}"></span>`
      : `<input type="checkbox" class="task" data-task-line="${line}"${m[1] === ' ' ? '' : ' checked'}>`;
    inline.children.unshift(box);
    toks[i - 2].attrJoin('class', 'task-item');
  }
});

// (@2026-12-02 14:30) vira uma etiqueta de lembrete na leitura
export const REM_RE = /\(@(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?\)/g;
md.core.ruler.after('task_lists', 'reminder_pills', state => {
  for (const tok of state.tokens) {
    if (tok.type !== 'inline' || !tok.children) continue;
    const kids = [];
    for (const ch of tok.children) {
      if (ch.type !== 'text' || ch.content.indexOf('(@') < 0) { kids.push(ch); continue; }
      let last = 0;
      let m;
      REM_RE.lastIndex = 0;
      while ((m = REM_RE.exec(ch.content))) {
        if (m.index > last) {
          const t0 = new state.Token('text', '', 0);
          t0.content = ch.content.slice(last, m.index);
          kids.push(t0);
        }
        const time = m[4] ? `${core.pad(+m[4])}:${m[5]}` : null;
        const at = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 9, m[4] ? +m[5] : 0).getTime();
        const pill = new state.Token('html_inline', '', 0);
        pill.content = `<span class="rem-pill${at < Date.now() ? ' past' : ''}">${icoClock} ${esc(whenText(at, time))}</span>`;
        kids.push(pill);
        last = m.index + m[0].length;
      }
      if (last < ch.content.length) {
        const t1 = new state.Token('text', '', 0);
        t1.content = ch.content.slice(last);
        kids.push(t1);
      }
    }
    tok.children = kids;
  }
});

// linha de origem em cada bloco, para sincronizar a rolagem
md.core.ruler.push('source_lines', state => {
  for (const tok of state.tokens) {
    if (tok.map && (tok.nesting === 1 || tok.type === 'fence' || tok.type === 'hr' || tok.type === 'code_block')) {
      tok.attrSet('data-line', String(tok.map[0]));
    }
  }
});

// cabeçalho técnico (--- ... ---) some na leitura; as linhas viram vazias para manter a numeração
export function hideFrontmatter(src) {
  if (!/^---\r?\n/.test(src)) return src;
  const lines = src.split('\n');
  for (let i = 1; i < Math.min(lines.length, 60); i++) {
    if (/^---\s*$/.test(lines[i])) {
      for (let k = 0; k <= i; k++) lines[k] = '';
      return lines.join('\n');
    }
  }
  return src;
}
