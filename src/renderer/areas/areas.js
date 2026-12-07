// areas (one per client): selection, colors, images, saving
import { loadClaude } from '../connections/claude.js';
import { renderIssuesNav } from '../connections/issues.js';
import { save } from '../editor/save.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { basename, isInside, samePath, toFileUrl, trimSep } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { closeFile, openFile } from '../notes/open.js';
import { updateCalBadge } from '../reminders/data.js';
import { renderCalendar } from '../views/calendar.js';
import { renderOffice } from '../views/office.js';
import { renderRail } from '../views/rail.js';
import { renderToday } from '../views/today.js';
import { flatFiles, refreshTree, renderTree } from '../views/tree.js';
import { setView } from '../views/view.js';

// ---------------------------------------------------------------- áreas (uma por empresa + pessoal)
export const AREA_COLORS = ['#5b5bd6', '#e5484d', '#30a46c', '#f76b15', '#0090ff', '#d6409f', '#12a594', '#e2a336'];
S.areas = [];
S.area = null; // null = todas
S.tasks = [];
S.recent = [];
S.rows = [];
S.areaLast = {};

export const areaPath = a => trimSep(S.root) + '\\' + a.folder;
export function areaOf(p) {
  if (!p || !S.root) return null;
  for (const a of S.areas) {
    const ap = areaPath(a);
    if (samePath(p, ap) || isInside(p, ap)) return a;
  }
  return null;
}
export const inArea = (p, a = S.area) => !a || areaOf(p) === a;
export const areaStyle = p => { const a = areaOf(p); return a ? ` style="--c:${a.color}"` : ''; };
export function areaInitials(name) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : name.trim().slice(0, 2)).toUpperCase();
}
export function findNode(nodes, p) {
  for (const n of nodes) {
    if (samePath(n.path, p)) return n;
    if (n.type === 'dir' && isInside(p, n.path)) { const f = findNode(n.children, p); if (f) return f; }
  }
  return null;
}

export async function loadAreas() {
  try { S.areas = await api.getAreas(); } catch { S.areas = []; }
  const saved = ((S.config.areaSel || {})[S.root.toLowerCase()]) || '';
  S.area = S.areas.find(a => a.folder === saved) || null;
  renderRail();
  updateRootLabel();
  loadClaude();
}

// emblema (logo) da área, guardado em .morrow/icons dentro da pasta de notas
export const areaImgUrl = a => (a && a.image && S.root ? toFileUrl(trimSep(S.root) + '\\' + a.image.replace(/\//g, '\\')) : '');
export const areaMark = (a, cls = 'mark') => {
  const url = areaImgUrl(a);
  return url ? `<img class="${cls}" src="${url}" alt="">` : `<i class="dot" style="--c:${a.color}"></i>`;
};

export function updateRootLabel() {
  const el = $('#root-name span');
  if (!S.root) return;
  el.innerHTML = S.area
    ? `${areaMark(S.area)}${esc(S.area.name)}`
    : esc(basename(trimSep(S.root)) || S.root);
  $('#root-name').title = S.area ? `${S.area.name} · ${areaPath(S.area)}` : S.root;
}

export async function setArea(a, { open = true } = {}) {
  if (a === S.area) return;
  const key = x => (x ? x.folder : '');
  if (S.file) S.areaLast[key(S.area)] = S.file;
  S.area = a;
  S.config.areaSel = { ...(S.config.areaSel || {}), [S.root.toLowerCase()]: key(a) };
  api.setConfig('areaSel', S.config.areaSel);
  renderRail();
  updateRootLabel();
  updateCalBadge();
  renderIssuesNav();
  if (open && S.file && !inArea(S.file)) {
    await save();
    const last = S.areaLast[key(a)];
    if (last && flatFiles().some(f => samePath(f, last))) await openFile(last);
    else { closeFile(); if (S.view === 'notes') setView('today'); }
  }
  renderTree();
  if (S.view === 'calendar') renderCalendar();
  if (S.view === 'today') renderToday();
  if (S.view === 'office') renderOffice();
}

export async function saveAreas(list, select) {
  try {
    const keep = S.area ? S.area.folder : null;
    S.areas = await api.setAreas(list.map(a => ({ name: a.name, folder: a.folder, color: a.color, image: a.image || null, outfit: a.outfit || null, kind: a.kind || null, platform: a.platform || null, goal: a.goal || null, due: a.due || null, repos: a.repos || [], channel: a.channel || null })));
    S.area = S.areas.find(a => a.folder === (select || keep)) || null;
    S.config.areaSel = { ...(S.config.areaSel || {}), [S.root.toLowerCase()]: S.area ? S.area.folder : '' };
    api.setConfig('areaSel', S.config.areaSel);
    await refreshTree();
    renderRail();
    updateRootLabel();
    updateCalBadge();
    if (S.view === 'today') renderToday();
    if (S.view === 'calendar') renderCalendar();
    if (S.view === 'office') renderOffice();
  } catch (err) { toast(errMsg(err)); }
}
