// Board of a project area: A fazer, Fazendo, Feito. The cards are the checkboxes of the area's notes
// ("[ ]", "[/]", "[x]") and the issues of the GitHub repositories linked to the area. Moving a task
// rewrites its checkbox in the note; GitHub issues move on GitHub (Morrow only reads them).
import { t, tn } from '../../core/i18n/index.js';
import core from '../../core/reminders/parse.js';
import { api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { areaPath } from '../areas/areas.js';
import { editLine, appendLine } from '../reminders/actions.js';
import { loadReminders, noteName, whenText } from '../reminders/data.js';
import { issueLogo, syncedAt, ICO_SYNC } from '../connections/issues.js';

export const COLS = ['todo', 'doing', 'done'];
const COL_LABEL = { todo: () => t('A fazer'), doing: () => t('Fazendo'), done: () => t('Feito') };
const DONE_SHOWN = 8;

// what the board shows for the area last loaded; tasks come from the notes, github from main (cached there)
let data = { folder: null, tasks: [], github: null, repos: [] };
let loading = null;
let queued = null;
let allDone = false;
let syncing = false;

const taskId = c => `t|${c.file}|${c.line}`;
const ghId = i => `g|${i.repo}#${i.key.slice(i.key.lastIndexOf('#') + 1)}`;
const today = () => core.ymd(new Date());

function taskCard(c) {
  const late = c.state !== 'done' && c.date && c.date < today();
  const when = c.date ? whenText(new Date(`${c.date}T${c.time || '09:00'}`).getTime(), c.time) : '';
  const meta = [noteName(c.file), when].filter(Boolean).map(esc).join(' · ');
  return `<div class="bcard${late ? ' late' : ''}" draggable="true" tabindex="0" data-card="${esc(taskId(c))}" title="${t('Arraste para outra coluna, ou use ← →')}">
    <span class="bcard-ico">${svg('<rect x="4" y="4" width="16" height="16" rx="3"/>' + (c.state === 'done' ? '<path d="m8 12 3 3 5-6"/>' : c.state === 'doing' ? '<path d="M4 12h16"/>' : ''), 14)}</span>
    <div class="bcard-body"><b>${esc(c.title)}</b>${meta ? `<span>${meta}</span>` : ''}</div>
  </div>`;
}

function ghCard(i) {
  const bits = [i.repo.split('/').pop() + '#' + i.key.slice(i.key.lastIndexOf('#') + 1)];
  if (i.prs && i.stage !== 'done') bits.push(t('PR aberto'));
  if (i.assignees && i.assignees.length) bits.push(i.assignees.map(a => '@' + a).join(', '));
  const labels = (i.labels || []).slice(0, 3).map(l => `<i class="blabel">${esc(l)}</i>`).join('');
  const write = canWrite();
  return `<div class="bcard gh${i.moving ? ' moving' : ''}"${write ? ' draggable="true"' : ''} tabindex="0" data-card="${esc(ghId(i))}" title="${write ? t('Arraste para mudar a issue no GitHub, ou use ← →. O clique abre no GitHub.') : t('Abrir no GitHub. A coluna segue a issue: mude por lá.')}">
    <img class="bcard-logo" src="${issueLogo('github')}" alt="" title="GitHub">
    <div class="bcard-body"><b>${esc(i.title)}</b><span>${bits.map(esc).join(' · ')}</span>${labels ? `<span class="blabels">${labels}</span>` : ''}</div>
  </div>`;
}

const canWrite = () => !!(data.github && data.github.write);

const stamp = c => (c.kind === 'gh' ? Date.parse(c.item.closed || c.item.updated || 0) || 0 : c.item.mtime || 0);

function cards() {
  const out = data.tasks.map(c => ({ kind: 'task', col: c.state, item: c }));
  for (const i of (data.github && data.github.items) || []) out.push({ kind: 'gh', col: i.stage === 'done' ? 'done' : i.stage === 'doing' ? 'doing' : 'todo', item: i });
  return out;
}

function githubLine(area) {
  const g = data.github;
  if (!data.repos.length) return `<p class="board-gh muted">${svg('<path d="M9 19c-4 1.5-4-2-6-2.5m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.8 2.7 5.8 3 5.8 3a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>', 13)} ${t('Ligue um repositório do GitHub à área para as issues entrarem aqui.')} <a data-edit-area="${esc(area.folder)}">${t('Editar a área')}</a></p>`;
  const repos = data.repos.map(esc).join(', ');
  if (!g) return `<p class="board-gh"><img src="${issueLogo('github')}" alt=""> ${repos} · ${t('Carregando…')}</p>`;
  if (g.needsGithub) return `<p class="board-gh"><img src="${issueLogo('github')}" alt=""> ${repos} · ${t('Conecte uma conta do GitHub para ver as issues.')} <a data-open-issues>${t('Conectar')}</a></p>`;
  const when = syncing ? t('Sincronizando…') : g.at ? t('Sincronizado {when}', { when: syncedAt(g.at) }) : '';
  const err = g.error ? ` · <span class="board-err">${esc(g.error)}</span>` : '';
  const mode = g.write ? ` · <span class="board-rw" title="${t('Arrastar uma issue fecha, reabre ou etiqueta ela no GitHub.')}">${t('move no GitHub')}</span>` : ` · ${t('só leitura')} <a data-open-issues title="${t('Ligue “Mover issues no quadro” na conta do GitHub')}">${t('Deixar mover')}</a>`;
  return `<p class="board-gh"><img src="${issueLogo('github')}" alt=""> ${repos} · ${tn((g.items || []).filter(i => i.stage !== 'done').length, '{n} issue aberta', '{n} issues abertas')}${mode}${err}
    <span class="sync-ctl"><span class="sync-at">${esc(when)}</span><button class="icon-btn sync-btn${syncing ? ' busy' : ''}" data-board-sync title="${t('Sincronizar agora')}">${svg(ICO_SYNC, 13)}</button></span></p>`;
}

// draws the project board into el (the board view), from what was last loaded
export function drawProject(el, area, tabs) {
  const all = cards();
  const cols = COLS.map(col => {
    let list = all.filter(c => c.col === col);
    const count = list.length;
    let more = '';
    if (col === 'done') {
      list = list.sort((a, b) => stamp(b) - stamp(a));
      if (!allDone && list.length > DONE_SHOWN) {
        more = `<button class="bcol-more" data-more-done>${t('+ {n} feitas', { n: list.length - DONE_SHOWN })}</button>`;
        list = list.slice(0, DONE_SHOWN);
      }
    } else {
      // tasks first, by date (the ones with a date earlier), then issues by last update
      list = list.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'task' ? -1 : 1)
        || (a.kind === 'task' ? String(a.item.date || '9').localeCompare(String(b.item.date || '9')) || b.item.mtime - a.item.mtime : stamp(b) - stamp(a)));
    }
    return `<section class="bcol p-${col}" data-col="${col}">
      <header><span>${esc(COL_LABEL[col]())}</span><em>${count || ''}</em><button class="icon-btn" data-new-task="${col}" title="${t('Nova tarefa em {col}', { col: esc(COL_LABEL[col]()) })}">${svg('<path d="M12 5v14M5 12h14"/>', 14)}</button></header>
      <div class="bcol-list">${list.map(c => (c.kind === 'gh' ? ghCard(c.item) : taskCard(c.item))).join('')}${more}</div>
    </section>`;
  }).join('');
  const open = all.filter(c => c.col !== 'done').length;
  const goal = area.goal ? ` · ${esc(area.goal)}` : '';
  const focused = document.activeElement && document.activeElement.closest && document.activeElement.closest('#board .bcard');
  const keep = focused ? focused.dataset.card : null;
  el.innerHTML = `<div class="board-inner project">
    <header class="today-head">
      <div><h1>${t('Quadro')}</h1><p><b style="color:${area.color}">${esc(area.name)}</b>${goal} · ${tn(open, '{n} item aberto', '{n} itens abertos')}</p></div>
      <span class="grow"></span>
      <button class="btn primary small" data-new-task="todo">${t('+ Tarefa')}</button>
    </header>
    ${tabs}
    ${githubLine(area)}
    <div class="board-cols three">${cols}</div>
    <p class="board-tip">${t('Tarefa é qualquer “- [ ]” numa nota da área. “- [/]” marca que está em andamento.')}</p>
  </div>`;
  if (keep) { const x = [...el.querySelectorAll('.bcard')].find(c => c.dataset.card === keep); if (x) x.focus(); }
}

