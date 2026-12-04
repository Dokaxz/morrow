// the Assistant settings dialog (connect, model, areas the AI can read)
import { t } from '../../core/i18n/index.js';
import { areaMark } from '../areas/areas.js';
import { aiAllowed, aiKey, areaName, renderAiNav, resetText, setAiAllowed, usageRing } from './state.js';
import { overlay } from '../dialogs/overlay.js';
import { api, esc, toast } from '../lib/dom.js';
import { ICO_AI, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';

// ---------- conectar e configurar ----------
export let aiBox = null;
export function aiWelcome() {
  const box = document.createElement('div');
  box.className = 'dialog ai-dialog ai-welcome';
  box.innerHTML = `<h2>${svg(ICO_AI, 18)} ${t('Você está usando o seu plano do ChatGPT')}</h2>
    <p class="g-lead">${t('O que você pedir à IA no Morrow usa o seu plano do ChatGPT. Você acompanha e limita o uso nas configurações do ChatGPT.')}</p>
    <div class="actions"><button class="linkish" data-ai-act="usage">${t('Gerenciar uso')}</button><span class="grow"></span><button class="btn primary" data-ai-act="ok">${t('Entendi')}</button></div>`;
  const close = overlay(box);
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    if (b.dataset.aiAct === 'usage') api.aiUsage();
    else { S.ai = await api.aiWelcomed(); close(); aiDialog(); }
  });
}

export function planMeters() {
  const plan = S.ai.usage && S.ai.usage.plan;
  const meter = (label, w) => `<div class="meter">${usageRing(Math.round(w.used), 44)}<div><b>${Math.round(w.used)}%</b><span>${label}</span><em>${esc(resetText(w.resetsAt) || '')}</em></div></div>`;
  if (!plan || (!plan.primary && !plan.secondary)) return `<p class="ai-muted">${t('O limite do plano aparece aqui quando o Codex está instalado neste computador.')}</p>`;
  return `<div class="meters">${plan.primary ? meter(t('Janela de {h} horas', { h: plan.primary.windowMinutes ? Math.round(plan.primary.windowMinutes / 60) : 5 }), plan.primary) : ''}${plan.secondary ? meter(t('Semanal'), plan.secondary) : ''}</div>`;
}

