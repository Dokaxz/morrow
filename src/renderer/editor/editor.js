// the CodeMirror editor: theme, decorations, keymap, paste/drop of links and images
import { EditorView, keymap, drawSelection, dropCursor, placeholder, ViewPlugin, Decoration, MatchDecorator } from '@codemirror/view';
import { EditorState, EditorSelection, Annotation, RangeSetBuilder } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { syntaxHighlighting, HighlightStyle, indentOnInput, syntaxTree } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { t, getLang } from '../../core/i18n/index.js';
import { editorTopLine, schedulePreview, syncPreviewTo } from './preview.js';
import { save, scheduleSave, scheduleWords, setStatus } from './save.js';
import { $, api, errMsg, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { isNote } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { openAnyFile } from '../notes/open.js';
import { writing } from './writing.js';

// ---------------------------------------------------------------- editor
export const External = Annotation.define();

export const highlight = HighlightStyle.define([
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

export const theme = EditorView.theme({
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
export const codeLine = Decoration.line({ class: 'cm-codeline' });
export const codeFirst = Decoration.line({ class: 'cm-codeline cm-codeline-first' });
export const codeLast = Decoration.line({ class: 'cm-codeline cm-codeline-last' });
export function codeBlockDecos(v) {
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
export const codeBlocks = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = codeBlockDecos(v); }
  update(u) {
    if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = codeBlockDecos(u.view);
  }
}, { decorations: p => p.decorations });

// frontmatter (YAML entre --- no começo da nota) aparece como um bloco discreto, em fonte mono.
// Sem isso, o Markdown lê "chave: valor" seguido de --- como título. Só muda a aparência.
export const fmLine = Decoration.line({ class: 'cm-frontmatter' });
export const fmFirst = Decoration.line({ class: 'cm-frontmatter cm-frontmatter-first' });
export const fmLast = Decoration.line({ class: 'cm-frontmatter cm-frontmatter-last' });
export function frontmatterEnd(doc) {
  if (doc.lines < 2 || doc.line(1).text.trimEnd() !== '---') return 0;
  const max = Math.min(doc.lines, 80);
  for (let n = 2; n <= max; n++) {
    const tx = doc.line(n).text.trimEnd();
    if (tx === '---' || tx === '...') return n;
  }
  return 0;
}
export function frontmatterDecos(state) {
  const end = frontmatterEnd(state.doc);
  const b = new RangeSetBuilder();
  for (let n = 1; n <= end; n++) b.add(state.doc.line(n).from, state.doc.line(n).from, n === 1 ? fmFirst : n === end ? fmLast : fmLine);
  return b.finish();
}
export const frontmatter = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = frontmatterDecos(v.state); }
  update(u) { if (u.docChanged) this.decorations = frontmatterDecos(u.state); }
}, { decorations: p => p.decorations });

// (@data hora) 🔁 ... aparece como etiqueta no editor
export const reminderMatcher = new MatchDecorator({
  regexp: /\(@\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2})?\)(?:\s*🔁[^\n(]*)?/gu,
  decoration: Decoration.mark({ class: 'cm-reminder' }),
});
export const reminderMarks = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = reminderMatcher.createDeco(v); }
  update(u) { this.decorations = reminderMatcher.updateDeco(u, this.decorations); }
}, { decorations: p => p.decorations });

export function wrapWith(mark) {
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

export function insertLink(v) {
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

export const URL_RE = /^https?:\/\/\S+$/;
export const editorEvents = EditorView.domEventHandlers({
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

// CodeMirror's own UI (search panel, go to line) is English-only; translate it for pt-BR
const searchPhrasesPt = {
  'Find': 'Buscar',
  'Replace': 'Substituir',
  'next': 'próximo',
  'previous': 'anterior',
  'all': 'todos',
  'match case': 'diferenciar maiúsculas',
  'regexp': 'expressão regular',
  'by word': 'palavra inteira',
  'replace': 'substituir',
  'replace all': 'substituir tudo',
  'close': 'fechar',
  'Go to line': 'Ir para a linha',
  'go': 'ir',
  'on line': 'na linha',
  'current match': 'resultado atual',
  'replaced $ matches': '$ ocorrências substituídas',
  'replaced match on line $': 'ocorrência substituída na linha $',
};

export const extensions = [
  ...(getLang() === 'pt-BR' ? [EditorState.phrases.of(searchPhrasesPt)] : []),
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
  ...writing(wrapWith, insertLink),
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

export const view = new EditorView({ parent: $('#editor'), state: EditorState.create({ doc: '', extensions }) });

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

export const getContent = () => {
  const text = view.state.doc.toString();
  return S.eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
};

export async function insertImage(file, at) {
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
