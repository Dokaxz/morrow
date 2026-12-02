// the daily note ("Start the day")
import core from '../../core/reminders/parse.js';
import { t, locale } from '../../core/i18n/index.js';
import { areaPath, findNode, inArea } from '../areas/areas.js';
import { api, errMsg, toast } from '../lib/dom.js';
import { basename, dirname, samePath, stripExt, trimSep } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { openFile } from './open.js';
import { cap, DAY, noteName, occurrences, parseYmd } from '../reminders/data.js';
import { flatFiles, refreshTree } from '../views/tree.js';
import { setView } from '../views/view.js';

// resumo do dia em texto, sem caixinhas nem (@data) para não duplicar tarefas e lembretes
export function daySummary(day) {
  const t0 = parseYmd(day).getTime();
  const fmt = o => `- ${o.time ? o.time + ' ' : ''}${o.title} · [[${noteName(o.file)}]]`;
  const today = occurrences(t0, t0 + DAY).filter(o => !o.done);
  const late = core.ymd(new Date()) === day
    ? S.reminders.filter(r => !r.done && !r.recur && r.at < t0 && inArea(r.file))
    : [];
  let out = '';
  if (today.length) out += `## ${t('Para hoje')}\n\n${today.map(fmt).join('\n')}\n\n`;
  if (late.length) out += `## ${t('Atrasado')}\n\n${late.map(fmt).join('\n')}\n\n`;
  return out + `## ${t('Anotações')}\n\n`;
}

export async function openDailyNote(day, withSummary = false) {
  if (!S.root) return;
  const base = S.area ? areaPath(S.area) : trimSep(S.root);
  const existing = flatFiles().find(f => stripExt(basename(f)) === day && samePath(dirname(dirname(f)), base));
  if (existing) { await openFile(existing); setView('notes'); return; }
  try {
    const node = findNode(S.tree, base);
    const siblings = node ? node.children : S.tree;
    let dir = (siblings.find(n => n.type === 'dir' && n.name.toLowerCase() === 'diário') || {}).path;
    if (!dir) dir = await api.createDir(base, 'Diário'); // folder name is a data path: same in every language
    const long = cap(parseYmd(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    const p = await api.createFile(dir, day, `# ${long}\n\n${withSummary ? daySummary(day) : ''}`);
    await refreshTree();
    await openFile(p, { cursorEnd: true });
    setView('notes');
  } catch (err) { toast(errMsg(err)); }
}
