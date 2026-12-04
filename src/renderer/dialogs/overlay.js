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
  const stopEdges = watchEdges(el);
  const close = () => {
    stopEdges();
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

// Scroll edges of a tall dialog: .more-below on the dialog while content continues under its pinned footer,
// .more-above on a .dialog-body scrolled away from the top. app.css turns both into dividers.
function watchEdges(box) {
  let frame = 0;
  const check = () => {
    frame = 0;
    let below = false;
    for (const el of [box, ...box.querySelectorAll('.dialog-body')]) {
      const room = el.scrollHeight - el.clientHeight;
      if (el !== box) el.classList.toggle('more-above', room > 1 && el.scrollTop > 1);
      if (room - el.scrollTop > 1) below = true;
    }
    box.classList.toggle('more-below', below);
  };
  const soon = () => { if (!frame) frame = requestAnimationFrame(check); };
  // the body's content can grow without the dialog changing size (it is already at its tallest)
  const sizes = new ResizeObserver(soon);
  const observeAll = () => { sizes.observe(box); box.querySelectorAll('.dialog-body > *').forEach(c => sizes.observe(c)); };
  // dialogs repaint through innerHTML; the classes set here are not watched, or check() would loop
  const changes = new MutationObserver(() => { observeAll(); soon(); });
  changes.observe(box, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  box.addEventListener('scroll', soon, { capture: true, passive: true });
  observeAll();
  soon();
  return () => { cancelAnimationFrame(frame); sizes.disconnect(); changes.disconnect(); box.removeEventListener('scroll', soon, { capture: true }); };
}
