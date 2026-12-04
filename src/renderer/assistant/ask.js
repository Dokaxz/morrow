// the "Ask about this area" dialog
import { placeholder } from '@codemirror/view';
import { search } from '@codemirror/search';
import DOMPurify from 'dompurify';
import { t } from '../../core/i18n/index.js';
import { AI_RULES, aiAreaGate, areaFacts, factsText, inAreaG } from './context.js';
import { aiDialog } from './dialog.js';
import { aiAllowed, aiErrorHtml, aiReady, aiRun, aiUsageLine, areaName, setAiAllowed } from './state.js';
import { overlay } from '../dialogs/overlay.js';
import { md } from '../editor/markdown.js';
import { api, esc } from '../lib/dom.js';
import { ICO_ASK, svg } from '../lib/icons.js';
import { isNote } from '../lib/paths.js';
import { openFile } from '../notes/open.js';
import { noteName } from '../reminders/data.js';
import { setView } from '../views/view.js';

// ---------- perguntar ao cliente ----------
// words left out of the note search (Portuguese and English questions)
export const STOP_PT = new Set(('para pelo pela pelos pelas como qual quais quando onde porque quem sobre entre depois antes isso essa esse esta este aquele aquela ainda muito mais menos tudo todo toda todos todas cliente combinamos fizemos ficou fica sendo foram será seria tinha temos tem nosso nossa vocês voce você'
  + ' what which when where why who whom whose about with without from into that this these those there their they them then than have has had were was been being does did done will would should could shall might must also just only some many much more most other others over under after before again still client agreed said says what\'s').split(' '));
export async function notesFor(question, g) {
  const words = [...new Set(question.toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}-]+/u).filter(w => w.length >= 4 && !STOP_PT.has(w)))].slice(0, 6);
  const score = new Map();
  for (const w of words) {
    let res = [];
    try { res = await api.search(w); } catch { /* sem resultado */ }
    for (const r of res) {
      if (!inAreaG(r.path, g) || !isNote(r.path)) continue;
      score.set(r.path, (score.get(r.path) || 0) + 1 + Math.min(r.hits.length, 4) * 0.25);
    }
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p]) => p);
}

export function askDialog(g) {
  const box = document.createElement('div');
  box.className = 'dialog ai-dialog';
  let lastSources = [];
  box.innerHTML = `<h2>${svg(ICO_ASK, 18)} ${t('Perguntar sobre {area}', { area: esc(areaName(g)) })}</h2>
    <p class="g-lead">${t('O ChatGPT responde só com as notas, atas e pendências desta área, e diz de qual nota tirou a resposta.')}</p>
    ${aiAreaGate(g)}
    <div class="ai-ask"><textarea id="ai-q" rows="2" placeholder="${t('Ex.: o que combinamos sobre o prazo da API de split?')}"></textarea><button class="btn primary" data-ai-act="ask"${aiReady() && aiAllowed(g) ? '' : ' disabled'}>${t('Perguntar')}</button></div>
    <div class="ai-out md" hidden></div>
    <div class="ai-src" hidden></div>
    <div class="ai-err"></div>
    <div class="ai-foot">${aiReady() ? aiUsageLine() : ''}</div>
    <div class="actions"><span class="grow"></span><button class="btn" data-ai-act="close">${t('Fechar')}</button></div>`;
  const close = overlay(box);
  const q = box.querySelector('#ai-q');
  setTimeout(() => q.focus(), 30);
  const run = async () => {
    const question = q.value.trim();
    if (!question || !aiReady() || !aiAllowed(g)) return;
    const btn = box.querySelector('[data-ai-act=ask]');
    btn.disabled = true; btn.textContent = t('Procurando…');
    const out = box.querySelector('.ai-out'), src = box.querySelector('.ai-src'), err = box.querySelector('.ai-err');
    err.innerHTML = ''; src.hidden = true;
    const f = areaFacts(g);
    lastSources = await notesFor(question, g);
    const input = await factsText(g, f, { notes: [...lastSources, ...f.meetings.slice(0, 2)] });
    btn.textContent = t('Respondendo…');
    out.hidden = false; out.innerHTML = '<p class="muted">…</p>';
    const r = await aiRun({
      instructions: `${AI_RULES} ${t('Você responde perguntas sobre o trabalho de um dev para o cliente "{area}". Ao usar uma nota, cite o nome dela entre colchetes, por exemplo [2026-11-28 Planning da sprint].', { area: areaName(g) })}`,
      input: `${t('Pergunta: {question}', { question })}\n\n${t('Contexto da área:')}\n\n${input}`,
      onText: s => { out.innerHTML = DOMPurify.sanitize(md.render(s)); },
    });
    btn.disabled = false; btn.textContent = t('Perguntar');
    if (!r.ok) { err.innerHTML = aiErrorHtml(r); if (!r.partial) out.hidden = true; return; }
    out.innerHTML = DOMPurify.sanitize(md.render(r.text));
    const used = [...lastSources, ...f.meetings.slice(0, 2)].filter((p, i, a) => a.indexOf(p) === i);
    if (used.length) { src.hidden = false; src.innerHTML = `<span>${t('Notas enviadas:')}</span>${used.map(p => `<a data-open-note="${esc(p)}">${esc(noteName(p))}</a>`).join('')}`; }
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  box.addEventListener('click', async e => {
    const n = e.target.closest('[data-open-note]');
    if (n) { close(); await openFile(n.dataset.openNote); setView('notes'); return; }
    const b = e.target.closest('[data-ai-act]');
    if (!b) return;
    const act = b.dataset.aiAct;
    if (act === 'close') close();
    else if (act === 'ask') run();
    else if (act === 'usage') api.aiUsage();
    else if (act === 'open') { close(); aiDialog(); }
    else if (act === 'allow') { setAiAllowed(g, true); close(); askDialog(g); }
  });
}
