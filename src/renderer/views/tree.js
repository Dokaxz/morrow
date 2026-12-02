// the file tree in the sidebar (click, context menu, drag to move)
import { markdown } from '@codemirror/lang-markdown';
import { t, tn } from '../../core/i18n/index.js';
import { areaMark, areaPath, findNode, inArea } from '../areas/areas.js';
import { areaDialog } from '../dialogs/area.js';
import { md } from '../editor/markdown.js';
import { save } from '../editor/save.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { I } from '../lib/icons.js';
import { basename, dirname, isInside, samePath, stripExt } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { newFolder, newNote, renamePath, trashPath } from '../notes/actions.js';
import { openFile, rememberLastFile, updateTitle } from '../notes/open.js';

// ---------------------------------------------------------------- árvore
export function flatFiles(nodes = S.tree, out = []) {
  for (const n of nodes) {
    if (n.type === 'dir') flatFiles(n.children, out);
    else out.push(n.path);
  }
  return out;
}

export function expandTo(p) {
  if (!S.root) return;
  let d = dirname(p);
  let changed = false;
  while (isInside(d, S.root)) {
    if (!S.expanded.has(d.toLowerCase())) { S.expanded.add(d.toLowerCase()); changed = true; }
    d = dirname(d);
  }
  if (changed) saveExpanded();
}

export let expandedTimer = null;
export function saveExpanded() {
  clearTimeout(expandedTimer);
  expandedTimer = setTimeout(() => {
    if (!S.root) return;
    S.config.expanded = { ...(S.config.expanded || {}), [S.root.toLowerCase()]: [...S.expanded] };
    api.setConfig('expanded', S.config.expanded);
  }, 400);
}

