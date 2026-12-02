import { EditorView, keymap, drawSelection, dropCursor, placeholder, ViewPlugin, Decoration, MatchDecorator } from '@codemirror/view';
import { EditorState, EditorSelection, Annotation, Transaction, RangeSetBuilder } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { syntaxHighlighting, HighlightStyle, indentOnInput, syntaxTree } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import core from '../core/reminders/parse.js';
import { THEMES as THEME_LIST, themeById, themeVars } from './themes.js';
import { t, tn, tv, N_, setLang, getLang, locale, fmtDate } from '../core/i18n/index.js';

const api = window.notas;
// language first: everything below builds text with t()
setLang(api.lang);
document.documentElement.lang = getLang();
// index.html is written in Portuguese: translate its text and titles/placeholders in place
(function translateStatic() {
  if (getLang() === 'pt-BR') return;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const key = n.nodeValue.trim();
    if (!key || n.parentElement.closest('kbd, code, script')) continue;
    const tr = t(key);
    if (tr !== key) n.nodeValue = n.nodeValue.replace(key, tr);
  }
  for (const el of document.querySelectorAll('[title], [placeholder], [alt]')) {
    for (const attr of ['title', 'placeholder', 'alt']) {
      const v = el.getAttribute(attr);
      if (v && t(v) !== v) el.setAttribute(attr, t(v));
    }
  }
})();
const $ = sel => document.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- ícones
const svg = (body, size = 16) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const I = {
  newNote: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>'),
  newFolder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', 15),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 15),
  chev: svg('<path d="m9 6 6 6-6 6"/>', 13),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 15),
  textSearch: svg('<path d="M4 6h10M4 12h6M4 18h6"/><circle cx="16.5" cy="15.5" r="3.5"/><path d="m21 20-2-2"/>'),
  sidebar: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  auto: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', 26),
};
// ícones pequenos que vão no meio do texto (lembrete, repetição)
const icoClock = svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 12).replace('<svg ', '<svg class="ico-inline" ');
const icoRepeat = svg('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>', 12).replace('<svg ', '<svg class="ico-inline" ');

// ---------------------------------------------------------------- caminhos (Windows)
const lastSep = p => Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
const dirname = p => p.slice(0, lastSep(p));
const basename = p => p.slice(lastSep(p) + 1);
const stripExt = n => n.replace(/\.(md|markdown|mdx)$/i, '');
const isNote = p => /\.(md|markdown|mdx|txt)$/i.test(p);
const trimSep = p => p.replace(/[\\/]+$/, '');
const samePath = (a, b) => !!a && !!b && trimSep(a).toLowerCase() === trimSep(b).toLowerCase();
const isInside = (child, parent) => !!child && !!parent && child.toLowerCase().startsWith(trimSep(parent).toLowerCase() + '\\');
const relPath = p => (S.root && isInside(p, S.root) ? p.slice(trimSep(S.root).length + 1) : basename(p));
function resolvePath(baseDir, rel) {
  const out = [];
  for (const seg of (baseDir + '\\' + rel).split(/[\\/]+/)) {
    if (seg === '..') out.pop();
    else if (seg && seg !== '.') out.push(seg);
  }
  return out.join('\\');
}
function toFileUrl(p) {
  return 'file:///' + p.split(/[\\/]+/).map((seg, i) => (i === 0 && /^[a-z]:$/i.test(seg) ? seg : encodeURIComponent(seg))).join('/');
}
const tryDecode = s => { try { return decodeURI(s); } catch { return s; } };

// ---------------------------------------------------------------- estado
const S = {
  root: null,
  tree: [],
  file: null,
  eol: '\n',
  saved: '',
  dirty: false,
  mode: 'edit',
  expanded: new Set(),
  memory: new Map(),
  config: {},
};

// ---------------------------------------------------------------- markdown -> HTML
const md = new MarkdownIt({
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

// - [ ] e - [x] viram caixinhas clicáveis
md.core.ruler.after('inline', 'task_lists', state => {
  const toks = state.tokens;
  for (let i = 2; i < toks.length; i++) {
    const inline = toks[i];
    if (inline.type !== 'inline' || toks[i - 1].type !== 'paragraph_open' || toks[i - 2].type !== 'list_item_open') continue;
    const first = inline.children && inline.children[0];
    const m = first && first.type === 'text' && /^\[([ xX])\](?:\s|$)/.exec(first.content);
    if (!m) continue;
    first.content = first.content.slice(m[0].length);
    const box = new state.Token('html_inline', '', 0);
    const line = toks[i - 2].map ? toks[i - 2].map[0] : -1;
    box.content = `<input type="checkbox" class="task" data-task-line="${line}"${m[1] === ' ' ? '' : ' checked'}>`;
    inline.children.unshift(box);
    toks[i - 2].attrJoin('class', 'task-item');
  }
});

// (@2026-12-02 14:30) vira uma etiqueta de lembrete na leitura
const REM_RE = /\(@(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?\)/g;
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

// ---------------------------------------------------------------- editor
const External = Annotation.define();

const highlight = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.6em', fontWeight: '700', color: 'var(--text-strong)', letterSpacing: '-.02em' },
  { tag: tags.heading2, fontSize: '1.35em', fontWeight: '700', color: 'var(--text-strong)', letterSpacing: '-.011em' },
  { tag: tags.heading3, fontSize: '1.15em', fontWeight: '700', color: 'var(--text-strong)' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: '700', color: 'var(--text-strong)' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', opacity: '.7' },
  { tag: tags.link, color: 'var(--accent)' },
  { tag: tags.url, color: 'var(--muted)', textDecoration: 'underline' },
  { tag: tags.monospace, fontFamily: 'var(--mono)', fontSize: '.9em', color: 'var(--code)' },
  { tag: tags.quote, color: 'var(--muted)', fontStyle: 'italic' },
  { tag: [tags.processingInstruction, tags.meta, tags.contentSeparator], color: 'var(--faint)' },
  { tag: tags.keyword, color: 'var(--syn-keyword)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--syn-string)' },
  { tag: tags.comment, color: 'var(--faint)', fontStyle: 'italic' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--syn-number)' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--syn-func)' },
  { tag: [tags.typeName, tags.className], color: 'var(--syn-type)' },
]);

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: 'var(--editor-size)', color: 'var(--text)', backgroundColor: 'transparent' },
  '.cm-scroller': { fontFamily: 'var(--prose)', lineHeight: '1.7', overflow: 'auto' },
  '.cm-content': { maxWidth: 'var(--content-w)', margin: '0 auto', padding: '32px 28px 40vh', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'var(--selection) !important' },
  '.cm-selectionMatch': { backgroundColor: 'var(--hover)' },
  '.cm-searchMatch': { backgroundColor: 'var(--highlight)', borderRadius: '2px' },
  '.cm-searchMatch-selected': { backgroundColor: 'var(--highlight)', outline: '2px solid var(--warning-solid)' },
  '.cm-panels': { backgroundColor: 'var(--side)', color: 'var(--text)' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--divider)' },
  '.cm-panel.cm-search': { fontFamily: 'var(--ui)', padding: '8px 12px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' },
  '.cm-panel.cm-search input, .cm-panel.cm-search button, .cm-panel.cm-search label': { fontFamily: 'var(--ui)', fontSize: 'var(--fs-sm)', margin: '0' },
  '.cm-panel.cm-search label': { color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' },
  '.cm-panel.cm-search [name=close]': { color: 'var(--muted)', fontSize: '16px', padding: '0 4px' },
  '.cm-textfield': { border: '1px solid var(--control-border)', borderRadius: 'var(--r-sm)', background: 'var(--bg)', color: 'var(--text)', height: 'var(--ctrl-sm)', padding: '0 8px', outline: 'none' },
  '.cm-textfield:focus': { borderColor: 'var(--focus)', boxShadow: '0 0 0 3px var(--active)' },
  '.cm-button': { backgroundImage: 'none', background: 'var(--panel)', border: '1px solid var(--border-strong)', borderRadius: 'var(--r-sm)', color: 'var(--text)', height: 'var(--ctrl-sm)', padding: '0 10px', cursor: 'pointer' },
  '.cm-button:hover': { borderColor: 'var(--control-border)' },
  '.cm-placeholder': { color: 'var(--faint)' },
  '.cm-reminder': { color: 'var(--accent)', backgroundColor: 'var(--active)', borderRadius: 'var(--r-xs)', padding: '1px 3px', fontSize: '.9em' },
  '.cm-line.cm-codeline': { fontFamily: 'var(--mono)', fontSize: '.84em', lineHeight: '1.65', backgroundColor: 'var(--code-bg)', padding: '0 14px' },
  '.cm-line.cm-codeline-first': { borderRadius: '8px 8px 0 0', paddingTop: '4px' },
  '.cm-line.cm-codeline-last': { borderRadius: '0 0 8px 8px', paddingBottom: '4px' },
});

// blocos de código (``` e indentados) ganham fonte monoespaçada e fundo no editor
const codeLine = Decoration.line({ class: 'cm-codeline' });
const codeFirst = Decoration.line({ class: 'cm-codeline cm-codeline-first' });
const codeLast = Decoration.line({ class: 'cm-codeline cm-codeline-last' });
function codeBlockDecos(v) {
  const b = new RangeSetBuilder();
  const doc = v.state.doc;
  for (const { from, to } of v.visibleRanges) {
    syntaxTree(v.state).iterate({
      from, to,
      enter(node) {
        if (node.name !== 'FencedCode' && node.name !== 'CodeBlock') return;
        const first = doc.lineAt(node.from).number;
        const last = doc.lineAt(node.to).number;
        for (let n = first; n <= last; n++) {
          const ln = doc.line(n);
          if (ln.to < from || ln.from > to) continue;
          b.add(ln.from, ln.from, n === first ? codeFirst : n === last ? codeLast : codeLine);
        }
        return false;
      },
    });
  }
  return b.finish();
}
const codeBlocks = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = codeBlockDecos(v); }
  update(u) {
    if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = codeBlockDecos(u.view);
  }
}, { decorations: p => p.decorations });

// frontmatter (YAML entre --- no começo da nota) aparece como um bloco discreto, em fonte mono.
// Sem isso, o Markdown lê "chave: valor" seguido de --- como título. Só muda a aparência.
const fmLine = Decoration.line({ class: 'cm-frontmatter' });
const fmFirst = Decoration.line({ class: 'cm-frontmatter cm-frontmatter-first' });
const fmLast = Decoration.line({ class: 'cm-frontmatter cm-frontmatter-last' });
function frontmatterEnd(doc) {
  if (doc.lines < 2 || doc.line(1).text.trimEnd() !== '---') return 0;
  const max = Math.min(doc.lines, 80);
  for (let n = 2; n <= max; n++) {
    const tx = doc.line(n).text.trimEnd();
    if (tx === '---' || tx === '...') return n;
  }
  return 0;
}
function frontmatterDecos(state) {
  const end = frontmatterEnd(state.doc);
  const b = new RangeSetBuilder();
  for (let n = 1; n <= end; n++) b.add(state.doc.line(n).from, state.doc.line(n).from, n === 1 ? fmFirst : n === end ? fmLast : fmLine);
  return b.finish();
}
const frontmatter = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = frontmatterDecos(v.state); }
  update(u) { if (u.docChanged) this.decorations = frontmatterDecos(u.state); }
}, { decorations: p => p.decorations });

// (@data hora) 🔁 ... aparece como etiqueta no editor
const reminderMatcher = new MatchDecorator({
  regexp: /\(@\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2})?\)(?:\s*🔁[^\n(]*)?/gu,
  decoration: Decoration.mark({ class: 'cm-reminder' }),
});
const reminderMarks = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = reminderMatcher.createDeco(v); }
  update(u) { this.decorations = reminderMatcher.updateDeco(u, this.decorations); }
}, { decorations: p => p.decorations });

function wrapWith(mark) {
  return v => {
    const tr = v.state.changeByRange(range => {
      const doc = v.state.doc;
      const before = doc.sliceString(range.from - mark.length, range.from);
      const after = doc.sliceString(range.to, range.to + mark.length);
      if (before === mark && after === mark) {
        return {
          changes: [{ from: range.from - mark.length, to: range.from }, { from: range.to, to: range.to + mark.length }],
          range: EditorSelection.range(range.from - mark.length, range.to - mark.length),
        };
      }
      return {
        changes: [{ from: range.from, insert: mark }, { from: range.to, insert: mark }],
        range: EditorSelection.range(range.from + mark.length, range.to + mark.length),
      };
    });
    v.dispatch(v.state.update(tr, { scrollIntoView: true, userEvent: 'input' }));
    return true;
  };
}

function insertLink(v) {
  const r = v.state.selection.main;
  const text = v.state.sliceDoc(r.from, r.to);
  if (/^https?:\/\/\S+$/.test(text)) {
    v.dispatch({ changes: { from: r.from, to: r.to, insert: `[](${text})` }, selection: { anchor: r.from + 1 } });
  } else {
    const at = r.from + text.length + 3;
    v.dispatch({ changes: { from: r.from, to: r.to, insert: `[${text}](url)` }, selection: text ? { anchor: at, head: at + 3 } : { anchor: r.from + 1 } });
  }
  return true;
}

const URL_RE = /^https?:\/\/\S+$/;
const editorEvents = EditorView.domEventHandlers({
  paste(e, v) {
    const items = [...(e.clipboardData?.items || [])];
    const img = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
    if (img && S.file) {
      e.preventDefault();
      insertImage(img.getAsFile(), null);
      return true;
    }
    const text = (e.clipboardData?.getData('text/plain') || '').trim();
    const r = v.state.selection.main;
    if (!r.empty && URL_RE.test(text) && !v.state.sliceDoc(r.from, r.to).includes('\n')) {
      e.preventDefault();
      v.dispatch({ changes: { from: r.from, to: r.to, insert: `[${v.state.sliceDoc(r.from, r.to)}](${text})` }, userEvent: 'input.paste' });
      return true;
    }
    return false;
  },
  drop(e, v) {
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return false;
    const note = files.map(f => api.pathForFile(f)).find(p => p && isNote(p));
    if (note) { e.preventDefault(); openAnyFile(note); return true; }
    const imgs = files.filter(f => f.type.startsWith('image/'));
    if (imgs.length && S.file) {
      e.preventDefault();
      const pos = v.posAtCoords({ x: e.clientX, y: e.clientY }) ?? v.state.selection.main.head;
      (async () => { for (const f of imgs.reverse()) await insertImage(f, pos); })();
      return true;
    }
    return false;
  },
});

const extensions = [
  history(),
  drawSelection(),
  dropCursor(),
  indentOnInput(),
  highlightSelectionMatches(),
  search({ top: true }),
  markdown({ base: markdownLanguage, codeLanguages: languages }),
  syntaxHighlighting(highlight),
  codeBlocks,
  frontmatter,
  reminderMarks,
  EditorView.lineWrapping,
  theme,
  placeholder(t('Comece a escrever…')),
  EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'on', autocapitalize: 'on' }),
  keymap.of([
    { key: 'Mod-b', run: wrapWith('**') },
    { key: 'Mod-i', run: wrapWith('*') },
    { key: 'Mod-Shift-x', run: wrapWith('~~') },
    { key: 'Mod-`', run: wrapWith('`') },
    { key: 'Mod-k', run: insertLink },
    { key: 'Mod-s', run: () => { save(); return true; } },
    ...searchKeymap,
    ...historyKeymap,
    indentWithTab,
    ...defaultKeymap,
  ]),
  editorEvents,
  EditorView.updateListener.of(u => {
    if (!u.docChanged || !S.file) return;
    if (u.transactions.some(tr => tr.annotation(External))) return;
    S.dirty = true;
    setStatus('dirty');
    scheduleSave();
    schedulePreview();
    scheduleWords();
  }),
];

const view = new EditorView({ parent: $('#editor'), state: EditorState.create({ doc: '', extensions }) });

// clicar nas margens laterais também posiciona o cursor
view.scrollDOM.addEventListener('mousedown', e => {
  if (e.target !== view.scrollDOM || e.button !== 0) return;
  const rect = view.contentDOM.getBoundingClientRect();
  const x = Math.min(Math.max(e.clientX, rect.left + 30), rect.right - 30);
  const pos = view.posAtCoords({ x, y: e.clientY }) ?? view.state.doc.length;
  e.preventDefault();
  view.dispatch({ selection: { anchor: pos } });
  view.focus();
});
view.scrollDOM.addEventListener('scroll', () => {
  if (S.mode === 'split') requestAnimationFrame(() => syncPreviewTo(editorTopLine()));
});

const getContent = () => {
  const text = view.state.doc.toString();
  return S.eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
};

async function insertImage(file, at) {
  if (!file || !S.file) return;
  const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rel = await api.saveImage(S.file, ext, bytes);
    const text = `![](${rel.replace(/ /g, '%20')})`;
    const sel = view.state.selection.main;
    const from = at ?? sel.from;
    const to = at ?? sel.to;
    view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input.paste' });
    view.focus();
  } catch (err) {
    toast(t('Não consegui salvar a imagem: {error}', { error: errMsg(err) }));
  }
}

// ---------------------------------------------------------------- salvar
let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 600);
}
async function save() {
  clearTimeout(saveTimer);
  if (!S.file || !S.dirty) return;
  const file = S.file;
  const content = getContent();
  setStatus('saving');
  try {
    await api.write(file, content);
    if (S.file !== file) return;
    S.saved = content;
    S.dirty = getContent() !== content;
    setStatus(S.dirty ? 'dirty' : 'saved');
  } catch (err) {
    setStatus('error');
    toast(t('Erro ao salvar: {error}', { error: errMsg(err) }));
  }
}
window.addEventListener('beforeunload', () => {
  if (S.file && S.dirty) api.writeSync(S.file, getContent());
});
window.addEventListener('blur', () => save());

function setStatus(kind) {
  const el = $('#status');
  el.className = kind;
  el.textContent = { saved: t('Salvo'), dirty: t('Editando'), saving: t('Salvando…'), error: t('Não salvou') }[kind] || '';
}

