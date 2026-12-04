// Skill factory: the person says what they want a skill for, picks the context (an area's pending
// items, notes, pasted text), the ChatGPT writes the SKILL.md with their plan, they review or ask for
// changes, and Morrow installs it for Claude Code and/or Codex. Below, the skills already installed.
import skillText from '../../core/skill-text.js';
import { t, tn, getLang } from '../../core/i18n/index.js';
import { aiAreaGate, areaFacts, factsText, inAreaG, readCut } from '../assistant/context.js';
import { aiDialog } from '../assistant/dialog.js';
import { GERAL, aiAllowed, aiErrorHtml, aiKey, aiReady, aiRun, aiUsageLine, areaName, setAiAllowed } from '../assistant/state.js';
import { $, api, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { isNote } from '../lib/paths.js';
import { S } from '../lib/state.js';
import { noteName } from '../reminders/data.js';
import { flatFiles } from './tree.js';

const { cleanOutput, parseSkill, checkSkill, generationPrompt, refinePrompt } = skillText;

export const ICO_SKILL = '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>';
const AGENT_NAME = { claude: 'Claude Code', codex: 'Codex' };

S.skills = { agents: {}, skills: [] };
// what the page remembers while the app is open
const F = { problem: '', area: null, facts: false, notes: new Set(), extra: '', filter: '', text: '', change: '', targets: null, busy: '', error: '' };

const groupOf = key => S.areas.find(a => aiKey(a) === key) || null;
const taken = () => [...new Set(S.skills.skills.map(s => s.name))];
const available = a => !!(S.skills.agents[a] && S.skills.agents[a].available);
const targets = () => F.targets || new Set(['claude', 'codex'].filter(available));
const sendsArea = () => F.facts || F.notes.size > 0;
// 'Claude Code', 'Claude Code e no Codex' (the sentence says 'no …')
const agentsText = list => (list.length === 2 ? t('{a} e no {b}', { a: AGENT_NAME[list[0]], b: AGENT_NAME[list[1]] }) : AGENT_NAME[list[0]] || '');

export async function loadSkills() {
  try { const r = await api.skillsStatus(); if (r.ok) S.skills = r; } catch { /* page shows empty */ }
}

export function renderSkills() {
  const el = $('#skills');
  if (!el) return;
  if (!S.root) { el.innerHTML = ''; return; }
  if (!el.querySelector('.sk-inner')) {
    el.innerHTML = `<div class="sk-inner">
      <header class="today-head sk-head"><div><h1>${t('Fábrica de skills')}</h1>
        <p>${t('Diga o problema que a skill resolve e o contexto. O ChatGPT escreve a skill com o seu plano, você revisa e o Morrow instala no Claude Code e no Codex.')}</p></div></header>
      <div class="sk-main">
        <section class="sk-col sk-ask">
          <label class="sk-l" for="sk-problem">${t('O que a skill deve fazer')}</label>
          <textarea id="sk-problem" rows="5" placeholder="${t('Ex.: montar a minha daily da Bolt a partir dos PRs, das issues e das notas de ontem, no formato Ontem / Hoje / Bloqueios.')}"></textarea>
          <label class="sk-l" for="sk-area">${t('Contexto da área')}</label>
          <div class="sk-row"><select id="sk-area"></select><label class="sk-check"><input type="checkbox" id="sk-facts"> ${t('Mandar as pendências da área (tarefas, issues, PRs, lembretes)')}</label></div>
          <label class="sk-l" for="sk-filter">${t('Notas para mandar junto')}</label>
          <input id="sk-filter" type="search" placeholder="${t('Filtrar as notas da área')}">
          <ul class="sk-notes"></ul>
          <label class="sk-l" for="sk-extra">${t('Mais contexto (opcional)')}</label>
          <textarea id="sk-extra" rows="4" placeholder="${t('Cole aqui comandos, convenções, um exemplo do resultado esperado…')}"></textarea>
          <div class="sk-gate"></div>
          <div class="sk-actions"><button class="btn primary" data-act="generate">${t('Gerar skill')}</button><span class="grow"></span><span class="sk-usage"></span></div>
        </section>
        <section class="sk-col sk-out">
          <div class="sk-out-head"><b>SKILL.md</b><span class="sk-meta"></span></div>
          <textarea id="sk-text" spellcheck="false" placeholder="${t('A skill aparece aqui. Você também pode colar ou escrever uma.')}"></textarea>
          <ul class="sk-checks"></ul>
          <div class="sk-err"></div>
          <div class="sk-row sk-change"><input id="sk-change" placeholder="${t('Pedir um ajuste. Ex.: deixe mais curta, inclua o passo de rodar os testes')}"><button class="btn" data-act="refine">${t('Ajustar')}</button></div>
          <div class="sk-targets"></div>
          <div class="sk-actions"><button class="btn primary" data-act="install">${t('Instalar')}</button><button class="btn" data-act="clear">${t('Limpar')}</button></div>
        </section>
      </div>
      <h2 class="sk-h2">${t('Skills instaladas')}</h2>
      <p class="sk-note">${t('A descrição de cada skill fica carregada em toda conversa do agente. Tire as que você não usa.')}</p>
      <div class="sk-list"></div>
    </div>`;
    const v = (sel, val) => { el.querySelector(sel).value = val; };
    v('#sk-problem', F.problem); v('#sk-extra', F.extra); v('#sk-text', F.text); v('#sk-change', F.change); v('#sk-filter', F.filter);
    bind(el);
  }
  paint();
  loadSkills().then(paint);
}

function paint() {
  const el = $('#skills');
  if (!el || !el.querySelector('.sk-inner')) return;
  const q = sel => el.querySelector(sel);
  const groups = [...S.areas, null];
  // starts on the area chosen in the sidebar; after that, the one picked here
  if (F.area == null || !groups.some(g => aiKey(g) === F.area)) F.area = aiKey(S.area || null);
  q('#sk-area').innerHTML = groups.map(g => `<option value="${esc(aiKey(g))}"${aiKey(g) === F.area ? ' selected' : ''}>${esc(areaName(g))}</option>`).join('');
  q('#sk-facts').checked = F.facts;
  paintNotes();
  paintGate();
  paintOut();
  paintTargets();
  paintList();
}

function areaNotes() {
  const g = groupOf(F.area);
  const f = F.filter.trim().toLowerCase();
  return flatFiles().filter(p => isNote(p) && inAreaG(p, g) && (!f || noteName(p).toLowerCase().includes(f)));
}
function paintNotes() {
  const ul = $('#skills .sk-notes');
  const all = areaNotes();
  const chosen = [...F.notes];
  const rest = all.filter(p => !F.notes.has(p)).slice(0, 40);
  ul.innerHTML = [...chosen, ...rest].map(p => `<li><label><input type="checkbox" data-note="${esc(p)}"${F.notes.has(p) ? ' checked' : ''}> ${esc(noteName(p))}</label></li>`).join('')
    || `<li class="muted">${t('Nenhuma nota nesta área.')}</li>`;
}

function paintGate() {
  const g = groupOf(F.area);
  const gate = !aiReady() ? aiAreaGate(g) : sendsArea() && !aiAllowed(g) ? aiAreaGate(g) : '';
  $('#skills .sk-gate').innerHTML = gate;
  $('#skills .sk-usage').innerHTML = aiReady() ? aiUsageLine() : '';
  const can = aiReady() && (!sendsArea() || aiAllowed(g)) && !F.busy;
  const gen = $('#skills [data-act=generate]');
  gen.disabled = !can;
  gen.textContent = F.busy === 'generate' ? t('Escrevendo…') : t('Gerar skill');
  const ref = $('#skills [data-act=refine]');
  ref.disabled = !aiReady() || !!F.busy || !F.text.trim();
  ref.textContent = F.busy === 'refine' ? t('Ajustando…') : t('Ajustar');
}

function paintOut() {
  const p = parseSkill(F.text);
  const checks = F.text.trim() ? checkSkill(p, { taken: taken() }) : [];
  $('#skills .sk-meta').innerHTML = p.ok && p.name ? `<code>${esc(p.name)}</code> · ${esc(tn(skillText.tokens(p.description), '~{n} token sempre carregado', '~{n} tokens sempre carregados'))}` : '';
  $('#skills .sk-checks').innerHTML = checks.map(c => `<li class="${c.level}">${esc(c.msg)}</li>`).join('');
  $('#skills .sk-err').innerHTML = F.error;
  $('#skills #sk-text').readOnly = !!F.busy;
  const install = $('#skills [data-act=install]');
  install.disabled = !!F.busy || !F.text.trim() || checks.some(c => c.level === 'error') || !targets().size;
}

function paintTargets() {
  const sel = targets();
  $('#skills .sk-targets').innerHTML = `<span class="sk-l">${t('Instalar em')}</span>` + ['claude', 'codex'].map(a => {
    const info = S.skills.agents[a] || {};
    return `<label class="sk-target${info.available ? '' : ' off'}" title="${esc(info.dir || '')}"><input type="checkbox" data-target="${a}"${sel.has(a) ? ' checked' : ''}${info.available ? '' : ' disabled'}> <b>${AGENT_NAME[a]}</b> <code>${esc(shortDir(info.dir))}</code>${info.available ? '' : ` <em>${t('não encontrado')}</em>`}</label>`;
  }).join('');
}
const shortDir = d => String(d || '').replace(/^.*?[\\/](\.claude|\.agents|[^\\/]+)[\\/]skills$/, '~/$1/skills');

function paintList() {
  const box = $('#skills .sk-list');
  const by = { claude: [], codex: [] };
  for (const s of S.skills.skills) (by[s.agent] || []).push(s);
  box.innerHTML = ['claude', 'codex'].map(a => {
    const list = by[a];
    const sum = list.reduce((n, s) => n + s.tokens, 0);
    return `<section class="sk-agent"><div class="sk-agent-t"><b>${AGENT_NAME[a]}</b><span>${esc(tn(list.length, '{n} skill', '{n} skills'))}${list.length ? ' · ' + esc(tn(sum, '~{n} token sempre carregado', '~{n} tokens sempre carregados')) : ''}</span></div>
      ${list.length ? `<ul>${list.map(s => `<li class="sk-item"><div class="sk-item-t"><b>${esc(s.folder)}</b>${s.made ? `<span class="sk-badge">${t('Feita no Morrow')}</span>` : ''}<span class="grow"></span>
        <button class="linkish" data-open="${a}|${esc(s.folder)}">${t('Abrir')}</button><button class="linkish" data-reveal="${a}|${esc(s.folder)}">${t('Pasta')}</button><button class="linkish danger" data-remove="${a}|${esc(s.folder)}">${t('Remover')}</button></div>
        <p>${esc(s.description || t('(sem descrição)'))}</p></li>`).join('')}</ul>` : `<p class="muted sk-empty">${t('Nenhuma skill instalada.')}</p>`}</section>`;
  }).join('');
}

// ---------- context and the ChatGPT ----------
async function contextText() {
  const g = groupOf(F.area);
  const notes = [...F.notes];
  const parts = [];
  if (F.facts) parts.push(await factsText(g, areaFacts(g), { notes }));
  else if (notes.length) {
    parts.push(t('Cliente/área: {area}', { area: areaName(g) }));
    let budget = 36000;
    for (const p of notes) {
      if (budget < 1500) break;
      const body = await readCut(p, Math.min(6000, budget));
      if (!body) continue;
      budget -= body.length;
      parts.push(`\n## ${t('Nota: {note}', { note: noteName(p) })}\n${body}`);
    }
  } else if (g) parts.push(t('Cliente/área: {area}', { area: areaName(g) }));
  if (F.extra.trim()) parts.push(`\n## ${t('Mais contexto')}\n${F.extra.trim().slice(0, 20000)}`);
  return parts.join('\n');
}

async function run(kind) {
  if (F.busy || !aiReady()) return;
  const g = groupOf(F.area);
  if (kind === 'generate') {
    if (!F.problem.trim()) { toast(t('Diga o que a skill deve fazer.')); $('#sk-problem').focus(); return; }
    if (sendsArea() && !aiAllowed(g)) return;
  }
  if (kind === 'refine' && (!F.text.trim() || !F.change.trim())) { $('#sk-change').focus(); return; }
  F.busy = kind; F.error = '';
  paintGate(); paintOut();
  const before = F.text;
  const req = kind === 'generate'
    ? generationPrompt({ problem: F.problem, context: await contextText(), lang: getLang(), taken: taken() })
    : refinePrompt({ current: F.text, request: F.change, lang: getLang() });
  const area = $('#sk-text');
  const r = await aiRun({ ...req, onText: s => { F.text = cleanOutput(s); area.value = F.text; area.scrollTop = area.scrollHeight; } });
  F.busy = '';
  if (r.ok) {
    F.text = cleanOutput(r.text);
    if (kind === 'refine') { F.change = ''; $('#sk-change').value = ''; }
  } else {
    F.error = aiErrorHtml(r);
    if (!r.partial) F.text = before;
  }
  area.value = F.text;
  paintGate(); paintOut();
}

async function install() {
  const agents = [...targets()];
  let r = await api.skillsInstall(agents, F.text, { area: F.area === GERAL ? null : F.area });
  if (!r.ok && r.exists) {
    const ok = await api.confirm(t('Substituir a skill “{name}”?', { name: parseSkill(F.text).name }), t('Ela já existe no {agents}. A versão de agora vai para a lixeira.', { agents: agentsText(r.exists) }), t('Substituir'));
    if (!ok) return;
    r = await api.skillsInstall(agents, F.text, { overwrite: true, area: F.area === GERAL ? null : F.area });
  }
  if (!r.ok) { F.error = `<p class="g-error">${esc(r.error || t('Algo deu errado.'))}</p>`; paintOut(); return; }
  S.skills = r;
  F.error = '';
  toast(t('Skill “{name}” instalada no {agents}. Vale nas próximas sessões.', { name: r.name, agents: agentsText(agents) }));
  paint();
}

function bind(el) {
  el.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'sk-problem') F.problem = e.target.value;
    else if (id === 'sk-extra') F.extra = e.target.value;
    else if (id === 'sk-change') F.change = e.target.value;
    else if (id === 'sk-filter') { F.filter = e.target.value; paintNotes(); }
    else if (id === 'sk-text') { F.text = e.target.value; paintOut(); paintGate(); }
  });
  el.addEventListener('change', e => {
    const tg = e.target;
    if (tg.id === 'sk-area') { F.area = tg.value; F.notes.clear(); paintNotes(); paintGate(); }
    else if (tg.id === 'sk-facts') { F.facts = tg.checked; paintGate(); }
    else if (tg.dataset.note) { if (tg.checked) F.notes.add(tg.dataset.note); else F.notes.delete(tg.dataset.note); paintGate(); }
    else if (tg.dataset.target) { const s = new Set(targets()); if (tg.checked) s.add(tg.dataset.target); else s.delete(tg.dataset.target); F.targets = s; paintOut(); }
  });
  el.addEventListener('keydown', e => { if (e.target.id === 'sk-change' && e.key === 'Enter') { e.preventDefault(); run('refine'); } });
  el.addEventListener('click', async e => {
    const ai = e.target.closest('[data-ai-act]');
    if (ai) {
      const act = ai.dataset.aiAct;
      if (act === 'open') aiDialog();
      else if (act === 'usage') api.aiUsage();
      else if (act === 'allow') { setAiAllowed(groupOf(F.area), true); paintGate(); }
      return;
    }
    const pick = e.target.closest('[data-open],[data-reveal],[data-remove]');
    if (pick) {
      const [a, folder] = (pick.dataset.open || pick.dataset.reveal || pick.dataset.remove).split('|');
      if (pick.dataset.open != null) {
        const r = await api.skillsRead(a, folder);
        if (!r.ok) { toast(r.error); return; }
        if (F.text.trim() && F.text !== r.text && !(await api.confirm(t('Trocar o texto do editor?'), t('O que está no editor agora será descartado.'), t('Trocar')))) return;
        F.text = r.text; F.targets = new Set([a]); F.error = '';
        $('#sk-text').value = F.text;
        paintOut(); paintTargets(); paintGate();
        $('#sk-text').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else if (pick.dataset.reveal != null) api.skillsReveal(a, folder);
      else {
        const ok = await api.confirm(t('Remover a skill “{name}” do {agent}?', { name: folder, agent: AGENT_NAME[a] }), t('A pasta da skill vai para a lixeira; dá para trazer de volta de lá.'), t('Remover'));
        if (!ok) return;
        const r = await api.skillsRemove(a, folder);
        if (r.ok) { S.skills = r; paintList(); paintOut(); } else toast(r.error);
      }
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.dataset.act === 'generate') run('generate');
    else if (b.dataset.act === 'refine') run('refine');
    else if (b.dataset.act === 'install') install();
    else if (b.dataset.act === 'clear') { F.text = ''; F.error = ''; $('#sk-text').value = ''; paintOut(); paintGate(); }
  });
}

// the AI connection changed somewhere else (connected, plan allowed): redraw the gate if open
api.onAiStatus(s => { S.ai = s; if (S.view === 'skills' && $('#skills .sk-inner')) paintGate(); });
