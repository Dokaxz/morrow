// the Today screen: one card per area
import core from '../../core/reminders/parse.js';
import { t, tn, locale } from '../../core/i18n/index.js';
import { areaMark, areaOf, inArea, setArea } from '../areas/areas.js';
import { askDialog } from '../assistant/ask.js';
import { dailyDialog } from '../assistant/daily.js';
import { agentOf, mixedAgents, pickSessions, sessionClick, sessionRow, sessionsDialog, sessionsFor } from '../connections/sessions.js';
import { accessNote, alertRow, alertsDialog, areaByFolder, isAlertItem, isPR, issueClick, issueGroupRow, issueGroups, issueInArea, issuesDialog, prRow, sortedIssues, syncButton, syncClick } from '../connections/issues.js';
import { areaDialog } from '../dialogs/area.js';
import { kindOf, platformIcon, PLATFORMS } from '../areas/kinds.js';
import { byDate, newPieceDialog, pieceChange, pieceLate, pieceRow } from '../content/pieces.js';
import { ICO_BOARD } from './board.js';
import { hasChannel, ICO_YT, loadYoutube, viewsText, youtubeData } from './board-youtube.js';
import { overlay } from '../dialogs/overlay.js';
import { reminderDialog } from '../dialogs/reminder.js';
import { $, api, esc } from '../lib/dom.js';
import { ICO_ASK, ICO_DAILY, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openDailyNote } from '../notes/daily.js';
import { openFile } from '../notes/open.js';
import { cap, DAY, dayStart, noteName, occurrences, whenText } from '../reminders/data.js';
import { reminderRow, rowAction } from './calendar.js';
import { setView } from './view.js';

// ---------------------------------------------------------------- tela Hoje
export function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return t('agora');
  if (m < 60) return t('há {n} min', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('há {n} h', { n: h });
  const d = Math.round(h / 24);
  return d === 1 ? t('ontem') : t('há {n} dias', { n: d });
}

export function taskRow(task, i) {
  return `<div class="rem task" data-idx="${i}">
    <input type="checkbox" title="${t('Concluir')}">
    <div class="rem-body">
      <div class="rem-title">${esc(task.title)}</div>
      <div class="rem-meta">${task.doing ? `<span class="iss-st doing">${t('fazendo')}</span> · ` : ''}<a data-act="open" title="${t('Abrir a nota')}">${esc(noteName(task.file))}</a></div>
    </div>
    <button class="icon-btn" data-act="remind" title="${t('Dar uma data (vira lembrete)')}">${svg('<circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M5 4 2 7M19 4l3 3"/>', 15)}</button>
  </div>`;
}

// lists of a card opened with "and N more" (key: area folder + section); they stay open until closed
const expanded = new Set();
// shows the first `limit` items, or all of them when the card's section was opened
function slice(list, key, limit) {
  const open = expanded.has(key);
  const shown = open ? list : list.slice(0, limit);
  const rest = list.length - shown.length;
  const more = rest ? `<p class="more-line"><a data-more="${esc(key)}">${t('e mais {n}', { n: rest })}</a></p>`
    : open && list.length > limit ? `<p class="more-line"><a data-more="${esc(key)}">${t('mostrar menos')}</a></p>` : '';
  return { shown, more };
}

