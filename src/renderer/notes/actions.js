// new note, new folder, rename and move to the Recycle Bin
import { t } from '../../core/i18n/index.js';
import { areaPath, inArea } from '../areas/areas.js';
import { askText } from '../dialogs/ask-text.js';
import { setMode } from '../editor/modes.js';
import { save } from '../editor/save.js';
import { api, errMsg, toast } from '../lib/dom.js';
import { basename, dirname, isInside, samePath, stripExt } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { closeFile, openFile } from './open.js';
import { refreshTree, remapPath, saveExpanded } from '../views/tree.js';

// ---------------------------------------------------------------- criar / renomear / apagar
export function targetDir() {
  if (S.file && inArea(S.file) && S.view === 'notes') return dirname(S.file);
  return S.area ? areaPath(S.area) : S.root;
}

export async function newNote(dir) {
  dir = dir || targetDir();
  if (!dir) return;
  const name = await askText(t('Nova nota'), t('Nome da nota'), '');
  if (name == null) return;
  const title = name.trim() || t('Sem título');
  try {
    await save();
    const p = await api.createFile(dir, title, `# ${stripExt(title)}\n\n`);
    await refreshTree();
    await openFile(p, { cursorEnd: true });
    if (S.mode === 'read') setMode('edit');
  } catch (err) { toast(errMsg(err)); }
}

export async function newFolder(dir) {
  dir = dir || S.root;
  if (!dir) return;
  const name = await askText(t('Nova pasta'), t('Nome da pasta'), '');
  if (!name || !name.trim()) return;
  try {
    const p = await api.createDir(dir, name.trim());
    S.expanded.add(dir.toLowerCase());
    S.expanded.add(p.toLowerCase());
    saveExpanded();
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
}

export async function renamePath(p, isDir) {
  const current = isDir ? basename(p) : stripExt(basename(p));
  const name = await askText(t('Renomear'), isDir ? t('Nome da pasta') : t('Nome da nota'), current);
  if (!name || !name.trim() || name.trim() === current) return;
  try {
    await save();
    const np = await api.rename(p, name.trim());
    remapPath(p, np);
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
}

export async function trashPath(p, isDir) {
  const question = isDir ? t('Mover a pasta “{name}” e tudo dentro dela para a Lixeira?', { name: basename(p) }) : t('Mover “{name}” para a Lixeira?', { name: stripExt(basename(p)) });
  const ok = await api.confirm(question, t('Dá para recuperar pela Lixeira do Windows.'), t('Mover para a Lixeira'));
  if (!ok) return;
  try {
    if (S.file && (samePath(S.file, p) || isInside(S.file, p))) { await save(); closeFile(); }
    await api.trash(p);
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
}
