// switching between notes, Today, Calendar and the Office
import { view } from '../editor/editor.js';
import { save } from '../editor/save.js';
import { $ } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { updateTitle } from '../notes/open.js';
import { cal, renderCalendar } from './calendar.js';
import { renderOffice } from './office.js';
import { renderToday } from './today.js';
import { renderTree } from './tree.js';

export function setView(v) {
  S.view = v;
  document.body.classList.toggle('view-calendar', v === 'calendar');
  document.body.classList.toggle('view-today', v === 'today');
  document.body.classList.toggle('view-office', v === 'office');
  $('#nav-today').classList.toggle('on', v === 'today');
  $('#nav-cal').classList.toggle('on', v === 'calendar');
  $('#nav-office').classList.toggle('on', v === 'office');
  if (v === 'calendar') { save(); renderCalendar(); }
  else if (v === 'today') { save(); renderToday(); }
  else if (v === 'office') { save(); renderOffice(); }
  else if (S.file && S.mode !== 'read') requestAnimationFrame(() => view.focus());
  updateTitle();
  renderTree();
}
