// Conexão com um servidor MCP remoto com login OAuth no navegador (Granola, Jira, Linear...).
// O app se registra sozinho no servidor (registro dinâmico), o login usa PKCE e o retorno chega
// num servidor local em localhost. As credenciais ficam criptografadas pelo Windows (safeStorage).
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError, auth as sdkAuth } from '@modelcontextprotocol/sdk/client/auth.js';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { t, getLang } from '../core/i18n/index.js';

export const PORTS = [47823, 47824, 47825, 47826];

// A sign-in the person gave up on (the Cancel button): callers drop it quietly, with no error on screen.
export const cancelledError = () => Object.assign(new Error(t('Login cancelado')), { cancelled: true });
export const isCancelled = e => !!(e && e.cancelled);

export function secretStore(file, safeStorage) {
  return {
    load() {
      try {
        const buf = fs.readFileSync(file);
        const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
        return JSON.parse(json);
      } catch { return {}; }
    },
    save(obj) {
      const json = JSON.stringify(obj);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(json) : Buffer.from(json, 'utf8'));
    },
    remove() { try { fs.unlinkSync(file); } catch { /* já não existia */ } },
  };
}

// Pede só as permissões de leitura: o servidor anuncia todas (inclusive escrita e exclusão)
// e o SDK pediria todas. Filtra o anúncio para a lista que o Morrow precisa.
function scopedFetch(scopes) {
  if (!scopes) return undefined;
  return async (url, init) => {
    const res = await fetch(url, init);
    const u = String(url);
    if (res.status === 401) {
      const h = res.headers.get('www-authenticate');
      if (h && /scope=/.test(h)) {
        const headers = new Headers(res.headers);
        headers.set('www-authenticate', h.replace(/,?\s*scope="[^"]*"/, ''));
        return new Response(await res.text(), { status: res.status, statusText: res.statusText, headers });
      }
      return res;
    }
    if (res.ok && u.includes('/.well-known/oauth-protected-resource')) {
      try {
        const meta = await res.clone().json();
        const offered = meta.scopes_supported || [];
        const keep = offered.length ? offered.filter(s => scopes.includes(s)) : [];
        meta.scopes_supported = keep.length ? keep : scopes.filter(s => !offered.length || offered.includes(s));
        if (!meta.scopes_supported.length) delete meta.scopes_supported;
        return new Response(JSON.stringify(meta), { status: 200, headers: { 'content-type': 'application/json' } });
      } catch { return res; }
    }
    return res;
  };
}

function callbackPage(ok, service) {
  return `<!doctype html><html lang="${getLang()}"><meta charset="utf-8"><title>Morrow</title><body style="font-family:Segoe UI,sans-serif;background:#1b1b1f;color:#e7e5e0;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>${ok ? t('Pronto! O {service} está conectado.', { service }) : t('O login não foi concluído.')}</h2><p style="color:#a29e97">${ok ? t('Pode fechar esta aba e voltar para o Morrow.') : t('Volte para o Morrow e tente de novo.')}</p></div>`;
}

// servidor local só para receber o retorno do login
function listen(expectedState, service) {
  return new Promise((resolve, reject) => {
    const tryPort = i => {
      if (i >= PORTS.length) { reject(new Error(t('Não consegui abrir uma porta local para o login'))); return; }
      let done;
      const codePromise = new Promise((res, rej) => { done = { res, rej }; });
      const server = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://localhost');
        if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
        const code = u.searchParams.get('code');
        const ok = code && u.searchParams.get('state') === expectedState;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(callbackPage(ok, service));
        if (ok) done.res(code); else done.rej(new Error(u.searchParams.get('error_description') || u.searchParams.get('error') || t('Login cancelado')));
      });
      server.once('error', () => tryPort(i + 1));
      server.listen(PORTS[i], '127.0.0.1', () => {
        const timer = setTimeout(() => done.rej(new Error(t('O login demorou demais. Tente de novo.'))), 5 * 60 * 1000);
        const close = () => { clearTimeout(timer); server.close(); };
        const code = codePromise.finally(close);
        code.catch(() => {}); // a cancel before anyone waits for the code is not an unhandled rejection
        resolve({ port: PORTS[i], code, close, cancel: () => done.rej(cancelledError()) });
      });
    };
    tryPort(0);
  });
}

