// First-run tour: opens each screen and dialog of the app in turn, lights up the part being explained
// and puts a balloon next to it. Shown once, after the notes folder is chosen (config.onboardingDone);
// Help › See the tour again and the About dialog replay it. The tour only looks: dialogs it opens are
// closed again unchanged, and the window goes back to the note or screen that was open before.
import { t } from '../../core/i18n/index.js';
import tourCore from '../../core/tour.js';
import { aiDialog } from '../assistant/dialog.js';
import { claudeDialog } from '../connections/claude.js';
import { alertsDialog, issuesDialog } from '../connections/issues.js';
import { meetingsDialog } from '../connections/meetings.js';
import { areaDialog } from '../dialogs/area.js';
import { closeOverlay } from '../dialogs/overlay.js';
import { quickOpen } from '../dialogs/palette.js';
import { reminderDialog } from '../dialogs/reminder.js';
import { $, api, esc } from '../lib/dom.js';
import { S } from '../lib/state.js';
import { closeFile, openFile } from '../notes/open.js';
import { themeDialog } from '../theme/theme-dialog.js';
import { flatFiles } from '../views/tree.js';
import { setView } from '../views/view.js';

const { placeBalloon, unionRect } = tourCore;
const DIALOG = '#overlay > *';

// the note shown in the "write and read" step: the open one, else the first in the folder
const noteToShow = () => S.file || flatFiles()[0] || null;

