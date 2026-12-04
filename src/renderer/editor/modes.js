// edit / side by side / read modes
import { EditorView } from '@codemirror/view';
import { view } from './editor.js';
import { editorTopLine, previewTopLine, renderPreview, syncPreviewTo } from './preview.js';
import { api } from '../lib/dom.js';
import { S } from '../lib/state.js';

// ---------------------------------------------------------------- modos
export function setMode(m, persist = true) {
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
