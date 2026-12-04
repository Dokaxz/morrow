// commands from the main process (tray, menus, notifications)
import { aboutDialog } from '../dialogs/about.js';
import { overlay } from '../dialogs/overlay.js';
import { reminderDialog } from '../dialogs/reminder.js';
import { reminderAlert } from '../dialogs/reminder-alert.js';
import { checkForUpdates, updateDialog } from '../dialogs/update.js';
import { $, api } from '../lib/dom.js';
import { editLine } from '../reminders/actions.js';
import { loadReminders } from '../reminders/data.js';
import { setLanguage } from '../theme/theme-dialog.js';
import { startTour } from './tour.js';
import { setView } from '../views/view.js';

api.onRemindersChanged(() => loadReminders());
api.onReminderFired(it => {
  loadReminders();
  if (document.hasFocus() && $('#overlay').classList.contains('hidden') && !document.body.classList.contains('touring')) reminderAlert(it);
});
api.onReminderAdvance((it, raw) => editLine(it.file, it.line, it.raw, raw).then(() => loadReminders()));
api.onCommand((name, payload) => {
  if (name === 'new-reminder') reminderDialog({});
  else if (name === 'calendar') setView('calendar');
  else if (name === 'today') setView('today');
  else if (name === 'reminder-alert' && payload) reminderAlert(payload);
  else if (name === 'update') updateDialog();
  else if (name === 'about') aboutDialog();
  else if (name === 'tour') startTour();
  else if (name === 'check-update') checkForUpdates();
  else if (name === 'set-lang') setLanguage(payload);
});