// sel: what to light up, one hole per selector (all its matches together); at: which of them the
//   balloon points at (default the first); open: what to open first (a screen or a dialog);
// when: the step only exists if it returns true; keys: [shortcut, what it does]
const steps = () => [
  {
    title: t('Boas-vindas ao Morrow'),
    body: [
      t('O Morrow guarda notas, tarefas e lembretes separados por cliente, e junta num lugar o que você acompanha em outros apps.'),
      t('Este tour abre cada tela do app e mostra para que ela serve, em poucos minutos. Nada é mudado. Dá para pular agora e rever depois.'),
    ],
  },
  {
    open: () => setView('today'),
    sel: ['#rail .area-btn'],
    title: t('Áreas'),
    body: [
      t('Cada área é uma pasta de notas com nome e cor próprios: crie uma para cada cliente ou projeto, e uma Pessoal. Lembretes, tarefas e conexões ficam separados por área.'),
      t('O botão de cima mostra todas juntas; o + cria uma área nova.'),
    ],
    keys: [['Alt 1…9', t('Trocar de área')], ['Alt 0', t('Todas as áreas')]],
  },
  {
    open: () => areaDialog({}),
    sel: [DIALOG, '#rail .area-btn.add'],
    title: t('Criar uma área'),
    body: [t('Dê um nome, escolha a cor e, se quiser, a logo do cliente, que aparece na barra da esquerda. A área vira uma pasta dentro das suas notas, ou usa uma pasta que já existe.')],
  },
  {
    open: () => setView('today'),
    sel: ['#nav-today', '#today'],
    title: t('Hoje'),
    body: [t('O resumo do dia por cliente: o que está atrasado, os lembretes e tarefas de hoje e, se as conexões estiverem ligadas, issues, PRs, alertas e reuniões. Abre sozinho na primeira vez de cada dia.')],
    keys: [['Ctrl Shift H', t('Abrir o Hoje')]],
  },
  {
    open: () => setView('calendar'),
    sel: ['#nav-cal', '#calendar'],
    title: t('Calendário'),
    body: [t('Os lembretes de cada dia, de todas as áreas ou só da área escolhida. Clique num dia para ver e criar lembretes nele.')],
    keys: [['Ctrl Shift C', t('Abrir o calendário')]],
  },
  {
    open: () => reminderDialog({}),
    sel: [DIALOG],
    title: t('Lembretes'),
    body: [
      t('Um lembrete é uma tarefa com data, e o Windows avisa na hora, mesmo com o Morrow na bandeja. Ele também pode se repetir.'),
      t('Dá para escrever direto numa nota: “- [ ] Ligar para o cliente (@2030-01-31 09:00)”.'),
    ],
    keys: [['Ctrl Shift L', t('Novo lembrete')], ['Ctrl Alt L', t('Novo lembrete de qualquer programa')]],
  },
  {
    open: () => quickOpen(),
    sel: [DIALOG, '#btn-find'],
    title: t('Abrir e buscar notas'),
    body: [t('As notas são arquivos .md comuns nesta pasta, listados na barra lateral. Abra qualquer uma pelo nome; se ela não existir, é criada. A busca procura um texto em todas.')],
    keys: [['Ctrl P', t('Abrir nota pelo nome')], ['Ctrl N', t('Nova nota')], ['Ctrl Shift F', t('Buscar em todas as notas')]],
  },
  {
    when: () => !!noteToShow(),
    open: () => openFile(noteToShow()),
    sel: ['#modes', '#panes'],
    title: t('Escrever e ler'),
    body: [t('A nota é Markdown comum e salva sozinha enquanto você escreve. Troque entre editar, ler ou os dois lado a lado; no modo leitura, clique numa caixinha para marcar a tarefa.')],
    keys: [['Ctrl E', t('Editar ou ler')], ['Ctrl Shift E', t('Lado a lado')], ['F2', t('Renomear a nota')]],
  },
  {
    open: () => meetingsDialog(),
    sel: [DIALOG, '#nav-meetings'],
    title: t('Reuniões'),
    body: [t('Ligue o app em que você anota reuniões, como o Granola. Cada reunião vira uma nota na pasta do cliente certo, com o resumo e os próximos passos como tarefas.')],
  },
  {
    open: () => issuesDialog(),
    sel: [DIALOG, '#nav-issues'],
    title: t('Issues e PRs'),
    body: [t('Conecte o Jira, o Linear e o GitHub para ver as issues que são suas e os PRs que esperam por você, cada um na área do cliente. Só leitura: o Morrow nunca muda nada nesses apps.')],
  },
  {
    open: () => alertsDialog(),
    sel: [DIALOG, '#nav-alerts'],
    title: t('Produção'),
    body: [t('Conecte o Sentry e o Datadog para ver os alertas de produção de cada cliente. Eles aparecem primeiro no Hoje.')],
  },
  {
    open: () => claudeDialog(),
    sel: [DIALOG, '#nav-claude'],
    title: t('Claude'),
    body: [t('Deixe o Claude consultar e preencher as suas notas. Você escolhe, área por área, se ele não vê nada, só lê ou lê e escreve; todas começam desligadas.')],
  },
  {
    open: () => setView('agents'),
    sel: ['#nav-csessions', '#agents'],
    title: t('Sessões dos agentes'),
    body: [t('O que as sessões do Claude Code e do Codex deste computador estão fazendo, por cliente, e quais esperam por você. Só leitura e nada sai do computador; fica desligado até você ligar.')],
  },
  {
    open: () => setView('office'),
    sel: ['#nav-office', '#office'],
    title: t('Escritório'),
    body: [t('As mesmas sessões em pixel art: cada cliente vira uma sala e cada sessão, alguém trabalhando nela. Quem espera por você aparece com um balão.')],
    keys: [['Ctrl Shift O', t('Abrir o Escritório')]],
  },
  {
    open: () => aiDialog(),
    sel: [DIALOG, '#ai-dock'],
    title: t('Assistente'),
    body: [t('Peça um resumo do dia ou pergunte sobre as notas usando o seu plano do ChatGPT, sem chave de API. Nada é enviado sem você pedir, e cada área precisa ser liberada.')],
  },
  {
    open: () => themeDialog(),
    sel: [DIALOG, '#btn-theme'],
    title: t('Tema e idioma'),
    body: [t('Escolha o tema claro, o escuro ou uma paleta conhecida, e o idioma do app.')],
  },
  {
    open: 'back',
    title: t('Tudo pronto'),
    body: [
      t('Comece criando uma área para cada cliente, e depois ligue as conexões que você usa.'),
      t('Para ver este tour de novo, aperte Alt e use Ajuda › Ver o tour de novo.'),
    ],
  },
];

let cur = null;

// at startup: someone who already used Morrow before the tour existed does not get it on their own
export function tourSetup(data) {
  if (S.config.onboardingDone !== undefined) return;
  const returning = !!data.root || (S.config.recentRoots || []).length > 0;
  S.config.onboardingDone = returning;
  api.setConfig('onboardingDone', returning);
}

