// IA opcional do Morrow com o plano do ChatGPT do usuário ("Continuar com o ChatGPT").
// Usa o fluxo oficial da OpenAI para apps de código aberto rodando no computador do usuário:
// registro dinâmico do app no primeiro login (client_id=dynamic_agent_client), PKCE, retorno em
// 127.0.0.1 e permissão "chatgpt.tokens.use.direct". Sem chave de API e sem segredo.
// Docs: https://developers.openai.com/siwc/token-sharing-open-source
// As credenciais ficam criptografadas pelo Windows (safeStorage). Nada é chamado sem o usuário pedir.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { secretStore } from './mcp-connection.js';
import { findCodex, readCodexLimits } from './codex-limits.js';
import { t, getLang } from '../core/i18n/index.js';

// MORROW_OPENAI_* só são usados nos testes locais (servidor falso)
const AUTH = (process.env.MORROW_OPENAI_AUTH || 'https://auth.openai.com').replace(/\/+$/, '');
const API = (process.env.MORROW_OPENAI_API || 'https://api.openai.com/v1').replace(/\/+$/, '');
const RESOURCE = 'https://api.openai.com/v1';
const SCOPES = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const PORTS = [1455, 47830, 47831, 47832];
export const USAGE_URL = 'https://chatgpt.com/#settings';

const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = () => b64url(crypto.randomBytes(32));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// erro com código para a tela decidir o que mostrar
const fail = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });
const cancelled = () => fail('cancelled', t('Login cancelado'), { cancelled: true });

