// the Daily dialog
import DOMPurify from 'dompurify';
import { t } from '../../core/i18n/index.js';
import { AI_RULES, aiAreaGate, areaFacts, dailyRules, factsText } from './context.js';
import { aiDialog } from './dialog.js';
import { aiAllowed, aiErrorHtml, aiReady, aiRun, aiUsageLine, areaName, setAiAllowed } from './state.js';
import { overlay } from '../dialogs/overlay.js';
import { md } from '../editor/markdown.js';
import { api, esc, toast } from '../lib/dom.js';
import { ICO_DAILY, svg } from '../lib/icons.js';

export async function dailyDialog(g) {
  const f = areaFacts(g);
  let text = dailyRules(g, f);
  let usedAi = false;
  const box = document.createElement('div');
  box.className = 'dialog ai-dialog';
  const paint = (extra = '') => {
    box.innerHTML = `<h2>${svg(ICO_DAILY, 18)} Daily · ${esc(areaName(g))}</h2>
      <p class="g-lead">${usedAi ? t('Escrita pelo ChatGPT com as pendências e notas desta área. Revise antes de mandar.') : t('Montada por regras, sem IA, com o estado de agora desta área.')}</p>
      <div class="ai-out md">${DOMPurify.sanitize(md.render(text))}</div>
      ${extra}
      ${usedAi ? aiUsageLine() : aiAreaGate(g)}
      <div class="actions"><span class="grow"></span>${aiReady() && aiAllowed(g) ? `<button class="btn" data-ai-act="write">${t('Escrever com o ChatGPT')}</button>` : ''}<button class="btn" data-ai-act="copy">${t('Copiar')}</button><button class="btn primary" data-ai-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  const close = overlay(box);
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    const act = b.dataset.aiAct;
    if (act === 'close') close();
    else if (act === 'copy') { navigator.clipboard.writeText(text.replace(/\*\*/g, '')).then(() => toast(t('Daily copiada')), () => {}); }
    else if (act === 'usage') api.aiUsage();
    else if (act === 'open') { close(); aiDialog(); }
    else if (act === 'allow') { setAiAllowed(g, true); paint(); }
    else if (act === 'write') {
      b.disabled = true; b.textContent = t('Escrevendo…');
      const input = await factsText(g, f, { notes: [...f.meetings.slice(0, 2), ...f.recent.slice(0, 4).map(r => r.file)] });
      const out = box.querySelector('.ai-out');
      const r = await aiRun({
        instructions: `${AI_RULES} ${t('Você escreve a daily (reunião diária) de um dev para o cliente "{area}". Use exatamente três seções em Markdown: **Ontem**, **Hoje** e **Bloqueios**, cada uma com no máximo 5 tópicos curtos na primeira pessoa. Ontem: o que foi feito ou discutido nas últimas 24-36 h (reuniões, notas mexidas, PRs). Hoje: o que está em andamento, vence ou pede ação. Bloqueios: alertas de produção, CI quebrado, mudanças pedidas, atrasos; se não houver, escreva "Nenhum".', { area: areaName(g) })}`,
        input: `${t('Contexto da área:')}\n\n${input}`,
        onText: s => { out.innerHTML = DOMPurify.sanitize(md.render(s)); },
      });
      if (r.ok) { text = r.text; usedAi = true; paint(); }
      else { paint(aiErrorHtml(r)); }
    }
  });
}
