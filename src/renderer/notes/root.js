// the notes folder: welcome screen, switching folders, external changes
import { Transaction } from '@codemirror/state';
import { t } from '../../core/i18n/index.js';
import merge from '../../core/merge.js';
import { loadAreas } from '../areas/areas.js';
import { External, view } from '../editor/editor.js';
import { renderPreview } from '../editor/preview.js';
import { absorbExternal, save, updateWords } from '../editor/save.js';
import { $, api, errMsg, toast } from '../lib/dom.js';
import { samePath } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { closeFile, detectEol, openFile } from './open.js';
import { loadReminders } from '../reminders/data.js';
import { maybeStartTour } from '../shell/tour.js';
import { refreshTree, renderTree } from '../views/tree.js';
import { setView } from '../views/view.js';

// ---------------------------------------------------------------- pasta principal
export function applyPayload(payload) {
  if (!payload) return;
  S.config = payload.config || S.config;
  if (!payload.root) { showWelcome(true); return; }
  showWelcome(false);
  S.root = payload.root;
  S.tree = payload.tree || [];
  S.expanded = new Set((S.config.expanded || {})[S.root.toLowerCase()] || []);
  closeFile();
  loadAreas().then(() => {
    renderTree();
    if (payload.file) openFile(payload.file);
    else setView('today');
    loadReminders();
    maybeStartTour();
  });
}

export async function switchRoot(fn) {
  await save();
  try { applyPayload(await fn()); } catch (err) { toast(errMsg(err)); }
}

export function showWelcome(on) {
  $('#welcome').classList.toggle('hidden', !on);
}

$('#welcome-default').onclick = () => switchRoot(api.defaultRoot);
$('#welcome-pick').onclick = () => switchRoot(api.pickRoot);
$('#root-name').onclick = async () => {
  const recents = (S.config.recentRoots || []).filter(r => !samePath(r, S.root));
  const items = [{ id: 'pick', label: t('Abrir outra pasta…') }, { id: 'reveal', label: t('Mostrar esta pasta no Explorer') }];
  if (recents.length) {
    items.push('-');
    recents.forEach((r, i) => items.push({ id: 'r' + i, label: r }));
  }
  const a = await api.contextMenu(items);
  if (a === 'pick') switchRoot(api.pickRoot);
  if (a === 'reveal') api.reveal(S.root);
  if (a && a.startsWith('r') && a !== 'reveal') switchRoot(() => api.setRoot(recents[+a.slice(1)]));
};

api.onRootChanged(payload => {
  applyPayload(payload);
});

api.onFsChanged(async (files, structural) => {
  if (structural) await refreshTree();
  if (S.file && files.some(f => samePath(f, S.file))) checkExternal();
});

export async function checkExternal() {
  const file = S.file;
  let disk;
  try { disk = await api.read(file); } catch {
    if (file === S.file && !S.dirty) {
      toast(t('Essa nota foi movida ou apagada fora do app.'));
      closeFile();
    }
    return;
  }
  if (file !== S.file || disk === S.saved) return;
  if (S.dirty) { await absorbExternal(file); return; }
  const cur = view.state.doc.toString();
  const next = disk.replace(/\r\n/g, '\n');
  S.saved = disk;
  S.eol = detectEol(disk);
  if (next === cur) return;
  view.dispatch({ changes: merge.minimalChange(cur, next), annotations: [External.of(true), Transaction.addToHistory.of(false)] });
  renderPreview();
  updateWords();
}
