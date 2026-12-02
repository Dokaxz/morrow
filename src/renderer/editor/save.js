// saving the open note and the status/word count in the toolbar and footer
import { t, locale } from '../../core/i18n/index.js';
import { getContent, view } from './editor.js';
import { $, api, errMsg, toast } from '../lib/dom.js';
import { S } from '../lib/state.js';

// ---------------------------------------------------------------- salvar
export let saveTimer = null;
export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 600);
}
export async function save() {
  clearTimeout(saveTimer);
  if (!S.file || !S.dirty) return;
  const file = S.file;
  const content = getContent();
  setStatus('saving');
  try {
    await api.write(file, content);
    if (S.file !== file) return;
    S.saved = content;
    S.dirty = getContent() !== content;
    setStatus(S.dirty ? 'dirty' : 'saved');
  } catch (err) {
    setStatus('error');
    toast(t('Erro ao salvar: {error}', { error: errMsg(err) }));
  }
}
window.addEventListener('beforeunload', () => {
  if (S.file && S.dirty) api.writeSync(S.file, getContent());
});
window.addEventListener('blur', () => save());

export function setStatus(kind) {
  const el = $('#status');
  el.className = kind;
  el.textContent = { saved: t('Salvo'), dirty: t('Editando'), saving: t('Salvando…'), error: t('Não salvou') }[kind] || '';
}

export let wordsTimer = null;
export function scheduleWords() {
  clearTimeout(wordsTimer);
  wordsTimer = setTimeout(updateWords, 250);
}
export function updateWords() {
  if (!S.file) { $('#words').textContent = ''; return; }
  const text = view.state.doc.toString();
  const words = (text.match(/[^\s#*_>`~\-|[\]()]+/g) || []).length;
  const mins = Math.max(1, Math.round(words / 220));
  $('#words').textContent = t('{words} palavras · {chars} caracteres · {mins} min de leitura', { words: words.toLocaleString(locale()), chars: text.length.toLocaleString(locale()), mins });
}