// PRs of several repositories: one small group per repository, in the order of the most urgent PR
// of each (the PRs keep their priority order inside the group). One repository: the plain list.
function prGroups(shown, all) {
  const name = p => p.repo || p.key.slice(0, p.key.lastIndexOf('#'));
  if (new Set(all.map(name)).size < 2) return shown.map(p => prRow(p)).join('');
  const groups = new Map();
  for (const p of shown) { const k = name(p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  // the short name (b2b) unless two organizations have a repository with the same name
  const shortOf = k => k.slice(k.indexOf('/') + 1);
  const clash = new Set([...new Set(all.map(name))].map(shortOf).filter((s, i, a) => a.indexOf(s) !== i));
  return [...groups].map(([k, list]) => {
    const total = all.filter(p => name(p) === k).length;
    const label = clash.has(shortOf(k)) ? k : shortOf(k);
    return `<div class="pr-repo"><span>${esc(label)}</span><em>${total}</em></div>${list.map(p => prRow(p, { short: true })).join('')}`;
  }).join('');
}

// goal and deadline of a project area, under the card's header
function projectLine(g, t0) {
  let due = '';
  if (g.due) {
    const [y, m, d] = g.due.split('-').map(Number);
    const days = Math.round((new Date(y, m - 1, d).getTime() - t0) / DAY);
    due = days < 0 ? t('prazo passou há {n} dias', { n: -days }) : days === 0 ? t('prazo é hoje') : tn(days, 'falta {n} dia', 'faltam {n} dias');
    due = `<span class="${days <= 7 ? 'soon' : ''}">${esc(due)}</span>`;
  }
  return `<p class="card-goal">${g.goal ? `<b>${esc(g.goal)}</b>` : ''}${g.goal && due ? ' · ' : ''}${due}</p>`;
}

// the channel's latest public video and its views, under a content area's name
function channelLine(g) {
  const v = youtubeData(g);
  const last = v && v.videos.slice().sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0))[0];
  if (!last) return '';
  const d = new Date(last.published);
  const when = isNaN(d) ? '' : d.toLocaleDateString(locale(), { day: '2-digit', month: 'short' });
  return `<p class="card-goal yt-last"><span class="yt-ico">${svg(ICO_YT, 13)}</span> ${t('Último vídeo')}: <a data-yt-open="${esc(last.url)}" title="${t('Abrir no YouTube')}">${esc(last.title)}</a>${[when, viewsText(last.views)].filter(Boolean).map(x => ' · ' + esc(x)).join('')}</p>`;
}

