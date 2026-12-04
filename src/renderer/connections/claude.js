// Claude (MCP): the areas Claude can read or fill in, connecting Claude Code and what it changed
import { t, tn } from '../../core/i18n/index.js';
import { areaMark } from '../areas/areas.js';
import { aiKey, areaName } from '../assistant/state.js';
import { navConn } from './meetings.js';
import { overlay } from '../dialogs/overlay.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { ICO_CLAUDE, svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openFile } from '../notes/open.js';
import { noteName } from '../reminders/data.js';
import { ago } from '../views/today.js';

S.claude = { code: false, installed: false, access: {}, history: [] };
const groups = () => [...S.areas, null];
const levelOf = g => S.claude.access[aiKey(g)] || 'off';

export function renderClaudeNav() {
  const el = $('#cnt-claude');
  const n = S.root ? groups().filter(g => levelOf(g) !== 'off').length : 0;
  if (!S.claude.code || S.claude.code === 'old') { navConn(el, { error: S.claude.code === 'old' }); return; }
  el.className = 'cnt conn-state';
  el.innerHTML = `<i class="cs-count" title="${esc(tn(n, '{n} área liberada', '{n} áreas liberadas'))}">${n}</i>`;
}
export async function loadClaude() {
  try { S.claude = await api.claudeStatus(); } catch { /* shows as not connected */ }
  renderClaudeNav();
}

const WHAT = () => ({
  create_note: t('criou a nota'),
  append_to_note: t('escreveu na nota'),
  add_to_daily: t('escreveu no diário'),
  edit_note: t('editou a nota'),
  add_task: t('adicionou a tarefa'),
  add_reminder: t('marcou o lembrete'),
  complete_task: t('concluiu a tarefa'),
});

export function claudeDialog() {
  if (!S.root) return;
  const box = document.createElement('div');
  box.className = 'dialog meetings-dialog claude-dialog';
  let busy = false;
  let error = '';
  const paint = () => {
    const c = S.claude;
    const on = c.code === 'ok';
    const line = on ? t('Conectado') : c.code === 'old' ? t('Aponta para outra instalação do Morrow') : c.installed ? t('Não conectado') : t('Claude Code não encontrado');
    const btn = on ? '' : c.installed ? `<button class="btn primary small" data-act="connect"${busy ? ' disabled' : ''}>${c.code === 'old' ? t('Conectar de novo') : t('Conectar')}</button>` : '';
    const what = WHAT();
    const levels = [['off', t('Desligada')], ['read', t('Só ler')], ['write', t('Ler e escrever')]];
    box.innerHTML = `<h2>${svg(ICO_CLAUDE, 18)} Claude</h2>
      <p class="g-lead">${t('O seu Claude consulta as notas e preenche tarefas, lembretes e notas sozinho, nas áreas que você liberar. Funciona mesmo com o Morrow fechado.')}</p>
      <div class="src-list dialog-body">
        <section class="src-card${on ? ' on' : ''}">
          <header><div class="src-id"><b>Claude Code</b><span class="${on ? 'ok' : ''}">${line}</span></div><div class="src-btns">${btn}</div></header>
          <p class="src-foot">${on ? t('Vale para as próximas conversas do Claude Code. As que já estão abertas precisam ser reiniciadas.') : t('Para o Claude Desktop, o Cursor e outros apps, copie a configuração e cole no arquivo de servidores MCP do app.')}</p>
          ${error ? `<p class="g-error">${esc(error)}</p>` : ''}
          <div class="claude-links"><button class="linkish" data-act="copy">${t('Copiar a configuração')}</button>${c.code ? `<button class="linkish" data-act="disconnect"${busy ? ' disabled' : ''}>${t('Desconectar o {service}', { service: 'Claude Code' })}</button>` : ''}</div>
        </section>
        <section class="src-card">
          <div class="ai-sec-t">${t('O que o Claude pode fazer em cada área')}</div>
          <div class="claude-areas">${groups().map(g => `<label class="claude-area"><span>${g ? areaMark(g, 'mark conn-mark') : ''}${esc(areaName(g))}</span><select data-area="${esc(aiKey(g))}">${levels.map(([v, l]) => `<option value="${v}"${levelOf(g) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`).join('')}</div>
          <p class="src-foot">${t('Todas começam desligadas. O que o Claude lê de uma área vai para a Anthropic: confira o contrato do cliente (NDA) antes de liberar. Ele nunca apaga, move ou renomeia notas.')}</p>
        </section>
        ${c.history.length ? `<section class="src-card">
          <div class="ai-sec-t">${t('O que o Claude mudou')}</div>
          <ul class="claude-log">${c.history.map((h, i) => `<li><button data-open="${i}"${h.before ? ` title="${esc(t('Antes: {text}', { text: h.before }))}"` : ''}><b>${esc(noteName(h.file))}</b><span>${esc(what[h.tool] || h.tool)}: ${esc(h.summary)}</span><em>${esc(ago(new Date(h.at).getTime()))}</em></button></li>`).join('')}</ul>
        </section>` : ''}
      </div>
      <div class="actions"><span class="src-legal">${t('Os nomes e logos identificam as integrações; o Morrow não tem vínculo com esses apps.')}</span><button class="btn" data-act="close">${t('Fechar')}</button></div>`;
  };
  paint();
  const close = overlay(box);
  loadClaude().then(paint);
  box.addEventListener('change', async e => {
    const key = e.target.dataset.area;
    if (key == null) return;
    try { S.claude = await api.claudeSetAccess(key, e.target.value); } catch (err) { toast(errMsg(err)); }
    renderClaudeNav();
  });
  box.addEventListener('click', async e => {
    const row = e.target.closest('[data-open]');
    if (row) { const h = S.claude.history[+row.dataset.open]; close(); openFile(h.file); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') { close(); return; }
    if (act === 'copy') { await api.claudeCopyConfig(); toast(t('Configuração copiada')); return; }
    if (act === 'disconnect') {
      const ok = await api.confirm(t('Desconectar o {service}?', { service: 'Claude Code' }), t('O Claude deixa de ver e preencher as notas. O que ele já escreveu continua.'), t('Desconectar'));
      if (!ok) return;
    }
    busy = true; error = ''; paint();
    const r = act === 'connect' ? await api.claudeConnect() : await api.claudeDisconnect();
    busy = false;
    if (r.ok) S.claude = r; else error = r.error;
    paint();
    renderClaudeNav();
  });
}
