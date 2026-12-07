// Morrow window (renderer). entry point: loads every part of the window in order and starts it.
// The order below matters: lib/lang sets the language before any module builds text with t().
import './lib/lang.js';
import './lib/dom.js';
import './lib/icons.js';
import './lib/paths.js';
import './lib/state.js';
import './editor/markdown.js';
import './editor/editor.js';
import './editor/save.js';
import './notes/open.js';
import './editor/preview.js';
import './editor/modes.js';
import './views/tree.js';
import './notes/actions.js';
import './notes/root.js';
import './dialogs/overlay.js';
import './dialogs/palette.js';
import './dialogs/ask-text.js';
import './reminders/data.js';
import './views/view.js';
import './views/calendar.js';
import './reminders/actions.js';
import './notes/daily.js';
import './dialogs/reminder.js';
import './dialogs/reminder-alert.js';
import './shell/commands.js';
import './dialogs/about.js';
import './areas/areas.js';
import './views/rail.js';
import './dialogs/area.js';
import './views/today.js';
import './connections/meetings.js';
import './connections/issues.js';
import './connections/claude.js';
import './connections/sessions.js';
import './assistant/state.js';
import './assistant/context.js';
import './assistant/daily.js';
import './assistant/ask.js';
import './assistant/dialog.js';
import './theme/theme-dialog.js';
import './shell/layout.js';
import './shell/shortcuts.js';
import './shell/toolbar.js';
import { applyConnsNav } from './shell/conns-nav.js';
import './shell/tour.js';
import './dialogs/update.js';
import { getLang } from '../core/i18n/index.js';
import { saveAreas, setArea } from './areas/areas.js';
import { aiDialog } from './assistant/dialog.js';
import { claudeDialog } from './connections/claude.js';
import { sessionPanel, sessionsDialog } from './connections/sessions.js';
import { issuesDialog } from './connections/issues.js';
import { meetingsDialog } from './connections/meetings.js';
import { aboutDialog } from './dialogs/about.js';
import { areaDialog } from './dialogs/area.js';
import { overlay } from './dialogs/overlay.js';
import { quickOpen, searchAll } from './dialogs/palette.js';
import { reminderDialog } from './dialogs/reminder.js';
import { reminderAlert } from './dialogs/reminder-alert.js';
import { getContent, view } from './editor/editor.js';
import { setMode } from './editor/modes.js';
import { startTour, tourSetup } from './shell/tour.js';
import { toggleTask } from './editor/preview.js';
import { $, api } from './lib/dom.js';
import { S } from './lib/state.js';
import { newNote } from './notes/actions.js';
import { openFile } from './notes/open.js';
import { applyPayload, showWelcome } from './notes/root.js';
import { loadReminders, updateCalBadge } from './reminders/data.js';
import { applyTheme, themeDialog } from './theme/theme-dialog.js';
import { renderCalendar } from './views/calendar.js';
import { maybeShowToday, renderToday } from './views/today.js';
import { refreshTree } from './views/tree.js';
import { setView } from './views/view.js';

// ---------------------------------------------------------------- início
async function init() {
  const data = await api.init();
  S.config = data.config || {};
  S.langPref = S.config.lang || 'auto';
  applyTheme(S.config.theme || 'system');
  if (S.config.sidebarWidth) document.documentElement.style.setProperty('--side-w', S.config.sidebarWidth + 'px');
  if (S.config.sidebarHidden) document.body.classList.add('no-sidebar');
  applyConnsNav();
  setMode(S.config.mode || 'edit', false);
  tourSetup(data);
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
window.__notas = { S, view, openFile, setMode, setView, setArea, areaDialog, saveAreas, renderToday, toggleTask, newNote, quickOpen, searchAll, refreshTree, getContent, reminderDialog, reminderAlert, loadReminders, aboutDialog, showWelcome, themeDialog, issuesDialog, aiDialog, meetingsDialog, claudeDialog, sessionsDialog, sessionPanel, startTour, applyPayload, lang: getLang };