let wordsTimer = null;
function scheduleWords() {
  clearTimeout(wordsTimer);
  wordsTimer = setTimeout(updateWords, 250);
}
function updateWords() {
  if (!S.file) { $('#words').textContent = ''; return; }
  const text = view.state.doc.toString();
  const words = (text.match(/[^\s#*_>`~\-|[\]()]+/g) || []).length;
  const mins = Math.max(1, Math.round(words / 220));
  $('#words').textContent = t('{words} palavras · {chars} caracteres · {mins} min de leitura', { words: words.toLocaleString(locale()), chars: text.length.toLocaleString(locale()), mins });
}

// ---------------------------------------------------------------- abrir / fechar
const detectEol = s => (s.includes('\r\n') ? '\r\n' : '\n');

function rememberView() {
  if (!S.file) return;
  S.memory.set(S.file.toLowerCase(), { anchor: view.state.selection.main.anchor, head: view.state.selection.main.head, top: view.scrollDOM.scrollTop });
}

async function openFile(p, opts = {}) {
  if (!p) return;
  if (S.view !== 'notes') setView('notes');
  // abrir uma nota de outra empresa troca a área junto
  if (S.area && !inArea(p)) await setArea(areaOf(p), { open: false });
  if (samePath(p, S.file)) {
    if (opts.line != null) gotoLine(opts.line, opts.query);
    return;
  }
  await save();
  let content;
  try { content = await api.read(p); } catch (err) {
    toast(t('Não consegui abrir: {error}', { error: errMsg(err) }));
    return;
  }
  rememberView();
  S.file = p;
  S.eol = detectEol(content);
  S.saved = content;
  S.dirty = false;
  view.setState(EditorState.create({ doc: content.replace(/\r\n/g, '\n'), extensions }));
  document.body.classList.remove('no-file');
  setStatus('saved');
  updateTitle();
  expandTo(p);
  renderTree();
  updateWords();
  renderPreview();
  rememberLastFile();

  const mem = S.memory.get(p.toLowerCase());
  if (opts.line != null) {
    gotoLine(opts.line, opts.query);
  } else if (mem) {
    const len = view.state.doc.length;
    view.dispatch({ selection: { anchor: Math.min(mem.anchor, len), head: Math.min(mem.head, len) } });
    requestAnimationFrame(() => { view.scrollDOM.scrollTop = mem.top; });
  } else if (opts.cursorEnd) {
    view.dispatch({ selection: { anchor: view.state.doc.length } });
  }
  $('#preview').scrollTop = 0;
  if (S.mode !== 'read') view.focus();
}

function closeFile() {
  rememberView();
  S.file = null;
  S.dirty = false;
  view.setState(EditorState.create({ doc: '', extensions }));
  document.body.classList.add('no-file');
  setStatus('');
  updateTitle();
  renderTree();
  updateWords();
  $('#preview').innerHTML = '';
}

function rememberLastFile() {
  if (!S.root) return;
  S.config.lastFiles = { ...(S.config.lastFiles || {}), [S.root.toLowerCase()]: S.file };
  api.setConfig('lastFiles', S.config.lastFiles);
}

async function openAnyFile(p) {
  if (S.root && isInside(p, S.root)) return openFile(p);
  await save();
  await api.openOutside(p);
}

function gotoLine(line0, query) {
  if (S.mode === 'read') setMode('edit');
  const doc = view.state.doc;
  const line = doc.line(Math.min(Math.max(1, line0 + 1), doc.lines));
  let from = line.from;
  let to = line.from;
  if (query) {
    const i = line.text.toLowerCase().indexOf(query.toLowerCase());
    if (i >= 0) { from = line.from + i; to = from + query.length; }
  }
  view.dispatch({ selection: { anchor: from, head: to }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
  view.focus();
}

function updateTitle() {
  if (S.view === 'calendar' || S.view === 'today') {
    const label = S.view === 'today' ? t('Hoje') : t('Calendário');
    $('#crumb').textContent = S.area ? S.area.name + ' / ' : '';
    $('#title').textContent = label;
    document.title = `${label} — Morrow`;
    return;
  }
  if (!S.file) {
    $('#crumb').textContent = '';
    $('#title').textContent = '';
    document.title = 'Morrow';
    return;
  }
  const parts = relPath(S.file).split('\\');
  const name = stripExt(parts.pop());
  $('#crumb').textContent = parts.length ? parts.join(' / ') + ' / ' : '';
  $('#title').textContent = name;
  document.title = `${name} — Morrow`;
}

// ---------------------------------------------------------------- leitura
let previewTimer = null;
function schedulePreview() {
  if (S.mode === 'edit') return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview, 120);
}

function renderPreview() {
  clearTimeout(previewTimer);
  const pv = $('#preview');
  if (!S.file || S.mode === 'edit') return;
  const top = pv.scrollTop;
  const html = DOMPurify.sanitize(md.render(hideFrontmatter(view.state.doc.toString())), { FORBID_TAGS: ['style', 'form'] });
  pv.innerHTML = `<div class="md-inner">${html}</div>`;
  const baseDir = dirname(S.file);
  for (const img of pv.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    setImage(img, /^(https?:|data:|file:|blob:)/i.test(src) ? src : toFileUrl(resolvePath(baseDir, tryDecode(src.split('#')[0]))));
  }
  for (const img of pv.querySelectorAll('img[data-wiki-src]')) {
    const name = img.dataset.wikiSrc;
    const known = wikiImages.get(name.toLowerCase() + '|' + baseDir);
    if (known) { setImage(img, known); continue; }
    api.findFile(name, baseDir).then(p => {
      if (!p) { img.alt = t('Imagem não encontrada: {name}', { name }); return; }
      wikiImages.set(name.toLowerCase() + '|' + baseDir, toFileUrl(p));
      setImage(img, toFileUrl(p));
    });
  }
  for (const a of pv.querySelectorAll('a.wikilink')) {
    if (!findNoteByLink(a.dataset.wikilink)) a.classList.add('missing');
  }
  pv.scrollTop = top;
  if (S.mode === 'split') syncPreviewTo(editorTopLine());
}

// o tamanho de cada imagem fica guardado para a leitura não pular a cada tecla
const imgSizes = new Map();
const wikiImages = new Map();
function setImage(img, url) {
  const size = imgSizes.get(url);
  if (size && !img.hasAttribute('width')) {
    img.setAttribute('width', size.w);
    img.setAttribute('height', size.h);
  }
  if (!size) img.addEventListener('load', () => imgSizes.set(url, { w: img.naturalWidth, h: img.naturalHeight }), { once: true });
  if (img.src !== url) img.src = url;
}

function editorTopLine() {
  const h = view.scrollDOM.getBoundingClientRect().top - view.documentTop;
  if (h <= 0) return 0;
  const block = view.lineBlockAtHeight(h);
  const line = view.state.doc.lineAt(block.from).number - 1;
  return line + Math.min(1, Math.max(0, (h - block.top) / Math.max(1, block.height)));
}

function syncPreviewTo(lineF) {
  const pv = $('#preview');
  if (lineF <= 0) { pv.scrollTop = 0; return; }
  const els = pv.querySelectorAll('[data-line]');
  if (!els.length) return;
  const base = pv.getBoundingClientRect().top - pv.scrollTop;
  const y = el => el.getBoundingClientRect().top - base;
  let prev = null;
  let next = null;
  for (const el of els) {
    if (+el.dataset.line <= lineF) prev = el;
    else { next = el; break; }
  }
  if (!prev) { pv.scrollTop = 0; return; }
  const l0 = +prev.dataset.line;
  const y0 = y(prev);
  const l1 = next ? +next.dataset.line : view.state.doc.lines;
  const y1 = next ? y(next) : pv.scrollHeight;
  pv.scrollTop = y0 + (y1 - y0) * ((lineF - l0) / Math.max(1, l1 - l0)) - 32;
}

function previewTopLine() {
  const pv = $('#preview');
  const top = pv.getBoundingClientRect().top + 8;
  for (const el of pv.querySelectorAll('[data-line]')) {
    if (el.getBoundingClientRect().bottom > top) return +el.dataset.line;
  }
  return 0;
}

function toggleTask(line0) {
  if (line0 < 0 || line0 >= view.state.doc.lines) return;
  const ln = view.state.doc.line(line0 + 1);
  const m = /^((?:\s*>)*\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/.exec(ln.text);
  if (!m) return;
  const pos = ln.from + m[1].length + 1;
  view.dispatch({ changes: { from: pos, to: pos + 1, insert: m[2] === ' ' ? 'x' : ' ' } });
  renderPreview();
}

function findNoteByLink(target) {
  const name = target.split('#')[0].trim().replace(/\\/g, '/').toLowerCase();
  if (!name) return S.file;
  const files = flatFiles();
  const withExt = isNote(name) ? name : null;
  const matches = files.filter(f => {
    const r = relPath(f).replace(/\\/g, '/').toLowerCase();
    const cand = withExt ? r : stripExt(r);
    return cand === name || cand.endsWith('/' + name);
  });
  if (matches.length < 2 || !S.file) return matches[0] || null;
  // várias notas com o mesmo nome (ex.: um Lembretes.md por empresa): a da mesma área e mais perto ganha
  const here = areaOf(S.file);
  const common = f => { const a = dirname(f).toLowerCase(); const b = dirname(S.file).toLowerCase(); let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  return matches.sort((x, y) => ((areaOf(y) === here) - (areaOf(x) === here)) || common(y) - common(x))[0];
}

async function openWikiLink(target) {
  const found = findNoteByLink(target);
  if (found) return openFile(found);
  const name = target.split('#')[0].trim();
  if (!name || !S.root) return;
  try {
    const p = await api.createFile(S.root, name, `# ${basename(name)}\n\n`);
    await refreshTree();
    await openFile(p, { cursorEnd: true });
    toast(t('Nota criada: {name}', { name: basename(name) }));
  } catch (err) { toast(errMsg(err)); }
}

$('#preview').addEventListener('click', e => {
  const box = e.target.closest('input.task');
  if (box) { e.preventDefault(); toggleTask(+box.dataset.taskLine); return; }
  const a = e.target.closest('a');
  if (!a) return;
  e.preventDefault();
  if (a.dataset.wikilink) { openWikiLink(a.dataset.wikilink); return; }
  const href = a.getAttribute('href') || '';
  if (/^(https?:|mailto:)/i.test(href)) { api.openLink(href); return; }
  if (href.startsWith('#')) {
    const id = tryDecode(href.slice(1)).toLowerCase();
    const h = [...$('#preview').querySelectorAll('h1,h2,h3,h4,h5,h6')].find(x => slug(x.textContent) === slug(id));
    if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const path = tryDecode(href.split('#')[0]);
  if (!path || !S.file) return;
  const target = /^[a-z]:[\\/]/i.test(path) ? path : resolvePath(dirname(S.file), path);
  if (isNote(target)) openAnyFile(target);
  else api.openPath(target).catch(err => toast(errMsg(err)));
});
$('#preview').addEventListener('dblclick', e => {
  if (S.mode !== 'read') return;
  const el = e.target.closest('[data-line]');
  if (el) gotoLine(+el.dataset.line);
});
const slug = s => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');

// ---------------------------------------------------------------- modos
function setMode(m, persist = true) {
  const prev = S.mode;
  const fromLine = prev === 'read' ? previewTopLine() : (S.file ? editorTopLine() : 0);
  S.mode = m;
  document.body.classList.remove('mode-edit', 'mode-split', 'mode-read');
  document.body.classList.add('mode-' + m);
  for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === m);
  if (persist) api.setConfig('mode', m);
  if (!S.file) return;
  if (m !== 'edit') renderPreview();
  requestAnimationFrame(() => {
    view.requestMeasure();
    if (m !== 'edit') syncPreviewTo(fromLine);
    if (prev === 'read' && m !== 'read') {
      const ln = view.state.doc.line(Math.min(Math.floor(fromLine) + 1, view.state.doc.lines));
      view.dispatch({ effects: EditorView.scrollIntoView(ln.from, { y: 'start', yMargin: 32 }) });
    }
    if (m !== 'read') view.focus();
  });
}

// ---------------------------------------------------------------- árvore
function flatFiles(nodes = S.tree, out = []) {
  for (const n of nodes) {
    if (n.type === 'dir') flatFiles(n.children, out);
    else out.push(n.path);
  }
  return out;
}

function expandTo(p) {
  if (!S.root) return;
  let d = dirname(p);
  let changed = false;
  while (isInside(d, S.root)) {
    if (!S.expanded.has(d.toLowerCase())) { S.expanded.add(d.toLowerCase()); changed = true; }
    d = dirname(d);
  }
  if (changed) saveExpanded();
}

let expandedTimer = null;
function saveExpanded() {
  clearTimeout(expandedTimer);
  expandedTimer = setTimeout(() => {
    if (!S.root) return;
    S.config.expanded = { ...(S.config.expanded || {}), [S.root.toLowerCase()]: [...S.expanded] };
    api.setConfig('expanded', S.config.expanded);
  }, 400);
}

function renderTree() {
  const el = $('#tree');
  el.innerHTML = '';
  if (!S.root) return;
  const total = flatFiles().filter(f => inArea(f)).length;
  $('#note-count').textContent = tn(total, '{n} nota', '{n} notas');
  // com uma área escolhida, a árvore começa dentro da pasta dela
  const nodes = S.area ? ((findNode(S.tree, areaPath(S.area)) || {}).children || []) : S.tree;
  if (!nodes.length) {
    el.innerHTML = `<div class="tree-empty">${S.area ? t('Nada em {area} ainda.', { area: esc(S.area.name) }) : t('Pasta vazia.')}<br>${t('Crie a primeira nota com Ctrl+N.')}</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      const row = document.createElement('div');
      row.className = 'row ' + n.type;
      row.dataset.path = n.path;
      row.dataset.type = n.type;
      row.draggable = true;
      row.style.paddingLeft = 8 + depth * 14 + 'px';
      if (n.type === 'dir') {
        const open = S.expanded.has(n.path.toLowerCase());
        if (open) row.classList.add('open');
        row.innerHTML = `<span class="chev">${I.chev}</span><span class="ico">${I.folder}</span><span class="name"></span>`;
        const area = depth === 0 && !S.area ? S.areas.find(a => samePath(areaPath(a), n.path)) : null;
        if (area) {
          row.classList.add('area');
          row.style.setProperty('--c', area.color);
          if (area.image) row.querySelector('.ico').innerHTML = areaMark(area, 'mark tree');
        }
        row.querySelector('.name').textContent = area ? area.name : n.name;
        frag.appendChild(row);
        if (open) walk(n.children, depth + 1);
      } else {
        const ext = /\.(md|markdown|mdx)$/i.test(n.name) ? '' : n.name.slice(n.name.lastIndexOf('.'));
        row.innerHTML = `<span class="chev"></span><span class="ico">${I.file}</span><span class="name"></span>${ext ? `<span class="ext">${esc(ext)}</span>` : ''}`;
        row.querySelector('.name').textContent = ext ? n.name.slice(0, -ext.length) : stripExt(n.name);
        if (samePath(n.path, S.file) && S.view === 'notes') row.classList.add('active');
        frag.appendChild(row);
      }
    }
  };
  walk(nodes, 0);
  el.appendChild(frag);
  const active = el.querySelector('.row.active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

async function refreshTree() {
  if (!S.root) return;
  try { S.tree = await api.tree(); } catch { S.tree = []; }
  renderTree();
}

const tree = $('#tree');
tree.addEventListener('click', e => {
  const row = e.target.closest('.row');
  if (!row) return;
  if (row.dataset.type === 'dir') {
    const k = row.dataset.path.toLowerCase();
    if (S.expanded.has(k)) S.expanded.delete(k); else S.expanded.add(k);
    saveExpanded();
    renderTree();
  } else {
    openFile(row.dataset.path);
  }
});

tree.addEventListener('contextmenu', async e => {
  e.preventDefault();
  if (!S.root) return;
  const row = e.target.closest('.row');
  if (!row) {
    const a = await api.contextMenu([
      { id: 'note', label: t('Nova nota') },
      { id: 'folder', label: t('Nova pasta') },
      '-',
      { id: 'reveal', label: t('Abrir pasta no Explorer') },
    ]);
    if (a === 'note') newNote(S.root);
    if (a === 'folder') newFolder(S.root);
    if (a === 'reveal') api.reveal(S.root);
    return;
  }
  const p = row.dataset.path;
  const isDir = row.dataset.type === 'dir';
  const items = isDir
    ? [
      { id: 'note', label: t('Nova nota aqui') },
      { id: 'folder', label: t('Nova pasta aqui') },
      ...(samePath(dirname(p), S.root) && !S.areas.some(a => samePath(areaPath(a), p))
        ? ['-', { id: 'make-area', label: t('Transformar em área (empresa)…') }] : []),
      '-',
      { id: 'rename', label: t('Renomear') },
      { id: 'trash', label: t('Mover para a Lixeira') },
      '-',
      { id: 'reveal', label: t('Mostrar no Explorer') },
    ]
    : [
      { id: 'rename', label: t('Renomear') },
      { id: 'dup', label: t('Duplicar') },
      { id: 'trash', label: t('Mover para a Lixeira') },
      '-',
      { id: 'copylink', label: t('Copiar link [[ ]]') },
      { id: 'reveal', label: t('Mostrar no Explorer') },
    ];
  const a = await api.contextMenu(items);
  if (a === 'note') newNote(p);
  if (a === 'folder') newFolder(p);
  if (a === 'make-area') areaDialog({ folder: basename(p) });
  if (a === 'rename') renamePath(p, isDir);
  if (a === 'trash') trashPath(p, isDir);
  if (a === 'reveal') api.reveal(p);
  if (a === 'copylink') { navigator.clipboard.writeText(`[[${stripExt(basename(p))}]]`); toast(t('Link copiado')); }
  if (a === 'dup') {
    try {
      await save();
      const np = await api.duplicate(p);
      await refreshTree();
      openFile(np);
    } catch (err) { toast(errMsg(err)); }
  }
});

// arrastar para mover
let dragSrc = null;
tree.addEventListener('dragstart', e => {
  const row = e.target.closest('.row');
  if (!row) return;
  dragSrc = row.dataset.path;
  e.dataTransfer.setData('text/x-notas', dragSrc);
  e.dataTransfer.effectAllowed = 'move';
});
const clearDrop = () => {
  tree.classList.remove('drop-root');
  for (const r of tree.querySelectorAll('.row.drop')) r.classList.remove('drop');
};
function dropTarget(e) {
  const row = e.target.closest('.row');
  if (!row) return { dir: S.root, row: null };
  if (row.dataset.type === 'dir') return { dir: row.dataset.path, row };
  return { dir: dirname(row.dataset.path), row: tree.querySelector(`.row.dir[data-path="${CSS.escape(dirname(row.dataset.path))}"]`) };
}
tree.addEventListener('dragover', e => {
  if (!dragSrc) return;
  e.preventDefault();
  clearDrop();
  const { row } = dropTarget(e);
  if (row) row.classList.add('drop'); else tree.classList.add('drop-root');
});
tree.addEventListener('dragleave', e => { if (!tree.contains(e.relatedTarget)) clearDrop(); });
tree.addEventListener('dragend', () => { dragSrc = null; clearDrop(); });
tree.addEventListener('drop', async e => {
  if (!dragSrc) return;
  e.preventDefault();
  e.stopPropagation();
  clearDrop();
  const src = dragSrc;
  dragSrc = null;
  const { dir } = dropTarget(e);
  if (!dir || samePath(dirname(src), dir) || samePath(src, dir) || isInside(dir, src)) return;
  await save();
  try {
    const np = await api.move(src, dir);
    remapPath(src, np);
    S.expanded.add(dir.toLowerCase());
    saveExpanded();
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
});

function remapPath(oldP, newP) {
  if (S.file && (samePath(S.file, oldP) || isInside(S.file, oldP))) {
    const nf = newP + S.file.slice(oldP.length);
    const mem = S.memory.get(S.file.toLowerCase());
    if (mem) S.memory.set(nf.toLowerCase(), mem);
    S.file = nf;
    updateTitle();
    rememberLastFile();
  }
  const o = oldP.toLowerCase();
  for (const k of [...S.expanded]) {
    if (k === o || k.startsWith(o + '\\')) {
      S.expanded.delete(k);
      S.expanded.add(newP.toLowerCase() + k.slice(o.length));
    }
  }
  saveExpanded();
}

// ---------------------------------------------------------------- criar / renomear / apagar
function targetDir() {
  if (S.file && inArea(S.file) && S.view === 'notes') return dirname(S.file);
  return S.area ? areaPath(S.area) : S.root;
}

async function newNote(dir) {
  dir = dir || targetDir();
  if (!dir) return;
  const name = await askText(t('Nova nota'), t('Nome da nota'), '');
  if (name == null) return;
  const title = name.trim() || t('Sem título');
  try {
    await save();
    const p = await api.createFile(dir, title, `# ${stripExt(title)}\n\n`);
    await refreshTree();
    await openFile(p, { cursorEnd: true });
    if (S.mode === 'read') setMode('edit');
  } catch (err) { toast(errMsg(err)); }
}

async function newFolder(dir) {
  dir = dir || S.root;
  if (!dir) return;
  const name = await askText(t('Nova pasta'), t('Nome da pasta'), '');
  if (!name || !name.trim()) return;
  try {
    const p = await api.createDir(dir, name.trim());
    S.expanded.add(dir.toLowerCase());
    S.expanded.add(p.toLowerCase());
    saveExpanded();
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
}

async function renamePath(p, isDir) {
  const current = isDir ? basename(p) : stripExt(basename(p));
  const name = await askText(t('Renomear'), isDir ? t('Nome da pasta') : t('Nome da nota'), current);
  if (!name || !name.trim() || name.trim() === current) return;
  try {
    await save();
    const np = await api.rename(p, name.trim());
    remapPath(p, np);
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
}

async function trashPath(p, isDir) {
  const question = isDir ? t('Mover a pasta “{name}” e tudo dentro dela para a Lixeira?', { name: basename(p) }) : t('Mover “{name}” para a Lixeira?', { name: stripExt(basename(p)) });
  const ok = await api.confirm(question, t('Dá para recuperar pela Lixeira do Windows.'), t('Mover para a Lixeira'));
  if (!ok) return;
  try {
    if (S.file && (samePath(S.file, p) || isInside(S.file, p))) { await save(); closeFile(); }
    await api.trash(p);
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
}

// ---------------------------------------------------------------- pasta principal
function applyPayload(payload) {
  if (!payload) return;
  S.config = payload.config || S.config;
  if (!payload.root) { showWelcome(true); return; }
  showWelcome(false);
  S.root = payload.root;
  S.tree = payload.tree || [];
  S.expanded = new Set((S.config.expanded || {})[S.root.toLowerCase()] || []);
  closeFile();
  loadAreas().then(() => {
    renderTree();
    if (payload.file) openFile(payload.file);
    else setView('today');
    loadReminders();
  });
}

async function switchRoot(fn) {
  await save();
  try { applyPayload(await fn()); } catch (err) { toast(errMsg(err)); }
}

function showWelcome(on) {
  $('#welcome').classList.toggle('hidden', !on);
}

$('#welcome-default').onclick = () => switchRoot(api.defaultRoot);
$('#welcome-pick').onclick = () => switchRoot(api.pickRoot);
$('#root-name').onclick = async () => {
  const recents = (S.config.recentRoots || []).filter(r => !samePath(r, S.root));
  const items = [{ id: 'pick', label: t('Abrir outra pasta…') }, { id: 'reveal', label: t('Mostrar esta pasta no Explorer') }];
  if (recents.length) {
    items.push('-');
    recents.forEach((r, i) => items.push({ id: 'r' + i, label: r }));
  }
  const a = await api.contextMenu(items);
  if (a === 'pick') switchRoot(api.pickRoot);
  if (a === 'reveal') api.reveal(S.root);
  if (a && a.startsWith('r') && a !== 'reveal') switchRoot(() => api.setRoot(recents[+a.slice(1)]));
};

api.onRootChanged(payload => {
  applyPayload(payload);
});

api.onFsChanged(async (files, structural) => {
  if (structural) await refreshTree();
  if (S.file && files.some(f => samePath(f, S.file))) checkExternal();
});

function minimalChange(a, b) {
  let s = 0;
  const max = Math.min(a.length, b.length);
  while (s < max && a.charCodeAt(s) === b.charCodeAt(s)) s++;
  let e = 0;
  while (e < max - s && a.charCodeAt(a.length - 1 - e) === b.charCodeAt(b.length - 1 - e)) e++;
  return { from: s, to: a.length - e, insert: b.slice(s, b.length - e) };
}

async function checkExternal() {
  const file = S.file;
  let disk;
  try { disk = await api.read(file); } catch {
    if (file === S.file && !S.dirty) {
      toast(t('Essa nota foi movida ou apagada fora do app.'));
      closeFile();
    }
    return;
  }
  if (file !== S.file || S.dirty || disk === S.saved) return;
  const cur = view.state.doc.toString();
  const next = disk.replace(/\r\n/g, '\n');
  S.saved = disk;
  S.eol = detectEol(disk);
  if (next === cur) return;
  view.dispatch({ changes: minimalChange(cur, next), annotations: [External.of(true), Transaction.addToHistory.of(false)] });
  renderPreview();
  updateWords();
}

// ---------------------------------------------------------------- paleta (abrir nota / buscar)
let closeOverlay = null;
function overlay(el, onClose) {
  const ov = $('#overlay');
  if (closeOverlay) closeOverlay();
  ov.innerHTML = '';
  ov.appendChild(el);
  ov.classList.remove('hidden');
  const prevFocus = document.activeElement;
  const close = () => {
    ov.classList.add('hidden');
    ov.innerHTML = '';
    closeOverlay = null;
    ov.onmousedown = null;
    ov.onkeydown = null;
    if (onClose) onClose();
    if (prevFocus && prevFocus.focus && document.body.contains(prevFocus)) prevFocus.focus();
  };
  ov.onmousedown = e => { if (e.target === ov) close(); };
  // Esc fecha qualquer diálogo (os que tratam o Esc por conta própria chamam preventDefault antes)
  ov.onkeydown = e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); } };
  closeOverlay = close;
  return close;
}

function palette({ placeholder: ph, items, hint }) {
  const box = document.createElement('div');
  box.className = 'palette';
  box.innerHTML = `<input spellcheck="false"><div class="list"></div>${hint ? `<div class="hint">${hint}</div>` : ''}`;
  const input = box.querySelector('input');
  const list = box.querySelector('.list');
  input.placeholder = ph;
  let current = [];
  let sel = 0;
  let token = 0;
  const close = overlay(box);

  const draw = () => {
    list.innerHTML = '';
    if (!current.length) {
      list.innerHTML = `<div class="none">${input.value.trim() ? t('Nada encontrado') : t('Digite para buscar')}</div>`;
      return;
    }
    current.forEach((it, i) => {
      if (it.group) {
        const g = document.createElement('div');
        g.className = 'group';
        g.textContent = it.group;
        list.appendChild(g);
        return;
      }
      const d = document.createElement('div');
      d.className = 'item' + (i === sel ? ' sel' : '') + (it.cls ? ' ' + it.cls : '');
      d.innerHTML = `<span class="label">${it.label}</span>${it.detail ? `<span class="detail">${it.detail}</span>` : ''}`;
      d.onmousemove = () => { if (sel !== i) { sel = i; mark(); } };
      d.onclick = () => run(i);
      list.appendChild(d);
    });
  };
  const mark = () => {
    const els = list.querySelectorAll('.item');
    let k = 0;
    current.forEach((it, i) => {
      if (it.group) return;
      const el = els[k++];
      el.classList.toggle('sel', i === sel);
      if (i === sel) el.scrollIntoView({ block: 'nearest' });
    });
  };
  const firstSelectable = () => Math.max(0, current.findIndex(it => !it.group));
  const move = d => {
    if (!current.length) return;
    let i = sel;
    do { i = (i + d + current.length) % current.length; } while (current[i].group && i !== sel);
    sel = i;
    mark();
  };
  const run = i => {
    const it = current[i];
    if (!it || it.group) return;
    close();
    it.action();
  };
  const update = async () => {
    const my = ++token;
    const pending = items(input.value);
    let loading = null;
    if (pending instanceof Promise && input.value.trim()) {
      loading = setTimeout(() => { if (my === token) list.innerHTML = `<div class="none">${t('Buscando…')}</div>`; }, 120);
    }
    const res = await pending;
    clearTimeout(loading);
    if (my !== token) return;
    current = res;
    sel = firstSelectable();
    draw();
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  update();
  input.focus();
}

function highlightMatch(text, q) {
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}

function fuzzy(q, s) {
  q = q.toLowerCase();
  s = s.toLowerCase();
  const idx = s.indexOf(q);
  if (idx >= 0) return 1000 - idx * 2 - s.length * 0.1;
  let si = 0;
  let score = 0;
  let last = -2;
  for (const ch of q) {
    if (ch === ' ') continue;
    const f = s.indexOf(ch, si);
    if (f < 0) return -1;
    score += f === last + 1 ? 6 : 1;
    last = f;
    si = f + 1;
  }
  return score;
}

function quickOpen() {
  if (!S.root) return;
  palette({
    placeholder: t('Nome da nota…'),
    hint: `<span>${t('↑↓ escolher')}</span><span>${t('Enter abrir')}</span><span>${t('Esc fechar')}</span>`,
    items: q => {
      const query = q.trim();
      const files = flatFiles().filter(f => inArea(f));
      let res;
      if (!query) {
        const recent = [...S.memory.keys()].reverse();
        res = files.slice().sort((a, b) => {
          const ia = recent.indexOf(a.toLowerCase());
          const ib = recent.indexOf(b.toLowerCase());
          return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
        }).slice(0, 60);
      } else {
        res = files
          .map(f => {
            const r = relPath(f);
            const name = stripExt(basename(f));
            const s = Math.max(fuzzy(query, name) + 50, fuzzy(query, r));
            return { f, s };
          })
          .filter(x => x.s > 0)
          .sort((a, b) => b.s - a.s)
          .slice(0, 60)
          .map(x => x.f);
      }
      const out = res.map(f => {
        const r = relPath(f);
        const folder = r.includes('\\') ? r.slice(0, r.lastIndexOf('\\')).replace(/\\/g, ' / ') : '';
        return { label: highlightMatch(stripExt(basename(f)), query), detail: esc(folder), action: () => openFile(f) };
      });
      if (query && !files.some(f => stripExt(basename(f)).toLowerCase() === query.toLowerCase())) {
        out.push({
          label: t('+ Criar nota “{name}”', { name: esc(query) }),
          cls: 'create',
          action: async () => {
            try {
              await save();
              const p = await api.createFile(targetDir(), query, `# ${query}\n\n`);
              await refreshTree();
              await openFile(p, { cursorEnd: true });
            } catch (err) { toast(errMsg(err)); }
          },
        });
      }
      return out;
    },
  });
}

let searchTimer = null;
function searchAll() {
  if (!S.root) return;
  palette({
    placeholder: t('Buscar texto em todas as notas…'),
    hint: `<span>${t('↑↓ escolher')}</span><span>${t('Enter abrir na linha')}</span><span>${t('Esc fechar')}</span>`,
    items: q => new Promise(resolve => {
      clearTimeout(searchTimer);
      const query = q.trim();
      if (query.length < 2) { resolve([]); return; }
      searchTimer = setTimeout(async () => {
        await save();
        const results = (await api.search(query)).filter(r => inArea(r.path));
        const out = [];
        for (const r of results) {
          const name = stripExt(r.rel).replace(/\\/g, ' / ');
          if (!r.hits.length) {
            out.push({ label: highlightMatch(name, query), detail: t('nome da nota'), action: () => openFile(r.path) });
            continue;
          }
          out.push({ group: name });
          for (const h of r.hits) {
            out.push({
              label: highlightMatch(h.text || ' ', query),
              detail: t('linha {n}', { n: h.line + 1 }),
              action: () => openFile(r.path, { line: h.line, query }),
            });
          }
        }
        resolve(out);
      }, 180);
    }),
  });
}

function askText(title, label, value) {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.className = 'dialog';
    box.innerHTML = `<h2></h2><input spellcheck="false"><div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">OK</button></div>`;
    box.querySelector('h2').textContent = title;
    const input = box.querySelector('input');
    input.placeholder = label;
    input.value = value || '';
    let result = null;
    const close = overlay(box, () => resolve(result));
    const ok = () => { result = input.value; close(); };
    box.querySelector('[data-a=ok]').onclick = ok;
    box.querySelector('[data-a=no]').onclick = () => close();
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); ok(); }
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    input.focus();
    input.select();
  });
}

// ---------------------------------------------------------------- lembretes e calendário
const DAY = 24 * 3600 * 1000;
// file name of the quick-reminders note: a data path, the same in every language
const REMINDERS_FILE = 'Lembretes.md';
const RECUR_ORDER = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const noteName = p => stripExt(basename(p));

S.reminders = [];
S.view = 'notes';
S.cal = { month: new Date(new Date().getFullYear(), new Date().getMonth(), 1), selected: core.ymd(new Date()), rows: [] };

function whenText(at, time) {
  const d = new Date(at);
  const today = dayStart(new Date()).getTime();
  const day = dayStart(d).getTime();
  const diff = Math.round((day - today) / DAY);
  const hhmm = time || null;
  let label;
  if (diff === 0) label = t('hoje');
  else if (diff === 1) label = t('amanhã');
  else if (diff === -1) label = t('ontem');
  else if (diff > 1 && diff < 7) label = d.toLocaleDateString(locale(), { weekday: 'long' });
  else label = d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  return hhmm ? `${label}, ${hhmm}` : label;
}

async function loadReminders() {
  try {
    [S.reminders, S.tasks, S.recent] = await Promise.all([api.reminders(), api.tasks(), api.recent()]);
  } catch { S.reminders = []; S.tasks = []; S.recent = []; }
  try { S.issues = await api.issuesList(); } catch { S.issues = []; }
  updateCalBadge();
  renderIssuesNav();
  if (S.view === 'calendar') renderCalendar();
  if (S.view === 'today') renderToday();
}

// pendentes até o fim de hoje (inclui atrasados), por área
function dueCount(area) {
  const end = dayStart(new Date()).getTime() + DAY;
  return S.reminders.filter(r => !r.done && r.at < end && (area === undefined ? inArea(r.file) : areaOf(r.file) === area)).length;
}

function updateCalBadge() {
  const n = dueCount();
  const c = $('#cnt-today');
  c.textContent = n ? (n > 99 ? '99+' : String(n)) : '';
  c.classList.toggle('hot', n > 0);
  renderRail();
}

// lembretes do intervalo (da área escolhida), incluindo as próximas repetições
function occurrences(from, to) {
  const out = [];
  for (const r of S.reminders) {
    if (!inArea(r.file)) continue;
    if (r.at >= from && r.at < to) out.push({ ...r, virtual: false });
    if (!r.recur || r.done) continue;
    let d = core.nextOccurrence(r.date, r.time, r.recur, Math.max(r.at, from - 1));
    for (let guard = 0; d.getTime() < to && guard < 400; guard++) {
      if (d.getTime() >= from && d.getTime() !== r.at) out.push({ ...r, at: d.getTime(), date: core.ymd(d), virtual: true });
      d = core.nextOccurrence(core.ymd(d), r.time, r.recur, d.getTime());
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

function setView(v) {
  S.view = v;
  document.body.classList.toggle('view-calendar', v === 'calendar');
  document.body.classList.toggle('view-today', v === 'today');
  $('#nav-today').classList.toggle('on', v === 'today');
  $('#nav-cal').classList.toggle('on', v === 'calendar');
  if (v === 'calendar') { save(); renderCalendar(); }
  else if (v === 'today') { save(); renderToday(); }
  else if (S.file && S.mode !== 'read') requestAnimationFrame(() => view.focus());
  updateTitle();
  renderTree();
}

const icoEdit = svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>', 15);
const icoTrash = svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 15);

function reminderRow(o, i) {
  const late = !o.done && o.at < Date.now();
  const meta = [
    esc(whenText(o.at, o.time || (o.virtual ? null : '09:00'))),
    o.recur ? `${icoRepeat} ${esc(core.recurLabel(o.recur))}` : '',
    o.snoozed ? esc(t('adiado até {time}', { time: core.hm(new Date(o.snoozed)) })) : '',
  ].filter(Boolean).join(' · ');
  return `<div class="rem${o.done ? ' done' : ''}${late ? ' late' : ''}" data-idx="${i}">
    ${o.virtual ? `<span class="rep" title="${t('Próxima repetição')}" aria-label="${t('Próxima repetição')}">${icoRepeat}</span>` : `<input type="checkbox" title="${o.done ? t('Reabrir') : t('Concluir')}" aria-label="${o.done ? t('Reabrir') : t('Concluir')}: ${esc(o.title)}"${o.done ? ' checked' : ''}>`}
    <div class="rem-body">
      <div class="rem-title">${esc(o.title)}</div>
      <div class="rem-meta">${meta} · <a data-act="open" title="${t('Abrir a nota')}">${esc(noteName(o.file))}</a></div>
    </div>
    <button class="icon-btn" data-act="edit" title="${t('Editar')}">${icoEdit}</button>
    <button class="icon-btn" data-act="del" title="${t('Apagar')}">${icoTrash}</button>
  </div>`;
}

function renderCalendar() {
  const el = $('#calendar');
  const m = S.cal.month;
  const start = new Date(m.getFullYear(), m.getMonth(), 1 - m.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 42);
  const occ = occurrences(start.getTime(), end.getTime());
  const by = new Map();
  for (const o of occ) {
    const k = core.ymd(new Date(o.at));
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(o);
  }
  const now = Date.now();
  const today = core.ymd(new Date());
  const issBy = new Map();
  for (const i of S.issues) {
    if (!i.due || !issueInArea(i)) continue;
    if (!issBy.has(i.due)) issBy.set(i.due, []);
    issBy.get(i.due).push(i);
  }
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const k = core.ymd(d);
    const list = by.get(k) || [];
    const issDay = issBy.get(k) || [];
    const cls = ['cell', d.getMonth() !== m.getMonth() && 'out', k === today && 'today', k === S.cal.selected && 'sel', (d.getDay() === 0 || d.getDay() === 6) && 'weekend'].filter(Boolean).join(' ');
    const chips = list.slice(0, 3).map(o =>
      `<div class="chip${o.done ? ' done' : ''}${!o.done && o.at < now ? ' late' : ''}${o.virtual ? ' virtual' : ''}"${areaStyle(o.file)}>${o.time ? `<b>${o.time}</b> ` : ''}${esc(o.title)}</div>`).join('');
    const room = Math.max(1, 3 - Math.min(list.length, 3));
    const issChips = issDay.slice(0, room).map(i => `<div class="chip issue${i.due < today ? ' late' : ''}"${areaByFolder(i.area) ? ` style="--c:${areaByFolder(i.area).color}"` : ''}><b>${esc(i.key)}</b> ${esc(i.title)}</div>`).join('');
    const extra = Math.max(0, list.length - 3) + Math.max(0, issDay.length - room);
    cells += `<div class="${cls}" data-day="${k}"><span class="num">${d.getDate()}</span>${chips}${issChips}${extra > 0 ? `<div class="more">+${extra}</div>` : ''}</div>`;
  }

  const sel = parseYmd(S.cal.selected);
  const dayList = occurrences(sel.getTime(), sel.getTime() + DAY);
  const overdue = S.cal.selected === today
    ? S.reminders.filter(r => !r.done && !r.recur && r.at < dayStart(new Date()).getTime() && inArea(r.file)).map(r => ({ ...r, virtual: false }))
    : [];
  S.rows = [...overdue, ...dayList];
  const title = cap(sel.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }));
  const monthTitle = cap(m.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }));

  el.innerHTML = `
    <div class="cal-main">
      <header class="cal-head">
        <button class="icon-btn" data-nav="-1" title="${t('Mês anterior')}">${svg('<path d="m15 6-6 6 6 6"/>')}</button>
        <h2>${monthTitle}</h2>
        <button class="icon-btn" data-nav="1" title="${t('Próximo mês')}">${svg('<path d="m9 6 6 6-6 6"/>')}</button>
        <button class="btn small" data-act="today">${t('Hoje')}</button>
        <span class="grow"></span>
        <button class="icon-btn" data-act="settings" title="${t('Opções dos lembretes')}">${svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')}</button>
        <button class="btn primary small" data-act="new">${t('+ Lembrete')} <kbd>Ctrl Shift L</kbd></button>
      </header>
      <div class="cal-grid">
        ${[t('Dom'), t('Seg'), t('Ter'), t('Qua'), t('Qui'), t('Sex'), t('Sáb')].map(w => `<div class="wd">${w}</div>`).join('')}
        ${cells}
      </div>
    </div>
    <aside class="cal-day">
      <h3>${esc(title)}</h3>
      <div class="day-actions">
        <button class="btn small" data-act="new-day">${t('+ Lembrete neste dia')}</button>
        <button class="btn small" data-act="daily-note">${t('Nota do dia')}</button>
      </div>
      ${overdue.length ? `<div class="sec late">${t('Atrasados')}</div>${overdue.map((o, i) => reminderRow(o, i)).join('')}` : ''}
      ${overdue.length && dayList.length ? `<div class="sec">${t('Hoje')}</div>` : ''}
      ${dayList.map((o, i) => reminderRow(o, i + overdue.length)).join('') || `<p class="none">${t('Nada marcado para este dia.')}<br>${t('Clique duas vezes num dia para criar um lembrete.')}</p>`}
      ${(issBy.get(S.cal.selected) || []).length ? `<div class="sec">${t('Prazos de issues')}</div>${issBy.get(S.cal.selected).map(issueRow).join('')}` : ''}
      <p class="tip">${t('Dica: qualquer tarefa com data numa nota vira lembrete, assim:')} <code>- [ ] ${t('Pagar a luz')} (@${esc(S.cal.selected)} 10:00)</code></p>
    </aside>`;
}

