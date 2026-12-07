// writing helpers: the "/" menu (blocks, formatting, inserts), the note list after "[[",
// and the small bar over a selection. They only write plain Markdown into the note.
import { autocompletion, startCompletion } from '@codemirror/autocomplete';
import { EditorView, showTooltip } from '@codemirror/view';
import { EditorSelection, StateEffect, StateField } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { t, locale } from '../../core/i18n/index.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';

const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const pad = n => String(n).padStart(2, '0');
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// inside code (fenced, indented or inline) or the frontmatter, "/" and "[[" are just text
function inCodeOrMeta(state, pos) {
  const doc = state.doc;
  if (doc.line(1).text.trimEnd() === '---') {
    for (let n = 2; n <= Math.min(doc.lines, 80); n++) {
      const tx = doc.line(n).text.trimEnd();
      if (tx === '---' || tx === '...') { if (pos <= doc.line(n).to) return true; break; }
    }
  }
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (/^(FencedCode|CodeBlock|InlineCode|CodeText|HTMLBlock|Comment)$/.test(node.name)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- inserting
// a block starts its own line: typed mid-line, it breaks the line first. Tables and the divider
// also need an empty line above, or Markdown reads them as part of the paragraph.
function block(text, { cursor = text.length, select = 0, blankAbove = false } = {}) {
  return (v, from, to) => {
    const doc = v.state.doc;
    const line = doc.lineAt(from);
    let lead = '';
    if (v.state.sliceDoc(line.from, from).trim()) lead = '\n';
    if (blankAbove) {
      const prevText = lead ? line.text : line.number > 1 ? doc.line(line.number - 1).text : '';
      if (prevText.trim()) lead += '\n';
    }
    const at = from + lead.length + cursor;
    v.dispatch({
      changes: { from, to, insert: lead + text },
      selection: EditorSelection.range(at, at + select),
      scrollIntoView: true, userEvent: 'input.complete',
    });
  };
}
function inline(open, close = open, placeholder = '') {
  return (v, from, to) => {
    const at = from + open.length;
    v.dispatch({
      changes: { from, to, insert: open + placeholder + close },
      selection: EditorSelection.range(at, at + placeholder.length),
      userEvent: 'input.complete',
    });
  };
}

function items() {
  const B = t('Blocos'), F = t('Formatação'), N = t('Inserir');
  const today = new Date();
  return [
    { label: t('Checklist'), hint: '- [ ]', keys: 'checklist tarefa task todo caixa checkbox', section: B, run: block('- [ ] ') },
    { label: t('Título 1'), hint: '#', keys: 'h1 titulo heading', section: B, run: block('# ') },
    { label: t('Título 2'), hint: '##', keys: 'h2 titulo heading subtitulo', section: B, run: block('## ') },
    { label: t('Título 3'), hint: '###', keys: 'h3 titulo heading', section: B, run: block('### ') },
    { label: t('Lista'), hint: '-', keys: 'lista bullet list marcadores', section: B, run: block('- ') },
    { label: t('Lista numerada'), hint: '1.', keys: 'numerada numbered ordered ol', section: B, run: block('1. ') },
    { label: t('Citação'), hint: '>', keys: 'citacao quote blockquote', section: B, run: block('> ') },
    { label: t('Bloco de código'), hint: '```', keys: 'codigo code bloco', section: B, run: block('```\n\n```', { cursor: 3 }) },
    { label: t('Tabela'), hint: '| |', keys: 'tabela table', section: B, run: block(`| ${t('Coluna')} | ${t('Coluna')} |\n| --- | --- |\n|  |  |\n`, { cursor: 2, select: t('Coluna').length, blankAbove: true }) },
    { label: t('Divisória'), hint: '---', keys: 'divisoria linha separador divider hr', section: B, run: block('---\n', { blankAbove: true }) },
    { label: t('Negrito'), hint: '**', keys: 'negrito bold', section: F, run: inline('**') },
    { label: t('Itálico'), hint: '*', keys: 'italico italic', section: F, run: inline('*') },
    { label: t('Riscado'), hint: '~~', keys: 'riscado strike tachado', section: F, run: inline('~~') },
    { label: t('Código'), hint: '`', keys: 'codigo code inline', section: F, run: inline('`') },
    { label: t('Link'), hint: '[](url)', keys: 'link url', section: N, run: inline('[', '](url)') },
    { label: t('Link para nota'), hint: '[[ ]]', keys: 'nota note wiki link interno', section: N, run: (v, from, to) => { inline('[[', ']]')(v, from, to); startCompletion(v); } },
    { label: t('Lembrete'), hint: '(@data)', keys: 'lembrete reminder data alarme', section: N, run: inline('(@', ')', isoDay(today)) },
    { label: t('Data de hoje'), hint: today.toLocaleDateString(locale()), keys: 'data hoje today date', section: N, run: inline(today.toLocaleDateString(locale()), '') },
  ];
}

// "/" at the start of a line or after a space opens the menu; what follows filters it
function slashSource(ctx) {
  const m = ctx.matchBefore(/(?:^|\s)\/[\p{L}\d]*$/u);
  if (!m) return null;
  const slash = m.from + m.text.indexOf('/');
  if (inCodeOrMeta(ctx.state, slash)) return null;
  const q = fold(ctx.state.sliceDoc(slash + 1, ctx.pos));
  const list = items().filter(it => !q || [...fold(it.label).split(' '), ...it.keys.split(' ')].some(w => w.startsWith(q)));
  if (!list.length) return null;
  return {
    from: slash + 1,
    filter: false,
    options: list.map((it, i) => ({
      label: it.label, detail: it.hint, section: it.section, boost: -i,
      apply: (v, _c, _f, to) => it.run(v, slash, to),
    })),
  };
}

// "[[" lists the vault's notes; picking one writes [[Name]]
function flatNotes(nodes = S.tree, out = []) {
  for (const n of nodes || []) {
    if (n.type === 'dir') flatNotes(n.children, out);
    else if (/\.md$/i.test(n.name || n.path)) out.push(n.path);
  }
  return out;
}
function noteSource(ctx) {
  const m = ctx.matchBefore(/\[\[[^\]\n|[]*$/);
  if (!m || inCodeOrMeta(ctx.state, m.from)) return null;
  const root = (S.root || '').replace(/\\/g, '/');
  const options = flatNotes().map(p => {
    const rel = p.replace(/\\/g, '/').slice(root.length + 1);
    const name = rel.split('/').pop().replace(/\.md$/i, '');
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    return {
      label: name, detail: dir,
      apply: (v, _c, from, to) => {
        const closed = v.state.sliceDoc(to, to + 2) === ']]';
        const insert = name + (closed ? '' : ']]');
        v.dispatch({ changes: { from, to, insert }, selection: { anchor: from + name.length + 2 }, userEvent: 'input.complete' });
      },
    };
  });
  return options.length ? { from: m.from + 2, options, validFor: /^[^\]\n|[]*$/ } : null;
}

// ---------------------------------------------------------------- selection bar
const lineRe = /^(\s*)(#{1,6} |[-*+] \[[ xX/]\] |[-*+] |\d+[.)] |> )?/;
const kindOf = p => (!p ? '' : p[0] === '#' ? 'h' : p[0] === '>' ? 'quote' : /\[/.test(p) ? 'task' : /\d/.test(p) ? 'ol' : 'ul');
const PREFIX = { task: '- [ ] ', ul: '- ', ol: '1. ', quote: '> ' };

function selectedLines(state) {
  const r = state.selection.main;
  const first = state.doc.lineAt(r.from).number;
  const last = state.doc.lineAt(r.to > r.from && state.doc.lineAt(r.to).from === r.to ? r.to - 1 : r.to).number;
  const out = [];
  for (let n = first; n <= last; n++) out.push(state.doc.line(n));
  return out;
}
// the same prefix on every selected line; if they all had it already, it comes off
function setLines(v, kind) {
  const lines = selectedLines(v.state).filter(l => l.text.trim());
  if (!lines.length) return;
  const all = lines.every(l => kindOf(lineRe.exec(l.text)[2]) === kind);
  const changes = lines.map(l => {
    const m = lineRe.exec(l.text);
    return { from: l.from + m[1].length, to: l.from + m[0].length, insert: all ? '' : PREFIX[kind] };
  });
  v.dispatch({ changes, userEvent: 'input' });
}
// H: no title → # → ## → ### → no title
function cycleHeading(v) {
  const lines = selectedLines(v.state).filter(l => l.text.trim());
  if (!lines.length) return;
  const m0 = lineRe.exec(lines[0].text)[2] || '';
  const level = m0[0] === '#' ? m0.trim().length : 0;
  const next = level >= 3 ? '' : '#'.repeat(level + 1) + ' ';
  v.dispatch({
    changes: lines.map(l => { const m = lineRe.exec(l.text); return { from: l.from + m[1].length, to: l.from + m[0].length, insert: next }; }),
    userEvent: 'input',
  });
}

const ICO = {
  link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
  task: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12 3 3 5-6"/>',
  ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  quote: '<path d="M5 6v12M10 8h10M10 12h10M10 16h7"/>',
};

function bar(wrapWith, insertLink) {
  const buttons = () => [
    { html: '<b>B</b>', title: t('Negrito') + ' (Ctrl+B)', run: wrapWith('**') },
    { html: '<i>I</i>', title: t('Itálico') + ' (Ctrl+I)', run: wrapWith('*') },
    { html: '<s>S</s>', title: t('Riscado') + ' (Ctrl+Shift+X)', run: wrapWith('~~') },
    { html: '<code>&lt;/&gt;</code>', title: t('Código') + ' (Ctrl+`)', run: wrapWith('`') },
    { html: svg(ICO.link, 15), title: t('Link') + ' (Ctrl+K)', run: insertLink },
    { sep: true },
    { html: '<b>H</b>', title: t('Título (clique de novo para o próximo nível)'), run: cycleHeading },
    { html: svg(ICO.task, 15), title: t('Checklist'), run: v => setLines(v, 'task') },
    { html: svg(ICO.ul, 15), title: t('Lista'), run: v => setLines(v, 'ul') },
    { html: svg(ICO.quote, 15), title: t('Citação'), run: v => setLines(v, 'quote') },
  ];
  const create = view => {
    const dom = document.createElement('div');
    dom.className = 'cm-writebar';
    for (const b of buttons()) {
      if (b.sep) { dom.insertAdjacentHTML('beforeend', '<span class="cm-writebar-sep"></span>'); continue; }
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = b.html;
      el.title = b.title;
      el.setAttribute('aria-label', b.title);
      el.addEventListener('mousedown', e => e.preventDefault()); // keeps the selection
      el.addEventListener('click', () => { b.run(view); view.focus(); });
      dom.appendChild(el);
    }
    return { dom };
  };

  const setDrag = StateEffect.define();
  const tipFor = (state, drag) => {
    const r = state.selection.main;
    if (drag || r.empty || state.selection.ranges.length > 1) return null;
    if (inCodeOrMeta(state, r.from)) return null;
    return { pos: r.from, above: true, arrow: false, create };
  };
  const field = StateField.define({
    create: s => ({ drag: false, tip: tipFor(s, false) }),
    update(v, tr) {
      let drag = v.drag;
      for (const e of tr.effects) if (e.is(setDrag)) drag = e.value;
      if (drag === v.drag && !tr.docChanged && !tr.selection) return v;
      return { drag, tip: tipFor(tr.state, drag) };
    },
    provide: f => showTooltip.compute([f], s => s.field(f).tip),
  });
  // while the mouse is still selecting, the bar waits
  const mouse = EditorView.domEventHandlers({
    mousedown(e, v) {
      if (e.button !== 0) return false;
      v.dispatch({ effects: setDrag.of(true) });
      const up = () => { window.removeEventListener('mouseup', up); v.dispatch({ effects: setDrag.of(false) }); };
      window.addEventListener('mouseup', up);
      return false;
    },
  });
  return [field, mouse];
}

const writingTheme = EditorView.theme({
  '.cm-tooltip': { border: '1px solid var(--border-strong)', backgroundColor: 'var(--panel)', color: 'var(--text)', borderRadius: 'var(--r-md)', boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,.25))', fontFamily: 'var(--ui)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--ui)', maxHeight: '18em', minWidth: '240px', padding: '4px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { display: 'flex', alignItems: 'center', gap: '10px', padding: '5px 8px', borderRadius: 'var(--r-sm)', lineHeight: '1.3' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--active)', color: 'var(--text-strong)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > completion-section': { display: 'block', padding: '6px 8px 2px', fontSize: 'var(--fs-2xs)', fontWeight: '600', letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--faint)', border: '0' },
  '.cm-completionLabel': { fontSize: 'var(--fs-sm)', flex: '1' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--accent)' },
  '.cm-completionDetail': { marginLeft: 'auto', fontFamily: 'var(--mono)', fontSize: 'var(--fs-2xs)', fontStyle: 'normal', color: 'var(--faint)' },
  '.cm-writebar': { display: 'flex', alignItems: 'center', gap: '2px', padding: '3px' },
  '.cm-writebar button': { display: 'inline-grid', placeItems: 'center', minWidth: '28px', height: '28px', padding: '0 6px', border: '0', borderRadius: 'var(--r-sm)', background: 'transparent', color: 'var(--text)', font: 'inherit', fontSize: 'var(--fs-sm)', cursor: 'pointer' },
  '.cm-writebar button:hover': { backgroundColor: 'var(--hover)', color: 'var(--text-strong)' },
  '.cm-writebar button code': { fontFamily: 'var(--mono)', fontSize: '.8em' },
  '.cm-writebar-sep': { width: '1px', height: '18px', margin: '0 4px', backgroundColor: 'var(--divider)' },
});

export function writing(wrapWith, insertLink) {
  return [
    autocompletion({ override: [slashSource, noteSource], icons: false, activateOnTyping: true, closeOnBlur: true, maxRenderedOptions: 60 }),
    bar(wrapWith, insertLink),
    writingTheme,
  ];
}