// after a notes folder opens: the first time, start the tour once nothing else is on screen
export function maybeStartTour(tries = 0) {
  if (S.config.onboardingDone !== false || cur || !S.root) return;
  const busy = !$('#welcome').classList.contains('hidden') || !$('#overlay').classList.contains('hidden');
  if (busy) {
    if (tries < 40) setTimeout(() => maybeStartTour(tries + 1), 750);
    return;
  }
  startTour();
}

export function startTour() {
  if (cur || !S.root) return;
  if (closeOverlay) closeOverlay();
  const layer = document.createElement('div');
  layer.className = 'tour';
  layer.innerHTML = `<svg class="tour-shade" aria-hidden="true"><defs><mask id="tour-holes"><rect width="100%" height="100%" fill="white"/><g class="tour-cut"></g></mask></defs><rect class="tour-dim" width="100%" height="100%" mask="url(#tour-holes)"/></svg>
    <div class="tour-rings" aria-hidden="true"></div>
    <div class="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
      <span class="tour-arrow" aria-hidden="true"></span>
      <div class="tour-scroll">
        <p class="tour-count"></p>
        <h2 id="tour-title"></h2>
        <div id="tour-body"></div>
      </div>
      <div class="tour-foot">
        <button class="linkish" data-act="skip"></button>
        <span class="tour-bar" aria-hidden="true"><i></i></span>
        <button class="btn" data-act="back">${t('Voltar')}</button>
        <button class="btn primary" data-act="next"></button>
      </div>
    </div>`;
  // the sidebar is where most steps point: show it for the tour if it was hidden
  const hadNoSidebar = document.body.classList.contains('no-sidebar');
  document.body.classList.remove('no-sidebar');
  document.body.classList.add('touring');
  document.body.appendChild(layer);
  cur = {
    i: 0, seq: 0, frame: 0, observed: [], list: steps().filter(s => !s.when || s.when()), layer, hadNoSidebar,
    prevFocus: document.activeElement, back: { view: S.view, file: S.file },
  };
  // dialogs repaint and screens load after they open: keep the light and the balloon on them
  cur.watch = new ResizeObserver(soon);
  cur.changes = new MutationObserver(soon);
  cur.changes.observe($('#overlay'), { childList: true, subtree: true });
  cur.changes.observe($('#main'), { childList: true, subtree: true });
  layer.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', soon);
  show(0);
}

// the window as it was before the tour (the note or screen that was open)
async function goBack() {
  if (closeOverlay) closeOverlay();
  const { view, file } = cur.back;
  if (file) {
    if (S.file !== file) await openFile(file);
    else if (S.view !== 'notes') setView('notes');
  } else {
    if (S.file) closeFile();
    setView(view && view !== 'notes' ? view : 'today');
  }
}

async function show(i) {
  const seq = ++cur.seq;
  const { list, layer } = cur;
  cur.i = i;
  const s = list[i];
  const last = i === list.length - 1;
  // what this step opens: a dialog replaces the one before, a screen stays until another step changes it
  try {
    if (closeOverlay) closeOverlay();
    if (s.open === 'back') await goBack();
    else if (s.open) await s.open();
  } catch (err) { console.error('tour', err); }
  if (!cur || seq !== cur.seq) return;
  layer.querySelector('.tour-count').textContent = t('Passo {n} de {total}', { n: i + 1, total: list.length });
  layer.querySelector('#tour-title').textContent = s.title;
  layer.querySelector('#tour-body').innerHTML = s.body.map(p => `<p>${esc(p)}</p>`).join('')
    + (s.keys ? `<ul class="tour-keys">${s.keys.map(([k, what]) => `<li><kbd>${esc(k)}</kbd><span>${esc(what)}</span></li>`).join('')}</ul>` : '');
  layer.querySelector('.tour-bar i').style.width = `${((i + 1) / list.length) * 100}%`;
  layer.querySelector('[data-act=skip]').textContent = last ? '' : t('Pular o tour');
  layer.querySelector('[data-act=skip]').hidden = last;
  layer.querySelector('[data-act=back]').hidden = i === 0;
  const next = layer.querySelector('[data-act=next]');
  next.textContent = i === 0 ? t('Começar') : last ? t('Terminar') : t('Próximo');
  layer.querySelector('.tour-scroll').scrollTop = 0;
  place();
  next.focus();
}

// the elements each selector of the step matches
function partsOf(s) {
  return (s.sel || []).map(q => [...document.querySelectorAll(q)].filter(el => !el.closest('.tour')));
}