const cal = $('#calendar');
cal.addEventListener('click', async e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    S.cal.month = new Date(S.cal.month.getFullYear(), S.cal.month.getMonth() + +nav.dataset.nav, 1);
    renderCalendar();
    return;
  }
  if (await issueClick(e)) return;
  if (await rowAction(e)) return;
  const act = e.target.closest('[data-act]');
  if (act) {
    const a = act.dataset.act;
    if (a === 'today') {
      const n = new Date();
      S.cal.month = new Date(n.getFullYear(), n.getMonth(), 1);
      S.cal.selected = core.ymd(n);
      renderCalendar();
    } else if (a === 'new') reminderDialog({ date: S.cal.selected });
    else if (a === 'new-day') reminderDialog({ date: S.cal.selected });
    else if (a === 'daily-note') openDailyNote(S.cal.selected);
    else if (a === 'settings') reminderSettings();
    return;
  }
  const cell = e.target.closest('.cell');
  if (cell) {
    S.cal.selected = cell.dataset.day;
    const d = parseYmd(cell.dataset.day);
    if (d.getMonth() !== S.cal.month.getMonth()) S.cal.month = new Date(d.getFullYear(), d.getMonth(), 1);
    renderCalendar();
  }
});
cal.addEventListener('dblclick', e => {
  const cell = e.target.closest('.cell');
  if (cell) reminderDialog({ date: cell.dataset.day });
});

// ações das linhas de lembrete/tarefa (usadas no calendário e na tela Hoje)
async function rowAction(e) {
  const row = e.target.closest('.rem');
  if (!row) return false;
  const item = S.rows[+row.dataset.idx];
  if (!item) return false;
  if (e.target.matches('input[type=checkbox]')) {
    e.preventDefault();
    if (item.kind === 'task') toggleTaskDone(item); else toggleReminderDone(item);
    return true;
  }
  const act = e.target.closest('[data-act]');
  if (!act) return false;
  const a = act.dataset.act;
  if (a === 'open') { await openFile(item.file, item.line != null ? { line: item.line } : {}); setView('notes'); }
  else if (a === 'edit') reminderDialog({ edit: item });
  else if (a === 'del') deleteReminder(item);
  else if (a === 'remind') reminderDialog({ fromTask: item });
  else return false;
  return true;
}

async function toggleTaskDone(task) {
  if (await editLine(task.file, task.line, task.raw, task.raw.replace('[ ]', '[x]'))) toast(t('Tarefa concluída'));
  loadReminders();
}

// ---- edição das linhas (pelo editor se a nota estiver aberta, para não brigar com o salvamento)
async function editLine(file, line, expected, newText) {
  if (samePath(file, S.file)) {
    const doc = view.state.doc;
    let n = line < doc.lines && doc.line(line + 1).text === expected ? line : -1;
    if (n < 0) for (let i = 1; i <= doc.lines; i++) if (doc.line(i).text === expected) { n = i - 1; break; }
    if (n < 0) return false;
    const ln = doc.line(n + 1);
    if (newText == null) {
      const last = n + 1 === doc.lines;
      view.dispatch({ changes: { from: last && n > 0 ? ln.from - 1 : ln.from, to: last ? ln.to : ln.to + 1 } });
    } else {
      view.dispatch({ changes: { from: ln.from, to: ln.to, insert: newText } });
    }
    await save();
    return true;
  }
  try { return await api.editLine(file, line, expected, newText); } catch (err) { toast(errMsg(err)); return false; }
}

async function appendLine(file, text, header) {
  if (samePath(file, S.file)) {
    const doc = view.state.doc;
    const lastText = doc.line(doc.lines).text;
    const insert = (lastText === '' ? '' : '\n') + text + '\n';
    view.dispatch({ changes: { from: doc.length, insert } });
    await save();
    return file;
  }
  return api.appendLine(file, text, header);
}

async function toggleReminderDone(it) {
  const raw = it.raw.replace(/\[( |x|X)\]/, it.done ? '[ ]' : '[x]');
  if (await editLine(it.file, it.line, it.raw, raw)) {
    if (!it.done) api.dismiss(it.key);
    toast(it.done ? t('Lembrete reaberto') : t('Lembrete concluído'));
  }
  loadReminders();
}

