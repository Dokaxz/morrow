// completing, editing and deleting reminder lines, reminder options
import { t } from '../../core/i18n/index.js';
import { view } from '../editor/editor.js';
import { save } from '../editor/save.js';
import { api, errMsg, toast } from '../lib/dom.js';
import { samePath } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { loadReminders, noteName } from './data.js';

// ---- edição das linhas (pelo editor se a nota estiver aberta, para não brigar com o salvamento)
export async function editLine(file, line, expected, newText) {
  if (samePath(file, S.file)) {
    const doc = view.state.doc;
    let n = line < doc.lines && doc.line(line + 1).text === expected ? line : -1;
    if (n < 0) for (let i = 1; i <= doc.lines; i++) if (doc.line(i).text === expected) { n = i - 1; break; }
    if (n < 0) return false;
    const ln = doc.line(n + 1);
    if (newText == null) {
      const last = n + 1 === doc.lines;
      view.dispatch({ changes: { from: last && n > 0 ? ln.from - 1 : ln.from, to: last ? ln.to : ln.to + 1 } });
    } else {
      view.dispatch({ changes: { from: ln.from, to: ln.to, insert: newText } });
    }
    await save();
    return true;
  }
  try { return await api.editLine(file, line, expected, newText); } catch (err) { toast(errMsg(err)); return false; }
}

export async function appendLine(file, text, header) {
  if (samePath(file, S.file)) {
    const doc = view.state.doc;
    const lastText = doc.line(doc.lines).text;
    const insert = (lastText === '' ? '' : '\n') + text + '\n';
    view.dispatch({ changes: { from: doc.length, insert } });
    await save();
    return file;
  }
  return api.appendLine(file, text, header);
}

export async function toggleReminderDone(it) {
  const raw = it.raw.replace(/\[( |x|X|\/)\]/, it.done ? '[ ]' : '[x]');
  if (await editLine(it.file, it.line, it.raw, raw)) {
    if (!it.done) api.dismiss(it.key);
    toast(it.done ? t('Lembrete reaberto') : t('Lembrete concluído'));
  }
  loadReminders();
}

export async function deleteReminder(it) {
  const ok = await api.confirm(t('Apagar o lembrete “{title}”?', { title: it.title }), t('A linha sai da nota {note}.', { note: noteName(it.file) }), t('Apagar'));
  if (!ok) return;
  if (await editLine(it.file, it.line, it.raw, null)) toast(t('Lembrete apagado'));
  loadReminders();
}

export async function reminderSettings() {
  const s = await api.getSettings();
  const a = await api.contextMenu([
    { id: 'login', label: `${s.openAtLogin ? '✓ ' : '    '}${t('Abrir junto com o Windows (para não perder avisos)')}`, enabled: s.packaged },
    { id: 'tray', label: `${s.closeToTray ? '✓ ' : '    '}${t('Fechar a janela deixa o app no ícone perto do relógio')}` },
    { id: 'brief', label: `${s.brief ? '✓ ' : '    '}${t('Resumo do dia às {time} (notificação de bom dia)', { time: s.briefTime })}` },
    '-',
    { id: 'x', label: t('Atalho de qualquer programa: {key}', { key: s.quickKey }), enabled: false },
  ]);
  if (a === 'login') await api.setSetting('openAtLogin', !s.openAtLogin);
  if (a === 'tray') await api.setSetting('closeToTray', !s.closeToTray);
  if (a === 'brief') await api.setSetting('brief', !s.brief);
  if (a === 'login' || a === 'tray' || a === 'brief') toast(t('Pronto'));
}
