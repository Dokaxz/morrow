// Limite do plano do ChatGPT lido pelo próprio Codex instalado no computador.
// O Morrow inicia o "codex app-server" (modo oficial do Codex para outros apps), pede
// "account/rateLimits/read" e fecha. Quem lê o limite é o Codex, com o login dele; o Morrow
// nunca abre nem copia as credenciais do Codex.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { t } from '../core/i18n/index.js';

// onde o Codex costuma ficar no Windows (app da loja, app desktop e CLI)
export function findCodex() {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const local = process.env.LOCALAPPDATA || '';
  const found = [];
  const add = p => { try { if (p && fs.statSync(p).isFile()) found.push({ p, t: fs.statSync(p).mtimeMs }); } catch { /* não existe */ } };
  try {
    const bin = path.join(local, 'OpenAI', 'Codex', 'bin');
    for (const d of fs.readdirSync(bin)) add(path.join(bin, d, 'codex.exe'));
  } catch { /* sem app desktop */ }
  add(path.join(home, '.codex', 'plugins', '.plugin-appserver', 'codex.exe'));
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    add(path.join(dir, 'codex.exe'));
    add(path.join(dir, 'codex'));
  }
  found.sort((a, b) => b.t - a.t);
  return found.length ? found[0].p : null;
}

const win = w => (w && w.usedPercent != null ? {
  used: Number(w.usedPercent),
  windowMinutes: w.windowDurationMins || null,
  resetsAt: w.resetsAt ? new Date(w.resetsAt * 1000).toISOString() : null,
} : null);

export function readCodexLimits(exe, { timeoutMs = 15000, version = '0' } = {}) {
  return new Promise((resolve, reject) => {
    let p;
    try { p = spawn(exe, ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); } catch (e) { reject(e); return; }
    let buf = '';
    let id = 0;
    const pending = new Map();
    const done = (err, val) => { clearTimeout(timer); try { p.kill(); } catch { /* já saiu */ } if (err) reject(err); else resolve(val); };
    const timer = setTimeout(() => done(new Error(t('O Codex não respondeu a tempo'))), timeoutMs);
    p.on('error', e => done(e));
    p.on('exit', code => { if (pending.size) done(new Error(t('O Codex fechou (código {code})', { code }))); });
    const send = (method, params) => new Promise(res => { const i = ++id; pending.set(i, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n'); });
    p.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        try { const m = JSON.parse(line); if (m.id && pending.has(m.id)) { const f = pending.get(m.id); pending.delete(m.id); f(m); } } catch { /* linha que não é JSON */ }
      }
    });
    (async () => {
      const init = await send('initialize', { clientInfo: { name: 'morrow', title: 'Morrow', version } });
      if (init.error) throw new Error(init.error.message || t('O Codex recusou a conexão'));
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'initialized' }) + '\n');
      const r = await send('account/rateLimits/read', {});
      if (r.error) throw new Error(r.error.message || t('O Codex não informou o limite'));
      const rl = (r.result && r.result.rateLimits) || {};
      return {
        planType: rl.planType || null,
        primary: win(rl.primary),
        secondary: win(rl.secondary),
        limitReached: !!rl.rateLimitReachedType,
        resetCredits: (r.result.rateLimitResetCredits && r.result.rateLimitResetCredits.availableCount) || 0,
      };
    })().then(v => done(null, v), e => done(e));
  });
}