async function deleteReminder(it) {
  const ok = await api.confirm(t('Apagar o lembrete “{title}”?', { title: it.title }), t('A linha sai da nota {note}.', { note: noteName(it.file) }), t('Apagar'));
  if (!ok) return;
  if (await editLine(it.file, it.line, it.raw, null)) toast(t('Lembrete apagado'));
  loadReminders();
}

// resumo do dia em texto, sem caixinhas nem (@data) para não duplicar tarefas e lembretes
function daySummary(day) {
  const t0 = parseYmd(day).getTime();
  const fmt = o => `- ${o.time ? o.time + ' ' : ''}${o.title} · [[${noteName(o.file)}]]`;
  const today = occurrences(t0, t0 + DAY).filter(o => !o.done);
  const late = core.ymd(new Date()) === day
    ? S.reminders.filter(r => !r.done && !r.recur && r.at < t0 && inArea(r.file))
    : [];
  let out = '';
  if (today.length) out += `## ${t('Para hoje')}\n\n${today.map(fmt).join('\n')}\n\n`;
  if (late.length) out += `## ${t('Atrasado')}\n\n${late.map(fmt).join('\n')}\n\n`;
  return out + `## ${t('Anotações')}\n\n`;
}

async function openDailyNote(day, withSummary = false) {
  if (!S.root) return;
  const base = S.area ? areaPath(S.area) : trimSep(S.root);
  const existing = flatFiles().find(f => stripExt(basename(f)) === day && samePath(dirname(dirname(f)), base));
  if (existing) { await openFile(existing); setView('notes'); return; }
  try {
    const node = findNode(S.tree, base);
    const siblings = node ? node.children : S.tree;
    let dir = (siblings.find(n => n.type === 'dir' && n.name.toLowerCase() === 'diário') || {}).path;
    if (!dir) dir = await api.createDir(base, 'Diário'); // folder name is a data path: same in every language
    const long = cap(parseYmd(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    const p = await api.createFile(dir, day, `# ${long}\n\n${withSummary ? daySummary(day) : ''}`);
    await refreshTree();
    await openFile(p, { cursorEnd: true });
    setView('notes');
  } catch (err) { toast(errMsg(err)); }
}

async function reminderSettings() {
  const s = await api.getSettings();
  const a = await api.contextMenu([
    { id: 'login', label: `${s.openAtLogin ? '✓ ' : '    '}${t('Abrir junto com o Windows (para não perder avisos)')}`, enabled: s.packaged },
    { id: 'tray', label: `${s.closeToTray ? '✓ ' : '    '}${t('Fechar a janela deixa o app no ícone perto do relógio')}` },
    { id: 'brief', label: `${s.brief ? '✓ ' : '    '}${t('Resumo do dia às {time} (notificação de bom dia)', { time: s.briefTime })}` },
    '-',
    { id: 'x', label: t('Atalho de qualquer programa: {key}', { key: s.quickKey }), enabled: false },
  ]);
  if (a === 'login') await api.setSetting('openAtLogin', !s.openAtLogin);
  if (a === 'tray') await api.setSetting('closeToTray', !s.closeToTray);
  if (a === 'brief') await api.setSetting('brief', !s.brief);
  if (a === 'login' || a === 'tray' || a === 'brief') toast(t('Pronto'));
}

// ---- caixa de novo lembrete
function roundUp(date, minutes) {
  const d = new Date(date);
  d.setSeconds(0, 0);
  const r = d.getMinutes() % minutes;
  if (r) d.setMinutes(d.getMinutes() + (minutes - r));
  return d;
}
const QUICK = [
  { label: t('Em 15 min'), at: () => roundUp(Date.now() + 15 * 60000, 1) },
  { label: t('Em 1 hora'), at: () => roundUp(Date.now() + 60 * 60000, 5) },
  { label: t('Hoje 18:00'), at: () => { const d = new Date(); d.setHours(18, 0, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); return d; } },
  { label: t('Amanhã 09:00'), at: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; } },
  { label: t('Segunda 09:00'), at: () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0, 0, 0); return d; } },
];

function reminderDialog({ edit = null, date = null, text = '', fromTask = null } = {}) {
  if (!S.root) { showWelcome(true); toast(t('Escolha uma pasta de notas primeiro.')); return; }
  // "fromTask": uma tarefa sem data que ganha data na mesma linha
  const target = edit || fromTask;
  let when;
  if (edit) when = { date: edit.date, time: edit.time || '09:00' };
  else if (date && date !== core.ymd(new Date())) when = { date, time: '09:00' };
  else { const d = roundUp(Date.now() + 60 * 60000, 5); when = { date: core.ymd(d), time: core.hm(d) }; }

  const box = document.createElement('div');
  box.className = 'dialog rem-dialog';
  const areaSel = S.areas.length && !target
    ? `<label>${t('Área')}<select class="rem-area"><option value="">${t('Geral')}</option>${S.areas.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join('')}</select></label>`
    : '';
  box.innerHTML = `<h2>${edit ? t('Editar lembrete') : fromTask ? t('Lembrar desta tarefa') : t('Novo lembrete')}</h2>
    <input class="rem-text" placeholder="${t('O que lembrar? Ex.: Ligar pro dentista')}" spellcheck="true">
    <div class="quick">${QUICK.map((q, i) => `<button class="chip-btn" data-q="${i}">${q.label}</button>`).join('')}</div>
    <div class="fields">
      <label>${t('Dia')}<input type="date" class="rem-date"></label>
      <label>${t('Hora')}<input type="time" class="rem-time"></label>
      <label>${t('Repetir')}<select class="rem-recur"><option value="">${t('Não repete')}</option>${RECUR_ORDER.map(id => `<option value="${id}">${cap(core.recurLabel(id))}</option>`).join('')}</select></label>
      ${areaSel}
    </div>
    <p class="where">${target ? t('Na nota <b>{note}</b>.', { note: esc(noteName(target.file)) }) : t('Fica salvo em <b>{file}</b> da área, como uma tarefa com data.', { file: REMINDERS_FILE })}</p>
    <div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">${t('Salvar')}</button></div>`;
  const $t = box.querySelector('.rem-text');
  const $d = box.querySelector('.rem-date');
  const $h = box.querySelector('.rem-time');
  const $r = box.querySelector('.rem-recur');
  const $a = box.querySelector('.rem-area');
  $t.value = target ? target.title : text;
  $d.value = when.date;
  $h.value = when.time;
  $r.value = edit && edit.recur ? edit.recur : '';
  if ($a) $a.value = S.area ? String(S.areas.indexOf(S.area)) : '';
  const close = overlay(box);

  box.querySelector('.quick').addEventListener('click', e => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const d = QUICK[+b.dataset.q].at();
    $d.value = core.ymd(d);
    $h.value = core.hm(d);
    for (const x of box.querySelectorAll('.chip-btn')) x.classList.toggle('on', x === b);
  });

  const ok = async () => {
    const txt = $t.value.trim();
    if (!txt) { $t.focus(); return; }
    if (!$d.value) { $d.focus(); return; }
    let line = core.buildLine({ text: txt, date: $d.value, time: $h.value || null, recur: $r.value || null, done: edit ? edit.done : false });
    try {
      if (target) {
        const prefix = /^(\s*(?:[-*+]|\d+[.)])\s+)/.exec(target.raw);
        if (prefix) line = prefix[1] + line.slice(2);
        if (!(await editLine(target.file, target.line, target.raw, line))) { toast(t('Não achei essa linha. A nota mudou?')); return; }
      } else {
        const area = $a && $a.value !== '' ? S.areas[+$a.value] : null;
        const file = (area ? areaPath(area) : trimSep(S.root)) + '\\' + REMINDERS_FILE;
        const existed = flatFiles().some(f => samePath(f, file));
        await appendLine(file, line, `# ${t('Lembretes')}\n\n`);
        if (!existed) refreshTree();
      }
      close();
      const [y, mo, d] = $d.value.split('-').map(Number);
      const [hh, mi] = ($h.value || '09:00').split(':').map(Number);
      toast(t('Lembrete marcado para {when}', { when: whenText(new Date(y, mo - 1, d, hh, mi).getTime(), $h.value || '09:00') }));
      S.cal.selected = $d.value;
      loadReminders();
    } catch (err) { toast(errMsg(err)); }
  };
  box.querySelector('[data-a=ok]').onclick = ok;
  box.querySelector('[data-a=no]').onclick = () => close();
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); ok(); }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $t.focus();
  $t.select();
}

// ---- aviso que aparece ao clicar na notificação
function reminderAlert(it) {
  const box = document.createElement('div');
  box.className = 'dialog rem-alert';
  box.innerHTML = `<div class="alert-icon">${I.bell}</div><h2></h2>
    <p class="alert-meta"></p>
    <div class="actions">
      <button class="btn" data-a="open">${t('Abrir nota')}</button>
      <span class="grow"></span>
      <button class="btn" data-a="s10">${t('Adiar 10 min')}</button>
      <button class="btn" data-a="s60">${t('Adiar 1 h')}</button>
      <button class="btn primary" data-a="done">${it.recur ? 'Ok' : t('Concluir')}</button>
    </div>`;
  box.querySelector('h2').textContent = it.title;
  box.querySelector('.alert-meta').innerHTML = `${esc(cap(whenText(it.at, it.time || '09:00')))}${it.recur ? ` · ${icoRepeat} ${esc(core.recurLabel(it.recur))}` : ''} · ${esc(noteName(it.file))}`;
  const close = overlay(box);
  const snooze = async min => {
    close();
    const until = await api.snooze(it.key, min);
    toast(t('Vou lembrar de novo às {time}', { time: core.hm(new Date(until)) }));
    loadReminders();
  };
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const act = a.dataset.a;
    if (act === 's10') snooze(10);
    else if (act === 's60') snooze(60);
    else if (act === 'open') { close(); await openFile(it.file, { line: it.line }); setView('notes'); }
    else if (act === 'done') {
      close();
      api.dismiss(it.key);
      if (!it.recur) {
        const cur = S.reminders.find(r => r.key === it.key) || it;
        if (!cur.done) await toggleReminderDone(cur);
      }
    }
  });
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
  box.querySelector('[data-a=done]').focus();
}

api.onRemindersChanged(() => loadReminders());
api.onReminderFired(it => {
  loadReminders();
  if (document.hasFocus() && $('#overlay').classList.contains('hidden')) reminderAlert(it);
});
api.onReminderAdvance((it, raw) => editLine(it.file, it.line, it.raw, raw).then(() => loadReminders()));
api.onCommand((name, payload) => {
  if (name === 'new-reminder') reminderDialog({});
  else if (name === 'calendar') setView('calendar');
  else if (name === 'today') setView('today');
  else if (name === 'reminder-alert' && payload) reminderAlert(payload);
  else if (name === 'update') updateDialog();
  else if (name === 'about') aboutDialog();
  else if (name === 'check-update') checkForUpdates();
  else if (name === 'set-lang') setLanguage(payload);
});

// ---- Sobre o Morrow (logo, versão instalada e links do projeto)
async function aboutDialog() {
  const box = document.createElement('div');
  box.className = 'dialog about-dialog';
  let ver = '';
  try { ver = (await api.updateStatus()).current || ''; } catch { /* sem versão */ }
  box.innerHTML = `<img class="brand-logo brand-dark" src="assets/brand/logo-dark.png" alt="Morrow"><img class="brand-logo brand-light" src="assets/brand/logo-light.png" alt="Morrow">
    <p class="about-tag">${t('Organize hoje. Planeje amanhã.')}</p>
    <p class="about-ver">${t('Versão <b>{version}</b> · Windows · código aberto (MIT)', { version: esc(ver || '—') })}</p>
    <div class="about-links"><a data-link="https://github.com/lucasfbb/morrow${getLang() === 'en' ? '/blob/main/README.en.md' : ''}">${t('Projeto no GitHub')}</a><a data-link="https://github.com/lucasfbb/morrow/blob/main/CHANGELOG.md">${t('Novidades')}</a><a data-link="https://github.com/lucasfbb/morrow/issues">${t('Relatar um problema')}</a></div>
    <p class="about-update" aria-live="polite"></p>
    <div class="actions"><button class="btn" data-act="check">${t('Procurar atualizações')}</button><button class="btn primary" data-act="close">${t('Fechar')}</button></div>`;
  const close = overlay(box);
  box.addEventListener('click', e => {
    const a = e.target.closest('[data-link]');
    if (a) { api.openLink(a.dataset.link); return; }
    if (e.target.closest('[data-act=check]')) { checkForUpdates({ btn: e.target.closest('[data-act=check]'), line: box.querySelector('.about-update'), close }); return; }
    if (e.target.closest('[data-act=close]')) close();
  });
  box.querySelector('[data-act=close]').focus();
}

// ---------------------------------------------------------------- áreas (uma por empresa + pessoal)
const AREA_COLORS = ['#5b5bd6', '#e5484d', '#30a46c', '#f76b15', '#0090ff', '#d6409f', '#12a594', '#e2a336'];
S.areas = [];
S.area = null; // null = todas
S.tasks = [];
S.recent = [];
S.rows = [];
S.areaLast = {};

const areaPath = a => trimSep(S.root) + '\\' + a.folder;
function areaOf(p) {
  if (!p || !S.root) return null;
  for (const a of S.areas) {
    const ap = areaPath(a);
    if (samePath(p, ap) || isInside(p, ap)) return a;
  }
  return null;
}
const inArea = (p, a = S.area) => !a || areaOf(p) === a;
const areaStyle = p => { const a = areaOf(p); return a ? ` style="--c:${a.color}"` : ''; };
function areaInitials(name) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : name.trim().slice(0, 2)).toUpperCase();
}
function findNode(nodes, p) {
  for (const n of nodes) {
    if (samePath(n.path, p)) return n;
    if (n.type === 'dir' && isInside(p, n.path)) { const f = findNode(n.children, p); if (f) return f; }
  }
  return null;
}

async function loadAreas() {
  try { S.areas = await api.getAreas(); } catch { S.areas = []; }
  const saved = ((S.config.areaSel || {})[S.root.toLowerCase()]) || '';
  S.area = S.areas.find(a => a.folder === saved) || null;
  renderRail();
  updateRootLabel();
}

// emblema (logo) da área, guardado em .morrow/icons dentro da pasta de notas
const areaImgUrl = a => (a && a.image && S.root ? toFileUrl(trimSep(S.root) + '\\' + a.image.replace(/\//g, '\\')) : '');
const areaMark = (a, cls = 'mark') => {
  const url = areaImgUrl(a);
  return url ? `<img class="${cls}" src="${url}" alt="">` : `<i class="dot" style="--c:${a.color}"></i>`;
};

function updateRootLabel() {
  const el = $('#root-name span');
  if (!S.root) return;
  el.innerHTML = S.area
    ? `${areaMark(S.area)}${esc(S.area.name)}`
    : esc(basename(trimSep(S.root)) || S.root);
  $('#root-name').title = S.area ? `${S.area.name} · ${areaPath(S.area)}` : S.root;
}

async function setArea(a, { open = true } = {}) {
  if (a === S.area) return;
  const key = x => (x ? x.folder : '');
  if (S.file) S.areaLast[key(S.area)] = S.file;
  S.area = a;
  S.config.areaSel = { ...(S.config.areaSel || {}), [S.root.toLowerCase()]: key(a) };
  api.setConfig('areaSel', S.config.areaSel);
  renderRail();
  updateRootLabel();
  updateCalBadge();
  renderIssuesNav();
  if (open && S.file && !inArea(S.file)) {
    await save();
    const last = S.areaLast[key(a)];
    if (last && flatFiles().some(f => samePath(f, last))) await openFile(last);
    else { closeFile(); if (S.view === 'notes') setView('today'); }
  }
  renderTree();
  if (S.view === 'calendar') renderCalendar();
  if (S.view === 'today') renderToday();
}

const rail = $('#rail');
function renderRail() {
  if (!rail) return;
  const items = S.areas.map((a, i) => {
    const n = dueCount(a);
    const url = areaImgUrl(a);
    const face = url ? `<span class="emb"><img src="${url}" alt=""></span>` : `<span>${esc(areaInitials(a.name))}</span>`;
    return `<button class="area-btn${url ? ' has-img' : ''}${S.area === a ? ' on' : ''}" data-i="${i}" style="--c:${a.color}" title="${esc(a.name)} (Alt+${i + 1})">${face}${n ? `<i class="cnt">${n > 9 ? '9+' : n}</i>` : ''}</button>`;
  }).join('');
  rail.innerHTML = `<button class="area-btn all${S.area ? '' : ' on'}" data-i="-1" title="${t('Todas as áreas (Alt+0)')}">${svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 18)}</button>
    <div class="rail-sep"></div>${items}
    <button class="area-btn add" data-act="add" title="${t('Nova área (uma por empresa, por exemplo)')}">${svg('<path d="M12 5v14M5 12h14"/>', 18)}</button>`;
}
rail.addEventListener('click', e => {
  const b = e.target.closest('.area-btn');
  if (!b || !S.root) return;
  if (b.dataset.act === 'add') { areaDialog({}); return; }
  const i = +b.dataset.i;
  setArea(i < 0 ? null : S.areas[i]);
});
rail.addEventListener('contextmenu', async e => {
  const b = e.target.closest('.area-btn[data-i]');
  e.preventDefault();
  if (!b || +b.dataset.i < 0) return;
  const a = S.areas[+b.dataset.i];
  const act = await api.contextMenu([
    { id: 'edit', label: t('Editar nome, cor e imagem…') },
    ...(a.image ? [{ id: 'noimg', label: t('Tirar a imagem') }] : []),
    { id: 'reveal', label: t('Mostrar pasta no Explorer') },
    '-',
    { id: 'remove', label: t('Deixar de ser área (as notas ficam)') },
  ]);
  if (act === 'edit') areaDialog({ edit: a });
  if (act === 'noimg') saveAreas(S.areas.map(x => (x === a ? { ...x, image: null } : x)));
  if (act === 'reveal') api.reveal(areaPath(a));
  if (act === 'remove') {
    const ok = await api.confirm(t('Tirar “{name}” das áreas?', { name: a.name }), t('A pasta e as notas continuam onde estão. Só deixa de aparecer como área separada.'), t('Tirar'));
    if (ok) saveAreas(S.areas.filter(x => x !== a));
  }
});

async function saveAreas(list, select) {
  try {
    const keep = S.area ? S.area.folder : null;
    S.areas = await api.setAreas(list.map(a => ({ name: a.name, folder: a.folder, color: a.color, image: a.image || null })));
    S.area = S.areas.find(a => a.folder === (select || keep)) || null;
    S.config.areaSel = { ...(S.config.areaSel || {}), [S.root.toLowerCase()]: S.area ? S.area.folder : '' };
    api.setConfig('areaSel', S.config.areaSel);
    await refreshTree();
    renderRail();
    updateRootLabel();
    updateCalBadge();
    if (S.view === 'today') renderToday();
    if (S.view === 'calendar') renderCalendar();
  } catch (err) { toast(errMsg(err)); }
}

function areaDialog({ edit = null, folder = null } = {}) {
  if (!S.root) return;
  const used = new Set(S.areas.map(a => a.folder.toLowerCase()));
  const dirs = S.tree.filter(n => n.type === 'dir' && !used.has(n.name.toLowerCase()) && n.name.toLowerCase() !== 'diário');
  let color = edit ? edit.color : AREA_COLORS.find(c => !S.areas.some(a => a.color === c)) || AREA_COLORS[0];
  let image = edit ? edit.image || null : null;
  const box = document.createElement('div');
  box.className = 'dialog area-dialog';
  box.innerHTML = `<h2>${edit ? t('Editar área') : t('Nova área')}</h2>
    <p class="where">${edit ? '' : t('Uma área por empresa (e uma para a vida pessoal). Cada uma é uma pasta, com as notas, tarefas e lembretes dela.')}</p>
    <input class="area-name" placeholder="${t('Nome. Ex.: Empresa X, Pessoal')}" spellcheck="false">
    <div class="swatches">${AREA_COLORS.map(c => `<button class="sw" data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div>
    <div class="emblem-row">
      <div class="emblem-box" title="${t('Arraste uma imagem para cá')}"></div>
      <div class="emblem-text">
        <div><b>${t('Imagem')}</b> <span class="opt">${t('(opcional)')}</span></div>
        <div class="hint">${t('O logo da empresa, por exemplo. Aparece na barra da esquerda no lugar das iniciais.')}</div>
        <div class="emblem-actions"><button class="btn small" data-a="img">${t('Escolher imagem…')}</button><button class="btn small" data-a="noimg">${t('Tirar')}</button></div>
      </div>
    </div>
    ${edit ? '' : `<div class="fields one"><label>${t('Pasta')}<select class="area-folder"><option value="">${t('Criar uma pasta nova com esse nome')}</option>${dirs.map(d => `<option value="${esc(d.name)}">${t('Usar a pasta “{name}”', { name: esc(d.name) })}</option>`).join('')}</select></label></div>`}
    <div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">${edit ? t('Salvar') : t('Criar área')}</button></div>`;
  const $n = box.querySelector('.area-name');
  const $f = box.querySelector('.area-folder');
  $n.value = edit ? edit.name : (folder || '');
  if ($f && folder) $f.value = folder;
  const $emb = box.querySelector('.emblem-box');
  const paint = () => {
    for (const s of box.querySelectorAll('.sw')) s.classList.toggle('on', s.dataset.c === color);
    $emb.style.setProperty('--c', color);
    const url = areaImgUrl({ image });
    $emb.classList.toggle('has-img', !!url);
    $emb.innerHTML = url ? `<img src="${url}" alt="">` : esc(areaInitials($n.value.trim() || '?'));
    box.querySelector('[data-a=noimg]').style.display = image ? '' : 'none';
  };
  box.querySelector('.swatches').addEventListener('click', e => {
    const s = e.target.closest('.sw');
    if (s) { color = s.dataset.c; paint(); }
  });
  const useImage = async getter => {
    try { const rel = await getter(); if (rel) { image = rel; paint(); } } catch (err) { toast(errMsg(err)); }
  };
  box.querySelector('[data-a=img]').onclick = () => useImage(() => api.pickAreaImage());
  box.querySelector('[data-a=noimg]').onclick = () => { image = null; paint(); };
  $emb.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); $emb.classList.add('drop'); });
  $emb.addEventListener('dragleave', () => $emb.classList.remove('drop'));
  $emb.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    $emb.classList.remove('drop');
    const file = [...(e.dataTransfer?.files || [])][0];
    const p = file && api.pathForFile(file);
    if (p) useImage(() => api.importAreaImage(p));
  });
  $emb.addEventListener('click', () => useImage(() => api.pickAreaImage()));
  paint();
  $n.addEventListener('input', () => { if (!image) paint(); });
  if ($f) $f.addEventListener('change', () => { if ($f.value && !$n.value.trim()) $n.value = $f.value; });
  const close = overlay(box);
  const ok = async () => {
    const name = $n.value.trim();
    if (!name) { $n.focus(); return; }
    close();
    if (edit) {
      await saveAreas(S.areas.map(a => (a === edit ? { ...a, name, color, image } : a)));
    } else {
      const f = ($f && $f.value) || name.replace(/[<>:"/\\|?*]/g, '-');
      await saveAreas([...S.areas, { name, folder: f, color, image }], f);
      toast(t('Área “{name}” criada', { name }));
      if (S.view === 'notes' && !S.file) setView('today');
    }
  };
  box.querySelector('[data-a=ok]').onclick = ok;
  box.querySelector('[data-a=no]').onclick = () => close();
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); ok(); }
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $n.focus();
  $n.select();
}

