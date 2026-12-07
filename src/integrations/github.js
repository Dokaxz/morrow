// Conexão com o GitHub pelo login por código (device flow): o Morrow mostra um código,
// você cola no github.com e autoriza. O GitHub não aceita registro automático de apps, então o
// Morrow usa o app OAuth "Morrow" do projeto (o Client ID é público; não há segredo no app).
// O token fica criptografado pelo Windows (safeStorage), como os outros.

import { t } from '../core/i18n/index.js';
import { cancelledError } from './mcp-connection.js';

// MORROW_GITHUB_* só são usados nos testes locais (servidor falso)
const LOGIN = process.env.MORROW_GITHUB_LOGIN || 'https://github.com';
const API = process.env.MORROW_GITHUB_API || 'https://api.github.com';
// Client ID do app OAuth "Morrow" (público; o login por código não usa segredo)
const MORROW_CLIENT_ID = 'Ov23lio2wPqExblivbF3';
export const GITHUB_CLIENT_ID = process.env.MORROW_GITHUB_CLIENT_ID || MORROW_CLIENT_ID;
// "repo" é o único jeito de ler PRs de repositórios privados num app OAuth (o GitHub não tem
// permissão só de leitura para eles). O Morrow só lê, a não ser que você ligue "Mover issues no
// quadro" na conta: aí ele fecha, reabre e etiqueta as issues que você arrasta no quadro de projeto.
const SCOPE = 'repo';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function createGithubConnection({ store, openExternal, version = '0' }) {
  let auth = store.load();
  let cancelled = false;
  const save = () => store.save(auth);
  const headers = extra => ({ Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': `Morrow/${version}`, ...extra });

  async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(t('O GitHub respondeu {status}', { status: res.status })); }
    if (!res.ok && !json.error) throw new Error(json.message || t('O GitHub respondeu {status}', { status: res.status }));
    return json;
  }

  // onCode({ userCode, url }) mostra o código na tela enquanto espera a autorização
  async function login(onCode) {
    if (!GITHUB_CLIENT_ID) throw new Error(t('Esta versão do Morrow ainda não tem o app do GitHub configurado.'));
    cancelled = false;
    const d = await post(`${LOGIN}/login/device/code`, { client_id: GITHUB_CLIENT_ID, scope: SCOPE });
    if (cancelled) throw cancelledError();
    if (d.error) throw new Error(d.error === 'device_flow_disabled' ? t('O login por código está desligado no app do GitHub.') : d.error_description || d.error);
    onCode({ userCode: d.user_code, url: d.verification_uri });
    openExternal(d.verification_uri);
    let wait = Math.max(1, d.interval || 5) * 1000;
    const end = Date.now() + (d.expires_in || 900) * 1000;
    while (Date.now() < end) {
      await sleep(wait);
      if (cancelled) throw cancelledError();
      const r = await post(`${LOGIN}/login/oauth/access_token`, { client_id: GITHUB_CLIENT_ID, device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' });
      // cancelled while GitHub was answering: the token is not kept
      if (cancelled) throw cancelledError();
      if (r.access_token) {
        auth = { token: r.access_token, scope: r.scope || '' };
        save();
        return;
      }
      if (r.error === 'authorization_pending') continue;
      if (r.error === 'slow_down') { wait = (r.interval ? r.interval * 1000 : wait + 5000); continue; }
      if (r.error === 'expired_token') throw new Error(t('O código expirou. Conecte de novo.'));
      if (r.error === 'access_denied') throw new Error(t('Login cancelado no GitHub'));
      throw new Error(r.error_description || r.error || t('O GitHub recusou o login'));
    }
    throw new Error(t('O código expirou. Conecte de novo.'));
  }

  async function graphql(query, variables) {
    if (!auth.token) throw Object.assign(new Error(t('Conecte o GitHub primeiro')), { needsLogin: true });
    const res = await fetch(`${API}/graphql`, { method: 'POST', headers: headers({ Authorization: `Bearer ${auth.token}` }), body: JSON.stringify({ query, variables }) });
    if (res.status === 401) {
      auth = {}; save();
      throw Object.assign(new Error(t('O acesso ao GitHub foi revogado ou expirou. Conecte de novo.')), { needsLogin: true });
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || t('O GitHub respondeu {status}', { status: res.status }));
    if (!json.data && json.errors) throw new Error(json.errors.map(e => e.message).join('; '));
    return json; // pode vir com "errors" parciais (organização com SSO)
  }

  // a API REST: { status, json }, sem lançar erro por status (quem chama decide). GET, a não ser
  // que method diga outro (só para mover issues no quadro, quando a conta deixa)
  async function rest(p, { method = 'GET', body } = {}) {
    if (!auth.token) throw Object.assign(new Error(t('Conecte o GitHub primeiro')), { needsLogin: true });
    const res = await fetch(`${API}${p}`, { method, headers: headers({ Authorization: `Bearer ${auth.token}`, Accept: 'application/vnd.github+json' }), ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, json: await res.json().catch(() => null) };
  }

  return {
    get auth() { return auth; },
    save,
    hasTokens: () => !!auth.token,
    login,
    graphql,
    rest,
    cancel() { cancelled = true; },
    forget() { cancelled = true; auth = {}; store.remove(); },
  };
}
