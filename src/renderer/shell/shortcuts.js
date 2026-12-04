// global keyboard shortcuts
import { setArea } from '../areas/areas.js';
import { overlay } from '../dialogs/overlay.js';
import { quickOpen, searchAll } from '../dialogs/palette.js';
import { reminderDialog } from '../dialogs/reminder.js';
import { setMode } from '../editor/modes.js';
import { save } from '../editor/save.js';
import { $, api } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { newFolder, newNote, renamePath, targetDir } from '../notes/actions.js';
import { closeFile } from '../notes/open.js';
import { switchRoot } from '../notes/root.js';
import { toggleSidebar } from './layout.js';
import { setView } from '../views/view.js';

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
  else if (mod && e.shiftKey && k === 'o') { if (S.root) setView(S.view === 'office' && S.file ? 'notes' : 'office'); }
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
