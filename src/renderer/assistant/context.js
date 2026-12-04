// the context Morrow sends to the AI for one area, and the rule-based daily
import core from '../../core/reminders/parse.js';
import { t, tn, tv, locale } from '../../core/i18n/index.js';
import { areaOf } from '../areas/areas.js';
import { aiAllowed, areaName } from './state.js';
import { areaByFolder, isAlertItem, isPR, PR_TONE, sortedIssues } from '../connections/issues.js';
import { agentOf, isWaiting, pickSessions, sessionLine, sessionsFor } from '../connections/sessions.js';
import { hideFrontmatter } from '../editor/markdown.js';
import { api, esc } from '../lib/dom.js';
import { basename, isNote } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { DAY, dayStart, noteName, whenText } from '../reminders/data.js';
import { ago } from '../views/today.js';
import { flatFiles } from '../views/tree.js';

// ---------- contexto que o Morrow monta para a IA (só da área pedida) ----------
export const inAreaG = (p, g) => (g ? areaOf(p) === g : !areaOf(p));
export function areaFacts(g) {
  const now = new Date();
  const t0 = dayStart(now).getTime(), t1 = t0 + DAY;
  const ymdNow = core.ymd(now);
  const iss = S.issues.filter(i => (g ? i.area === g.folder : !areaByFolder(i.area)));
  return {
    issues: sortedIssues(iss.filter(i => !isPR(i) && !isAlertItem(i))),
    prs: iss.filter(isPR),
    alerts: iss.filter(isAlertItem),
    tasks: S.tasks.filter(x => inAreaG(x.file, g)),
    today: S.reminders.filter(r => !r.done && r.at >= t0 && r.at < t1 && inAreaG(r.file, g)),
    late: S.reminders.filter(r => !r.done && !r.recur && r.at < t0 && inAreaG(r.file, g)),
    recent: S.recent.filter(r => inAreaG(r.file, g) && r.mtime >= Date.now() - 1.5 * DAY),
    // Claude Code and Codex sessions of the area (sent to the AI only where it is on: see factsText)
    sessions: pickSessions(sessionsFor(g)).filter(s => Date.now() - s.lastAt < 7 * DAY),
    meetings: flatFiles().filter(f => inAreaG(f, g) && /[\\/]Reuni[õo]es[\\/]/i.test(f) && isNote(f)).sort((a, b) => basename(b).localeCompare(basename(a))),
    todayYmd: ymdNow,
  };
}
// context lines sent to the AI, in the app's language
export const issueLine = i => `${i.key} ${i.title} (${i.status || '—'}${i.due ? ', ' + t('prazo {date}', { date: i.due }) : ''})`;
export const prLine = p => `${p.key} ${p.title} (${p.kind === 'review' ? t('pedem o seu review') : tv(p.status)})`;
export const alertLine = a => `${a.serviceName}: ${a.title} (${tv(a.status)}${a.count ? ', ' + tn(a.count, '{n} evento', '{n} eventos') : ''})`;
export const remLine = r => `${r.title} (${whenText(r.at, r.time)})`;

export async function readCut(p, max) {
  try { const s = hideFrontmatter(await api.read(p)).replace(/\n{3,}/g, '\n\n').trim(); return s.length > max ? s.slice(0, max) + '\n[…]' : s; } catch { return ''; }
}
export async function factsText(g, f, { notes = [] } = {}) {
  const parts = [t('Cliente/área: {area}', { area: areaName(g) }), t('Hoje é {date}.', { date: new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) })];
  const list = (title, arr, fn, n = 25) => { if (arr.length) parts.push(`\n## ${title}\n` + arr.slice(0, n).map(x => `- ${fn(x)}`).join('\n')); };
  list(t('Alertas de produção abertos'), f.alerts, alertLine);
  list(t('Lembretes atrasados'), f.late, remLine);
  list(t('Lembretes de hoje'), f.today, remLine);
  list(t('Issues atribuídas a mim'), f.issues, issueLine);
  list(t('Pull requests'), f.prs, prLine);
  list(t('Tarefas abertas nas notas'), f.tasks, x => t('{title} (nota: {note})', { title: x.title, note: noteName(x.file) }), 30);
  if (aiAllowed(g)) list(t('Sessões dos agentes de código (Claude Code, Codex)'), f.sessions || [], sessionLine, 10);
  list(t('Notas mexidas nas últimas 36 h'), f.recent, r => `${noteName(r.file)} (${ago(r.mtime)})`);
  let budget = 36000;
  const seen = new Set();
  for (const p of notes) {
    if (seen.has(p) || budget < 1500) continue;
    seen.add(p);
    const body = await readCut(p, Math.min(6000, budget));
    if (!body) continue;
    budget -= body.length;
    parts.push(`\n## ${t('Nota: {note}', { note: noteName(p) })}\n${body}`);
  }
  return parts.join('\n');
}