// ---------------------------------------------------------------- tela Hoje
function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return t('agora');
  if (m < 60) return t('há {n} min', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('há {n} h', { n: h });
  const d = Math.round(h / 24);
  return d === 1 ? t('ontem') : t('há {n} dias', { n: d });
}

function taskRow(task, i) {
  return `<div class="rem task" data-idx="${i}">
    <input type="checkbox" title="${t('Concluir')}">
    <div class="rem-body">
      <div class="rem-title">${esc(task.title)}</div>
      <div class="rem-meta"><a data-act="open" title="${t('Abrir a nota')}">${esc(noteName(task.file))}</a></div>
    </div>
    <button class="icon-btn" data-act="remind" title="${t('Dar uma data (vira lembrete)')}">${svg('<circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M5 4 2 7M19 4l3 3"/>', 15)}</button>
  </div>`;
}

function renderToday() {
  const el = $('#today');
  if (!S.root) { el.innerHTML = ''; return; }
  const now = new Date();
  const t0 = dayStart(now).getTime();
  const t1 = t0 + DAY;
  const week = t0 + 8 * DAY;
  const occ = occurrences(t0, week).filter(o => !o.done);
  const groups = S.area ? [S.area] : [...S.areas, null];
  const rows = [];
  const add = (item, kind) => { rows.push({ ...item, kind }); return rows.length - 1; };
  let total = { today: 0, late: 0, tasks: 0, issues: 0, prs: 0, alerts: 0 };

  const cards = groups.map(g => {
    const inG = p => (S.area ? true : (g ? areaOf(p) === g : !areaOf(p)));
    const late = S.reminders.filter(r => !r.done && !r.recur && r.at < t0 && inArea(r.file) && inG(r.file));
    const today = occ.filter(o => o.at < t1 && inG(o.file));
    const next = occ.filter(o => o.at >= t1 && inG(o.file)).slice(0, 5);
    const tasks = S.tasks.filter(t => inArea(t.file) && inG(t.file));
    const recent = S.recent.filter(r => inArea(r.file) && inG(r.file)).slice(0, 5);
    const inCard = i => issueInArea(i) && (S.area ? true : (g ? i.area === g.folder : !areaByFolder(i.area)));
    const iss = sortedIssues(S.issues.filter(i => !isPR(i) && !isAlertItem(i) && inCard(i)));
    const prs = S.issues.filter(i => isPR(i) && inCard(i));
    const alerts = S.issues.filter(i => isAlertItem(i) && inCard(i));
    total.alerts += alerts.length;
    total.issues += iss.length;
    total.prs += prs.length;
    total.today += today.length;
    total.late += late.length;
    total.tasks += tasks.length;
    if (!g && !S.area && !late.length && !today.length && !next.length && !tasks.length && !recent.length && !iss.length && !prs.length && !alerts.length) return '';
    const name = g ? g.name : (S.areas.length ? t('Geral') : t('Tudo'));
    const color = g ? g.color : 'var(--faint)';
    const empty = !late.length && !today.length && !tasks.length && !iss.length && !prs.length && !alerts.length;
    let html = `<section class="day-card" style="--c:${color}">
      <header>${g ? areaMark(g, 'mark card') : '<i class="dot"></i>'}<h3>${esc(name)}</h3>
        <span class="counts">${[today.length && t('{n} hoje', { n: today.length }), late.length && tn(late.length, '{n} atrasado', '{n} atrasados'), tasks.length && tn(tasks.length, '{n} tarefa', '{n} tarefas'), iss.length && tn(iss.length, '{n} issue', '{n} issues'), prs.length && tn(prs.length, '{n} PR', '{n} PRs'), alerts.length && tn(alerts.length, '{n} alerta', '{n} alertas')].filter(Boolean).join(' · ') || t('tudo em dia')}</span>
        <button class="icon-btn" data-ai="daily" data-ai-g="${g ? esc(g.folder) : ''}" title="${t('Daily de {name}', { name: esc(name) })}">${svg(ICO_DAILY, 15)}</button>
        <button class="icon-btn" data-ai="ask" data-ai-g="${g ? esc(g.folder) : ''}" title="${t('Perguntar sobre {name}', { name: esc(name) })}">${svg(ICO_ASK, 15)}</button>
        ${g && !S.area ? `<button class="icon-btn" data-area="${S.areas.indexOf(g)}" title="${t('Ver só {name}', { name: esc(g.name) })}">${svg('<path d="m9 6 6 6-6 6"/>', 15)}</button>` : ''}
      </header>`;
    if (alerts.length) {
      const shown = alerts.slice(0, 5);
      html += `<div class="sec late">${t('Produção')}</div>${shown.map(alertRow).join('')}`;
      if (alerts.length > shown.length) html += `<p class="more-line"><a data-act="alerts">${t('e mais {n}', { n: alerts.length - shown.length })}</a></p>`;
    }
    if (late.length) html += `<div class="sec late">${t('Atrasados')}</div>${late.map(r => reminderRow(r, add(r, 'rem'))).join('')}`;
    if (today.length) html += `<div class="sec">${t('Hoje')}</div>${today.map(o => reminderRow(o, add(o, 'rem'))).join('')}`;
    if (iss.length) {
      const shown = iss.slice(0, 6);
      html += `<div class="sec">${t('Issues')}</div>${shown.map(issueRow).join('')}`;
      if (iss.length > shown.length) html += `<p class="more-line"><a data-act="issues">${t('e mais {n}', { n: iss.length - shown.length })}</a></p>`;
    }
    if (prs.length) {
      const shown = prs.slice(0, 5);
      html += `<div class="sec">${t('Pull requests')}</div>${shown.map(prRow).join('')}`;
      if (prs.length > shown.length) html += `<p class="more-line"><a data-act="issues">${t('e mais {n}', { n: prs.length - shown.length })}</a></p>`;
    }
    if (tasks.length) {
      const shown = tasks.slice(0, 8);
      html += `<div class="sec">${t('Tarefas abertas')}</div>${shown.map(task => taskRow(task, add(task, 'task'))).join('')}`;
      if (tasks.length > shown.length) html += `<p class="more-line">${t('e mais {n} nas notas', { n: tasks.length - shown.length })}</p>`;
    }
    if (empty) html += `<p class="none">${t('Nada pendente aqui.')}</p>`;
    if (next.length) html += `<div class="sec">${t('Próximos dias')}</div><div class="next">${next.map(o => `<div class="next-item"><span>${esc(whenText(o.at, o.time))}</span>${esc(o.title)}</div>`).join('')}</div>`;
    if (recent.length) html += `<div class="sec">${t('Mexeu recentemente')}</div><div class="recent">${recent.map(r => `<a data-open="${esc(r.file)}"><span>${esc(noteName(r.file))}</span><em>${ago(r.mtime)}</em></a>`).join('')}</div>`;
    return html + '</section>';
  }).join('');
  S.rows = rows;

  const hour = now.getHours();
  const hello = hour < 5 ? t('Boa noite') : hour < 12 ? t('Bom dia') : hour < 18 ? t('Boa tarde') : t('Boa noite');
  const dateLong = now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const summary = [
    total.today ? t('{n} para hoje', { n: total.today }) : t('nada marcado para hoje'),
    total.late && tn(total.late, '{n} atrasado', '{n} atrasados'),
    total.tasks && tn(total.tasks, '{n} tarefa aberta', '{n} tarefas abertas'),
    total.issues && tn(total.issues, '{n} issue', '{n} issues'),
    total.prs && tn(total.prs, '{n} PR', '{n} PRs'),
    total.alerts && tn(total.alerts, '{n} alerta de produção', '{n} alertas de produção'),
  ].filter(Boolean).join(' · ');
  const setup = !S.areas.length
    ? `<div class="setup-card"><div><b>${t('Trabalha para mais de uma empresa?')}</b><br>${t('Crie uma área para cada uma (e uma pessoal). Cada área tem as próprias notas, tarefas e lembretes, e você vê tudo separado aqui.')}</div><button class="btn primary small" data-act="area">${t('Criar a primeira área')}</button></div>`
    : '';
  el.innerHTML = `<div class="today-inner">
    <header class="today-head">
      <div>
        <h1>${hello}!</h1>
        <p>${esc(cap(dateLong))}${S.area ? ` · <b style="color:${S.area.color}">${esc(S.area.name)}</b>` : ''} · ${esc(summary)}</p>
      </div>
      <span class="grow"></span>
      <button class="btn small" data-act="new-rem">${t('+ Lembrete')}</button>
      <button class="btn primary small" data-act="start">${t('Começar o dia')}</button>
    </header>
    ${setup}
    <div class="day-cards${groups.length === 1 ? ' single' : ''}">${cards}</div>
  </div>`;
}

$('#today').addEventListener('click', async e => {
  const aiBtn = e.target.closest('[data-ai]');
  if (aiBtn) {
    const g = S.areas.find(a => a.folder === aiBtn.dataset.aiG) || (S.area && !aiBtn.dataset.aiG ? null : null);
    if (aiBtn.dataset.ai === 'daily') dailyDialog(g); else askDialog(g);
    return;
  }
  if (await issueClick(e)) return;
  if (await rowAction(e)) return;
  const op = e.target.closest('[data-open]');
  if (op) { await openFile(op.dataset.open); setView('notes'); return; }
  const ar = e.target.closest('[data-area]');
  if (ar) { setArea(S.areas[+ar.dataset.area]); return; }
  const act = e.target.closest('[data-act]');
  if (!act) return;
  const a = act.dataset.act;
  if (a === 'start') openDailyNote(core.ymd(new Date()), true);
  else if (a === 'new-rem') reminderDialog({});
  else if (a === 'area') areaDialog({});
  else if (a === 'issues') issuesDialog();
  else if (a === 'alerts') alertsDialog();
});

// abre a tela Hoje na primeira vez do dia que o app aparece
function maybeShowToday() {
  if (!S.root || !$('#overlay').classList.contains('hidden')) return;
  const d = core.ymd(new Date());
  if (S.config.lastTodayDate === d) return;
  S.config.lastTodayDate = d;
  api.setConfig('lastTodayDate', d);
  setView('today');
}
window.addEventListener('focus', maybeShowToday);