export function renderToday() {
  const el = $('#today');
  if (!S.root) { el.innerHTML = ''; return; }
  const now = new Date();
  const t0 = dayStart(now).getTime();
  const t1 = t0 + DAY;
  const week = t0 + 8 * DAY;
  const occ = occurrences(t0, week).filter(o => !o.done);
  const groups = S.area ? [S.area] : [...S.areas, null];
  const rows = [];
  const add = (item, kind) => { rows.push({ ...item, kind }); return rows.length - 1; };
  let total = { today: 0, late: 0, tasks: 0, issues: 0, prs: 0, alerts: 0, waiting: 0, publish: 0 };

  const cards = groups.map(g => {
    const inG = p => (S.area ? true : (g ? areaOf(p) === g : !areaOf(p)));
    const late = S.reminders.filter(r => !r.done && !r.recur && r.at < t0 && inArea(r.file) && inG(r.file));
    const today = occ.filter(o => o.at < t1 && inG(o.file));
    const next = occ.filter(o => o.at >= t1 && inG(o.file)).slice(0, 5);
    const tasks = S.tasks.filter(t => inArea(t.file) && inG(t.file));
    const recent = S.recent.filter(r => inArea(r.file) && inG(r.file)).slice(0, 5);
    // content pieces: what to publish by today (late included), what is in production, the ideas
    const pieces = S.content.filter(p => inArea(p.file) && inG(p.file)).sort(byDate);
    const publish = pieces.filter(p => p.stage !== 'published' && p.at != null && p.at < t1);
    const making = pieces.filter(p => p.stage !== 'idea' && p.stage !== 'published' && !publish.includes(p));
    const ideas = pieces.filter(p => p.stage === 'idea' && !publish.includes(p)).sort((a, b) => b.mtime - a.mtime);
    const isContent = g && kindOf(g) === 'content';
    const inCard = i => issueInArea(i) && (S.area ? true : (g ? i.area === g.folder : !areaByFolder(i.area)));
    const iss = sortedIssues(S.issues.filter(i => !isPR(i) && !isAlertItem(i) && inCard(i)));
    const prs = S.issues.filter(i => isPR(i) && inCard(i));
    const alerts = S.issues.filter(i => isAlertItem(i) && inCard(i));
    // GitHub connections of this card with an organization that hasn't approved Morrow (its PRs are missing)
    const conns = (S.issuesStatus.connections || []).filter(c => (S.area ? c.area === S.area.folder : (g ? c.area === g.folder : !areaByFolder(c.area))));
    const ghBlocked = conns.filter(c => c.service === 'github' && c.access);
    // the accounts behind each block, for its ⟳ button (and to show the block even when it is empty)
    const prConns = conns.filter(c => c.service === 'github');
    const issConns = conns.filter(c => !c.alerts); // GitHub too: it brings the issues assigned to you
    const alertConns = conns.filter(c => c.alerts);
    const sec = (title, cs, cls = '') => `<div class="sec sec-sync${cls}"><span>${title}</span>${syncButton(cs)}</div>`;
    // Claude Code and Codex sessions: the card without an area only gets the ones that need you or are running
    const cs = pickSessions(sessionsFor(g), { recent: !!g || !S.areas.length || !!S.area });
    const csWaiting = cs.filter(s => s.status === 'waiting').length;
    const csLive = cs.filter(s => s.status !== 'idle').length;
    total.waiting += csWaiting;
    total.alerts += alerts.length;
    total.issues += iss.length;
    total.prs += prs.length;
    total.today += today.length;
    total.late += late.length;
    total.tasks += tasks.length;
    total.publish += publish.length;
    if (!g && !S.area && !late.length && !today.length && !next.length && !tasks.length && !recent.length && !iss.length && !prs.length && !alerts.length && !cs.length && !ghBlocked.length && !pieces.length) return '';
    const name = g ? g.name : (S.areas.length ? t('Geral') : t('Tudo'));
    const color = g ? g.color : 'var(--faint)';
    const empty = !late.length && !today.length && !tasks.length && !iss.length && !prs.length && !alerts.length && !csLive && !publish.length && !making.length && !ideas.length;
    const gk = g ? g.folder : '';
    let html = `<section class="day-card" style="--c:${color}">
      <header>${g ? areaMark(g, 'mark card') : '<i class="dot"></i>'}<h3>${esc(name)}</h3>${isContent && g.platform ? `<span class="plat-pill">${platformIcon(g.platform, 12)} ${esc(PLATFORMS[g.platform].name)}</span>` : ''}
        <span class="counts">${[today.length && t('{n} hoje', { n: today.length }), late.length && tn(late.length, '{n} atrasado', '{n} atrasados'), tasks.length && tn(tasks.length, '{n} tarefa', '{n} tarefas'), iss.length && tn(iss.length, '{n} issue', '{n} issues'), prs.length && tn(prs.length, '{n} PR', '{n} PRs'), alerts.length && tn(alerts.length, '{n} alerta', '{n} alertas'), csWaiting && t('{n} esperando você', { n: csWaiting }), publish.length && t('{n} para publicar', { n: publish.length }), making.length && t('{n} em produção', { n: making.length }), ideas.length && tn(ideas.length, '{n} ideia', '{n} ideias')].filter(Boolean).join(' · ') || t('tudo em dia')}</span>
        ${isContent ? `<button class="icon-btn" data-board="${esc(g.folder)}" title="${t('Abrir o quadro de produção')}">${svg(ICO_BOARD, 15)}</button>` : ''}
        ${g && kindOf(g) === 'project' ? `<button class="icon-btn" data-board="${esc(g.folder)}" title="${t('Abrir o quadro do projeto')}">${svg(ICO_BOARD, 15)}</button>` : ''}
        ${isContent ? `<button class="icon-btn" data-piece-new="${esc(g.folder)}" title="${t('Nova peça (vídeo, post...)')}">${svg('<path d="M12 5v14M5 12h14"/>', 15)}</button>` : ''}
        <button class="icon-btn" data-ai="daily" data-ai-g="${g ? esc(g.folder) : ''}" title="${t('Daily de {name}', { name: esc(name) })}">${svg(ICO_DAILY, 15)}</button>
        <button class="icon-btn" data-ai="ask" data-ai-g="${g ? esc(g.folder) : ''}" title="${t('Perguntar sobre {name}', { name: esc(name) })}">${svg(ICO_ASK, 15)}</button>
        ${g && !S.area ? `<button class="icon-btn" data-area="${S.areas.indexOf(g)}" title="${t('Ver só {name}', { name: esc(g.name) })}">${svg('<path d="m9 6 6 6-6 6"/>', 15)}</button>` : ''}
      </header>`;
    if (g && kindOf(g) === 'project' && (g.goal || g.due)) html += projectLine(g, t0);
    if (isContent && hasChannel(g)) html += channelLine(g);
    if (alerts.length) {
      const { shown, more } = slice(alerts, gk + '|alerts', 5);
      html += `${sec(t('Produção'), alertConns, ' late')}${shown.map(alertRow).join('')}${more}`;
    }
    if (cs.length) {
      const { shown, more } = slice(cs, gk + '|sessions', 5);
      // the heading names the agent; with sessions of both, "Agents" and a name on each row
      const mixed = mixedAgents(S.csess.sessions);
      html += `<div class="sec${csWaiting ? ' ses-sec-wait' : ''}">${mixed ? t('Agentes') : esc(agentOf(cs[0]).name)}</div>${shown.map(s => sessionRow(s, { mixed })).join('')}`;
      html += more;
    }
    if (late.length) html += `<div class="sec late">${t('Atrasados')}</div>${late.map(r => reminderRow(r, add(r, 'rem'))).join('')}`;
    if (today.length) html += `<div class="sec">${t('Hoje')}</div>${today.map(o => reminderRow(o, add(o, 'rem'))).join('')}`;
    if (publish.length) html += `<div class="sec${publish.some(pieceLate) ? ' late' : ''}">${t('Publicar')}</div>${publish.map(pieceRow).join('')}`;
    if (making.length) {
      const { shown, more } = slice(making, gk + '|making', 5);
      html += `<div class="sec">${t('Em produção')}</div>${shown.map(pieceRow).join('')}${more}`;
    }
    if (ideas.length || isContent) {
      const { shown, more } = slice(ideas, gk + '|ideas', 3);
      html += `<div class="sec">${t('Ideias')}</div>${shown.map(pieceRow).join('') || (isContent ? `<p class="sec-none"><a data-piece-new="${esc(g.folder)}">${t('+ Anotar a primeira ideia')}</a></p>` : '')}${more}`;
    }
    if (iss.length || (g && issConns.length)) {
      const { shown, more } = slice(issueGroups(iss), gk + '|issues', 6);
      html += `${sec(t('Issues'), issConns)}${shown.map(issueGroupRow).join('') || `<p class="sec-none">${t('Nenhuma issue aberta com você.')}</p>`}${more}`;
    }
    if (prs.length || ghBlocked.length || (g && prConns.length)) {
      const { shown, more } = slice(prs, gk + '|prs', 5);
      html += `${sec(t('Pull requests'), prConns)}${prGroups(shown, prs) || (ghBlocked.length ? '' : `<p class="sec-none">${t('Nenhum PR aberto.')}</p>`)}${more}`;
      html += ghBlocked.map(c => accessNote(c, 'more-line')).join('');
    }
    if (tasks.length) {
      const { shown, more } = slice(tasks, gk + '|tasks', 8);
      html += `<div class="sec">${t('Tarefas abertas')}</div>${shown.map(task => taskRow(task, add(task, 'task'))).join('')}${more}`;
    }
    if (empty) html += `<p class="none">${t('Nada pendente aqui.')}</p>`;
    if (next.length) html += `<div class="sec">${t('Próximos dias')}</div><div class="next">${next.map(o => `<div class="next-item"><span>${esc(whenText(o.at, o.time))}</span>${esc(o.title)}</div>`).join('')}</div>`;
    if (recent.length) html += `<div class="sec">${t('Mexeu recentemente')}</div><div class="recent">${recent.map(r => `<a data-open="${esc(r.file)}"><span>${esc(noteName(r.file))}</span><em>${ago(r.mtime)}</em></a>`).join('')}</div>`;
    return html + '</section>';
  }).join('');
  S.rows = rows;

  const hour = now.getHours();
  const hello = hour < 5 ? t('Boa noite') : hour < 12 ? t('Bom dia') : hour < 18 ? t('Boa tarde') : t('Boa noite');
  const dateLong = now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const summary = [
    total.today ? t('{n} para hoje', { n: total.today }) : t('nada marcado para hoje'),
    total.publish && t('{n} para publicar', { n: total.publish }),
    total.late && tn(total.late, '{n} atrasado', '{n} atrasados'),
    total.tasks && tn(total.tasks, '{n} tarefa aberta', '{n} tarefas abertas'),
    total.issues && tn(total.issues, '{n} issue', '{n} issues'),
    total.prs && tn(total.prs, '{n} PR', '{n} PRs'),
    total.alerts && tn(total.alerts, '{n} alerta de produção', '{n} alertas de produção'),
    total.waiting && tn(total.waiting, '{n} sessão esperando você', '{n} sessões esperando você'),
  ].filter(Boolean).join(' · ');
  const setup = !S.areas.length
    ? `<div class="setup-card"><div><b>${t('Trabalha para mais de uma empresa?')}</b><br>${t('Crie uma área para cada uma (e uma pessoal). Cada área tem as próprias notas, tarefas e lembretes, e você vê tudo separado aqui.')}</div><button class="btn primary small" data-act="area">${t('Criar a primeira área')}</button></div>`
    : '';
  el.innerHTML = `<div class="today-inner">
    <header class="today-head">
      <div>
        <h1>${hello}!</h1>
        <p>${esc(cap(dateLong))}${S.area ? ` · <b style="color:${S.area.color}">${esc(S.area.name)}</b>` : ''} · ${esc(summary)}</p>
      </div>
      <span class="grow"></span>
      <button class="btn small" data-act="new-rem">${t('+ Lembrete')}</button>
      <button class="btn primary small" data-act="start">${t('Começar o dia')}</button>
    </header>
    ${setup}
    <div class="day-cards${groups.length === 1 ? ' single' : ''}">${cards}</div>
  </div>`;
  // the channels' videos arrive after the first drawing
  for (const g of groups) if (g && hasChannel(g)) loadYoutube(g).then(changed => { if (changed && S.view === 'today') renderToday(); });
}