// ---------- daily ----------
// versão sem IA, por regras, com o estado de agora
export function dailyRules(g, f) {
  const ontem = [];
  for (const m of f.meetings.slice(0, 6)) { const d = (basename(m).match(/^(\d{4}-\d{2}-\d{2})/) || [])[1]; if (d && d >= core.ymd(new Date(Date.now() - DAY))) ontem.push(t('Reunião: {title}', { title: noteName(m).replace(/^\d{4}-\d{2}-\d{2}\s*/, '') })); }
  for (const r of f.recent.slice(0, 5)) ontem.push(t('Mexi na nota: {note}', { note: noteName(r.file) }));
  const hoje = [];
  for (const r of f.today) hoje.push(t('Lembrete {time}: {title}', { time: r.time || '', title: r.title }).replace('  ', ' '));
  for (const i of f.issues.filter(i => i.stage === 'doing' || (i.due && i.due <= f.todayYmd)).slice(0, 6)) hoje.push(`${i.key} ${i.title} · ${i.status}${i.due ? (i.due < f.todayYmd ? ' · ' + t('venceu') : i.due === f.todayYmd ? ' · ' + t('vence hoje') : '') : ''}`);
  for (const s of (f.sessions || []).filter(isWaiting)) hoje.push(t('{agent} esperando você: {title}', { agent: agentOf(s).name, title: s.title }));
  for (const p of f.prs.filter(p => p.kind === 'review' || PR_TONE[p.status] === 'good')) hoje.push(p.kind === 'review' ? t('Review pedido: {key}', { key: p.key }) : `PR ${p.key} · ${tv(p.status)}`);
  const bloq = [];
  for (const a of f.alerts.slice(0, 4)) bloq.push(`${a.serviceName}: ${a.title} · ${tv(a.status)}`);
  for (const p of f.prs.filter(p => p.kind === 'mine' && PR_TONE[p.status] === 'bad')) bloq.push(`PR ${p.key} · ${tv(p.status)}`);
  for (const r of f.late.slice(0, 3)) bloq.push(t('Atrasado: {title}', { title: r.title }));
  const sec = (head, arr) => `**${head}**\n${arr.length ? arr.map(x => `- ${x}`).join('\n') : '- ' + t('(nada registrado)')}`;
  return [sec(t('Ontem'), ontem), sec(t('Hoje'), hoje), sec(t('Bloqueios'), bloq)].join('\n\n');
}

// in English the model is told to answer in English (the key is the Portuguese rule)
export const AI_RULES = t('Responda em português do Brasil, direto e curto. Use só os fatos do contexto que o app Morrow mandou; se algo não estiver lá, diga que não encontrou. Nunca invente prazos, nomes ou números.');

export function aiAreaGate(g) {
  if (!S.ai.connected) return `<div class="ai-gate"><p>${t('Conecte o ChatGPT para escrever com IA, usando o seu plano.')}</p><button class="btn small" data-ai-act="open">${t('Continuar com o ChatGPT')}</button></div>`;
  if (!S.ai.plan) return `<div class="ai-gate"><p>${t('O Morrow ainda não tem permissão para usar o seu plano do ChatGPT.')}</p><button class="btn small" data-ai-act="open">${t('Autorizar o uso do plano')}</button></div>`;
  if (!aiAllowed(g)) return `<div class="ai-gate"><p>${t('A IA está desligada para <b>{area}</b>. Ao ligar, as notas e pendências desta área passam a ser enviadas ao ChatGPT quando você pedir. Confira o contrato do cliente (NDA) antes.', { area: esc(areaName(g)) })}</p><button class="btn small" data-ai-act="allow">${t('Ligar a IA para {area}', { area: esc(areaName(g)) })}</button></div>`;
  return '';
}