export function aiDialog() {
  const box = document.createElement('div');
  box.className = 'dialog meetings-dialog ai-dialog';
  let models = (S.ai && S.ai.models) || [];
  let modelsError = '';
  const groups = [...S.areas, null];
  const paint = () => {
    if (box.contains(document.activeElement) && /^(SELECT|INPUT)$/.test(document.activeElement.tagName)) return;
    const a = S.ai;
    const plan = a.usage && a.usage.plan;
    const head = `<div class="ai-head"><div class="ai-logo">${svg(ICO_AI, 22)}</div><div class="ai-who"><b>ChatGPT</b><span class="${a.connected ? 'ok' : ''}">${a.connected ? esc(a.email || t('Conectado')) : t('Não conectado')}</span></div>${a.connected ? `<button class="linkish" data-ai-act="disconnect">${t('Desconectar')}</button>` : ''}</div>`;
    let secs;
    if (a.busy === 'login') secs = `<div class="ai-sec"><div class="g-wait"><div class="spin"></div><div>${t('Abrimos o ChatGPT no navegador. Entre na sua conta e autorize o Morrow a usar o seu plano; depois é só voltar para cá.')}</div><button class="btn small" data-ai-act="cancel">${t('Cancelar')}</button></div></div>`;
    else if (!a.connected) secs = `<div class="ai-sec"><p class="ai-muted">${t('Sem chave de API: o Morrow usa o seu plano do ChatGPT (Plus ou Pro), pelo login oficial da OpenAI para apps de código aberto. Nada é enviado sem você pedir, e cada área precisa ser liberada uma a uma.')}</p><div><button class="btn primary" data-ai-act="connect">${t('Continuar com o ChatGPT')}</button></div></div>`;
    else if (!a.plan) secs = `<div class="ai-sec"><p class="ai-muted">${t('O Morrow precisa da sua permissão para usar o plano do ChatGPT.')}</p><div><button class="btn primary" data-ai-act="connect">${t('Autorizar o uso do plano')}</button></div></div>`;
    else secs = `
      <div class="ai-sec"><div class="ai-sec-t">${t('Uso do plano')}${plan && plan.planType ? `<span class="ai-plan">${esc(String(plan.planType).toUpperCase())}</span>` : ''}<span class="grow"></span><button class="linkish" data-ai-act="usage">${t('Gerenciar uso')}</button></div>${planMeters()}</div>
      <div class="ai-sec"><div class="ai-sec-t">${t('Modelo')}</div><select id="ai-model">${models.length ? models.map(m => `<option value="${esc(m.slug)}"${m.slug === a.model ? ' selected' : ''}>${esc(m.name)}</option>`).join('') : `<option>${esc(a.model || t('carregando…'))}</option>`}</select>${modelsError ? `<p class="ai-muted ai-models-err">${t('Não consegui atualizar a lista de modelos: {error}', { error: esc(modelsError) })} <button class="linkish" data-ai-act="models">${t('Tentar de novo')}</button></p>` : ''}</div>
      <div class="ai-sec"><div class="ai-sec-t">${t('Áreas que a IA pode ler')}</div><div class="ai-chips">${groups.map(g => `<label class="own"><input type="checkbox" data-ai-area="${esc(aiKey(g))}"${aiAllowed(g) ? ' checked' : ''}>${g ? areaMark(g, 'mark conn-mark') : ''}${esc(areaName(g))}</label>`).join('')}</div><p class="ai-muted">${t('Todas começam desligadas. Só o que é de uma área liberada vai para o ChatGPT, e só quando você pede. Confira o contrato de cada cliente (NDA) antes.')}</p></div>`;
    box.innerHTML = `<h2>${svg(ICO_AI, 18)} ${t('Assistente')}</h2>
      <p class="g-lead">${t('Escreva a daily de cada cliente e pergunte sobre as notas, atas e pendências de uma área. Sem conectar, o Morrow continua montando a daily por regras.')}</p>
      <div class="dialog-body"><div class="ai-panel">${head}${secs}</div></div>
      <div class="actions"><span class="src-legal">${t('Usa o login oficial da OpenAI. O Morrow não tem vínculo com a OpenAI.')}</span><button class="btn" data-ai-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  aiBox = { paint };
  const close = overlay(box, () => { aiBox = null; });
  const loadModels = async () => {
    const r = await api.aiModels();
    if (r.ok) { models = r.models; modelsError = ''; S.ai = await api.aiStatus(); }
    else modelsError = /fetch failed|ENOTFOUND|ECONN|network/i.test(r.error || '') ? t('sem conexão com a OpenAI agora.') : r.error || t('erro desconhecido.');
    paint();
  };
  if (S.ai.connected && S.ai.plan) { loadModels(); api.aiRefreshPlan(false).then(st => { S.ai = st; renderAiNav(); paint(); }).catch(() => {}); }
  box.addEventListener('change', async e => {
    if (e.target.id === 'ai-model') { S.ai = await api.aiSetModel(e.target.value); e.target.blur(); paint(); }
    else if (e.target.dataset.aiArea != null) {
      const g = S.areas.find(x => x.folder === e.target.dataset.aiArea) || null;
      setAiAllowed(g, e.target.checked);
    }
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    const act = b.dataset.aiAct;
    if (act === 'close') close();
    else if (act === 'usage') api.aiUsage();
    else if (act === 'cancel') { S.ai = await api.aiCancel(); renderAiNav(); paint(); }
    else if (act === 'models') { modelsError = ''; paint(); loadModels(); }
    else if (act === 'connect') {
      const r = await api.aiConnect();
      if (r.cancelled) return;
      if (!r.ok) { toast(r.error); return; }
      S.ai = r;
      if (r.plan && !r.welcomed) { close(); aiWelcome(); return; }
      paint();
      loadModels();
    } else if (act === 'disconnect') {
      const ok = await api.confirm(t('Desconectar o ChatGPT?'), t('O Morrow para de usar o seu plano. A daily continua funcionando por regras.'), t('Desconectar'));
      if (ok) { const r = await api.aiDisconnect(); if (r.ok) S.ai = r; paint(); }
    }
  });
}

api.onAiStatus(s => { S.ai = s; renderAiNav(); if (aiBox) aiBox.paint(); });
