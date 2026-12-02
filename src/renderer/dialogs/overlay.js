// overlay(): shows any dialog over the app (Esc and click outside close it)
import { $ } from '../lib/dom.js';

// ---------------------------------------------------------------- paleta (abrir nota / buscar)
export let closeOverlay = null;
export function overlay(el, onClose) {
  const ov = $('#overlay');
  if (closeOverlay) closeOverlay();
  ov.innerHTML = '';
  ov.appendChild(el);
  ov.classList.remove('hidden');
  const prevFocus = document.activeElement;
  const close = () => {
    ov.classList.add('hidden');
    ov.innerHTML = '';
    closeOverlay = null;
    ov.onmousedown = null;
    ov.onkeydown = null;
    if (onClose) onClose();
    if (prevFocus && prevFocus.focus && document.body.contains(prevFocus)) prevFocus.focus();
  };
  ov.onmousedown = e => { if (e.target === ov) close(); };
  // Esc fecha qualquer diálogo (os que tratam o Esc por conta própria chamam preventDefault antes)
  ov.onkeydown = e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); } };
  closeOverlay = close;
  return close;
}