export function renderTree() {
  const el = $('#tree');
  el.innerHTML = '';
  if (!S.root) return;
  const total = flatFiles().filter(f => inArea(f)).length;
  $('#note-count').textContent = tn(total, '{n} nota', '{n} notas');
  // com uma área escolhida, a árvore começa dentro da pasta dela
  const nodes = S.area ? ((findNode(S.tree, areaPath(S.area)) || {}).children || []) : S.tree;
  if (!nodes.length) {
    el.innerHTML = `<div class="tree-empty">${S.area ? t('Nada em {area} ainda.', { area: esc(S.area.name) }) : t('Pasta vazia.')}<br>${t('Crie a primeira nota com Ctrl+N.')}</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      const row = document.createElement('div');
      row.className = 'row ' + n.type;
      row.dataset.path = n.path;
      row.dataset.type = n.type;
      row.draggable = true;
      row.style.paddingLeft = 8 + depth * 14 + 'px';
      if (n.type === 'dir') {
        const open = S.expanded.has(n.path.toLowerCase());
        if (open) row.classList.add('open');
        row.innerHTML = `<span class="chev">${I.chev}</span><span class="ico">${I.folder}</span><span class="name"></span>`;
        const area = depth === 0 && !S.area ? S.areas.find(a => samePath(areaPath(a), n.path)) : null;
        if (area) {
          row.classList.add('area');
          row.style.setProperty('--c', area.color);
          if (area.image) row.querySelector('.ico').innerHTML = areaMark(area, 'mark tree');
        }
        row.querySelector('.name').textContent = area ? area.name : n.name;
        frag.appendChild(row);
        if (open) walk(n.children, depth + 1);
      } else {
        const ext = /\.(md|markdown|mdx)$/i.test(n.name) ? '' : n.name.slice(n.name.lastIndexOf('.'));
        row.innerHTML = `<span class="chev"></span><span class="ico">${I.file}</span><span class="name"></span>${ext ? `<span class="ext">${esc(ext)}</span>` : ''}`;
        row.querySelector('.name').textContent = ext ? n.name.slice(0, -ext.length) : stripExt(n.name);
        if (samePath(n.path, S.file) && S.view === 'notes') row.classList.add('active');
        frag.appendChild(row);
      }
    }
  };
  walk(nodes, 0);
  el.appendChild(frag);
  const active = el.querySelector('.row.active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

export async function refreshTree() {
  if (!S.root) return;
  try { S.tree = await api.tree(); } catch { S.tree = []; }
  renderTree();
}

export const tree = $('#tree');
tree.addEventListener('click', e => {
  const row = e.target.closest('.row');
  if (!row) return;
  if (row.dataset.type === 'dir') {
    const k = row.dataset.path.toLowerCase();
    if (S.expanded.has(k)) S.expanded.delete(k); else S.expanded.add(k);
    saveExpanded();
    renderTree();
  } else {
    openFile(row.dataset.path);
  }
});

tree.addEventListener('contextmenu', async e => {
  e.preventDefault();
  if (!S.root) return;
  const row = e.target.closest('.row');
  if (!row) {
    const a = await api.contextMenu([
      { id: 'note', label: t('Nova nota') },
      { id: 'folder', label: t('Nova pasta') },
      '-',
      { id: 'reveal', label: t('Abrir pasta no Explorer') },
    ]);
    if (a === 'note') newNote(S.root);
    if (a === 'folder') newFolder(S.root);
    if (a === 'reveal') api.reveal(S.root);
    return;
  }
  const p = row.dataset.path;
  const isDir = row.dataset.type === 'dir';
  const items = isDir
    ? [
      { id: 'note', label: t('Nova nota aqui') },
      { id: 'folder', label: t('Nova pasta aqui') },
      ...(samePath(dirname(p), S.root) && !S.areas.some(a => samePath(areaPath(a), p))
        ? ['-', { id: 'make-area', label: t('Transformar em área (empresa)…') }] : []),
      '-',
      { id: 'rename', label: t('Renomear') },
      { id: 'trash', label: t('Mover para a Lixeira') },
      '-',
      { id: 'reveal', label: t('Mostrar no Explorer') },
    ]
    : [
      { id: 'rename', label: t('Renomear') },
      { id: 'dup', label: t('Duplicar') },
      { id: 'trash', label: t('Mover para a Lixeira') },
      '-',
      { id: 'copylink', label: t('Copiar link [[ ]]') },
      { id: 'reveal', label: t('Mostrar no Explorer') },
    ];
  const a = await api.contextMenu(items);
  if (a === 'note') newNote(p);
  if (a === 'folder') newFolder(p);
  if (a === 'make-area') areaDialog({ folder: basename(p) });
  if (a === 'rename') renamePath(p, isDir);
  if (a === 'trash') trashPath(p, isDir);
  if (a === 'reveal') api.reveal(p);
  if (a === 'copylink') { navigator.clipboard.writeText(`[[${stripExt(basename(p))}]]`); toast(t('Link copiado')); }
  if (a === 'dup') {
    try {
      await save();
      const np = await api.duplicate(p);
      await refreshTree();
      openFile(np);
    } catch (err) { toast(errMsg(err)); }
  }
});

// arrastar para mover
export let dragSrc = null;
tree.addEventListener('dragstart', e => {
  const row = e.target.closest('.row');
  if (!row) return;
  dragSrc = row.dataset.path;
  e.dataTransfer.setData('text/x-notas', dragSrc);
  e.dataTransfer.effectAllowed = 'move';
});
export const clearDrop = () => {
  tree.classList.remove('drop-root');
  for (const r of tree.querySelectorAll('.row.drop')) r.classList.remove('drop');
};
export function dropTarget(e) {
  const row = e.target.closest('.row');
  if (!row) return { dir: S.root, row: null };
  if (row.dataset.type === 'dir') return { dir: row.dataset.path, row };
  return { dir: dirname(row.dataset.path), row: tree.querySelector(`.row.dir[data-path="${CSS.escape(dirname(row.dataset.path))}"]`) };
}
tree.addEventListener('dragover', e => {
  if (!dragSrc) return;
  e.preventDefault();
  clearDrop();
  const { row } = dropTarget(e);
  if (row) row.classList.add('drop'); else tree.classList.add('drop-root');
});
tree.addEventListener('dragleave', e => { if (!tree.contains(e.relatedTarget)) clearDrop(); });
tree.addEventListener('dragend', () => { dragSrc = null; clearDrop(); });
tree.addEventListener('drop', async e => {
  if (!dragSrc) return;
  e.preventDefault();
  e.stopPropagation();
  clearDrop();
  const src = dragSrc;
  dragSrc = null;
  const { dir } = dropTarget(e);
  if (!dir || samePath(dirname(src), dir) || samePath(src, dir) || isInside(dir, src)) return;
  await save();
  try {
    const np = await api.move(src, dir);
    remapPath(src, np);
    S.expanded.add(dir.toLowerCase());
    saveExpanded();
    await refreshTree();
  } catch (err) { toast(errMsg(err)); }
});

export function remapPath(oldP, newP) {
  if (S.file && (samePath(S.file, oldP) || isInside(S.file, oldP))) {
    const nf = newP + S.file.slice(oldP.length);
    const mem = S.memory.get(S.file.toLowerCase());
    if (mem) S.memory.set(nf.toLowerCase(), mem);
    S.file = nf;
    updateTitle();
    rememberLastFile();
  }
  const o = oldP.toLowerCase();
  for (const k of [...S.expanded]) {
    if (k === o || k.startsWith(o + '\\')) {
      S.expanded.delete(k);
      S.expanded.add(newP.toLowerCase() + k.slice(o.length));
    }
  }
  saveExpanded();
}