export const isAuthError = e => e instanceof UnauthorizedError || /unauthori[sz]ed|401|invalid_grant|invalid_token/i.test(String(e && e.message));
// A server that takes the request but whose tool says the sign-in no longer works (the Atlassian one answers
// {"error":true,"message":"Authentication failed: ...401...","statusCode":401} inside a normal reply)
export const isToolAuthError = text => /"statusCode"\s*:\s*401\b|authentication failed|invalid[_ ]token|token (has )?expired/i.test(String(text || ''));

/**
 * servers: lista de URLs tentadas em ordem no login (a que funcionar fica guardada).
 * store: { load, save } das credenciais. scopes: permissões pedidas (opcional).
 */
export function createMcpConnection({ service, servers, store, openExternal, version = '0', scopes = null, askScope = true, testAuth = null }) {
  let auth = testAuth || store.load();
  const save = () => { if (!testAuth) store.save(auth); };
  const serverUrl = () => new URL(auth.server || servers[0]);
  let attempt = null; // the sign-in under way: { cancelled, srv, before }

  // run: the sign-in this provider belongs to; once it is cancelled, nothing it receives is kept
  // silent: only renews the access in the background; never opens the browser nor keeps a half sign-in
  function provider(port, expectedState, run = null, { silent = false } = {}) {
    const live = () => !(run && run.cancelled);
    const redirectUrl = `http://localhost:${port}/callback`;
    return {
      get redirectUrl() { return redirectUrl; },
      get clientMetadata() {
        return { client_name: 'Morrow', redirect_uris: [redirectUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', ...(scopes && askScope ? { scope: scopes.join(' ') } : {}) };
      },
      state: () => expectedState,
      clientInformation: () => (auth.client && (auth.client.redirect_uris || []).includes(redirectUrl) ? auth.client : undefined),
      saveClientInformation: info => { if (!live()) return; auth.client = { ...info, redirect_uris: info.redirect_uris || [redirectUrl] }; save(); },
      tokens: () => auth.tokens,
      saveTokens: tokens => { if (!live()) return; auth.tokens = tokens; save(); },
      redirectToAuthorization: url => { if (live() && !silent) openExternal(url.toString()); },
      saveCodeVerifier: v => { if (!live() || silent) return; auth.verifier = v; save(); },
      codeVerifier: () => auth.verifier,
      invalidateCredentials: scope => {
        if (!live()) return;
        if (scope === 'all' || scope === 'tokens') delete auth.tokens;
        if (scope === 'all' || scope === 'client') delete auth.client;
        if (scope === 'all' || scope === 'verifier') delete auth.verifier;
        save();
      },
    };
  }

  const transportFor = (url, port, state, run) => new StreamableHTTPClientTransport(url, { authProvider: provider(port, state, run), fetch: scopedFetch(scopes) });

  async function openClient(url, port, state, run) {
    const client = new Client({ name: 'Morrow', version });
    await client.connect(transportFor(url, port, state, run));
    return client;
  }

  // login no navegador; devolve um cliente pronto
  async function login() {
    const expectedState = crypto.randomBytes(16).toString('hex');
    const run = { cancelled: false, srv: null, before: JSON.stringify(auth) };
    attempt = run;
    const stop = () => { if (run.cancelled) throw cancelledError(); };
    let srv;
    try {
      srv = run.srv = await listen(expectedState, service);
      stop();
      let lastErr;
      for (const s of auth.server ? [auth.server, ...servers.filter(x => x !== auth.server)] : servers) {
        const url = new URL(s);
        if (auth.server !== s) { delete auth.client; delete auth.tokens; }
        try {
          let client;
          try {
            client = await openClient(url, srv.port, expectedState, run);
          } catch (e) {
            stop();
            if (!(e instanceof UnauthorizedError)) throw e;
            // o navegador abriu na tela de login; espera o retorno
            const code = await srv.code;
            stop();
            await transportFor(url, srv.port, expectedState, run).finishAuth(code);
            stop();
            client = await openClient(url, srv.port, expectedState, run);
          }
          if (run.cancelled) { await client.close().catch(() => {}); stop(); }
          auth.server = s;
          if (!auth.tokens) auth.open = true; // servidor sem login (só nos testes locais)
          save();
          return client;
        } catch (e) {
          lastErr = e;
          stop();
          // só tenta o próximo endereço se este não existe; erro de login para aqui
          if (!/\b(404|405|410)\b|not found|gone/i.test(String(e && e.message))) throw e;
        }
      }
      throw lastErr || new Error(t('Não consegui falar com o {service}', { service }));
    } catch (e) {
      if (!run.cancelled) throw e;
      // cancelled: back to what was saved before this sign-in, with nothing half-done left behind
      if (!testAuth) {
        auth = JSON.parse(run.before);
        if (Object.keys(auth).length) store.save(auth); else store.remove();
      }
      throw cancelledError();
    } finally {
      if (srv) srv.close();
      if (attempt === run) attempt = null;
    }
  }

  // Cancel button: stops the sign-in under way (closes the local callback server); a result that
  // still arrives afterwards is dropped
  function cancel() {
    if (!attempt) return false;
    attempt.cancelled = true;
    if (attempt.srv) attempt.srv.cancel();
    return true;
  }

  // cliente já autorizado (para sincronizar); renova o token sozinho quando preciso
  async function client() {
    if (!auth.tokens && !auth.open) throw Object.assign(new Error(t('Conecte o {service} primeiro', { service })), { needsLogin: true });
    const port = auth.client ? Number(new URL(auth.client.redirect_uris[0]).port) : PORTS[0];
    try {
      return await openClient(serverUrl(), port, crypto.randomBytes(16).toString('hex'));
    } catch (e) {
      if (isAuthError(e)) {
        delete auth.tokens; save();
        throw Object.assign(new Error(t('O acesso ao {service} expirou. Conecte de novo.', { service })), { needsLogin: true });
      }
      throw e;
    }
  }

  // asks the server for a new access with the saved refresh token, without the browser; false if it can't
  async function renew() {
    if (!auth.tokens || !auth.tokens.refresh_token) return false;
    const port = auth.client ? Number(new URL(auth.client.redirect_uris[0]).port) : PORTS[0];
    const before = auth.tokens.access_token;
    try {
      const r = await sdkAuth(provider(port, crypto.randomBytes(16).toString('hex'), null, { silent: true }), { serverUrl: serverUrl(), fetchFn: scopedFetch(scopes) });
      return r === 'AUTHORIZED' && !!auth.tokens && auth.tokens.access_token !== before;
    } catch { return false; }
  }
  const expired = () => {
    delete auth.tokens; save();
    return Object.assign(new Error(t('O acesso ao {service} expirou. Conecte de novo.', { service })), { needsLogin: true });
  };

  async function callFull(c, name, args = {}, retry = true) {
    const r = await c.callTool({ name, arguments: args });
    const text = (r.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n');
    if (r.isError) {
      // the service behind the server turned the access down: renew it once and try again; if it can't be
      // renewed, the person signs in again (instead of the raw error on the card). Still turned down with a
      // fresh access is something else (a permission, say): that error goes up as it is.
      if (retry && isToolAuthError(text)) {
        if (await renew()) return callFull(c, name, args, false);
        throw expired();
      }
      throw new Error(text || t('Falha em {name}', { name }));
    }
    return { text, structured: r.structuredContent || null };
  }
  const call = async (c, name, args = {}) => (await callFull(c, name, args)).text;

  return {
    get auth() { return auth; },
    save,
    hasTokens: () => !!(auth && (auth.tokens || auth.open)),
    login,
    cancel,
    client,
    call,
    callFull,
    // also during a sign-in: that one then leaves nothing behind, not even what was saved before it
    forget() { if (attempt) attempt.before = '{}'; cancel(); auth = {}; if (!testAuth) store.remove(); },
  };
}

export const friendly = (e, service) => {
  const m = String(e && e.message || e);
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(m)) return t('Sem conexão com o {service}. Confira a internet.', { service });
  return m;
};
