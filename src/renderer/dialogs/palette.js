// quick open (Ctrl+P) and search in all notes (Ctrl+Shift+F)
import { placeholder } from '@codemirror/view';
import { t } from '../../core/i18n/index.js';
import { inArea } from '../areas/areas.js';
import { overlay } from './overlay.js';
import { save } from '../editor/save.js';
import { api, errMsg, esc, toast } from '../lib/dom.js';
import { basename, relPath, stripExt } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { targetDir } from '../notes/actions.js';
import { openFile } from '../notes/open.js';
import { flatFiles, refreshTree } from '../views/tree.js';

export function palette({ placeholder: ph, items, hint }) {
  const box = document.createElement('div');
  box.className = 'palette';
  box.innerHTML = `<input spellcheck="false"><div class="list"></div>${hint ? `<div class="hint">${hint}</div>` : ''}`;
  const input = box.querySelector('input');
  const list = box.querySelector('.list');
  input.placeholder = ph;
  let current = [];
  let sel = 0;
  let token = 0;
  const close = overlay(box);

  const draw = () => {
    list.innerHTML = '';
    if (!current.length) {
      list.innerHTML = `<div class="none">${input.value.trim() ? t('Nada encontrado') : t('Digite para buscar')}</div>`;
      return;
    }
    current.forEach((it, i) => {
      if (it.group) {
        const g = document.createElement('div');
        g.className = 'group';
        g.textContent = it.group;
        list.appendChild(g);
        return;
      }
      const d = document.createElement('div');
      d.className = 'item' + (i === sel ? ' sel' : '') + (it.cls ? ' ' + it.cls : '');
      d.innerHTML = `<span class="label">${it.label}</span>${it.detail ? `<span class="detail">${it.detail}</span>` : ''}`;
      d.onmousemove = () => { if (sel !== i) { sel = i; mark(); } };
      d.onclick = () => run(i);
      list.appendChild(d);
    });
  };
  const mark = () => {
    const els = list.querySelectorAll('.item');
    let k = 0;
    current.forEach((it, i) => {
      if (it.group) return;
      const el = els[k++];
      el.classList.toggle('sel', i === sel);
      if (i === sel) el.scrollIntoView({ block: 'nearest' });
    });
  };
  const firstSelectable = () => Math.max(0, current.findIndex(it => !it.group));
  const move = d => {
    if (!current.length) return;
    let i = sel;
    do { i = (i + d + current.length) % current.length; } while (current[i].group && i !== sel);
    sel = i;
    mark();
  };
  const run = i => {
    const it = current[i];
    if (!it || it.group) return;
    close();
    it.action();
  };
  const update = async () => {
    const my = ++token;
    const pending = items(input.value);
    let loading = null;
    if (pending instanceof Promise && input.value.trim()) {
      loading = setTimeout(() => { if (my === token) list.innerHTML = `<div class="none">${t('Buscando…')}</div>`; }, 120);
    }
    const res = await pending;
    clearTimeout(loading);
    if (my !== token) return;
    current = res;
    sel = firstSelectable();
    draw();
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  update();
  input.focus();
}

export function highlightMatch(text, q) {
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}

export function fuzzy(q, s) {
  q = q.toLowerCase();
  s = s.toLowerCase();
  const idx = s.indexOf(q);
  if (idx >= 0) return 1000 - idx * 2 - s.length * 0.1;
  let si = 0;
  let score = 0;
  let last = -2;
  for (const ch of q) {
    if (ch === ' ') continue;
    const f = s.indexOf(ch, si);
    if (f < 0) return -1;
    score += f === last + 1 ? 6 : 1;
    last = f;
    si = f + 1;
  }
  return score;
}

export function quickOpen() {
  if (!S.root) return;
  palette({
    placeholder: t('Nome da nota…'),
    hint: `<span>${t('↑↓ escolher')}</span><span>${t('Enter abrir')}</span><span>${t('Esc fechar')}</span>`,
    items: q => {
      const query = q.trim();
      const files = flatFiles().filter(f => inArea(f));
      let res;
      if (!query) {
        const recent = [...S.memory.keys()].reverse();
        res = files.slice().sort((a, b) => {
          const ia = recent.indexOf(a.toLowerCase());
          const ib = recent.indexOf(b.toLowerCase());
          return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
        }).slice(0, 60);
      } else {
        res = files
          .map(f => {
            const r = relPath(f);
            const name = stripExt(basename(f));
            const s = Math.max(fuzzy(query, name) + 50, fuzzy(query, r));
            return { f, s };
          })
          .filter(x => x.s > 0)
          .sort((a, b) => b.s - a.s)
          .slice(0, 60)
          .map(x => x.f);
      }
      const out = res.map(f => {
        const r = relPath(f);
        const folder = r.includes('\\') ? r.slice(0, r.lastIndexOf('\\')).replace(/\\/g, ' / ') : '';
        return { label: highlightMatch(stripExt(basename(f)), query), detail: esc(folder), action: () => openFile(f) };
      });
      if (query && !files.some(f => stripExt(basename(f)).toLowerCase() === query.toLowerCase())) {
        out.push({
          label: t('+ Criar nota “{name}”', { name: esc(query) }),
          cls: 'create',
          action: async () => {
            try {
              await save();
              const p = await api.createFile(targetDir(), query, `# ${query}\n\n`);
              await refreshTree();
              await openFile(p, { cursorEnd: true });
            } catch (err) { toast(errMsg(err)); }
          },
        });
      }
      return out;
    },
  });
}

export let searchTimer = null;
export function searchAll() {
  if (!S.root) return;
  palette({
    placeholder: t('Buscar texto em todas as notas…'),
    hint: `<span>${t('↑↓ escolher')}</span><span>${t('Enter abrir na linha')}</span><span>${t('Esc fechar')}</span>`,
    items: q => new Promise(resolve => {
      clearTimeout(searchTimer);
      const query = q.trim();
      if (query.length < 2) { resolve([]); return; }
      searchTimer = setTimeout(async () => {
        await save();
        const results = (await api.search(query)).filter(r => inArea(r.path));
        const out = [];
        for (const r of results) {
          const name = stripExt(r.rel).replace(/\\/g, ' / ');
          if (!r.hits.length) {
            out.push({ label: highlightMatch(name, query), detail: t('nome da nota'), action: () => openFile(r.path) });
            continue;
          }
          out.push({ group: name });
          for (const h of r.hits) {
            out.push({
              label: highlightMatch(h.text || ' ', query),
              detail: t('linha {n}', { n: h.line + 1 }),
              action: () => openFile(r.path, { line: h.line, query }),
            });
          }
        }
        resolve(out);
      }, 180);
    }),
  });
}
