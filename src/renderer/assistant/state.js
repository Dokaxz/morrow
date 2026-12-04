// Assistant (ChatGPT plan): state, usage ring, sidebar dock, streaming answers
import { t, tn } from '../../core/i18n/index.js';
import { $, api, esc } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { cap } from '../reminders/data.js';

// ---------------------------------------------------------------- IA com o plano do ChatGPT (opcional)
S.ai = { connected: false };
export const GERAL = '__geral__';
export const aiKey = g => (g ? g.folder : GERAL);
export const aiAllowedList = () => ((S.config.aiAreas || {})[(S.root || '').toLowerCase()] || []);
export const aiAllowed = g => aiAllowedList().includes(aiKey(g));
export function setAiAllowed(g, on) {
  const cur = new Set(aiAllowedList());
  if (on) cur.add(aiKey(g)); else cur.delete(aiKey(g));
  S.config.aiAreas = { ...(S.config.aiAreas || {}), [(S.root || '').toLowerCase()]: [...cur] };
  api.setConfig('aiAreas', S.config.aiAreas);
}
export const aiReady = () => S.ai.connected && S.ai.plan;
export const areaName = g => (g ? g.name : (S.areas.length ? t('Geral') : t('Tudo')));

// ---------- bolinha de uso ----------
export const fmtTok = n => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',')} mi` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n || 0));
export const pctOf = (v, lim) => (lim ? Math.min(100, Math.round((v / lim) * 100)) : null);
export const ringTone = p => (p == null ? 'none' : p >= 90 ? 'bad' : p >= 70 ? 'warn' : 'ok');
export function usageRing(p, size = 16, label = '') {
  const v = p == null ? 0 : p;
  return `<span class="u-ring ${ringTone(p)}" style="--p:${v};--s:${size}px"${label ? ` title="${esc(label)}"` : ''}><i></i></span>`;
}
export function resetText(iso) {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return t('renova agora');
  const total = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(total / 60), m = total % 60;
  return h >= 24 ? tn(Math.round(h / 24), 'renova em {n} dia', 'renova em {n} dias') : h ? t('renova em {h} h {m} min', { h, m }) : t('renova em {m} min', { m });
}
// o número principal da bolinha: o do plano, se a OpenAI mandou; senão, o limite diário do Morrow
export function usageMain() {
  const plan = S.ai.usage && S.ai.usage.plan && S.ai.usage.plan.primary;
  if (!plan) return { pct: null, text: '' };
  const h = plan.windowMinutes ? Math.round(plan.windowMinutes / 60) : 5;
  return { pct: Math.round(plan.used), text: t('{pct}% da janela de {h} h', { pct: Math.round(plan.used), h }) + (plan.resetsAt ? ' · ' + resetText(plan.resetsAt) : '') };
}

// anel de uso com o logo da OpenAI no meio
export function aiRing(p, size = 34) {
  const r = 15, c = 2 * Math.PI * r;
  const v = p == null ? 0 : Math.max(0, Math.min(100, p));
  return `<svg class="ring ${ringTone(p)}" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
    <circle class="ring-track" cx="18" cy="18" r="${r}"/>
    <circle class="ring-bar" cx="18" cy="18" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(2)}" transform="rotate(-90 18 18)"/>
    <g transform="translate(10.5 10.5) scale(0.625)"><path class="ring-logo" d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></g>
  </svg>`;
}

export function renderAiNav() {
  const dock = $('#ai-dock');
  if (!dock) return;
  const a = S.ai || {};
  const m = usageMain();
  const plan = a.usage && a.usage.plan && a.usage.plan.primary;
  $('#ai-ring').innerHTML = aiRing(a.connected ? m.pct : null, 34);
  dock.classList.toggle('off', !a.connected);
  dock.classList.toggle('busy', !!a.busy);
  const title = $('#ai-dock-title'), sub = $('#ai-dock-sub');
  if (a.busy === 'login') { title.textContent = t('Assistente'); sub.textContent = t('Esperando o login…'); }
  else if (!a.connected) { title.textContent = t('Assistente'); sub.textContent = t('Conectar o ChatGPT'); }
  else if (!a.plan) { title.textContent = t('Assistente'); sub.textContent = t('Autorizar o uso do plano'); }
  else if (plan) { title.textContent = t('{pct}% da janela de {h} h', { pct: Math.round(plan.used), h: plan.windowMinutes ? Math.round(plan.windowMinutes / 60) : 5 }); sub.textContent = plan.resetsAt ? cap(resetText(plan.resetsAt)) : t('Plano do ChatGPT'); }
  else { title.textContent = t('Assistente'); sub.textContent = t('ChatGPT conectado'); }
  dock.title = m.text ? t('Plano do ChatGPT: {usage}', { usage: m.text }) : t('Assistente com o seu plano do ChatGPT');
}

// respostas em pedaços
export const aiStreams = new Map();
api.onAiDelta(({ id, text }) => { const f = aiStreams.get(id); if (f) f(text); });
export async function aiRun({ instructions, input, onText }) {
  const id = Math.random().toString(36).slice(2);
  let acc = '';
  aiStreams.set(id, d => { acc += d; onText(acc); });
  try { return await api.aiAsk(id, { instructions, input }); } finally { aiStreams.delete(id); }
}

export const aiUsageLine = () => { const m = usageMain(); return `<div class="ai-usage"><span class="ai-badge">${t('Usando o plano do ChatGPT')}</span>${m.pct == null ? '' : `${usageRing(m.pct, 14)}<span class="u-mini">${esc(m.text)}</span>`}<button class="linkish" data-ai-act="usage">${t('Gerenciar uso')}</button></div>`; };
export function aiErrorHtml(r) {
  if (r.limit) return `<div class="ai-limit"><b>${t('Limite de uso atingido')}</b><p>${t('Confira o limite do seu plano ou deste app nas configurações do ChatGPT.')}</p><button class="btn primary small" data-ai-act="usage">${t('Gerenciar uso')}</button></div>`;
  const reconnect = ['not_connected', 'session_ended', 'subscription_sharing_invalid_user', 'unauthorized', 'plan_disabled'].includes(r.code);
  return `<p class="g-error">${esc(r.error || t('Algo deu errado.'))}</p>${reconnect ? `<button class="btn small" data-ai-act="open">${t('Conectar o ChatGPT')}</button>` : ''}`;
}
