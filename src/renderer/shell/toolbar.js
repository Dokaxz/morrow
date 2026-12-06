// toolbar and sidebar buttons, icons and first status requests
import { search } from '@codemirror/search';
import { aiDialog } from '../assistant/dialog.js';
import { renderAiNav } from '../assistant/state.js';
import { claudeDialog, loadClaude } from '../connections/claude.js';
import { alertsDialog, issuesDialog, renderIssuesNav } from '../connections/issues.js';
import { meetingsDialog, renderGranolaNav } from '../connections/meetings.js';
import { ICO_SESSION, loadSessions, sessionsDialog } from '../connections/sessions.js';
import { quickOpen, searchAll } from '../dialogs/palette.js';
import { setMode } from '../editor/modes.js';
import { $, api } from '../lib/dom.js';
import { I, ICO_ALERT, ICO_CLAUDE, ICO_ISSUES, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { newFolder, newNote, renamePath, targetDir } from '../notes/actions.js';
import { toggleSidebar } from './layout.js';
import { cal } from '../views/calendar.js';
import { ICO_SKILL } from '../views/skills.js';
import { ICO_BOARD } from '../views/board.js';
import { setView } from '../views/view.js';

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
$('#nav-office .ico').innerHTML = svg('<rect x="3" y="7" width="18" height="13" rx="1.5"/><path d="M3 11h18M8 7V4h8v3M9 15h1M14 15h1"/>', 15);
$('#nav-office').onclick = () => { if (S.root) setView('office'); };
$('#nav-meetings .ico').innerHTML = svg('<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>', 15);
$('#nav-meetings').onclick = () => meetingsDialog();
api.granolaStatus().then(s => { S.granola = s; renderGranolaNav(); }).catch(() => {});
$('#nav-issues .ico').innerHTML = svg(ICO_ISSUES, 15);
$('#nav-issues').onclick = () => issuesDialog();
$('#nav-alerts .ico').innerHTML = svg(ICO_ALERT, 15);
$('#nav-alerts').onclick = () => alertsDialog();
$('#nav-claude .ico').innerHTML = svg(ICO_CLAUDE, 15);
$('#nav-claude').onclick = () => claudeDialog();
$('#nav-csessions .ico').innerHTML = svg(ICO_SESSION, 15);
$('#nav-csessions').onclick = () => sessionsDialog();
$('#nav-skills .ico').innerHTML = svg(ICO_SKILL, 15);
$('#nav-skills').onclick = () => { if (S.root) setView('skills'); };
$('#nav-board .ico').innerHTML = svg(ICO_BOARD, 15);
$('#nav-board').onclick = () => { if (S.root) setView('board'); };
$('#ai-dock').onclick = () => aiDialog();

api.aiStatus().then(st => { S.ai = st; renderAiNav(); }).catch(() => {});
loadClaude();
loadSessions();
api.issuesStatus().then(s => { S.issuesStatus = s; renderIssuesNav(); }).catch(() => {});
$('#btn-sidebar').innerHTML = I.sidebar;