// loads the area's tasks and issues; calls made while a load runs are folded into one more load, and
// every caller gets the same promise, which settles after the last one
export function loadProject(area, { force = false } = {}) {
  if (loading) { queued = { area, force: force || !!(queued && queued.force) }; return loading; }
  loading = (async () => {
    let next = { area, force };
    while (next) {
      const a = next.area;
      const opts = { force: next.force };
      queued = null;
      if (data.folder !== a.folder) { data = { folder: a.folder, tasks: [], github: null, repos: a.repos || [] }; allDone = false; }
      try {
        const r = await api.boardProject(a.folder, opts);
        data = { folder: a.folder, tasks: r.tasks || [], github: r.github, repos: r.repos || [] };
      } catch (err) { toast(errMsg(err)); }
      next = queued;
    }
    loading = null;
  })();
  return loading;
}

export const projectData = () => data;
export const showAllDone = () => { allDone = true; };

function findTask(id) { return data.tasks.find(c => taskId(c) === id) || null; }
function findGh(id) { return ((data.github && data.github.items) || []).find(i => ghId(i) === id) || null; }

// moves a GitHub issue on GitHub (when the account allows it); the card moves at once and goes back
// if GitHub says no
async function moveIssue(id, col, redraw) {
  if (!canWrite()) { toast(t('Essa issue muda no GitHub. Para mover por aqui, ligue “Mover issues no quadro” na conta do GitHub (Issues e PRs).')); return false; }
  const items = data.github.items;
  const at = items.findIndex(i => ghId(i) === id);
  const before = items[at];
  if (!before || !col || before.stage === col || before.moving) return true;
  const folder = data.folder;
  items[at] = { ...before, stage: col, moving: true };
  redraw();
  const key = before.key;
  try {
    const r = await api.boardMoveIssue(folder, id.slice(2), col);
    if (data.folder !== folder) return true;
    const i = data.github.items.findIndex(x => ghId(x) === id);
    if (i >= 0) data.github.items[i] = r.item;
    if (r.stuck) toast(t('{key} tem PR aberto: continua em Fazendo.', { key }));
    else if (col === 'done') toast(t('{key} fechada no GitHub', { key }));
    else if (before.stage === 'done') toast(t('{key} reaberta no GitHub', { key }));
    else toast(col === 'doing' ? t('{key} marcada em andamento no GitHub', { key }) : t('{key} voltou para A fazer no GitHub', { key }));
  } catch (err) {
    const i = data.github.items.findIndex(x => ghId(x) === id);
    if (i >= 0 && data.folder === folder) data.github.items[i] = before;
    toast(errMsg(err));
  }
  redraw();
  return true;
}

