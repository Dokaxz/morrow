'use strict';
// Reminders in the main process: the scheduler (src/core/reminders), Windows notifications when a
// reminder is due, the morning summary, and the IPC the window uses to list, snooze and dismiss.
const { app, ipcMain, Notification } = require('electron');
const path = require('path');
const { ctx, send, ICON, SMOKE, liveNotes } = require('./context');
const { saveConfig } = require('./config');
const { Reminders } = require('../core/reminders/scheduler');
const { recurLabel } = require('../core/reminders/parse');
const { t, tn, locale } = require('../core/i18n');

const command = (...a) => require('./window').command(...a);

function startReminders() {
  ctx.reminders = new Reminders({
    statePath: path.join(app.getPath('userData'), 'lembretes-estado.json'),
    onFire: fireReminder,
    onAdvance: advanceReminder,
    onChange: () => send('reminders:changed'),
  });
  ctx.reminders.start();
  setInterval(briefTick, 60000);
}

// reads every note of the folder again (after opening a folder or a rename)
async function rescanReminders() {
  if (!ctx.reminders || !ctx.root) return;
  const current = ctx.root;
  const files = await require('./vault').collectFiles(current, [], true);
  if (current === ctx.root) await ctx.reminders.scanAll(files);
  briefTick();
  const integrations = require('./integrations');
  integrations.syncGranola();
  integrations.syncIssues(false);
}

// ---------- aviso do lembrete ----------
function describeWhen(it) {
  const d = new Date(it.at);
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const hhmm = it.time || '09:00';
  if (d.toDateString() === today.toDateString()) return t('Hoje, {time}', { time: hhmm });
  if (d.toDateString() === tomorrow.toDateString()) return t('Amanhã, {time}', { time: hhmm });
  return `${d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' })}, ${hhmm}`;
}

function fireReminder(it, snoozed) {
  console.log('[lembrete] disparou:', it.title);
  if (ctx.win && !ctx.win.isDestroyed()) {
    ctx.win.webContents.send('reminders:fired', it);
    if (!ctx.win.isFocused()) ctx.win.flashFrame(true);
  }
  if (!Notification.isSupported()) return;
  const note = path.basename(it.file, path.extname(it.file));
  const n = new Notification({
    title: `${snoozed ? '⏰ ' : ''}${it.title}`,
    body: `${describeWhen(it)}${it.recur ? ' · ' + recurLabel(it.recur) : ''} · ${note}\n${t('Clique para concluir ou adiar.')}`,
    icon: ICON,
    timeoutType: SMOKE ? 'default' : 'never',
  });
  liveNotes.add(n);
  n.on('show', () => console.log('[lembrete] notificação exibida:', it.title));
  n.on('failed', (e, err) => console.log('[lembrete] notificação falhou:', err));
  n.on('click', () => { command('reminder-alert', it); liveNotes.delete(n); });
  n.on('close', () => liveNotes.delete(n));
  n.show();
}

// a repeating reminder moves to its next date: through the editor if the window is open
function advanceReminder(it, raw) {
  if (ctx.win && !ctx.win.isDestroyed() && !ctx.win.webContents.isLoading()) ctx.win.webContents.send('reminders:advance', it, raw);
  else require('./vault').editLineOnDisk(it.file, it.line, it.raw, raw).catch(() => {});
}

// ---------- resumo da manhã ----------
function briefSummary() {
  const { areaOf } = require('./areas');
  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t1 = t0 + 24 * 3600e3;
  const groups = new Map();
  const bump = (file, k) => {
    const a = areaOf(file);
    const name = a ? a.name : t('Geral');
    if (!groups.has(name)) groups.set(name, { today: 0, late: 0 });
    groups.get(name)[k]++;
  };
  for (const r of ctx.reminders.list()) {
    if (r.done) continue;
    if (r.at >= t0 && r.at < t1) bump(r.file, 'today');
    else if (r.at < t0 && !r.recur) bump(r.file, 'late');
  }
  let today = 0, late = 0;
  const lines = [];
  for (const [name, g] of groups) {
    today += g.today;
    late += g.late;
    const parts = [g.today && t('{n} hoje', { n: g.today }), g.late && tn(g.late, '{n} atrasado', '{n} atrasados')].filter(Boolean);
    if (parts.length) lines.push(`${name}: ${parts.join(', ')}`);
  }
  // issues do Jira/Linear com prazo hoje ou vencido
  let issuesDue = 0;
  try {
    const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayYmd = ymd(now);
    const due = ctx.issues && ctx.root ? ctx.issues.list().filter(i => i.due && i.due <= todayYmd) : [];
    issuesDue = due.length;
    const keys = due.slice(0, 3).map(i => i.key).join(', ');
    if (due.length) lines.push(t('Issues com prazo: {list}', { list: due.length > 3 ? t('{list} e mais {n}', { list: keys, n: due.length - 3 }) : keys }));
  } catch { /* sem issues */ }
  return { today, late, tasks: ctx.reminders.tasks().length, lines, issuesDue };
}

// good-morning notification, once a day after the configured time (default 08:00)
function briefTick() {
  const config = ctx.config;
  const b = config.brief || {};
  if (b.enabled === false || !ctx.reminders || !ctx.root) return;
  const [hh, mm] = String(b.time || '08:00').split(':').map(Number);
  const now = new Date();
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm);
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (config.briefDate === today || now < at || now - at > 4 * 3600e3) return;
  config.briefDate = today;
  saveConfig();
  if (!Notification.isSupported()) return;
  const s = briefSummary();
  const head = s.today || s.late
    ? t('Bom dia! {n} para hoje', { n: s.today }) + (s.late ? tn(s.late, ', {n} atrasado', ', {n} atrasados') : '')
    : t('Bom dia! Nada marcado para hoje');
  const n = new Notification({
    title: head,
    body: [...s.lines, tn(s.tasks, '{n} tarefa aberta nas notas', '{n} tarefas abertas nas notas'), t('Clique para ver o dia.')].join('\n'),
    icon: ICON,
    timeoutType: SMOKE ? 'default' : 'never',
  });
  liveNotes.add(n);
  n.on('show', () => console.log('[resumo] exibido:', head));
  n.on('click', () => { command('today'); liveNotes.delete(n); });
  n.on('close', () => liveNotes.delete(n));
  n.show();
}

ipcMain.handle('reminders:list', () => (ctx.reminders ? ctx.reminders.list().map(it => ({ ...it, snoozed: ctx.reminders.snoozedUntil(it.key) })) : []));
ipcMain.handle('reminders:snooze', (e, key, minutes) => ctx.reminders.snooze(key, minutes));
ipcMain.handle('reminders:dismiss', (e, key) => ctx.reminders.dismiss(key));
ipcMain.handle('tasks:list', () => (ctx.reminders ? ctx.reminders.tasks() : []));
ipcMain.handle('notes:recent', () => (ctx.reminders ? ctx.reminders.recent(Date.now() - 4 * 24 * 3600e3) : []));

module.exports = { startReminders, rescanReminders };
