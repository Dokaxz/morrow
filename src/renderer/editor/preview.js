// reading mode: preview, scroll sync, links, checkboxes
import DOMPurify from 'dompurify';
import { t } from '../../core/i18n/index.js';
import { areaOf } from '../areas/areas.js';
import { view } from './editor.js';
import { hideFrontmatter, md } from './markdown.js';
import { $, api, errMsg, toast } from '../lib/dom.js';
import { basename, dirname, isNote, relPath, resolvePath, stripExt, toFileUrl, tryDecode } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { gotoLine, openAnyFile, openFile } from '../notes/open.js';
import { flatFiles, refreshTree } from '../views/tree.js';

// ---------------------------------------------------------------- leitura
export let previewTimer = null;
export function schedulePreview() {
  if (S.mode === 'edit') return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview, 120);
}

export function renderPreview() {
  clearTimeout(previewTimer);
  const pv = $('#preview');
  if (!S.file || S.mode === 'edit') return;
  const top = pv.scrollTop;
  const html = DOMPurify.sanitize(md.render(hideFrontmatter(view.state.doc.toString())), { FORBID_TAGS: ['style', 'form'] });
  pv.innerHTML = `<div class="md-inner">${html}</div>`;
  const baseDir = dirname(S.file);
  for (const img of pv.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    setImage(img, /^(https?:|data:|file:|blob:)/i.test(src) ? src : toFileUrl(resolvePath(baseDir, tryDecode(src.split('#')[0]))));
  }
  for (const img of pv.querySelectorAll('img[data-wiki-src]')) {
    const name = img.dataset.wikiSrc;
    const known = wikiImages.get(name.toLowerCase() + '|' + baseDir);
    if (known) { setImage(img, known); continue; }
    api.findFile(name, baseDir).then(p => {
      if (!p) { img.alt = t('Imagem não encontrada: {name}', { name }); return; }
      wikiImages.set(name.toLowerCase() + '|' + baseDir, toFileUrl(p));
      setImage(img, toFileUrl(p));
    });
  }
  for (const a of pv.querySelectorAll('a.wikilink')) {
    if (!findNoteByLink(a.dataset.wikilink)) a.classList.add('missing');
  }
  pv.scrollTop = top;
  if (S.mode === 'split') syncPreviewTo(editorTopLine());
}

// o tamanho de cada imagem fica guardado para a leitura não pular a cada tecla
export const imgSizes = new Map();
export const wikiImages = new Map();
export function setImage(img, url) {
  const size = imgSizes.get(url);
  if (size && !img.hasAttribute('width')) {
    img.setAttribute('width', size.w);
    img.setAttribute('height', size.h);
  }
  if (!size) img.addEventListener('load', () => imgSizes.set(url, { w: img.naturalWidth, h: img.naturalHeight }), { once: true });
  if (img.src !== url) img.src = url;
}

export function editorTopLine() {
  const h = view.scrollDOM.getBoundingClientRect().top - view.documentTop;
  if (h <= 0) return 0;
  const block = view.lineBlockAtHeight(h);
  const line = view.state.doc.lineAt(block.from).number - 1;
  return line + Math.min(1, Math.max(0, (h - block.top) / Math.max(1, block.height)));
}

export function syncPreviewTo(lineF) {
  const pv = $('#preview');
  if (lineF <= 0) { pv.scrollTop = 0; return; }
  const els = pv.querySelectorAll('[data-line]');
  if (!els.length) return;
  const base = pv.getBoundingClientRect().top - pv.scrollTop;
  const y = el => el.getBoundingClientRect().top - base;
  let prev = null;
  let next = null;
  for (const el of els) {
    if (+el.dataset.line <= lineF) prev = el;
    else { next = el; break; }
  }
  if (!prev) { pv.scrollTop = 0; return; }
  const l0 = +prev.dataset.line;
  const y0 = y(prev);
  const l1 = next ? +next.dataset.line : view.state.doc.lines;
  const y1 = next ? y(next) : pv.scrollHeight;
  pv.scrollTop = y0 + (y1 - y0) * ((lineF - l0) / Math.max(1, l1 - l0)) - 32;
}

export function previewTopLine() {
  const pv = $('#preview');
  const top = pv.getBoundingClientRect().top + 8;
  for (const el of pv.querySelectorAll('[data-line]')) {
    if (el.getBoundingClientRect().bottom > top) return +el.dataset.line;
  }
  return 0;
}

export function toggleTask(line0) {
  if (line0 < 0 || line0 >= view.state.doc.lines) return;
  const ln = view.state.doc.line(line0 + 1);
  const m = /^((?:\s*>)*\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X|\/)\]/.exec(ln.text);
  if (!m) return;
  const pos = ln.from + m[1].length + 1;
  view.dispatch({ changes: { from: pos, to: pos + 1, insert: m[2] === ' ' || m[2] === '/' ? 'x' : ' ' } });
  renderPreview();
}

export function findNoteByLink(target) {
  const name = target.split('#')[0].trim().replace(/\\/g, '/').toLowerCase();
  if (!name) return S.file;
  const files = flatFiles();
  const withExt = isNote(name) ? name : null;
  const matches = files.filter(f => {
    const r = relPath(f).replace(/\\/g, '/').toLowerCase();
    const cand = withExt ? r : stripExt(r);
    return cand === name || cand.endsWith('/' + name);
  });
  if (matches.length < 2 || !S.file) return matches[0] || null;
  // várias notas com o mesmo nome (ex.: um Lembretes.md por empresa): a da mesma área e mais perto ganha
  const here = areaOf(S.file);
  const common = f => { const a = dirname(f).toLowerCase(); const b = dirname(S.file).toLowerCase(); let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  return matches.sort((x, y) => ((areaOf(y) === here) - (areaOf(x) === here)) || common(y) - common(x))[0];
}

export async function openWikiLink(target) {
  const found = findNoteByLink(target);
  if (found) return openFile(found);
  const name = target.split('#')[0].trim();
  if (!name || !S.root) return;
  try {
    const p = await api.createFile(S.root, name, `# ${basename(name)}\n\n`);
    await refreshTree();
    await openFile(p, { cursorEnd: true });
    toast(t('Nota criada: {name}', { name: basename(name) }));
  } catch (err) { toast(errMsg(err)); }
}

$('#preview').addEventListener('click', e => {
  const box = e.target.closest('.task[data-task-line]');
  if (box) { e.preventDefault(); toggleTask(+box.dataset.taskLine); return; }
  const a = e.target.closest('a');
  if (!a) return;
  e.preventDefault();
  if (a.dataset.wikilink) { openWikiLink(a.dataset.wikilink); return; }
  const href = a.getAttribute('href') || '';
  if (/^(https?:|mailto:)/i.test(href)) { api.openLink(href); return; }
  if (href.startsWith('#')) {
    const id = tryDecode(href.slice(1)).toLowerCase();
    const h = [...$('#preview').querySelectorAll('h1,h2,h3,h4,h5,h6')].find(x => slug(x.textContent) === slug(id));
    if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const path = tryDecode(href.split('#')[0]);
  if (!path || !S.file) return;
  const target = /^[a-z]:[\\/]/i.test(path) ? path : resolvePath(dirname(S.file), path);
  if (isNote(target)) openAnyFile(target);
  else api.openPath(target).catch(err => toast(errMsg(err)));
});
$('#preview').addEventListener('dblclick', e => {
  if (S.mode !== 'read') return;
  const el = e.target.closest('[data-line]');
  if (el) gotoLine(+el.dataset.line);
});
export const slug = s => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
