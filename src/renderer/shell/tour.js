// First-run tour: a spotlight on each part of the window and a balloon that says what it is for.
// Shown once, after the notes folder is chosen (config.onboardingDone); Help › See the tour again replays it.
import { t } from '../../core/i18n/index.js';
import tourCore from '../../core/tour.js';
import { closeOverlay } from '../dialogs/overlay.js';
import { $, api, esc } from '../lib/dom.js';
import { S } from '../lib/state.js';

const { placeBalloon, unionRect } = tourCore;

// sel: selectors of the elements to highlight, all matches count (none = centered balloon); keys: [shortcut, what it does]
const steps = () => [
  {
    title: t('Boas-vindas ao Morrow'),
    body: [
      t('O Morrow guarda notas, tarefas e lembretes separados por cliente, e junta num lugar o que você acompanha em outros apps.'),
      t('Este tour mostra cada parte da tela em um minuto. Dá para pular agora e rever depois.'),
    ],
  },
  {
    sel: ['#rail .area-btn'],
    title: t('Áreas'),
    body: [
      t('Cada área é uma pasta de notas com nome e cor próprios: crie uma para cada cliente ou projeto, e uma Pessoal. Lembretes, tarefas e conexões ficam separados por área.'),
      t('Clique no + para criar uma área; o botão de cima mostra todas juntas.'),
    ],
    keys: [['Alt 1…9', t('Trocar de área')], ['Alt 0', t('Todas as áreas')]],
  },
  {
    sel: ['#btn-find', '#btn-new-note'],
    title: t('Notas e busca'),
    body: [t('As notas são arquivos .md comuns nesta pasta, listados na barra lateral. Abra qualquer uma pelo nome ou procure um texto em todas.')],
    keys: [['Ctrl P', t('Abrir nota pelo nome')], ['Ctrl N', t('Nova nota')], ['Ctrl Shift F', t('Buscar em todas as notas')]],
  },
  {
    sel: ['#nav-today'],
    title: t('Hoje'),
    body: [t('O resumo do dia por cliente: o que está atrasado, os lembretes e tarefas de hoje e, se as conexões estiverem ligadas, issues, PRs e alertas. Abre sozinho na primeira vez de cada dia.')],
    keys: [['Ctrl Shift H', t('Abrir o Hoje')]],
  },
  {
    sel: ['#nav-cal'],
    title: t('Calendário e lembretes'),
    body: [t('Toda tarefa com data numa nota vira lembrete, e o Windows avisa na hora. O calendário mostra os lembretes de cada dia.')],
    keys: [['Ctrl Shift L', t('Novo lembrete')], ['Ctrl Alt L', t('Novo lembrete de qualquer programa')], ['Ctrl Shift C', t('Abrir o calendário')]],
  },
  {
    sel: ['#nav-meetings', '#nav-issues', '#nav-alerts'],
    title: t('Conexões'),
    body: [
      t('Traga para o Morrow, só para ler, o que está em outros apps: reuniões do Granola, issues do Jira e do Linear, PRs do GitHub e alertas de produção do Sentry e do Datadog.'),
      t('Cada conexão é ligada à parte, quando você quiser. O Morrow nunca muda nada nesses apps.'),
    ],
  },
  {
    sel: ['#nav-claude'],
    title: t('Claude'),
    body: [t('Deixe o Claude consultar e preencher as suas notas. Você escolhe quais áreas ele pode ler ou editar, e todas começam desligadas.')],
  },
  {
    sel: ['#nav-csessions', '#nav-office'],
    title: t('Sessões dos agentes e Escritório'),
    body: [
      t('Veja o que as sessões do Claude Code e do Codex deste computador estão fazendo, por cliente, e quais esperam por você.'),
      t('No Escritório, cada cliente vira uma sala e cada sessão, alguém trabalhando nela. É só leitura e nada sai do computador.'),
    ],
  },
  {
    sel: ['#ai-dock'],
    title: t('Assistente'),
    body: [t('Peça um resumo do dia ou pergunte sobre as notas usando o seu plano do ChatGPT, sem chave de API. Nada é enviado sem você pedir, e cada área precisa ser liberada.')],
  },
  {
    sel: ['#btn-theme'],
    title: t('Tema e idioma'),
    body: [
      t('Escolha o tema claro, o escuro ou uma paleta conhecida, e o idioma do app.'),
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
  layer.innerHTML = `<div class="tour-spot" aria-hidden="true"></div>
    <div class="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
      <span class="tour-arrow" aria-hidden="true"></span>
      <div class="tour-scroll">
        <p class="tour-count"></p>
        <h2 id="tour-title"></h2>
        <div id="tour-body"></div>
      </div>
      <div class="tour-foot">
        <button class="linkish" data-act="skip"></button>
        <span class="tour-dots" aria-hidden="true"></span>
        <button class="btn" data-act="back">${t('Voltar')}</button>
        <button class="btn primary" data-act="next"></button>
      </div>
    </div>`;
  // the sidebar is where every step points: show it for the tour if it was hidden
  const hadNoSidebar = document.body.classList.contains('no-sidebar');
  document.body.classList.remove('no-sidebar');
  document.body.appendChild(layer);
  cur = { i: 0, list: steps(), layer, hadNoSidebar, prevFocus: document.activeElement, frame: 0 };
  layer.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', onResize);
  show(0);
}

function show(i) {
  const { list, layer } = cur;
  cur.i = i;
  const s = list[i];
  const last = i === list.length - 1;
  layer.querySelector('.tour-count').textContent = t('Passo {n} de {total}', { n: i + 1, total: list.length });
  layer.querySelector('#tour-title').textContent = s.title;
  layer.querySelector('#tour-body').innerHTML = s.body.map(p => `<p>${esc(p)}</p>`).join('')
    + (s.keys ? `<ul class="tour-keys">${s.keys.map(([k, what]) => `<li><kbd>${esc(k)}</kbd><span>${esc(what)}</span></li>`).join('')}</ul>` : '');
  layer.querySelector('.tour-dots').innerHTML = list.map((_, j) => `<i class="${j === i ? 'on' : j < i ? 'past' : ''}"></i>`).join('');
  layer.querySelector('[data-act=skip]').textContent = last ? '' : t('Pular o tour');
  layer.querySelector('[data-act=skip]').hidden = last;
  layer.querySelector('[data-act=back]').hidden = i === 0;
  const next = layer.querySelector('[data-act=next]');
  next.textContent = i === 0 ? t('Começar') : last ? t('Terminar') : t('Próximo');
  layer.querySelector('.tour-scroll').scrollTop = 0;
  place();
  next.focus();
}

// highlights the step's elements and puts the balloon next to them
function place() {
  const { layer, list, i } = cur;
  const s = list[i];
  const spot = layer.querySelector('.tour-spot');
  const pop = layer.querySelector('.tour-pop');
  const pad = 4;
  const box = s.sel ? unionRect(s.sel.flatMap(q => [...document.querySelectorAll(q)]).map(el => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  })) : null;
  const target = box && { x: Math.max(box.x - pad, 0), y: Math.max(box.y - pad, 0), w: box.w + 2 * pad, h: box.h + 2 * pad };
  layer.classList.toggle('no-spot', !target);
  if (target) Object.assign(spot.style, { left: target.x + 'px', top: target.y + 'px', width: target.w + 'px', height: target.h + 'px' });
  const at = placeBalloon(target, { w: pop.offsetWidth, h: pop.offsetHeight }, { w: window.innerWidth, h: window.innerHeight });
  pop.dataset.side = at.side;
  Object.assign(pop.style, { left: at.x + 'px', top: at.y + 'px' });
  const arrow = pop.querySelector('.tour-arrow');
  arrow.style.top = at.side === 'left' || at.side === 'right' ? at.arrow + 'px' : '';
  arrow.style.left = at.side === 'top' || at.side === 'bottom' ? at.arrow + 'px' : '';
}

function onResize() {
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

// the tour owns the keyboard while it is open: app shortcuts wait until it closes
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

export function endTour() {
  if (!cur) return;
  const { layer, hadNoSidebar, prevFocus, frame } = cur;
  cancelAnimationFrame(frame);
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('resize', onResize);
  layer.remove();
  if (hadNoSidebar) document.body.classList.add('no-sidebar');
  cur = null;
  if (S.config.onboardingDone !== true) {
    S.config.onboardingDone = true;
    api.setConfig('onboardingDone', true);
  }
  if (prevFocus && prevFocus.focus && document.body.contains(prevFocus)) prevFocus.focus();
}