// moves a card: a task rewrites its checkbox; an issue changes on GitHub when the account allows it
export async function moveCard(id, col, redraw) {
  if (id.startsWith('g|')) return moveIssue(id, col, redraw);
  const c = findTask(id);
  if (!c || c.state === col) return true;
  const raw = core.withState(c.raw, col);
  const before = { ...c };
  c.state = col; c.raw = raw; // shows at once; the note is written next
  redraw();
  if (!(await editLine(before.file, before.line, before.raw, raw))) { Object.assign(c, before); redraw(); toast(t('A linha mudou na nota. Tente de novo.')); return true; }
  if (col === 'done') toast(t('Feito!'));
  await loadReminders();
  return true;
}

export function nextCol(id, dir) {
  const c = id.startsWith('g|') ? findGh(id) : findTask(id);
  if (!c) return null;
  const i = COLS.indexOf(id.startsWith('g|') ? (c.stage === 'done' ? 'done' : c.stage === 'doing' ? 'doing' : 'todo') : c.state) + dir;
  return i < 0 || i >= COLS.length ? null : COLS[i];
}

export async function openCard(id) {
  if (id.startsWith('g|')) { const i = findGh(id); if (i && i.url) api.openLink(i.url); return null; }
  return findTask(id);
}

// "+" on a column: a small field on top of it; Enter adds "- [ ] text" ("[/]" in Fazendo, "[x]" in
// Feito) to the area's Tasks note
export function newTaskField(colEl, area, redraw) {
  if (colEl.querySelector('.bnew')) { colEl.querySelector('.bnew input').focus(); return; }
  const box = document.createElement('div');
  box.className = 'bnew';
  box.innerHTML = `<input type="text" placeholder="${t('Nova tarefa. Enter para salvar')}" spellcheck="true">`;
  colEl.querySelector('.bcol-list').prepend(box);
  const input = box.querySelector('input');
  input.focus();
  let done = false;
  const finish = async save => {
    if (done) return;
    done = true;
    const text = input.value.replace(/[\r\n]+/g, ' ').trim();
    box.remove();
    if (!save || !text) return;
    const file = `${areaPath(area)}\\${t('Tarefas')}.md`;
    try {
      await appendLine(file, `- [${{ todo: ' ', doing: '/', done: 'x' }[colEl.dataset.col] || ' '}] ${text}`, `# ${t('Tarefas')}\n\n`);
      toast(t('Tarefa anotada em {note}', { note: t('Tarefas') }));
    } catch (err) { toast(errMsg(err)); }
    await loadReminders();
    await loadProject(area);
    redraw();
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    e.stopPropagation();
  });
  input.addEventListener('blur', () => finish(true));
}

export async function syncGithub(area, redraw) {
  syncing = true;
  redraw();
  try { await loadProject(area, { force: true }); } finally { syncing = false; redraw(); }
}