$('#today').addEventListener('change', e => { pieceChange(e); });
$('#today').addEventListener('click', async e => {
  const aiBtn = e.target.closest('[data-ai]');
  if (aiBtn) {
    const g = S.areas.find(a => a.folder === aiBtn.dataset.aiG) || (S.area && !aiBtn.dataset.aiG ? null : null);
    if (aiBtn.dataset.ai === 'daily') dailyDialog(g); else askDialog(g);
    return;
  }
  const more = e.target.closest('[data-more]');
  if (more) { const k = more.dataset.more; if (!expanded.delete(k)) expanded.add(k); renderToday(); return; }
  const yt = e.target.closest('[data-yt-open]');
  if (yt) { api.openLink(yt.dataset.ytOpen); return; }
  const bd = e.target.closest('[data-board]');
  if (bd) { S.boardArea = bd.dataset.board; setView('board'); return; }
  const np = e.target.closest('[data-piece-new]');
  if (np) { newPieceDialog(S.areas.find(a => a.folder === np.dataset.pieceNew)); return; }
  if (e.target.closest('.stage-sel')) return;
  if (sessionClick(e)) return;
  if (await syncClick(e)) return;
  if (await issueClick(e)) return;
  if (await rowAction(e)) return;
  const op = e.target.closest('[data-open]');
  if (op) { await openFile(op.dataset.open); setView('notes'); return; }
  const ar = e.target.closest('[data-area]');
  if (ar) { setArea(S.areas[+ar.dataset.area]); return; }
  const act = e.target.closest('[data-act]');
  if (!act) return;
  const a = act.dataset.act;
  if (a === 'start') openDailyNote(core.ymd(new Date()), true);
  else if (a === 'new-rem') reminderDialog({});
  else if (a === 'area') areaDialog({});
  else if (a === 'issues') issuesDialog();
  else if (a === 'alerts') alertsDialog();
  else if (a === 'sessions') sessionsDialog();
  else if (a === 'gh-access' && act.dataset.url) api.openLink(act.dataset.url);
});

// abre a tela Hoje na primeira vez do dia que o app aparece
export function maybeShowToday() {
  if (!S.root || !$('#overlay').classList.contains('hidden') || document.body.classList.contains('touring')) return;
  const d = core.ymd(new Date());
  if (S.config.lastTodayDate === d) return;
  S.config.lastTodayDate = d;
  api.setConfig('lastTodayDate', d);
  setView('today');
}
window.addEventListener('focus', maybeShowToday);
