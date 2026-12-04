// small dialog that asks for a name
import { t } from '../../core/i18n/index.js';
import { overlay } from './overlay.js';

export function askText(title, label, value) {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.className = 'dialog';
    box.innerHTML = `<h2></h2><input spellcheck="false"><div class="actions"><button class="btn" data-a="no">${t('Cancelar')}</button><button class="btn primary" data-a="ok">OK</button></div>`;
    box.querySelector('h2').textContent = title;
    const input = box.querySelector('input');
    input.placeholder = label;
    input.value = value || '';
    let result = null;
    const close = overlay(box, () => resolve(result));
    const ok = () => { result = input.value; close(); };
    box.querySelector('[data-a=ok]').onclick = ok;
    box.querySelector('[data-a=no]').onclick = () => close();
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); ok(); }
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    input.focus();
    input.select();
  });
}
