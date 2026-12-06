// opening and closing notes, the title bar
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { t } from '../../core/i18n/index.js';
import { areaOf, inArea, setArea } from '../areas/areas.js';
import { extensions, view } from '../editor/editor.js';
import { setMode } from '../editor/modes.js';
import { renderPreview } from '../editor/preview.js';
import { save, setStatus, updateWords } from '../editor/save.js';
import { $, api, errMsg, toast } from '../lib/dom.js';
import { isInside, relPath, samePath, stripExt } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { expandTo, renderTree } from '../views/tree.js';
import { setView } from '../views/view.js';

// ---------------------------------------------------------------- abrir / fechar
export const detectEol = s => (s.includes('\r\n') ? '\r\n' : '\n');

export function rememberView() {
  if (!S.file) return;
  S.memory.set(S.file.toLowerCase(), { anchor: view.state.selection.main.anchor, head: view.state.selection.main.head, top: view.scrollDOM.scrollTop });
}

export async function openFile(p, opts = {}) {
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

export function closeFile() {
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

export function rememberLastFile() {
  if (!S.root) return;
  S.config.lastFiles = { ...(S.config.lastFiles || {}), [S.root.toLowerCase()]: S.file };
  api.setConfig('lastFiles', S.config.lastFiles);
}

export async function openAnyFile(p) {
  if (S.root && isInside(p, S.root)) return openFile(p);
  await save();
  await api.openOutside(p);
}

export function gotoLine(line0, query) {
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

export function updateTitle() {
  if (S.view === 'calendar' || S.view === 'today' || S.view === 'office' || S.view === 'agents' || S.view === 'skills' || S.view === 'board') {
    const label = S.view === 'today' ? t('Hoje') : S.view === 'office' ? t('Escritório') : S.view === 'agents' ? t('Sessões dos agentes') : S.view === 'skills' ? t('Fábrica de skills') : S.view === 'board' ? t('Quadro') : t('Calendário');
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