// lights up the step's parts and puts the balloon next to the one it points at
function place() {
  const { layer, list, i } = cur;
  const s = list[i];
  const pad = 4;
  const vw = window.innerWidth, vh = window.innerHeight;
  const parts = partsOf(s);
  // observing fires once right away: only start over when the step's elements change
  const els = parts.flat();
  if (els.length !== cur.observed.length || els.some((el, k) => el !== cur.observed[k])) {
    cur.watch.disconnect();
    els.forEach(el => cur.watch.observe(el));
    cur.observed = els;
  }
  const holes = parts.map(els => {
    const box = unionRect(els.map(el => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }));
    if (!box) return null;
    // padded, and kept inside the window so the ring stays visible (a part outside it is not lit)
    const x = Math.max(box.x - pad, 2), y = Math.max(box.y - pad, 2);
    const w = Math.min(box.x + box.w + pad, vw - 2) - x, h = Math.min(box.y + box.h + pad, vh - 2) - y;
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  });
  const lit = holes.filter(Boolean);
  const radius = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--r-lg')) || 0;
  layer.querySelector('.tour-cut').innerHTML = lit.map(h => `<rect x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="${radius}" fill="black"/>`).join('');
  layer.querySelector('.tour-rings').innerHTML = lit.map(h => `<i style="left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px"></i>`).join('');
  const target = holes[s.at || 0] || null;
  const pop = layer.querySelector('.tour-pop');
  const at = placeBalloon(target, { w: pop.offsetWidth, h: pop.offsetHeight }, { w: vw, h: vh }, { avoid: lit.filter(h => h !== target) });
  pop.dataset.side = at.side;
  Object.assign(pop.style, { left: at.x + 'px', top: at.y + 'px' });
  const arrow = pop.querySelector('.tour-arrow');
  arrow.style.top = at.side === 'left' || at.side === 'right' ? at.arrow + 'px' : '';
  arrow.style.left = at.side === 'top' || at.side === 'bottom' ? at.arrow + 'px' : '';
}

function soon() {
  if (!cur || cur.frame) return;
  cur.frame = requestAnimationFrame(() => { if (cur) { cur.frame = 0; place(); } });
}

function go(d) {
  const i = cur.i + d;
  if (i < 0) return;
  if (i >= cur.list.length) { endTour(); return; }
  show(i);
}

function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'next') go(1);
  else if (b.dataset.act === 'back') go(-1);
  else if (b.dataset.act === 'skip') endTour();
}

// the tour owns the keyboard while it is open: app shortcuts and the open dialog wait until it closes
function onKey(e) {
  if (!cur) return;
  e.stopPropagation();
  const pop = cur.layer.querySelector('.tour-pop');
  if (e.key === 'Escape') { e.preventDefault(); endTour(); return; }
  if (e.ctrlKey || e.altKey || e.metaKey) { if (e.key !== 'Tab') e.preventDefault(); return; }
  if (e.key === 'ArrowRight') { e.preventDefault(); go(1); return; }
  if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); return; }
  if (e.key === 'Tab') {
    // keep focus inside the balloon
    const items = [...pop.querySelectorAll('button:not([hidden])')];
    if (!items.length) return;
    const at = items.indexOf(document.activeElement);
    const nextAt = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : (at < 0 || at === items.length - 1 ? 0 : at + 1);
    e.preventDefault();
    items[nextAt].focus();
    return;
  }
  // Enter and Space press the focused button; nothing else reaches the app behind the tour
  if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
}

export async function endTour() {
  if (!cur) return;
  const { layer, hadNoSidebar, prevFocus, frame, watch, changes } = cur;
  cur.seq++;
  cancelAnimationFrame(frame);
  watch.disconnect();
  changes.disconnect();
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('resize', soon);
  layer.remove();
  if (S.config.onboardingDone !== true) {
    S.config.onboardingDone = true;
    api.setConfig('onboardingDone', true);
  }
  try { await goBack(); } catch (err) { console.error('tour', err); }
  document.body.classList.remove('touring');
  if (hadNoSidebar) document.body.classList.add('no-sidebar');
  cur = null;
  if (prevFocus && prevFocus.focus && document.body.contains(prevFocus)) prevFocus.focus();
}
