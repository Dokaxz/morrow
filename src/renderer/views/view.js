// switching between notes, Today, Calendar, the Office, the Agent sessions page and the Skill factory
import { view } from '../editor/editor.js';
import { save } from '../editor/save.js';
import { $ } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { updateTitle } from '../notes/open.js';
import { openAgents, renderAgents } from './agents.js';
import { cal, renderCalendar } from './calendar.js';
import { renderOffice } from './office.js';
import { renderSkills } from './skills.js';
import { renderBoard } from './board.js';
import { renderToday } from './today.js';
import { renderTree } from './tree.js';

export function setView(v) {
  S.view = v;
  document.body.classList.toggle('view-calendar', v === 'calendar');
  document.body.classList.toggle('view-today', v === 'today');
  document.body.classList.toggle('view-office', v === 'office');
  document.body.classList.toggle('view-agents', v === 'agents');
  document.body.classList.toggle('view-skills', v === 'skills');
  document.body.classList.toggle('view-board', v === 'board');
  $('#nav-today').classList.toggle('on', v === 'today');
  $('#nav-cal').classList.toggle('on', v === 'calendar');
  $('#nav-office').classList.toggle('on', v === 'office');
  $('#nav-csessions').classList.toggle('on', v === 'agents');
  $('#nav-skills').classList.toggle('on', v === 'skills');
  $('#nav-board').classList.toggle('on', v === 'board');
  if (v === 'calendar') { save(); renderCalendar(); }
  else if (v === 'today') { save(); renderToday(); }
  else if (v === 'office') { save(); renderOffice(); }
  else if (v === 'agents') { save(); renderAgents(); openAgents(); }
  else if (v === 'skills') { save(); renderSkills(); }
  else if (v === 'board') { save(); renderBoard(); }
  else if (S.file && S.mode !== 'read') requestAnimationFrame(() => view.focus());
  updateTitle();
  renderTree();
}
