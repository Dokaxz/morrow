// the dialog shown when a reminder notification is clicked
import core from '../../core/reminders/parse.js';
import { t } from '../../core/i18n/index.js';
import { overlay } from './overlay.js';
import { api, esc, toast } from '../lib/dom.js';
import { I, icoRepeat } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { toggleReminderDone } from '../reminders/actions.js';
import { cap, loadReminders, noteName, whenText } from '../reminders/data.js';
import { setView } from '../views/view.js';

// ---- aviso que aparece ao clicar na notificação
export function reminderAlert(it) {
  const box = document.createElement('div');
  box.className = 'dialog rem-alert';
  box.innerHTML = `<div class="alert-icon">${I.bell}</div><h2></h2>
    <p class="alert-meta"></p>
    <div class="actions">
      <button class="btn" data-a="open">${t('Abrir nota')}</button>
      <span class="grow"></span>
      <button class="btn" data-a="s10">${t('Adiar 10 min')}</button>
      <button class="btn" data-a="s60">${t('Adiar 1 h')}</button>
      <button class="btn primary" data-a="done">${it.recur ? 'Ok' : t('Concluir')}</button>
    </div>`;
  box.querySelector('h2').textContent = it.title;
  box.querySelector('.alert-meta').innerHTML = `${esc(cap(whenText(it.at, it.time || '09:00')))}${it.recur ? ` · ${icoRepeat} ${esc(core.recurLabel(it.recur))}` : ''} · ${esc(noteName(it.file))}`;
  const close = overlay(box);
  const snooze = async min => {
    close();
    const until = await api.snooze(it.key, min);
    toast(t('Vou lembrar de novo às {time}', { time: core.hm(new Date(until)) }));
    loadReminders();
  };
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const act = a.dataset.a;
    if (act === 's10') snooze(10);
    else if (act === 's60') snooze(60);
    else if (act === 'open') { close(); await openFile(it.file, { line: it.line }); setView('notes'); }
    else if (act === 'done') {
      close();
      api.dismiss(it.key);
      if (!it.recur) {
        const cur = S.reminders.find(r => r.key === it.key) || it;
        if (!cur.done) await toggleReminderDone(cur);
      }
    }
  });
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
  box.querySelector('[data-a=done]').focus();
}
