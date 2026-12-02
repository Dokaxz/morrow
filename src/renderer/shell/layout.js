// sidebar toggle and resize, files dropped on the window
import { view } from '../editor/editor.js';
import { $, api } from '../lib/dom.js';
import { isNote } from '../lib/paths.js';
import { openAnyFile } from '../notes/open.js';

export function toggleSidebar() {
  const hidden = document.body.classList.toggle('no-sidebar');
  api.setConfig('sidebarHidden', hidden);
  view.requestMeasure();
}

export const resizer = $('#resizer');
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


// arquivos soltos na janela
document.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => {
  const files = [...(e.dataTransfer?.files || [])];
  if (!files.length) return;
  e.preventDefault();
  const note = files.map(f => api.pathForFile(f)).find(p => p && isNote(p));
  if (note) openAnyFile(note);
});