export function createAI({ userData, safeStorage, openExternal, onStatus = () => {}, version = '0' }) {
  const store = secretStore(path.join(userData, 'ai-chatgpt.bin'), safeStorage);
  let auth = store.load(); // { client_id, email, sub, id_token, access_token, refresh_token, expires_at, scopes, model }
  let busy = null;
  let attempt = null; // the sign-in under way: { cancelled, srv }
  let refreshing = null;
  const save = () => store.save(auth);

  // identificador estável deste computador (opaco; não é credencial)
  const hostFile = path.join(userData, 'ai-host.json');
  function hostId() {
    try { const h = JSON.parse(fs.readFileSync(hostFile, 'utf8')).id; if (h) return h; } catch { /* primeira vez */ }
    const id = `urn:uuid:${crypto.randomUUID()}`;
    fs.mkdirSync(userData, { recursive: true });
    fs.writeFileSync(hostFile, JSON.stringify({ id }));
    return id;
  }

  const planEnabled = () => (auth.scopes || []).includes(PLAN_SCOPE);

  // ---------- uso: o que o Morrow gastou e os limites que você definiu ----------
  // A OpenAI não expõe o saldo do plano neste login; contamos os tokens de cada resposta
  // e, se a resposta trouxer os números do plano nos cabeçalhos, guardamos também.
  const usageFile = path.join(userData, 'ai-usage.json');
  const DEFAULT_LIMITS = { day: 200000, month: 4000000 }; // tokens; 0 = sem limite
  function loadUsage() {
    try { const u = JSON.parse(fs.readFileSync(usageFile, 'utf8')); return { days: {}, limits: { ...DEFAULT_LIMITS }, plan: null, ...u }; } catch { return { days: {}, limits: { ...DEFAULT_LIMITS }, plan: null }; }
  }
  function saveUsage(u) { fs.mkdirSync(userData, { recursive: true }); fs.writeFileSync(usageFile, JSON.stringify(u, null, 2)); }
  const pad = n => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function usageSummary() {
    const u = loadUsage();
    const today = u.days[dayKey()] || { tokens: 0, requests: 0 };
    const month = dayKey().slice(0, 7);
    const m = Object.entries(u.days).filter(([k]) => k.startsWith(month)).reduce((a, [, v]) => ({ tokens: a.tokens + (v.tokens || 0), requests: a.requests + (v.requests || 0) }), { tokens: 0, requests: 0 });
    const plan = u.plan && Date.now() - new Date(u.plan.at).getTime() < 6 * 3600e3 ? u.plan : null;
    return { today, month: m, limits: u.limits, plan, probe: u.probe || null };
  }
  function recordUsage(usage) {
    const u = loadUsage();
    const k = dayKey();
    const d = u.days[k] || { tokens: 0, requests: 0, input: 0, output: 0 };
    const input = (usage && (usage.input_tokens || usage.prompt_tokens)) || 0;
    const output = (usage && (usage.output_tokens || usage.completion_tokens)) || 0;
    d.input += input; d.output += output; d.tokens += (usage && usage.total_tokens) || input + output; d.requests += 1;
    u.days[k] = d;
    // guarda só os últimos 400 dias
    for (const key of Object.keys(u.days).sort().slice(0, -400)) delete u.days[key];
    saveUsage(u);
  }
  // números do plano, se vierem nos cabeçalhos da resposta (ex.: janela de 5 h e semanal)
  function recordPlanHeaders(headers) {
    const h = {};
    headers.forEach((v, k) => { if (/ratelimit|rate-limit|usage|codex|limit/i.test(k) && !/authorization|cookie/i.test(k)) h[k.toLowerCase()] = v; });
    if (!Object.keys(h).length) return;
    const num = k => (h[k] != null && h[k] !== '' && !isNaN(+h[k]) ? +h[k] : null);
    const win = p => {
      const used = num(`x-codex-${p}-used-percent`);
      if (used == null) return null;
      const mins = num(`x-codex-${p}-window-minutes`);
      const after = num(`x-codex-${p}-reset-after-seconds`);
      const at = num(`x-codex-${p}-reset-at`);
      return { used, windowMinutes: mins, resetsAt: at ? new Date(at * 1000).toISOString() : after != null ? new Date(Date.now() + after * 1000).toISOString() : null };
    };
    const primary = win('primary'), secondary = win('secondary');
    if (!primary && !secondary) return;
    recordPlan({ primary, secondary, source: 'cabeçalhos da resposta' });
  }
  function recordPlan({ primary, secondary, source, planType = null }) {
    const u = loadUsage();
    u.plan = { at: new Date().toISOString(), primary, secondary, source, planType: planType || (u.plan && u.plan.planType) || null };
    saveUsage(u);
  }
  // evento "codex.rate_limits" que pode chegar no meio da resposta
  function recordPlanEvent(ev) {
    const w = x => (x && x.used_percent != null ? { used: Number(x.used_percent), windowMinutes: x.window_minutes || null, resetsAt: x.reset_at ? new Date(x.reset_at * 1000).toISOString() : null } : null);
    const r = ev.rate_limits || {};
    const primary = w(r.primary), secondary = w(r.secondary);
    if (primary || secondary) recordPlan({ primary, secondary, source: 'resposta do ChatGPT', planType: ev.plan_type || null });
  }
  // lê o painel de uso do ChatGPT (janela de 5 h e semanal), no máximo a cada 5 min
  let lastProbe = 0;
  // limite do plano pelo Codex instalado (codex app-server), no máximo a cada 5 min
  async function refreshPlan({ force = false } = {}) {
    if (!force && Date.now() - lastProbe < 5 * 60 * 1000) return usageSummary();
    lastProbe = Date.now();
    let probe;
    const exe = process.env.MORROW_CODEX_EXE || findCodex();
    if (!exe) probe = { ok: false, reason: 'no_codex', at: new Date().toISOString() };
    else {
      try {
        const r = await readCodexLimits(exe, { version });
        if (r.primary || r.secondary) {
          recordPlan({ primary: r.primary, secondary: r.secondary, source: 'Codex', planType: r.planType });
          probe = { ok: true, at: new Date().toISOString() };
        } else probe = { ok: false, reason: 'no_data', at: new Date().toISOString() };
      } catch (e) {
        probe = { ok: false, reason: 'error', error: String(e.message || e).slice(0, 120), at: new Date().toISOString() };
      }
    }
    const u = loadUsage();
    u.probe = probe;
    saveUsage(u);
    emit({});
    return usageSummary();
  }
  function setLimits({ day, month }) {
    const u = loadUsage();
    const clean = v => Math.max(0, Math.round(Number(v) || 0));
    u.limits = { day: clean(day), month: clean(month) };
    saveUsage(u);
    emit({});
    return status();
  }
  const status = () => ({
    connected: !!auth.refresh_token,
    email: auth.email || null,
    plan: planEnabled(),
    model: auth.model || null,
    models: auth.models || [], // última lista recebida, para o seletor abrir completo mesmo sem rede
    welcomed: !!auth.welcomed,
    busy,
    usageUrl: USAGE_URL,
    usage: usageSummary(),
  });
  const emit = patch => { if (patch && 'busy' in patch) busy = patch.busy; try { onStatus(status()); } catch { /* janela fechada */ } };

  // ---------- login ----------
  function listen(expectedState) {
    return new Promise((resolve, reject) => {
      const tryPort = i => {
        if (i >= PORTS.length) { reject(fail('port', t('Não consegui abrir uma porta local para o login'))); return; }
        let done;
        const result = new Promise((res, rej) => { done = { res, rej }; });
        const server = http.createServer((req, res) => {
          const u = new URL(req.url, 'http://127.0.0.1');
          if (u.pathname !== '/auth/callback') { res.writeHead(404).end(); return; }
          const okState = u.searchParams.get('state') === expectedState;
          const err = u.searchParams.get('error');
          const code = u.searchParams.get('code');
          const ok = okState && code && !err;
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<!doctype html><html lang="${getLang()}"><meta charset="utf-8"><title>Morrow</title><body style="font-family:Segoe UI,sans-serif;background:#1b1b1f;color:#e7e5e0;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>${ok ? t('Pronto! O ChatGPT está conectado ao Morrow.') : t('O login não foi concluído.')}</h2><p style="color:#a29e97">${ok ? t('Pode fechar esta aba e voltar para o Morrow.') : t('Volte para o Morrow e tente de novo.')}</p></div>`);
          if (!okState) done.rej(fail('state', t('O retorno do login não confere. Tente de novo.')));
          else if (err) done.rej(fail(err, err === 'access_denied' ? t('Você não autorizou o Morrow no ChatGPT.') : (u.searchParams.get('error_description') || err)));
          else if (!code) done.rej(fail('no_code', t('O ChatGPT não devolveu o código de login.')));
          else done.res({ code, clientId: u.searchParams.get('client_id') });
        });
        server.once('error', () => tryPort(i + 1));
        server.listen(PORTS[i], '127.0.0.1', () => {
          const timer = setTimeout(() => done.rej(fail('timeout', t('O login demorou demais. Tente de novo.'))), 5 * 60 * 1000);
          const close = () => { clearTimeout(timer); server.close(); };
          const out = result.finally(close);
          out.catch(() => {}); // a cancel before anyone waits is not an unhandled rejection
          resolve({ port: PORTS[i], result: out, close, cancel: () => done.rej(cancelled()) });
        });
      };
      tryPort(0);
    });
  }

  async function postForm(url, fields) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': `Morrow/${version}` }, body: new URLSearchParams(fields).toString() });
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch { /* corpo não JSON */ }
    return { status: res.status, ok: res.ok, json, text };
  }

  // valida o ID token: assinatura RS256 pelo JWKS da OpenAI, emissor, público, validade e nonce
  let jwksCache = null;
  async function verifyIdToken(idToken, clientId, nonce) {
    const [h, p, s] = String(idToken || '').split('.');
    if (!h || !p || !s) throw fail('id_token', t('O ChatGPT devolveu um login inválido.'));
    const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'));
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (header.alg !== 'RS256') throw fail('id_token', t('Assinatura do login em formato inesperado.'));
    if (!jwksCache || !jwksCache.keys.some(k => k.kid === header.kid)) {
      const r = await fetch(`${AUTH}/.well-known/jwks.json`);
      jwksCache = await r.json();
    }
    const jwk = (jwksCache.keys || []).find(k => k.kid === header.kid) || (jwksCache.keys || [])[0];
    if (!jwk) throw fail('id_token', t('Não achei a chave para conferir o login.'));
    const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const valid = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'));
    if (!valid) throw fail('id_token', t('A assinatura do login não confere.'));
    const now = Date.now() / 1000;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== AUTH) throw fail('id_token', t('O login veio de um emissor inesperado.'));
    if (!aud.includes(clientId)) throw fail('id_token', t('O login não é deste app.'));
    if (claims.exp && claims.exp < now - 60) throw fail('id_token', t('O login expirou. Tente de novo.'));
    if (nonce && claims.nonce !== nonce) throw fail('id_token', t('O retorno do login não confere. Tente de novo.'));
    return claims;
  }

  async function connect() {
    if (busy === 'login') throw fail('busy', t('O login já está aberto no navegador.'));
    emit({ busy: 'login' });
    const state = rand(), nonce = rand(), verifier = rand();
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const run = { cancelled: false, srv: null };
    attempt = run;
    const stop = () => { if (run.cancelled) throw cancelled(); };
    let srv;
    try {
      srv = run.srv = await listen(state);
      stop();
      const redirect = `http://127.0.0.1:${srv.port}/auth/callback`;
      const firstTime = !auth.client_id;
      const q = new URLSearchParams({
        client_id: auth.client_id || 'dynamic_agent_client',
        ext_agent_host_id: hostId(),
        response_type: 'code',
        redirect_uri: redirect,
        scope: SCOPES,
        resource: RESOURCE,
        state, nonce,
        code_challenge_method: 'S256',
        code_challenge: challenge,
      });
      if (firstTime) q.set('agent_name_hint', 'Morrow');
      if (auth.id_token) q.set('id_token_hint', auth.id_token);
      if (auth.email) q.set('login_hint', auth.email);
      openExternal(`${AUTH}/api/accounts/authorize?${q.toString()}`);
      const { code, clientId: issued } = await srv.result;
      stop();
      let clientId = auth.client_id;
      if (firstTime) {
        if (!issued || issued === 'dynamic_agent_client') throw fail('registration', t('O ChatGPT não concluiu o registro do Morrow. Tente de novo.'));
        clientId = issued;
      } else if (issued && issued !== auth.client_id) {
        throw fail('registration', t('O ChatGPT devolveu outro registro do app. Tente de novo.'));
      }
      const tok = await postForm(`${AUTH}/api/accounts/oauth/token`, { grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: redirect, resource: RESOURCE });
      if (!tok.ok || !tok.json.access_token) throw fail(tok.json.error || 'token', tok.json.error_description || t('O ChatGPT recusou o login. Tente de novo.'));
      stop();
      const claims = await verifyIdToken(tok.json.id_token, clientId, nonce);
      stop(); // cancelled while the tokens were on their way: none of it is kept
      if (auth.sub && auth.client_id === clientId && claims.sub !== auth.sub) throw fail('account', t('Você entrou com outra conta do ChatGPT. Saia do ChatGPT no navegador e tente de novo.'));
      auth = {
        ...auth,
        client_id: clientId,
        sub: claims.sub,
        email: claims.email || auth.email || null,
        id_token: tok.json.id_token,
        access_token: tok.json.access_token,
        refresh_token: tok.json.refresh_token || auth.refresh_token,
        expires_at: Date.now() + (tok.json.expires_in || 3600) * 1000,
        scopes: String(tok.json.scope || '').split(/\s+/).filter(Boolean),
        account_id: ((claims['https://api.openai.com/auth'] || {}).chatgpt_account_id) || auth.account_id || null,
      };
      save();
      refreshPlan({ force: true }).catch(() => {});
      emit({ busy: null });
      return status();
    } catch (e) {
      if (attempt === run) emit({ busy: null });
      throw run.cancelled ? cancelled() : e;
    } finally {
      if (srv) srv.close();
      if (attempt === run) attempt = null;
    }
  }

  // Cancel button while the browser sign-in is open: closes the local callback server at once
  function cancelLogin() {
    if (attempt) {
      attempt.cancelled = true;
      if (attempt.srv) attempt.srv.cancel();
      attempt = null;
    }
    emit({ busy: null });
    return status();
  }

  // renova o acesso perto do fim (o acesso dura 1 h; a renovação, 30 dias e se renova junto)
  async function accessToken() {
    if (!auth.refresh_token) throw fail('not_connected', t('Conecte o ChatGPT primeiro.'));
    if (auth.access_token && auth.expires_at - Date.now() > 2 * 60 * 1000) return auth.access_token;
    if (!refreshing) {
      refreshing = (async () => {
        const r = await postForm(`${AUTH}/api/accounts/oauth/token`, { grant_type: 'refresh_token', client_id: auth.client_id, refresh_token: auth.refresh_token, resource: RESOURCE });
        if (!r.ok || !r.json.access_token) {
          if (r.status >= 400 && r.status < 500) {
            delete auth.access_token; delete auth.refresh_token; save(); emit({});
            throw fail('session_ended', t('O acesso ao ChatGPT acabou ou foi desconectado. Conecte de novo.'));
          }
          throw fail('refresh', t('Não consegui renovar o acesso ao ChatGPT agora. Tente de novo em instantes.'));
        }
        auth.access_token = r.json.access_token;
        if (r.json.refresh_token) auth.refresh_token = r.json.refresh_token;
        auth.expires_at = Date.now() + (r.json.expires_in || 3600) * 1000;
        if (r.json.scope) auth.scopes = String(r.json.scope).split(/\s+/).filter(Boolean);
        save();
      })().finally(() => { refreshing = null; });
    }
    await refreshing;
    return auth.access_token;
  }

  async function disconnect() {
    if (auth.refresh_token && auth.client_id) {
      try { await postForm(`${AUTH}/api/accounts/oauth/revoke`, { token: auth.refresh_token, token_type_hint: 'refresh_token', client_id: auth.client_id }); } catch { /* sem rede: limpa assim mesmo */ }
    }
    // mantém o registro do app (client_id) e a conta para o próximo login
    auth = { client_id: auth.client_id, email: auth.email, sub: auth.sub, model: auth.model, models: auth.models, welcomed: auth.welcomed };
    save();
    emit({});
    return status();
  }

  // ---------- modelos ----------
  async function models() {
    const token = await accessToken();
    const r = await fetch(`${API}/models`, { headers: { Authorization: `Bearer ${token}` } });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw apiError(r.status, json);
    const list = (json.models || json.data || []).filter(m => !m.visibility || m.visibility === 'list').map(m => ({ slug: m.slug || m.id, name: m.display_name || m.slug || m.id })).filter(m => m.slug);
    if (list.length) auth.models = list;
    if (!auth.model && list[0]) auth.model = list[0].slug;
    if (list.length) { save(); emit({}); }
    return list;
  }
  function setModel(slug) { auth.model = String(slug || '') || null; save(); emit({}); return status(); }
  function setWelcomed() { auth.welcomed = true; save(); emit({}); return status(); }

  function apiError(httpStatus, body) {
    const e = (body && body.error) || {};
    const code = e.code || (httpStatus === 401 ? 'unauthorized' : httpStatus === 403 ? 'forbidden' : httpStatus === 503 ? 'unavailable' : 'http_' + httpStatus);
    const msgs = {
      subscription_sharing_usage_limit_exceeded: t('Você chegou ao limite de uso do ChatGPT para o Morrow (do plano ou deste app).'),
      subscription_sharing_user_not_eligible: t('O seu plano ou workspace do ChatGPT não permite usar o plano neste app.'),
      subscription_sharing_usage_unavailable: t('O ChatGPT não conseguiu conferir o seu uso agora. Tente de novo em instantes.'),
      subscription_sharing_user_unavailable: t('O ChatGPT está indisponível agora. Tente de novo em instantes.'),
      subscription_sharing_invalid_user: t('O ChatGPT não reconheceu a sua conta. Conecte de novo.'),
      unauthorized: t('O ChatGPT não aceitou o acesso. Conecte de novo.'),
      forbidden: t('O ChatGPT bloqueou o pedido (região ou permissão).'),
      unavailable: t('O uso do plano do ChatGPT está indisponível agora. Tente de novo em instantes.'),
    };
    return fail(code, msgs[code] || e.message || (body && body.detail) || t('O ChatGPT respondeu {status}.', { status: httpStatus }), { limit: code === 'subscription_sharing_usage_limit_exceeded' });
  }

  // ---------- respostas (Responses API em streaming) ----------
  // instructions: orientação do app; input: texto do usuário com o contexto montado pelo Morrow.
  async function ask({ instructions, input, onDelta = () => {} }) {
    if (!planEnabled()) throw fail('plan_disabled', t('O Morrow não tem permissão para usar o seu plano do ChatGPT. Conecte de novo e autorize o uso do plano.'));
    const token = await accessToken();
    if (!auth.model) await models().catch(() => {});
    const body = {
      model: auth.model || 'gpt-5',
      instructions,
      input: [{ role: 'user', content: input }],
      store: false,
      stream: true,
    };
    const res = await fetch(`${API}/responses`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'text/event-stream', 'User-Agent': `Morrow/${version}` }, body: JSON.stringify(body) });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) { auth.expires_at = 0; save(); }
      throw apiError(res.status, json);
    }
    try { recordPlanHeaders(res.headers); } catch { /* informativo */ }
    let text = '', completed = false, buffer = '', usage = null;
    const decoder = new TextDecoder();
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let i;
      while ((i = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
        if (!data || data === '[DONE]') continue;
        let ev;
        try { ev = JSON.parse(data); } catch { continue; }
        if (ev.type === 'response.output_text.delta' && ev.delta) { text += ev.delta; onDelta(ev.delta); }
        else if (ev.type === 'response.completed') { completed = true; usage = ev.response && ev.response.usage; }
        else if (ev.type === 'codex.rate_limits') { try { recordPlanEvent(ev); } catch { /* informativo */ } }
        else if (ev.type === 'response.failed' || ev.type === 'error') {
          const err = (ev.response && ev.response.error) || ev.error || ev;
          throw apiError(429, { error: err });
        } else if (ev.type === 'response.incomplete') {
          throw fail('incomplete', t('A resposta do ChatGPT veio incompleta. Tente de novo.'), { partial: text });
        }
      }
    }
    if (!completed) throw fail('interrupted', t('A resposta do ChatGPT foi interrompida. Tente de novo.'), { partial: text });
    try { recordUsage(usage); } catch { /* informativo */ }
    emit({});
    refreshPlan().catch(() => {});
    return text;
  }

  return { status, connect, cancelLogin, disconnect, models, setModel, setWelcomed, setLimits, refreshPlan, ask, usageUrl: USAGE_URL };
}
