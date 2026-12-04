// update pill, update dialog and "Check for updates"
import DOMPurify from 'dompurify';
import { t } from '../../core/i18n/index.js';
import { overlay } from './overlay.js';
import { md } from '../editor/markdown.js';
import { save } from '../editor/save.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';

// ---------- atualização do app ----------
S.update = { state: 'idle' };
export function renderUpdate() {
  const b = $('#update-pill');
  const u = S.update || {};
  if (u.state === 'available') {
    b.hidden = false; b.className = 'update-pill ready';
    b.innerHTML = `${svg('<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z"/>', 13)}<span>${t('Nova versão {version}', { version: esc(u.version || '') })}</span>`;
    b.title = t('Há uma versão nova do Morrow. Clique para ver o que mudou.');
  } else if (u.state === 'downloading' || u.state === 'ready') {
    b.hidden = false; b.className = 'update-pill';
    b.innerHTML = `<i class="cs-spin"></i><span>${u.state === 'ready' ? t('Reiniciando…') : u.percent ? `${t('Atualizando')} · ${u.percent}%` : t('Atualizando…')}</span>`;
    b.title = t('Baixando a versão que você pediu');
  } else b.hidden = true;
}
export const fmtMB = n => (n ? `${Math.round(n / 1048576)} MB` : '');
export function updateDialog() {
  const u = S.update || {};
  if (u.state !== 'available') return;
  const box = document.createElement('div');
  box.className = 'dialog update-dialog';
  box.innerHTML = `<h2>${svg('<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z"/>', 18)} Morrow ${esc(u.version)}</h2>
    <p class="g-lead">${t('Você está na {version}. O que mudou:', { version: esc(u.current || '') })}</p>
    <div class="update-notes">${u.notes ? DOMPurify.sanitize(md.render(u.notes)) : `<p class="ai-muted">${t('Sem descrição.')}</p>`}</div>
    ${u.error ? `<p class="g-error">${esc(u.error)}</p>` : ''}
    <p class="update-fine">${u.size ? t('Ao clicar, o Morrow baixa a versão nova ({size}) do GitHub do projeto, fecha e abre de novo já atualizado. As suas notas não mudam.', { size: fmtMB(u.size) }) : t('Ao clicar, o Morrow baixa a versão nova do GitHub do projeto, fecha e abre de novo já atualizado. As suas notas não mudam.')}</p>
    <div class="actions"><span class="grow"></span><button class="btn" data-act="later">${t('Agora não')}</button><button class="btn primary" data-act="install">${t('Baixar e instalar')}</button></div>`;
  const close = overlay(box);
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'later') close();
    else if (a.dataset.act === 'install') { await save(); close(); api.updateInstall(); }
  });
}
$('#update-pill').onclick = () => updateDialog();

// "Check for updates" (About, Help menu, tray): asks GitHub now and says what it found.
// With a new version it opens the update dialog; the download still waits for "Download and install".
export async function checkForUpdates({ btn = null, line = null, close = null } = {}) {
  const say = msg => { if (line) line.textContent = msg; else toast(msg); };
  if (btn) { btn.disabled = true; btn.textContent = t('Procurando…'); }
  else toast(t('Procurando atualizações…'));
  const r = await api.updateCheck().catch(err => ({ ok: false, error: errMsg(err) }));
  if (btn) { btn.disabled = false; btn.textContent = t('Procurar atualizações'); }
  if (!r.ok) { say(t('Não deu para procurar atualizações: {error}', { error: r.error || t('erro desconhecido.') })); return; }
  if (r.available) {
    try { S.update = await api.updateStatus(); } catch { /* fica o que já se sabe */ }
    renderUpdate();
    if (S.update.state === 'available') { if (close) close(); updateDialog(); return; }
    say(t('Nova versão {version} encontrada.', { version: r.version }));
    return;
  }
  say(t('Você está na versão mais nova ({version}).', { version: r.current || '' }));
}
api.onUpdateStatus(u => {
  const was = (S.update || {}).state;
  S.update = { ...(S.update || {}), ...u };
  renderUpdate();
  if (u.state === 'available' && was !== 'available') toast(t('Nova versão do Morrow: {version}. Veja o que mudou no rodapé.', { version: u.version }));
  if (u.state === 'available' && u.error && was === 'downloading') toast(t('Não deu para baixar a atualização: {error}', { error: u.error }));
});
api.updateStatus().then(u => { S.update = u; renderUpdate(); }).catch(() => {});
