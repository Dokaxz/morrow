// "Conexões" in the sidebar folds away (the choice is kept). Folded, its title still shows the
// most urgent thing inside: a warning, or how many items need you.
import { t, tn } from '../../core/i18n/index.js';
import { $, api } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';

const CHEV = svg('<path d="m6 9 6 6 6-6"/>', 12);

function summary() {
  const el = $('#cnt-conns');
  if (!el) return;
  const box = $('#conns-items');
  if (!S.config.connsCollapsed) { el.className = 'cnt'; el.innerHTML = ''; return; }
  const warn = box.querySelector('.cs-warn');
  const hot = [...box.querySelectorAll('.cs-count.hot')].reduce((n, x) => n + (parseInt(x.textContent, 10) || 0), 0);
  el.className = 'cnt conn-state';
  el.innerHTML = (warn ? `<i class="cs-warn" title="${t('Uma conexão precisa de atenção')}">!</i>` : '')
    + (hot ? `<i class="cs-count hot" title="${tn(hot, '{n} item pede você', '{n} itens pedem você')}">${hot}</i>` : '');
}

export function applyConnsNav() {
  const folded = !!S.config.connsCollapsed;
  const btn = $('#conns-toggle');
  $('.nav-conns').classList.toggle('collapsed', folded);
  btn.setAttribute('aria-expanded', String(!folded));
  btn.title = folded ? t('Mostrar as conexões') : t('Esconder as conexões');
  summary();
}

$('#conns-toggle .nav-sec-chev').innerHTML = CHEV;
$('#conns-toggle').onclick = () => {
  S.config.connsCollapsed = !S.config.connsCollapsed;
  api.setConfig('connsCollapsed', S.config.connsCollapsed);
  applyConnsNav();
};
// the counters inside change on their own (sync, alerts): keep the folded summary in step
new MutationObserver(() => { if (S.config.connsCollapsed) summary(); })
  .observe($('#conns-items'), { childList: true, subtree: true, characterData: true });