// cabeçalho técnico (--- ... ---) some na leitura; as linhas viram vazias para manter a numeração
function hideFrontmatter(src) {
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

// ---------------------------------------------------------------- Granola
S.granola = { connected: false };
let granolaBox = null;

function navConn(el, { busy = false, error = false, logos = [], count = 0, hot = false } = {}) {
  if (!el) return;
  el.className = 'cnt conn-state';
  if (busy) { el.innerHTML = '<i class="cs-spin"></i>'; return; }
  if (error) { el.innerHTML = `<i class="cs-warn" title="${t('Uma conexão precisa de atenção')}">!</i>`; return; }
  if (!logos.length) { el.innerHTML = `<i class="cs-add" title="${t('Conectar')}">+</i>`; return; }
  const uniq = [...new Set(logos)].slice(0, 3);
  el.innerHTML = `<span class="cs-logos">${uniq.map(l => `<img src="${l}" alt="">`).join('')}</span>${count ? `<i class="cs-count${hot ? ' hot' : ''}">${count}</i>` : ''}`;
}

function renderGranolaNav() {
  const g = S.granola;
  navConn($('#cnt-meetings'), { busy: g.busy, error: !!g.error, logos: g.connected ? ['assets/integrations/granola.png'] : [], count: g.inbox || 0, hot: !!g.inbox });
}

// Fontes de reunião. Hoje só o Granola; outro app (outro anotador de reuniões) entra nesta lista
// com o próprio logo e as mesmas ações, sem mudar a tela.
const MEETING_SOURCES = [
  {
    id: 'granola',
    name: 'Granola',
    logo: 'assets/integrations/granola.png',
    state: () => S.granola,
    connect: () => api.granolaConnect(),
    sync: () => api.granolaSync(),
    disconnect: () => api.granolaDisconnect(),
    planNote: g => (g.plan === 'free' ? t('No plano gratuito do Granola, chegam as reuniões dos últimos 30 dias, sem a transcrição.') : ''),
  },
];

function sourceCard(src) {
  const g = src.state() || {};
  const waiting = g.busy && g.step === 'login';
  let line, btns = '', details = '';
  if (waiting) {
    line = t('Esperando o login no navegador…');
    details = `<div class="g-wait"><div class="spin"></div><div>${t('Abrimos o {service} no seu navegador. Entre na sua conta e autorize o Morrow; depois é só voltar para cá.', { service: esc(src.name) })}</div></div>`;
  } else if (!g.connected) {
    line = t('Não conectado');
    btns = `<button class="btn primary small" data-act="connect">${t('Conectar')}</button>`;
    details = `<p class="src-foot">${t('Usa o conector oficial do {service}. A sua senha fica só no {service}.', { service: esc(src.name) })}</p>`;
  } else {
    line = g.email ? t('Conectado como {email}', { email: esc(g.email) }) : t('Conectado');
    btns = `<button class="btn primary small" data-act="sync"${g.busy ? ' disabled' : ''}>${g.busy ? t('Sincronizando…') : t('Sincronizar agora')}</button>`;
    const last = g.lastSync ? ago(new Date(g.lastSync).getTime()) : t('ainda não');
    const plan = src.planNote ? src.planNote(g) : '';
    details = `<div class="g-stats"><span>${t('<b>{n}</b> reuniões importadas', { n: g.imported || 0 })}</span><span>${t('Última sincronização:')} <b>${g.busy ? t('agora…') : esc(last)}</b></span></div>
      ${plan ? `<p class="g-note">${esc(plan)}</p>` : ''}
      ${g.inbox ? `<div class="g-inbox"><b>${tn(g.inbox, '{n} reunião a classificar.', '{n} reuniões a classificar.')}</b> ${t('Arraste para a pasta do cliente certo e o Morrow aprende: as próximas daquela empresa já vão direto.')}<button class="btn small" data-act="inbox">${t('Ver')}</button></div>` : ''}
      <button class="linkish" data-act="disconnect">${t('Desconectar o {service}', { service: esc(src.name) })}</button>`;
  }
  const err = g.error && !waiting ? `<p class="g-error">${esc(g.error)}</p>` : '';
  return `<section class="src-card${g.connected ? ' on' : ''}" data-src="${src.id}">
    <header>
      <img class="src-logo" src="${src.logo}" alt="">
      <div class="src-id"><b>${esc(src.name)}</b><span class="${g.connected ? 'ok' : ''}">${line}</span></div>
      <div class="src-btns">${btns}</div>
    </header>
    ${details}${err}
  </section>`;
}

let meetingsBox = null;
function meetingsDialog() {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = 'dialog meetings-dialog';
  const paint = () => {
    box.innerHTML = `<h2>${svg('<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>', 18)} ${t('Reuniões')}</h2>
      <p class="g-lead">${t('Traga as reuniões do app que você usa para anotar. Elas chegam como notas na pasta do cliente certo, com o resumo e os próximos passos como tarefas.')}</p>
      <div class="src-list">${MEETING_SOURCES.map(sourceCard).join('')}</div>
      <div class="actions"><span class="src-legal">${t('Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.')}</span><button class="btn" data-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  meetingsBox = { paint };
  granolaBox = meetingsBox;
  const close = overlay(box, () => { meetingsBox = null; granolaBox = null; });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    const card = b.closest('[data-src]');
    const src = card && MEETING_SOURCES.find(x => x.id === card.dataset.src);
    if (!src) return;
    if (act === 'connect') {
      S.granola = { ...S.granola, busy: true, step: 'login', error: null }; paint(); renderGranolaNav();
      const r = await src.connect();
      if (!r.ok) { S.granola = { ...S.granola, busy: false, step: null, error: r.error }; paint(); renderGranolaNav(); }
    } else if (act === 'sync') {
      const r = await src.sync();
      if (r.ok) toast(r.added ? granolaImportedText(r) : t('Nenhuma reunião nova no {service}', { service: src.name }));
    } else if (act === 'disconnect') {
      const ok = await api.confirm(t('Desconectar o {service}?', { service: src.name }), t('As reuniões que já viraram notas continuam no Morrow. Só para de chegar reunião nova.'), t('Desconectar'));
      if (ok) await src.disconnect();
    } else if (act === 'inbox') {
      close();
      openGranolaInbox();
    }
  });
}

function openGranolaInbox() {
  const dir = trimSep(S.root) + '\\Reuniões a classificar'; // folder name is a data path (see granola.js)
  setArea(null).then(() => {
    S.expanded.add(dir.toLowerCase());
    saveExpanded();
    renderTree();
    const first = flatFiles().find(f => isInside(f, dir));
    if (first) openFile(first);
  });
}

const granolaImportedText = r => tn(r.added, '{n} reunião nova do Granola', '{n} reuniões novas do Granola') + (r.toInbox ? ' · ' + t('{n} para classificar', { n: r.toInbox }) : '');

api.onGranolaStatus(s => {
  S.granola = s;
  renderGranolaNav();
  if (granolaBox) granolaBox.paint();
});
api.onGranolaImported(r => { toast(granolaImportedText(r)); refreshTree(); loadReminders(); });
api.onGranolaLearned(l => {
  toast(t('Aprendi: reuniões de {domains} vão para {area}', { domains: l.domains.join(', '), area: l.area }) + (l.moved ? ' ' + tn(l.moved, '({n} movida agora)', '({n} movidas agora)') : ''));
  refreshTree();
});

// ---------------------------------------------------------------- Jira e Linear (issues por área)
S.issues = [];
S.issuesStatus = { connections: [] };
const ISSUE_SOURCES = [
  { id: 'jira', name: 'Jira', logo: 'assets/integrations/jira.svg', hint: t('Cada empresa pode ter o próprio Jira: conecte uma conta para cada uma. Para entrar com outra conta, troque de conta na tela da Atlassian. Se as duas empresas estão na mesma conta, conecte de novo e escolha o outro site.') },
  { id: 'linear', name: 'Linear', logo: 'assets/integrations/linear.png', hint: t('Na tela do Linear, escolha o workspace da empresa. Para outro workspace, conecte de novo.') },
  { id: 'github', name: 'GitHub', logo: 'assets/integrations/github.svg', hint: t('Mostra os seus PRs abertos e os que pedem o seu review. Usa outra conta do GitHub em outra empresa? Conecte de novo e entre com ela. Se uma conta serve a mais de uma empresa, marque as organizações de cada área.') },
];
const ALERT_SOURCES = [
  { id: 'sentry', name: 'Sentry', logo: 'assets/integrations/sentry.svg', hint: t('Mostra os erros sem resolver atribuídos a você e os novos das últimas 24 horas, na organização de cada área. Para outra empresa, conecte de novo. O filtro aceita a busca do Sentry, por exemplo project:api environment:production.') },
  { id: 'datadog', name: 'Datadog', logo: 'assets/integrations/datadog.svg', hint: t('Mostra os monitores em alerta ou aviso (os silenciados ficam de fora) e os incidentes em andamento. Para outra empresa, conecte de novo. O filtro aceita a busca de monitores do Datadog, por exemplo team:pagamentos ou service:api.') },
];
const ALL_SOURCES = () => [...ISSUE_SOURCES, ...ALERT_SOURCES];
const isAlertItem = i => i.service === 'sentry' || i.service === 'datadog';
const ICO_ALERT = '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>';
function alertRow(a) {
  const when = a.when ? ago(new Date(a.when).getTime()) : '';
  const meta = [a.detail && esc(a.detail), a.count ? tn(a.count, '{n} evento', '{n} eventos') : '', a.users ? tn(a.users, '{n} usuário', '{n} usuários') : '', when && esc(when)].filter(Boolean).join(' · ');
  return `<div class="rem issue alert lv-${esc(a.level)}" data-issue="${esc(a.conn)}|${esc(a.key)}">
    <img class="iss-logo" src="${issueLogo(a.service)}" alt="" title="${esc(a.serviceName)}">
    <div class="rem-body">
      <div class="rem-title">${a.kind === 'issue' ? `<a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(a.serviceName) })}">${esc(a.key)}</a> ` : ''}<a class="al-title" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(a.serviceName) })}">${esc(a.title)}</a></div>
      <div class="rem-meta"><span class="iss-st al-${esc(a.level)}">${esc(tv(a.status))}</span>${meta ? ' · ' + meta : ''}</div>
    </div>
  </div>`;
}
const isPR = i => i.service === 'github';
// PRs que citam a issue (pela chave no branch ou no título)
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, c => '\\' + c);
function prsOfIssue(issue) {
  const re = new RegExp(`(^|[^A-Z0-9])${reEsc(issue.key.toUpperCase())}($|[^0-9])`);
  return S.issues.filter(p => isPR(p) && p.area === issue.area && p.kind === 'mine' && re.test(`${p.branch} ${p.title}`.toUpperCase()));
}
// keys are the Portuguese status values from github-core.js (data); the screen shows tv(status)
const PR_TONE = { 'pede o seu review': 'ask', conflito: 'bad', 'CI falhou': 'bad', 'pediram mudanças': 'bad', aprovado: 'good', 'aprovado, CI rodando': 'good', rascunho: 'mute' };
function prRow(p) {
  const issue = S.issues.find(i => !isPR(i) && i.area === p.area && prsOfIssue(i).includes(p));
  return `<div class="rem issue pr" data-issue="${esc(p.conn)}|${esc(p.key)}">
    <img class="iss-logo" src="${issueLogo('github')}" alt="" title="GitHub">
    <div class="rem-body">
      <div class="rem-title"><a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: 'GitHub' })}">${esc(p.key)}</a> ${esc(p.title)}</div>
      <div class="rem-meta"><span class="iss-st pr-${PR_TONE[p.status] || 'wait'}">${esc(tv(p.status))}</span>${p.comments ? ` · ${tn(p.comments, '{n} comentário', '{n} comentários')}` : ''}${issue ? ` · ${esc(issue.key)}` : ''}</div>
    </div>
  </div>`;
}
const ICO_ISSUES = '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>';
const icoNote = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>', 15);
const issueLogo = svc => (ALL_SOURCES().find(s => s.id === svc) || {}).logo || '';
const areaByFolder = f => (f ? S.areas.find(a => a.folder === f) || null : null);
const issueInArea = i => !S.area || i.area === S.area.folder;
const fmtDue = d => fmtDate(d, { day: '2-digit', month: '2-digit' });

// atrasadas e com prazo primeiro, depois em andamento, depois o resto
function sortedIssues(list) {
  const today = core.ymd(new Date());
  const rank = i => (i.due && i.due < today ? 0 : i.due === today ? 1 : i.stage === 'doing' ? 2 : i.due ? 3 : 4);
  return list.slice().sort((a, b) => rank(a) - rank(b) || String(a.due || '9').localeCompare(String(b.due || '9')) || String(b.updated || '').localeCompare(String(a.updated || '')));
}

function issueRow(i) {
  const today = core.ymd(new Date());
  const due = i.due ? (i.due < today ? t('venceu {date}', { date: fmtDue(i.due) }) : i.due === today ? t('vence hoje') : t('prazo {date}', { date: fmtDue(i.due) })) : '';
  const late = i.due && i.due <= today;
  return `<div class="rem issue${late ? ' late' : ''}" data-issue="${esc(i.conn)}|${esc(i.key)}">
    <img class="iss-logo" src="${issueLogo(i.service)}" alt="" title="${esc(i.serviceName)}">
    <div class="rem-body">
      <div class="rem-title"><a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(i.serviceName) })}">${esc(i.key)}</a> ${esc(i.title)}</div>
      <div class="rem-meta"><span class="iss-st ${esc(i.stage)}">${esc(i.status || '—')}</span>${due ? ` · <span class="iss-due">${due}</span>` : ''}${(() => { const ps = prsOfIssue(i); return ps.length ? ` · PR ${esc(ps.map(p => tv(p.status)).join(', '))}` : ''; })()}${i.note ? ` · <a data-act="iss-note">${t('Onde parei')}</a>` : ''}</div>
    </div>
    <button class="icon-btn" data-act="iss-note" title="${i.note ? t('Abrir a nota “Onde parei”') : t('Criar a nota “Onde parei” desta issue')}">${icoNote}</button>
  </div>`;
}

// clique numa linha de issue (tela Hoje e calendário)
async function issueClick(e) {
  const row = e.target.closest('[data-issue]');
  if (!row) return false;
  const [conn, key] = row.dataset.issue.split('|');
  const it = S.issues.find(i => i.conn === conn && i.key === key);
  const act = e.target.closest('[data-act]');
  if (!it || !act) return true;
  if (act.dataset.act === 'iss-open' && it.url) api.openLink(it.url);
  else if (act.dataset.act === 'iss-note') {
    try {
      const p = await api.issuesNote(it.conn, it.key);
      await refreshTree();
      await openFile(p);
      setView('notes');
      loadReminders();
    } catch (err) { toast(errMsg(err)); }
  }
  return true;
}

function renderIssuesNav() {
  renderAlertsNav();
  const cs = (S.issuesStatus.connections || []).filter(x => !x.alerts);
  const today = core.ymd(new Date());
  const mine = S.issues.filter(i => issueInArea(i) && !isAlertItem(i) && (!isPR(i) || i.kind === 'review' || PR_TONE[i.status] === 'bad'));
  navConn($('#cnt-issues'), {
    busy: cs.some(x => x.busy),
    error: cs.some(x => x.error || x.needsSite || !x.connected),
    logos: cs.map(x => issueLogo(x.service)),
    count: mine.length,
    hot: mine.some(i => (i.due && i.due <= today) || (isPR(i) && i.kind === 'review')),
  });
}

function renderAlertsNav() {
  const cs = (S.issuesStatus.connections || []).filter(x => x.alerts);
  const mine = S.issues.filter(i => isAlertItem(i) && issueInArea(i));
  navConn($('#cnt-alerts'), {
    busy: cs.some(x => x.busy),
    error: cs.some(x => x.error || x.needsSite || !x.connected),
    logos: cs.map(x => issueLogo(x.service)),
    count: mine.length,
    hot: mine.some(i => i.level === 'alert' || i.mine),
  });
}

let issuesBox = null;
let issuesPick = null; // serviço escolhendo a área antes do login

function connRow(c) {
  if (c.busy && c.step === 'code') {
    return `<div class="conn" data-id="${c.id}"><div class="gh-code">
      <div class="gh-code-top"><div class="spin"></div><div>${c.areaName ? t('Abrimos o GitHub no navegador. Cole este código lá (já está copiado) e autorize o Morrow com a conta da <b>{area}</b>:', { area: esc(c.areaName) }) : t('Abrimos o GitHub no navegador. Cole este código lá (já está copiado) e autorize o Morrow:')}</div></div>
      <div class="gh-code-row"><code>${esc(c.userCode || '')}</code><button class="btn small" data-act="copy-code">${t('Copiar')}</button><button class="btn small" data-act="open-code">${t('Abrir o GitHub')}</button><button class="btn small" data-act="remove-now">${t('Cancelar')}</button></div>
    </div></div>`;
  }
  if (c.busy && c.step === 'login') {
    return `<div class="conn" data-id="${c.id}"><div class="g-wait"><div class="spin"></div><div>${c.areaName ? t('Abrimos o {service} no seu navegador. Entre na conta da <b>{area}</b> e autorize o Morrow; depois é só voltar para cá.', { service: esc(c.name), area: esc(c.areaName) }) : t('Abrimos o {service} no seu navegador. Entre na conta e autorize o Morrow; depois é só voltar para cá.', { service: esc(c.name) })}</div></div></div>`;
  }
  const line = !c.connected ? t('O acesso expirou')
    : c.busy ? t('Sincronizando…')
      : c.needsSite ? (c.service === 'sentry' ? t('Escolha a organização do Sentry desta empresa') : t('Escolha o site do Jira desta empresa'))
        : `${c.alerts ? tn(c.count, '{n} alerta agora', '{n} alertas agora') : c.service === 'github' ? tn(c.count, '{n} PR aberto', '{n} PRs abertos') : tn(c.count, '{n} issue aberta', '{n} issues abertas')} · ${c.lastSync ? ago(new Date(c.lastSync).getTime()) : t('ainda não sincronizou')}`;
  const areaSel = S.areas.length
    ? `<label class="conn-field">${t('Área')} <select data-act="area"><option value="">${t('Geral (sem área)')}</option>${S.areas.map(a => `<option value="${esc(a.folder)}"${a.folder === c.area ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>`
    : '';
  const site = c.sites.length > 1
    ? `<label class="conn-field">${c.service === 'sentry' ? t('Organização') : t('Site')} <select data-act="site"><option value="">${t('Escolha…')}</option>${c.sites.map(s => `<option value="${esc(s.id)}"${c.site && c.site.id === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`
    : c.site ? `<span class="conn-site">${esc(c.site.name)}</span>` : c.region ? `<span class="conn-site">${esc(((S.issuesStatus.datadogSites || []).find(x => x.id === c.region) || {}).name || c.region)}</span>` : '';
  const filter = c.alerts
    ? `<label class="conn-field conn-filter">${t('Filtro')} <input type="text" data-act="filter" value="${esc(c.filter || '')}" placeholder="${c.service === 'sentry' ? t('ex.: project:api environment:production') : t('ex.: team:pagamentos service:api')}" spellcheck="false"></label>`
    : '';
  const owners = c.service === 'github'
    ? (c.ownersSeen.length
      ? `<div class="conn-owners"><span>${t('Organizações desta área')}</span>${c.ownersSeen.map(o => `<label class="own"><input type="checkbox" data-act="owner" value="${esc(o)}"${c.owners.includes(o) ? ' checked' : ''}>${esc(o)}</label>`).join('')}<em>${c.owners.length ? '' : t('Nenhuma marcada: mostra os PRs de todas.')}</em></div>`
      : `<div class="conn-owners"><em>${t('As organizações aparecem aqui depois da primeira sincronização.')}</em></div>`)
    : '';
  const area = areaByFolder(c.area);
  return `<div class="conn${c.error || c.needsSite || !c.connected ? ' warn' : ''}" data-id="${c.id}">
    <div class="conn-main">
      ${area ? areaMark(area, 'mark conn-mark') : ''}
      <div class="conn-id"><b>${esc(c.label || c.name)}</b><span>${esc(line)}</span></div>
      ${!c.connected ? `<button class="btn small primary" data-act="reconnect">${t('Conectar de novo')}</button>` : ''}
      <button class="icon-btn" data-act="remove" title="${t('Desconectar esta conta')}">${icoTrash}</button>
    </div>
    ${areaSel || site ? `<div class="conn-fields">${areaSel}${site}</div>` : ''}
    ${filter ? `<div class="conn-fields">${filter}</div>` : ''}
    ${owners}
    ${c.warning ? `<p class="g-note">${esc(c.warning)}</p>` : ''}
    ${c.error ? `<p class="g-error">${esc(c.error)}</p>` : ''}
  </div>`;
}

function issueSourceCard(src) {
  const list = (S.issuesStatus.connections || []).filter(c => c.service === src.id);
  const any = list.length > 0;
  const waiting = list.some(c => c.busy && (c.step === 'login' || c.step === 'code'));
  const unavailable = src.id === 'github' && !S.issuesStatus.githubReady;
  const picking = issuesPick === src.id;
  const picker = picking
    ? `<div class="conn-pick"><span>${src.id === 'sentry' || src.id === 'datadog' ? t('Esses alertas são de qual empresa?') : t('Essas issues são de qual empresa?')}</span>
        ${S.areas.length ? `<select data-pick-area>${S.areas.map(a => `<option value="${esc(a.folder)}"${S.area && S.area.folder === a.folder ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="">${t('Nenhuma (Geral)')}</option></select>` : ''}
        ${src.id === 'datadog' ? `<select data-pick-region title="${t('Região da conta no Datadog (está no endereço que você usa: app.datadoghq.com, us5.datadoghq.com...)')}">${(S.issuesStatus.datadogSites || []).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>` : ''}
        <button class="btn primary small" data-act="go">${t('Entrar no {service}', { service: esc(src.name) })}</button><button class="btn small" data-act="cancel">${t('Cancelar')}</button></div>`
    : '';
  return `<section class="src-card${any ? ' on' : ''}" data-src="${src.id}">
    <header>
      <img class="src-logo" src="${src.logo}" alt="">
      <div class="src-id"><b>${esc(src.name)}</b><span class="${any ? 'ok' : ''}">${any ? tn(list.length, '{n} conta conectada', '{n} contas conectadas') : t('Não conectado')}</span></div>
      <div class="src-btns">${picking || waiting ? '' : unavailable ? `<span class="soon">${t('em breve')}</span>` : `<button class="btn ${any ? '' : 'primary '}small" data-act="add">${any ? t('+ Outra conta') : t('Conectar')}</button>`}</div>
    </header>
    ${picker}
    ${list.length ? `<div class="conn-list">${list.map(connRow).join('')}</div>` : ''}
    <p class="src-foot">${any ? esc(src.hint) : src.id === 'sentry' ? t('Usa o conector oficial do Sentry, só para ler os erros. A senha fica no Sentry.') : src.id === 'datadog' ? t('Usa o conector oficial do Datadog, só para ler monitores e incidentes. A senha fica no Datadog. Escolha a região da conta antes de entrar.') : src.id === 'github' ? t('Login por código no próprio GitHub, só para ler os seus PRs e os reviews pedidos a você. A senha fica no GitHub.') : t('Usa o conector oficial do {service}, só para ler as issues atribuídas a você. A senha fica no {service}.', { service: esc(src.name) })}</p>
  </section>`;
}

async function connectIssues(service, area, opts) {
  const r = await api.issuesConnect(service, area, opts);
  const alerts = service === 'sentry' || service === 'datadog';
  if (!r.ok) toast(r.error || t('Não deu para conectar'));
  else if (r.needsSite) toast(service === 'sentry' ? t('Escolha qual organização do Sentry é desta empresa') : t('Escolha qual site do Jira é desta empresa'));
  else toast(alerts ? t('Conectado! Os alertas aparecem na tela Hoje') : t('Conectado! As issues aparecem na tela Hoje'));
  loadReminders();
  return r;
}

const ISSUES_DIALOG = {
  cls: 'issues-dialog', icon: ICO_ISSUES, title: t('Issues e PRs'), sources: () => ISSUE_SOURCES,
  lead: t('Veja no Morrow as issues atribuídas a você e os seus pull requests, separados por empresa. Aparecem na tela Hoje e, quando têm prazo, no calendário. Cada issue pode ganhar uma nota “Onde parei”.'),
  legal: t('Só leitura: o Morrow nunca muda nada no Jira, no Linear ou no GitHub. Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.'),
};
const ALERTS_DIALOG = {
  cls: 'alerts-dialog', icon: ICO_ALERT, title: t('Produção'), sources: () => ALERT_SOURCES,
  lead: t('Veja no Morrow os alertas de produção de cada empresa: erros do Sentry e monitores e incidentes do Datadog. Aparecem no topo da tela Hoje daquele cliente, e alerta novo vira notificação do Windows (o Morrow confere a cada 5 minutos).'),
  legal: t('Só leitura: o Morrow nunca muda nada no Sentry ou no Datadog. Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.'),
};
const alertsDialog = () => issuesDialog(ALERTS_DIALOG);
function issuesDialog(cfg = ISSUES_DIALOG) {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = `dialog meetings-dialog ${cfg.cls}`;
  const paint = () => {
    // não redesenha com uma lista aberta ou um campo em edição
    if (box.contains(document.activeElement) && /^(SELECT|INPUT)$/.test(document.activeElement.tagName)) return;
    const ids = cfg.sources().map(x => x.id);
    const cs = (S.issuesStatus.connections || []).filter(c => ids.includes(c.service));
    box.innerHTML = `<h2>${svg(cfg.icon, 18)} ${esc(cfg.title)}</h2>
      <p class="g-lead">${esc(cfg.lead)}</p>
      <div class="src-list">${cfg.sources().map(issueSourceCard).join('')}</div>
      <div class="actions"><span class="src-legal">${esc(cfg.legal)}</span>${cs.length ? `<button class="btn" data-act="sync">${t('Sincronizar')}</button>` : ''}<button class="btn" data-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  issuesBox = { paint };
  const close = overlay(box, () => { issuesBox = null; issuesPick = null; });
  box.addEventListener('change', async e => {
    const row = e.target.closest('[data-id]');
    if (!row) return;
    const id = row.dataset.id;
    const sel = e.target;
    sel.blur();
    if (sel.matches('[data-act=area]')) S.issuesStatus = await api.issuesUpdate(id, { area: sel.value || null });
    else if (sel.matches('[data-act=site]') && sel.value) S.issuesStatus = await api.issuesUpdate(id, { site: sel.value });
    else if (sel.matches('[data-act=owner]')) S.issuesStatus = await api.issuesUpdate(id, { owners: [...row.querySelectorAll('[data-act=owner]:checked')].map(x => x.value) });
    else if (sel.matches('[data-act=filter]')) S.issuesStatus = await api.issuesUpdate(id, { filter: sel.value.trim() });
    paint();
    loadReminders();
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    if (act === 'sync') {
      b.disabled = true;
      const r = await api.issuesSync();
      toast(r.ok ? t('Issues atualizadas') : r.error);
      loadReminders();
      return;
    }
    const card = b.closest('[data-src]');
    const svc = card && card.dataset.src;
    const row = b.closest('[data-id]');
    const c = row && (S.issuesStatus.connections || []).find(x => x.id === row.dataset.id);
    if (act === 'add') {
      if (!S.areas.length && svc !== 'datadog') connectIssues(svc, null);
      else { issuesPick = svc; paint(); }
    } else if (act === 'cancel') { issuesPick = null; paint(); }
    else if (act === 'go') {
      const areaSel = card.querySelector('[data-pick-area]');
      const regionSel = card.querySelector('[data-pick-region]');
      const area = areaSel ? areaSel.value || null : null;
      issuesPick = null;
      paint();
      connectIssues(svc, area, regionSel ? { region: regionSel.value } : {});
    } else if (act === 'remove' && c) {
      const ok = await api.confirm(t('Desconectar {name}?', { name: c.label || c.name }), c.alerts ? t('Os alertas desta conta somem do Morrow.') : t('As issues desta conta somem do Morrow. As notas “Onde parei” continuam nas suas pastas.'), t('Desconectar'));
      if (ok) { await api.issuesDisconnect(c.id); loadReminders(); }
    } else if (act === 'copy-code' && c) { navigator.clipboard.writeText(c.userCode || '').then(() => toast(t('Código copiado')), () => {}); }
    else if (act === 'open-code' && c) api.openLink(c.verifyUrl || 'https://github.com/login/device');
    else if (act === 'remove-now' && c) { await api.issuesDisconnect(c.id); loadReminders(); }
    else if (act === 'reconnect' && c) {
      const r = await connectIssues(c.service, c.area, c.region ? { region: c.region } : {});
      if (r && r.ok) { await api.issuesDisconnect(c.id); loadReminders(); }
    }
  });
}

api.onIssuesStatus(s => {
  S.issuesStatus = s;
  renderIssuesNav();
  if (issuesBox) issuesBox.paint();
});
api.onIssuesChanged(() => loadReminders());

// ---------------------------------------------------------------- IA com o plano do ChatGPT (opcional)
S.ai = { connected: false };
const ICO_AI = '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM6 16l.6 1.4L8 18l-1.4.6L6 20l-.6-1.4L4 18l1.4-.6z"/>';
const ICO_DAILY = '<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="17" r="3"/>';
const ICO_ASK = '<path d="M4 5h16v11H9l-5 4z"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.4M12 14.5v.5"/>';
const GERAL = '__geral__';
const aiKey = g => (g ? g.folder : GERAL);
const aiAllowedList = () => ((S.config.aiAreas || {})[(S.root || '').toLowerCase()] || []);
const aiAllowed = g => aiAllowedList().includes(aiKey(g));
function setAiAllowed(g, on) {
  const cur = new Set(aiAllowedList());
  if (on) cur.add(aiKey(g)); else cur.delete(aiKey(g));
  S.config.aiAreas = { ...(S.config.aiAreas || {}), [(S.root || '').toLowerCase()]: [...cur] };
  api.setConfig('aiAreas', S.config.aiAreas);
}
const aiReady = () => S.ai.connected && S.ai.plan;
const areaName = g => (g ? g.name : (S.areas.length ? t('Geral') : t('Tudo')));

// ---------- bolinha de uso ----------
const fmtTok = n => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',')} mi` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n || 0));
const pctOf = (v, lim) => (lim ? Math.min(100, Math.round((v / lim) * 100)) : null);
const ringTone = p => (p == null ? 'none' : p >= 90 ? 'bad' : p >= 70 ? 'warn' : 'ok');
function usageRing(p, size = 16, label = '') {
  const v = p == null ? 0 : p;
  return `<span class="u-ring ${ringTone(p)}" style="--p:${v};--s:${size}px"${label ? ` title="${esc(label)}"` : ''}><i></i></span>`;
}
function resetText(iso) {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return t('renova agora');
  const total = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(total / 60), m = total % 60;
  return h >= 24 ? tn(Math.round(h / 24), 'renova em {n} dia', 'renova em {n} dias') : h ? t('renova em {h} h {m} min', { h, m }) : t('renova em {m} min', { m });
}
// o número principal da bolinha: o do plano, se a OpenAI mandou; senão, o limite diário do Morrow
function usageMain() {
  const plan = S.ai.usage && S.ai.usage.plan && S.ai.usage.plan.primary;
  if (!plan) return { pct: null, text: '' };
  const h = plan.windowMinutes ? Math.round(plan.windowMinutes / 60) : 5;
  return { pct: Math.round(plan.used), text: t('{pct}% da janela de {h} h', { pct: Math.round(plan.used), h }) + (plan.resetsAt ? ' · ' + resetText(plan.resetsAt) : '') };
}

const OPENAI_MARK = '<path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>';
// anel de uso com o logo da OpenAI no meio
function aiRing(p, size = 34) {
  const r = 15, c = 2 * Math.PI * r;
  const v = p == null ? 0 : Math.max(0, Math.min(100, p));
  return `<svg class="ring ${ringTone(p)}" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
    <circle class="ring-track" cx="18" cy="18" r="${r}"/>
    <circle class="ring-bar" cx="18" cy="18" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(2)}" transform="rotate(-90 18 18)"/>
    <g transform="translate(10.5 10.5) scale(0.625)"><path class="ring-logo" d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></g>
  </svg>`;
}

function renderAiNav() {
  const dock = $('#ai-dock');
  if (!dock) return;
  const a = S.ai || {};
  const m = usageMain();
  const plan = a.usage && a.usage.plan && a.usage.plan.primary;
  $('#ai-ring').innerHTML = aiRing(a.connected ? m.pct : null, 34);
  dock.classList.toggle('off', !a.connected);
  dock.classList.toggle('busy', !!a.busy);
  const title = $('#ai-dock-title'), sub = $('#ai-dock-sub');
  if (a.busy === 'login') { title.textContent = t('Assistente'); sub.textContent = t('Esperando o login…'); }
  else if (!a.connected) { title.textContent = t('Assistente'); sub.textContent = t('Conectar o ChatGPT'); }
  else if (!a.plan) { title.textContent = t('Assistente'); sub.textContent = t('Autorizar o uso do plano'); }
  else if (plan) { title.textContent = t('{pct}% da janela de {h} h', { pct: Math.round(plan.used), h: plan.windowMinutes ? Math.round(plan.windowMinutes / 60) : 5 }); sub.textContent = plan.resetsAt ? cap(resetText(plan.resetsAt)) : t('Plano do ChatGPT'); }
  else { title.textContent = t('Assistente'); sub.textContent = t('ChatGPT conectado'); }
  dock.title = m.text ? t('Plano do ChatGPT: {usage}', { usage: m.text }) : t('Assistente com o seu plano do ChatGPT');
}

// respostas em pedaços
const aiStreams = new Map();
api.onAiDelta(({ id, text }) => { const f = aiStreams.get(id); if (f) f(text); });
async function aiRun({ instructions, input, onText }) {
  const id = Math.random().toString(36).slice(2);
  let acc = '';
  aiStreams.set(id, d => { acc += d; onText(acc); });
  try { return await api.aiAsk(id, { instructions, input }); } finally { aiStreams.delete(id); }
}

const aiUsageLine = () => { const m = usageMain(); return `<div class="ai-usage"><span class="ai-badge">${t('Usando o plano do ChatGPT')}</span>${m.pct == null ? '' : `${usageRing(m.pct, 14)}<span class="u-mini">${esc(m.text)}</span>`}<button class="linkish" data-ai-act="usage">${t('Gerenciar uso')}</button></div>`; };
function aiErrorHtml(r) {
  if (r.limit) return `<div class="ai-limit"><b>${t('Limite de uso atingido')}</b><p>${t('Confira o limite do seu plano ou deste app nas configurações do ChatGPT.')}</p><button class="btn primary small" data-ai-act="usage">${t('Gerenciar uso')}</button></div>`;
  const reconnect = ['not_connected', 'session_ended', 'subscription_sharing_invalid_user', 'unauthorized', 'plan_disabled'].includes(r.code);
  return `<p class="g-error">${esc(r.error || t('Algo deu errado.'))}</p>${reconnect ? `<button class="btn small" data-ai-act="open">${t('Conectar o ChatGPT')}</button>` : ''}`;
}

// ---------- contexto que o Morrow monta para a IA (só da área pedida) ----------
const inAreaG = (p, g) => (g ? areaOf(p) === g : !areaOf(p));
function areaFacts(g) {
  const now = new Date();
  const t0 = dayStart(now).getTime(), t1 = t0 + DAY;
  const ymdNow = core.ymd(now);
  const iss = S.issues.filter(i => (g ? i.area === g.folder : !areaByFolder(i.area)));
  return {
    issues: sortedIssues(iss.filter(i => !isPR(i) && !isAlertItem(i))),
    prs: iss.filter(isPR),
    alerts: iss.filter(isAlertItem),
    tasks: S.tasks.filter(x => inAreaG(x.file, g)),
    today: S.reminders.filter(r => !r.done && r.at >= t0 && r.at < t1 && inAreaG(r.file, g)),
    late: S.reminders.filter(r => !r.done && !r.recur && r.at < t0 && inAreaG(r.file, g)),
    recent: S.recent.filter(r => inAreaG(r.file, g) && r.mtime >= Date.now() - 1.5 * DAY),
    meetings: flatFiles().filter(f => inAreaG(f, g) && /[\\/]Reuni[õo]es[\\/]/i.test(f) && isNote(f)).sort((a, b) => basename(b).localeCompare(basename(a))),
    todayYmd: ymdNow,
  };
}
// context lines sent to the AI, in the app's language
const issueLine = i => `${i.key} ${i.title} (${i.status || '—'}${i.due ? ', ' + t('prazo {date}', { date: i.due }) : ''})`;
const prLine = p => `${p.key} ${p.title} (${p.kind === 'review' ? t('pedem o seu review') : tv(p.status)})`;
const alertLine = a => `${a.serviceName}: ${a.title} (${tv(a.status)}${a.count ? ', ' + tn(a.count, '{n} evento', '{n} eventos') : ''})`;
const remLine = r => `${r.title} (${whenText(r.at, r.time)})`;

async function readCut(p, max) {
  try { const s = hideFrontmatter(await api.read(p)).replace(/\n{3,}/g, '\n\n').trim(); return s.length > max ? s.slice(0, max) + '\n[…]' : s; } catch { return ''; }
}
async function factsText(g, f, { notes = [] } = {}) {
  const parts = [t('Cliente/área: {area}', { area: areaName(g) }), t('Hoje é {date}.', { date: new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) })];
  const list = (title, arr, fn, n = 25) => { if (arr.length) parts.push(`\n## ${title}\n` + arr.slice(0, n).map(x => `- ${fn(x)}`).join('\n')); };
  list(t('Alertas de produção abertos'), f.alerts, alertLine);
  list(t('Lembretes atrasados'), f.late, remLine);
  list(t('Lembretes de hoje'), f.today, remLine);
  list(t('Issues atribuídas a mim'), f.issues, issueLine);
  list(t('Pull requests'), f.prs, prLine);
  list(t('Tarefas abertas nas notas'), f.tasks, x => t('{title} (nota: {note})', { title: x.title, note: noteName(x.file) }), 30);
  list(t('Notas mexidas nas últimas 36 h'), f.recent, r => `${noteName(r.file)} (${ago(r.mtime)})`);
  let budget = 36000;
  const seen = new Set();
  for (const p of notes) {
    if (seen.has(p) || budget < 1500) continue;
    seen.add(p);
    const body = await readCut(p, Math.min(6000, budget));
    if (!body) continue;
    budget -= body.length;
    parts.push(`\n## ${t('Nota: {note}', { note: noteName(p) })}\n${body}`);
  }
  return parts.join('\n');
}

// ---------- daily ----------
// versão sem IA, por regras, com o estado de agora
function dailyRules(g, f) {
  const ontem = [];
  for (const m of f.meetings.slice(0, 6)) { const d = (basename(m).match(/^(\d{4}-\d{2}-\d{2})/) || [])[1]; if (d && d >= core.ymd(new Date(Date.now() - DAY))) ontem.push(t('Reunião: {title}', { title: noteName(m).replace(/^\d{4}-\d{2}-\d{2}\s*/, '') })); }
  for (const r of f.recent.slice(0, 5)) ontem.push(t('Mexi na nota: {note}', { note: noteName(r.file) }));
  const hoje = [];
  for (const r of f.today) hoje.push(t('Lembrete {time}: {title}', { time: r.time || '', title: r.title }).replace('  ', ' '));
  for (const i of f.issues.filter(i => i.stage === 'doing' || (i.due && i.due <= f.todayYmd)).slice(0, 6)) hoje.push(`${i.key} ${i.title} · ${i.status}${i.due ? (i.due < f.todayYmd ? ' · ' + t('venceu') : i.due === f.todayYmd ? ' · ' + t('vence hoje') : '') : ''}`);
  for (const p of f.prs.filter(p => p.kind === 'review' || PR_TONE[p.status] === 'good')) hoje.push(p.kind === 'review' ? t('Review pedido: {key}', { key: p.key }) : `PR ${p.key} · ${tv(p.status)}`);
  const bloq = [];
  for (const a of f.alerts.slice(0, 4)) bloq.push(`${a.serviceName}: ${a.title} · ${tv(a.status)}`);
  for (const p of f.prs.filter(p => p.kind === 'mine' && PR_TONE[p.status] === 'bad')) bloq.push(`PR ${p.key} · ${tv(p.status)}`);
  for (const r of f.late.slice(0, 3)) bloq.push(t('Atrasado: {title}', { title: r.title }));
  const sec = (head, arr) => `**${head}**\n${arr.length ? arr.map(x => `- ${x}`).join('\n') : '- ' + t('(nada registrado)')}`;
  return [sec(t('Ontem'), ontem), sec(t('Hoje'), hoje), sec(t('Bloqueios'), bloq)].join('\n\n');
}

// in English the model is told to answer in English (the key is the Portuguese rule)
const AI_RULES = t('Responda em português do Brasil, direto e curto. Use só os fatos do contexto que o app Morrow mandou; se algo não estiver lá, diga que não encontrou. Nunca invente prazos, nomes ou números.');

function aiAreaGate(g) {
  if (!S.ai.connected) return `<div class="ai-gate"><p>${t('Conecte o ChatGPT para escrever com IA, usando o seu plano.')}</p><button class="btn small" data-ai-act="open">${t('Continuar com o ChatGPT')}</button></div>`;
  if (!S.ai.plan) return `<div class="ai-gate"><p>${t('O Morrow ainda não tem permissão para usar o seu plano do ChatGPT.')}</p><button class="btn small" data-ai-act="open">${t('Autorizar o uso do plano')}</button></div>`;
  if (!aiAllowed(g)) return `<div class="ai-gate"><p>${t('A IA está desligada para <b>{area}</b>. Ao ligar, as notas e pendências desta área passam a ser enviadas ao ChatGPT quando você pedir. Confira o contrato do cliente (NDA) antes.', { area: esc(areaName(g)) })}</p><button class="btn small" data-ai-act="allow">${t('Ligar a IA para {area}', { area: esc(areaName(g)) })}</button></div>`;
  return '';
}

async function dailyDialog(g) {
  const f = areaFacts(g);
  let text = dailyRules(g, f);
  let usedAi = false;
  const box = document.createElement('div');
  box.className = 'dialog ai-dialog';
  const paint = (extra = '') => {
    box.innerHTML = `<h2>${svg(ICO_DAILY, 18)} Daily · ${esc(areaName(g))}</h2>
      <p class="g-lead">${usedAi ? t('Escrita pelo ChatGPT com as pendências e notas desta área. Revise antes de mandar.') : t('Montada por regras, sem IA, com o estado de agora desta área.')}</p>
      <div class="ai-out md">${DOMPurify.sanitize(md.render(text))}</div>
      ${extra}
      ${usedAi ? aiUsageLine() : aiAreaGate(g)}
      <div class="actions"><span class="grow"></span>${aiReady() && aiAllowed(g) ? `<button class="btn" data-ai-act="write">${t('Escrever com o ChatGPT')}</button>` : ''}<button class="btn" data-ai-act="copy">${t('Copiar')}</button><button class="btn primary" data-ai-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  const close = overlay(box);
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    const act = b.dataset.aiAct;
    if (act === 'close') close();
    else if (act === 'copy') { navigator.clipboard.writeText(text.replace(/\*\*/g, '')).then(() => toast(t('Daily copiada')), () => {}); }
    else if (act === 'usage') api.aiUsage();
    else if (act === 'open') { close(); aiDialog(); }
    else if (act === 'allow') { setAiAllowed(g, true); paint(); }
    else if (act === 'write') {
      b.disabled = true; b.textContent = t('Escrevendo…');
      const input = await factsText(g, f, { notes: [...f.meetings.slice(0, 2), ...f.recent.slice(0, 4).map(r => r.file)] });
      const out = box.querySelector('.ai-out');
      const r = await aiRun({
        instructions: `${AI_RULES} ${t('Você escreve a daily (reunião diária) de um dev para o cliente "{area}". Use exatamente três seções em Markdown: **Ontem**, **Hoje** e **Bloqueios**, cada uma com no máximo 5 tópicos curtos na primeira pessoa. Ontem: o que foi feito ou discutido nas últimas 24-36 h (reuniões, notas mexidas, PRs). Hoje: o que está em andamento, vence ou pede ação. Bloqueios: alertas de produção, CI quebrado, mudanças pedidas, atrasos; se não houver, escreva "Nenhum".', { area: areaName(g) })}`,
        input: `${t('Contexto da área:')}\n\n${input}`,
        onText: s => { out.innerHTML = DOMPurify.sanitize(md.render(s)); },
      });
      if (r.ok) { text = r.text; usedAi = true; paint(); }
      else { paint(aiErrorHtml(r)); }
    }
  });
}

// ---------- perguntar ao cliente ----------
// words left out of the note search (Portuguese and English questions)
const STOP_PT = new Set(('para pelo pela pelos pelas como qual quais quando onde porque quem sobre entre depois antes isso essa esse esta este aquele aquela ainda muito mais menos tudo todo toda todos todas cliente combinamos fizemos ficou fica sendo foram será seria tinha temos tem nosso nossa vocês voce você'
  + ' what which when where why who whom whose about with without from into that this these those there their they them then than have has had were was been being does did done will would should could shall might must also just only some many much more most other others over under after before again still client agreed said says what\'s').split(' '));
async function notesFor(question, g) {
  const words = [...new Set(question.toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}-]+/u).filter(w => w.length >= 4 && !STOP_PT.has(w)))].slice(0, 6);
  const score = new Map();
  for (const w of words) {
    let res = [];
    try { res = await api.search(w); } catch { /* sem resultado */ }
    for (const r of res) {
      if (!inAreaG(r.path, g) || !isNote(r.path)) continue;
      score.set(r.path, (score.get(r.path) || 0) + 1 + Math.min(r.hits.length, 4) * 0.25);
    }
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p]) => p);
}

function askDialog(g) {
  const box = document.createElement('div');
  box.className = 'dialog ai-dialog';
  let lastSources = [];
  box.innerHTML = `<h2>${svg(ICO_ASK, 18)} ${t('Perguntar sobre {area}', { area: esc(areaName(g)) })}</h2>
    <p class="g-lead">${t('O ChatGPT responde só com as notas, atas e pendências desta área, e diz de qual nota tirou a resposta.')}</p>
    ${aiAreaGate(g)}
    <div class="ai-ask"><textarea id="ai-q" rows="2" placeholder="${t('Ex.: o que combinamos sobre o prazo da API de split?')}"></textarea><button class="btn primary" data-ai-act="ask"${aiReady() && aiAllowed(g) ? '' : ' disabled'}>${t('Perguntar')}</button></div>
    <div class="ai-out md" hidden></div>
    <div class="ai-src" hidden></div>
    <div class="ai-err"></div>
    <div class="ai-foot">${aiReady() ? aiUsageLine() : ''}</div>
    <div class="actions"><span class="grow"></span><button class="btn" data-ai-act="close">${t('Fechar')}</button></div>`;
  const close = overlay(box);
  const q = box.querySelector('#ai-q');
  setTimeout(() => q.focus(), 30);
  const run = async () => {
    const question = q.value.trim();
    if (!question || !aiReady() || !aiAllowed(g)) return;
    const btn = box.querySelector('[data-ai-act=ask]');
    btn.disabled = true; btn.textContent = t('Procurando…');
    const out = box.querySelector('.ai-out'), src = box.querySelector('.ai-src'), err = box.querySelector('.ai-err');
    err.innerHTML = ''; src.hidden = true;
    const f = areaFacts(g);
    lastSources = await notesFor(question, g);
    const input = await factsText(g, f, { notes: [...lastSources, ...f.meetings.slice(0, 2)] });
    btn.textContent = t('Respondendo…');
    out.hidden = false; out.innerHTML = '<p class="muted">…</p>';
    const r = await aiRun({
      instructions: `${AI_RULES} ${t('Você responde perguntas sobre o trabalho de um dev para o cliente "{area}". Ao usar uma nota, cite o nome dela entre colchetes, por exemplo [2026-11-28 Planning da sprint].', { area: areaName(g) })}`,
      input: `${t('Pergunta: {question}', { question })}\n\n${t('Contexto da área:')}\n\n${input}`,
      onText: s => { out.innerHTML = DOMPurify.sanitize(md.render(s)); },
    });
    btn.disabled = false; btn.textContent = t('Perguntar');
    if (!r.ok) { err.innerHTML = aiErrorHtml(r); if (!r.partial) out.hidden = true; return; }
    out.innerHTML = DOMPurify.sanitize(md.render(r.text));
    const used = [...lastSources, ...f.meetings.slice(0, 2)].filter((p, i, a) => a.indexOf(p) === i);
    if (used.length) { src.hidden = false; src.innerHTML = `<span>${t('Notas enviadas:')}</span>${used.map(p => `<a data-open-note="${esc(p)}">${esc(noteName(p))}</a>`).join('')}`; }
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  box.addEventListener('click', async e => {
    const n = e.target.closest('[data-open-note]');
    if (n) { close(); await openFile(n.dataset.openNote); setView('notes'); return; }
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    const act = b.dataset.aiAct;
    if (act === 'close') close();
    else if (act === 'ask') run();
    else if (act === 'usage') api.aiUsage();
    else if (act === 'open') { close(); aiDialog(); }
    else if (act === 'allow') { setAiAllowed(g, true); close(); askDialog(g); }
  });
}

// ---------- conectar e configurar ----------
let aiBox = null;
function aiWelcome() {
  const box = document.createElement('div');
  box.className = 'dialog ai-dialog ai-welcome';
  box.innerHTML = `<h2>${svg(ICO_AI, 18)} ${t('Você está usando o seu plano do ChatGPT')}</h2>
    <p class="g-lead">${t('O que você pedir à IA no Morrow usa o seu plano do ChatGPT. Você acompanha e limita o uso nas configurações do ChatGPT.')}</p>
    <div class="actions"><button class="linkish" data-ai-act="usage">${t('Gerenciar uso')}</button><span class="grow"></span><button class="btn primary" data-ai-act="ok">${t('Entendi')}</button></div>`;
  const close = overlay(box);
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    if (b.dataset.aiAct === 'usage') api.aiUsage();
    else { S.ai = await api.aiWelcomed(); close(); aiDialog(); }
  });
}

function planMeters() {
  const plan = S.ai.usage && S.ai.usage.plan;
  const meter = (label, w) => `<div class="meter">${usageRing(Math.round(w.used), 44)}<div><b>${Math.round(w.used)}%</b><span>${label}</span><em>${esc(resetText(w.resetsAt) || '')}</em></div></div>`;
  if (!plan || (!plan.primary && !plan.secondary)) return `<p class="ai-muted">${t('O limite do plano aparece aqui quando o Codex está instalado neste computador.')}</p>`;
  return `<div class="meters">${plan.primary ? meter(t('Janela de {h} horas', { h: plan.primary.windowMinutes ? Math.round(plan.primary.windowMinutes / 60) : 5 }), plan.primary) : ''}${plan.secondary ? meter(t('Semanal'), plan.secondary) : ''}</div>`;
}

function aiDialog() {
  const box = document.createElement('div');
  box.className = 'dialog meetings-dialog ai-dialog';
  let models = (S.ai && S.ai.models) || [];
  let modelsError = '';
  const groups = [...S.areas, null];
  const paint = () => {
    if (box.contains(document.activeElement) && /^(SELECT|INPUT)$/.test(document.activeElement.tagName)) return;
    const a = S.ai;
    const plan = a.usage && a.usage.plan;
    const head = `<div class="ai-head"><div class="ai-logo">${svg(ICO_AI, 22)}</div><div class="ai-who"><b>ChatGPT</b><span class="${a.connected ? 'ok' : ''}">${a.connected ? esc(a.email || t('Conectado')) : t('Não conectado')}</span></div>${a.connected ? `<button class="linkish" data-ai-act="disconnect">${t('Desconectar')}</button>` : ''}</div>`;
    let secs;
    if (a.busy === 'login') secs = `<div class="ai-sec"><div class="g-wait"><div class="spin"></div><div>${t('Abrimos o ChatGPT no navegador. Entre na sua conta e autorize o Morrow a usar o seu plano; depois é só voltar para cá.')}</div></div></div>`;
    else if (!a.connected) secs = `<div class="ai-sec"><p class="ai-muted">${t('Sem chave de API: o Morrow usa o seu plano do ChatGPT (Plus ou Pro), pelo login oficial da OpenAI para apps de código aberto. Nada é enviado sem você pedir, e cada área precisa ser liberada uma a uma.')}</p><div><button class="btn primary" data-ai-act="connect">${t('Continuar com o ChatGPT')}</button></div></div>`;
    else if (!a.plan) secs = `<div class="ai-sec"><p class="ai-muted">${t('O Morrow precisa da sua permissão para usar o plano do ChatGPT.')}</p><div><button class="btn primary" data-ai-act="connect">${t('Autorizar o uso do plano')}</button></div></div>`;
    else secs = `
      <div class="ai-sec"><div class="ai-sec-t">${t('Uso do plano')}${plan && plan.planType ? `<span class="ai-plan">${esc(String(plan.planType).toUpperCase())}</span>` : ''}<span class="grow"></span><button class="linkish" data-ai-act="usage">${t('Gerenciar uso')}</button></div>${planMeters()}</div>
      <div class="ai-sec"><div class="ai-sec-t">${t('Modelo')}</div><select id="ai-model">${models.length ? models.map(m => `<option value="${esc(m.slug)}"${m.slug === a.model ? ' selected' : ''}>${esc(m.name)}</option>`).join('') : `<option>${esc(a.model || t('carregando…'))}</option>`}</select>${modelsError ? `<p class="ai-muted ai-models-err">${t('Não consegui atualizar a lista de modelos: {error}', { error: esc(modelsError) })} <button class="linkish" data-ai-act="models">${t('Tentar de novo')}</button></p>` : ''}</div>
      <div class="ai-sec"><div class="ai-sec-t">${t('Áreas que a IA pode ler')}</div><div class="ai-chips">${groups.map(g => `<label class="own"><input type="checkbox" data-ai-area="${esc(aiKey(g))}"${aiAllowed(g) ? ' checked' : ''}>${g ? areaMark(g, 'mark conn-mark') : ''}${esc(areaName(g))}</label>`).join('')}</div><p class="ai-muted">${t('Todas começam desligadas. Só o que é de uma área liberada vai para o ChatGPT, e só quando você pede. Confira o contrato de cada cliente (NDA) antes.')}</p></div>`;
    box.innerHTML = `<h2>${svg(ICO_AI, 18)} ${t('Assistente')}</h2>
      <p class="g-lead">${t('Escreva a daily de cada cliente e pergunte sobre as notas, atas e pendências de uma área. Sem conectar, o Morrow continua montando a daily por regras.')}</p>
      <div class="ai-panel">${head}${secs}</div>
      <div class="actions"><span class="src-legal">${t('Usa o login oficial da OpenAI. O Morrow não tem vínculo com a OpenAI.')}</span><button class="btn" data-ai-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  aiBox = { paint };
  const close = overlay(box, () => { aiBox = null; });
  const loadModels = async () => {
    const r = await api.aiModels();
    if (r.ok) { models = r.models; modelsError = ''; S.ai = await api.aiStatus(); }
    else modelsError = /fetch failed|ENOTFOUND|ECONN|network/i.test(r.error || '') ? t('sem conexão com a OpenAI agora.') : r.error || t('erro desconhecido.');
    paint();
  };
  if (S.ai.connected && S.ai.plan) { loadModels(); api.aiRefreshPlan(false).then(st => { S.ai = st; renderAiNav(); paint(); }).catch(() => {}); }
  box.addEventListener('change', async e => {
    if (e.target.id === 'ai-model') { S.ai = await api.aiSetModel(e.target.value); e.target.blur(); paint(); }
    else if (e.target.dataset.aiArea != null) {
      const g = S.areas.find(x => x.folder === e.target.dataset.aiArea) || null;
      setAiAllowed(g, e.target.checked);
    }
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    const act = b.dataset.aiAct;
    if (act === 'close') close();
    else if (act === 'usage') api.aiUsage();
    else if (act === 'models') { modelsError = ''; paint(); loadModels(); }
    else if (act === 'connect') {
      const r = await api.aiConnect();
      if (!r.ok) { toast(r.error); return; }
      S.ai = r;
      if (r.plan && !r.welcomed) { close(); aiWelcome(); return; }
      paint();
      loadModels();
    } else if (act === 'disconnect') {
      const ok = await api.confirm(t('Desconectar o ChatGPT?'), t('O Morrow para de usar o seu plano. A daily continua funcionando por regras.'), t('Desconectar'));
      if (ok) { const r = await api.aiDisconnect(); if (r.ok) S.ai = r; paint(); }
    }
  });
}

api.onAiStatus(s => { S.ai = s; renderAiNav(); if (aiBox) aiBox.paint(); });

// ---------------------------------------------------------------- tema, barra lateral, atalhos
// ---------- temas (Morrow, e paletas conhecidas como Dracula, One Dark, Catppuccin...) ----------
let appliedVars = [];
function applyTheme(id, { preview = false } = {}) {
  const th = themeById(id || 'system');
  const root = document.documentElement;
  for (const k of appliedVars) root.style.removeProperty(k);
  appliedVars = [];
  if (th.type === 'auto') delete root.dataset.theme;
  else root.dataset.theme = th.type;
  const vars = themeVars(th);
  if (vars) for (const [k, v] of Object.entries(vars)) { root.style.setProperty(k, v); appliedVars.push(k); }
  root.dataset.palette = th.id;
  if (preview) return;
  S.config.theme = th.id;
  const b = $('#btn-theme');
  const dark = th.type === 'dark' || (th.type === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  b.innerHTML = th.type === 'auto' ? I.auto : dark ? I.moon : I.sun;
  b.title = t('Tema e idioma') + ' · ' + t(th.name) + (th.note ? ' (' + t(th.note).toLowerCase() + ')' : '');
}

// cores da miniatura de cada tema
const MORROW_PREVIEW = {
  light: { bg: '#FBF7F2', side: '#F3ECE3', panel: '#FFFFFF', text: '#1B1824', muted: '#5C5669', accent: '#6A3FD4', kw: '#7A3FD6', str: '#1F7A4D', fn: '#1D5FC0' },
  dark: { bg: '#13111B', side: '#0D0C14', panel: '#1A1724', text: '#EEE6DD', muted: '#A8A3B5', accent: '#895EEE', kw: '#C4A5FF', str: '#8FD6A8', fn: '#8EC5FF' },
};
function themeThumb(th) {
  const one = c => `<div class="tp" style="--b:${c.bg};--s:${c.side};--p:${c.panel};--t:${c.text};--m:${c.muted};--a:${c.accent};--k:${c.kw};--g:${c.str};--f:${c.fn}">
      <i class="tp-side"><b></b><b></b><b></b></i>
      <div class="tp-main"><i class="tp-l w1"></i><i class="tp-l m w2"></i><div class="tp-card"><i class="tp-k"></i><i class="tp-g"></i><i class="tp-f"></i></div><span class="tp-btn"></span></div>
    </div>`;
  if (th.type === 'auto') return `<div class="tp-split">${one(MORROW_PREVIEW.light)}${one(MORROW_PREVIEW.dark)}</div>`;
  return one(th.c || MORROW_PREVIEW[th.type]);
}

function themeDialog() {
  const box = document.createElement('div');
  box.className = 'dialog theme-dialog';
  let current = S.config.theme || 'system';
  const groups = ['Morrow', 'Escuros', 'Claros'];
  const langPref = S.langPref || 'auto';
  const langOpts = [['auto', t('Automático (idioma do Windows)')], ['pt-BR', 'Português (Brasil)'], ['en', 'English']];
  const paint = () => {
    box.innerHTML = `<h2>${svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>', 18)} ${t('Tema e idioma')}</h2>
      <div class="fields one theme-lang"><label>${t('Idioma')}<select data-lang>${langOpts.map(([v, label]) => `<option value="${v}"${v === langPref ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></label></div>
      <p class="g-lead">${t('Passe o mouse para ver o tema no app; clique para usar. Os temas seguem as paletas oficiais de cada projeto.')}</p>
      <div class="theme-list">${groups.map(g => `<div class="theme-group"><div class="theme-group-t">${esc(t(g))}</div><div class="theme-grid">${THEME_LIST.filter(th => th.group === g).map(th => `
        <button class="theme-card${th.id === current ? ' on' : ''}" data-theme-id="${th.id}">${themeThumb(th)}<span class="theme-name"><b>${esc(t(th.name))}</b><em>${esc(th.note ? t(th.note) : th.by || (th.type === 'dark' ? t('Escuro') : t('Claro')))}</em></span></button>`).join('')}</div></div>`).join('')}</div>
      <div class="actions"><span class="src-legal">${t('Nomes e paletas pertencem aos seus autores; o Morrow só usa as cores publicadas.')}</span><button class="btn primary" data-act="close">${t('Pronto')}</button></div>`;
  };
  paint();
  const close = overlay(box, () => applyTheme(current));
  box.addEventListener('mouseover', e => { const c = e.target.closest('[data-theme-id]'); if (c) applyTheme(c.dataset.themeId, { preview: true }); });
  box.addEventListener('mouseleave', () => applyTheme(current, { preview: true }));
  box.addEventListener('focusin', e => { const c = e.target.closest('[data-theme-id]'); if (c) applyTheme(c.dataset.themeId, { preview: true }); });
  box.addEventListener('change', e => { if (e.target.matches('[data-lang]')) { close(); setLanguage(e.target.value); } });
  box.addEventListener('click', e => {
    const c = e.target.closest('[data-theme-id]');
    if (c) {
      current = c.dataset.themeId;
      applyTheme(current);
      api.setConfig('theme', current);
      const th = themeById(current);
      api.setConfig('themeBg', th.c ? th.c.bg : null);
      api.setConfig('themeType', th.type);
      box.querySelectorAll('.theme-card').forEach(x => x.classList.toggle('on', x.dataset.themeId === current));
      return;
    }
    if (e.target.closest('[data-act=close]')) close();
  });
}
$('#btn-theme').onclick = () => themeDialog();

// language: 'auto' (follows Windows), 'pt-BR' or 'en'. Saves the open note and reloads the window,
// so every screen is drawn again in the new language (main.js reloads it and rebuilds the menus and the tray).
async function setLanguage(pref) {
  if (!pref || pref === (S.langPref || 'auto')) return;
  await save();
  await api.setSetting('lang', pref);
}

function toggleSidebar() {
  const hidden = document.body.classList.toggle('no-sidebar');
  api.setConfig('sidebarHidden', hidden);
  view.requestMeasure();
}

const resizer = $('#resizer');
resizer.addEventListener('mousedown', e => {
  e.preventDefault();
  resizer.classList.add('dragging');
  const move = ev => {
    const w = Math.min(520, Math.max(180, ev.clientX));
    document.documentElement.style.setProperty('--side-w', w + 'px');
  };
  const up = () => {
    resizer.classList.remove('dragging');
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    api.setConfig('sidebarWidth', $('#sidebar').getBoundingClientRect().width);
    view.requestMeasure();
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
});

document.addEventListener('keydown', e => {
  if (!$('#overlay').classList.contains('hidden')) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  let handled = true;
  if (mod && !e.shiftKey && k === 'n') newNote();
  else if (mod && e.shiftKey && k === 'n') newFolder(targetDir());
  else if (mod && !e.shiftKey && k === 'o') switchRoot(api.pickRoot);
  else if (mod && !e.shiftKey && k === 'p') quickOpen();
  else if (mod && e.shiftKey && k === 'f') searchAll();
  else if (mod && !e.shiftKey && k === 'e') { if (S.file) setMode(S.mode === 'read' ? (S.config.lastEditMode || 'edit') : 'read'); }
  else if (mod && e.shiftKey && k === 'e') { if (S.file) setMode(S.mode === 'split' ? 'edit' : 'split'); }
  else if (mod && (e.key === '\\' || e.code === 'Backslash' || e.code === 'IntlBackslash')) toggleSidebar();
  else if (mod && !e.shiftKey && k === 's') save();
  else if (mod && !e.shiftKey && k === 'w') { if (S.file) save().then(closeFile); }
  else if (mod && e.shiftKey && k === 'c') { if (S.root) setView(S.view === 'calendar' ? 'notes' : 'calendar'); }
  else if (mod && e.shiftKey && k === 'h') { if (S.root) setView(S.view === 'today' && S.file ? 'notes' : 'today'); }
  else if (e.altKey && !mod && /^Digit[0-9]$/.test(e.code) && S.root) {
    const i = +e.code.slice(5);
    if (i === 0) setArea(null); else if (S.areas[i - 1]) setArea(S.areas[i - 1]);
  }
  else if (mod && e.shiftKey && k === 'l') reminderDialog({ date: S.view === 'calendar' ? S.cal.selected : null });
  else if (e.key === 'Escape' && S.view !== 'notes' && S.file) setView('notes');
  else if (e.key === 'F2' && S.file) renamePath(S.file, false);
  else handled = false;
  if (handled) { e.preventDefault(); e.stopPropagation(); }
}, true);

for (const b of document.querySelectorAll('#modes button')) {
  b.onclick = () => {
    const m = b.dataset.mode;
    if (m !== 'read') { S.config.lastEditMode = m; api.setConfig('lastEditMode', m); }
    setMode(m);
  };
}
$('#title-wrap').ondblclick = () => { if (S.file) renamePath(S.file, false); };
$('#btn-new-note').onclick = () => newNote();
$('#btn-new-folder').onclick = () => newFolder(targetDir());
$('#btn-find').onclick = quickOpen;
$('#btn-search').onclick = searchAll;
$('#btn-sidebar').onclick = toggleSidebar;
$('#empty-new').onclick = () => newNote();
$('#empty-find').onclick = quickOpen;

$('#btn-new-note').innerHTML = I.newNote;
$('#btn-new-folder').innerHTML = I.newFolder;
$('#btn-find .ico').innerHTML = I.search;
$('#btn-search').innerHTML = I.textSearch;
$('#nav-today .ico').innerHTML = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 15);
$('#nav-cal .ico').innerHTML = svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 15);
$('#nav-today').onclick = () => { if (S.root) setView('today'); };
$('#nav-cal').onclick = () => { if (S.root) setView('calendar'); };
$('#nav-meetings .ico').innerHTML = svg('<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>', 15);
$('#nav-meetings').onclick = () => meetingsDialog();
api.granolaStatus().then(s => { S.granola = s; renderGranolaNav(); }).catch(() => {});
$('#nav-issues .ico').innerHTML = svg(ICO_ISSUES, 15);
$('#nav-issues').onclick = () => issuesDialog();
$('#nav-alerts .ico').innerHTML = svg(ICO_ALERT, 15);
$('#nav-alerts').onclick = () => alertsDialog();
$('#ai-dock').onclick = () => aiDialog();

// ---------- atualização do app ----------
S.update = { state: 'idle' };
function renderUpdate() {
  const b = $('#update-pill');
  const u = S.update || {};
  if (u.state === 'available') {
    b.hidden = false; b.className = 'update-pill ready';
    b.innerHTML = `${svg('<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z"/>', 13)}<span>${t('Nova versão {version}', { version: esc(u.version || '') })}</span>`;
    b.title = t('Há uma versão nova do Morrow. Clique para ver o que mudou.');
  } else if (u.state === 'downloading' || u.state === 'ready') {
    b.hidden = false; b.className = 'update-pill';
    b.innerHTML = `<i class="cs-spin"></i><span>${u.state === 'ready' ? t('Reiniciando…') : u.percent ? `${t('Atualizando')} · ${u.percent}%` : t('Atualizando…')}</span>`;
    b.title = t('Baixando a versão que você pediu');
  } else b.hidden = true;
}
const fmtMB = n => (n ? `${Math.round(n / 1048576)} MB` : '');
function updateDialog() {
  const u = S.update || {};
  if (u.state !== 'available') return;
  const box = document.createElement('div');
  box.className = 'dialog update-dialog';
  box.innerHTML = `<h2>${svg('<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z"/>', 18)} Morrow ${esc(u.version)}</h2>
    <p class="g-lead">${t('Você está na {version}. O que mudou:', { version: esc(u.current || '') })}</p>
    <div class="update-notes">${u.notes ? DOMPurify.sanitize(md.render(u.notes)) : `<p class="ai-muted">${t('Sem descrição.')}</p>`}</div>
    ${u.error ? `<p class="g-error">${esc(u.error)}</p>` : ''}
    <p class="update-fine">${u.size ? t('Ao clicar, o Morrow baixa a versão nova ({size}) do GitHub do projeto, fecha e abre de novo já atualizado. As suas notas não mudam.', { size: fmtMB(u.size) }) : t('Ao clicar, o Morrow baixa a versão nova do GitHub do projeto, fecha e abre de novo já atualizado. As suas notas não mudam.')}</p>
    <div class="actions"><span class="grow"></span><button class="btn" data-act="later">${t('Agora não')}</button><button class="btn primary" data-act="install">${t('Baixar e instalar')}</button></div>`;
  const close = overlay(box);
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'later') close();
    else if (a.dataset.act === 'install') { await save(); close(); api.updateInstall(); }
  });
}
$('#update-pill').onclick = () => updateDialog();

// "Check for updates" (About, Help menu, tray): asks GitHub now and says what it found.
// With a new version it opens the update dialog; the download still waits for "Download and install".
async function checkForUpdates({ btn = null, line = null, close = null } = {}) {
  const say = msg => { if (line) line.textContent = msg; else toast(msg); };
  if (btn) { btn.disabled = true; btn.textContent = t('Procurando…'); }
  else toast(t('Procurando atualizações…'));
  const r = await api.updateCheck().catch(err => ({ ok: false, error: errMsg(err) }));
  if (btn) { btn.disabled = false; btn.textContent = t('Procurar atualizações'); }
  if (!r.ok) { say(t('Não deu para procurar atualizações: {error}', { error: r.error || t('erro desconhecido.') })); return; }
  if (r.available) {
    try { S.update = await api.updateStatus(); } catch { /* fica o que já se sabe */ }
    renderUpdate();
    if (S.update.state === 'available') { if (close) close(); updateDialog(); return; }
    say(t('Nova versão {version} encontrada.', { version: r.version }));
    return;
  }
  say(t('Você está na versão mais nova ({version}).', { version: r.current || '' }));
}
api.onUpdateStatus(u => {
  const was = (S.update || {}).state;
  S.update = { ...(S.update || {}), ...u };
  renderUpdate();
  if (u.state === 'available' && was !== 'available') toast(t('Nova versão do Morrow: {version}. Veja o que mudou no rodapé.', { version: u.version }));
  if (u.state === 'available' && u.error && was === 'downloading') toast(t('Não deu para baixar a atualização: {error}', { error: u.error }));
});
api.updateStatus().then(u => { S.update = u; renderUpdate(); }).catch(() => {});
api.aiStatus().then(st => { S.ai = st; renderAiNav(); }).catch(() => {});
api.issuesStatus().then(s => { S.issuesStatus = s; renderIssuesNav(); }).catch(() => {});
$('#btn-sidebar').innerHTML = I.sidebar;

// arquivos soltos na janela
document.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => {
  const files = [...(e.dataTransfer?.files || [])];
  if (!files.length) return;
  e.preventDefault();
  const note = files.map(f => api.pathForFile(f)).find(p => p && isNote(p));
  if (note) openAnyFile(note);
});

// ---------------------------------------------------------------- avisos
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
function errMsg(err) {
  return String(err && err.message ? err.message : err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

// ---------------------------------------------------------------- início
async function init() {
  const data = await api.init();
  S.config = data.config || {};
  S.langPref = S.config.lang || 'auto';
  applyTheme(S.config.theme || 'system');
  if (S.config.sidebarWidth) document.documentElement.style.setProperty('--side-w', S.config.sidebarWidth + 'px');
  if (S.config.sidebarHidden) document.body.classList.add('no-sidebar');
  setMode(S.config.mode || 'edit', false);
  applyPayload(data);
  setTimeout(() => { if (document.hasFocus() || document.visibilityState === 'visible') maybeShowToday(); }, 400);
  // vira o dia sem reabrir o app: atualiza "hoje" e os atrasados
  setInterval(() => {
    updateCalBadge();
    if (!$('#overlay').classList.contains('hidden')) return;
    if (S.view === 'calendar') renderCalendar();
    if (S.view === 'today') renderToday();
  }, 60000);
}

init();

// para os testes locais
window.__notas = { S, view, openFile, setMode, setView, setArea, areaDialog, saveAreas, renderToday, toggleTask, newNote, quickOpen, searchAll, refreshTree, getContent, reminderDialog, reminderAlert, loadReminders, aboutDialog, showWelcome, themeDialog, issuesDialog, aiDialog, meetingsDialog, lang: getLang };
