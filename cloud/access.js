// Only public endpoints and client IDs come from cloud-config.json.
export let config;
let token = sessionStorage.getItem('gb-cloud-token');
const redirect = location.origin + '/';
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function random() { return base64url(crypto.getRandomValues(new Uint8Array(32))); }
function setSession(value) {
  if (!value) throw new Error('O login não retornou uma sessão válida.');
  sessionStorage.setItem('gb-cloud-token', value);
  token = value;
}
export async function authenticate() {
  config = await (await fetch('/cloud-config.json', { cache: 'no-store' })).json();
  if (config.preview) {
    if (!['127.0.0.1', 'localhost'].includes(location.hostname) || config.api !== '/api/cloud') throw new Error('A prévia exige uma conexão local.');
  } else {
    if (location.protocol !== 'https:' || !config.clientId || !config.domain?.startsWith('https://') ||
        !config.api?.startsWith('https://')) throw new Error('Configuração da Cloud inválida.');
    const params = new URLSearchParams(location.search);
    if (params.has('code') || params.has('error')) {
      window.history.replaceState(null, '', '/');
      const state = sessionStorage.getItem('gb-cloud-state');
      const verifier = sessionStorage.getItem('gb-cloud-verifier');
      sessionStorage.removeItem('gb-cloud-state');
      sessionStorage.removeItem('gb-cloud-verifier');
      if (params.has('error') || !state || !verifier || state !== params.get('state')) throw new Error('Login interrompido. Tente novamente.');
      const response = await fetch(config.domain + '/oauth2/token', { method: 'POST',
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId,
          redirect_uri: redirect, code: params.get('code'), code_verifier: verifier }) });
      if (!response.ok) throw new Error('A autorização expirou. Entre novamente.');
      setSession((await response.json()).access_token);
    }
  }
  return Boolean(token);
}
export async function login(data) {
  if (config.preview) {
    const result = await request(data);
    setSession(result.token);
    location.replace('/');
    return;
  }
  const state = random(), verifier = random();
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  sessionStorage.setItem('gb-cloud-state', state);
  sessionStorage.setItem('gb-cloud-verifier', verifier);
  location.assign(config.domain + '/oauth2/authorize?' + new URLSearchParams({
    response_type: 'code', client_id: config.clientId, scope: 'openid email', redirect_uri: redirect,
    state, code_challenge: challenge, code_challenge_method: 'S256',
  }));
}
export async function logout() {
  if (config.preview) await request({ op: 'logout' }).catch(() => {});
  sessionStorage.removeItem('gb-cloud-token');
  token = null;
  location.replace(config.preview ? '/' : config.domain + '/logout?' +
    new URLSearchParams({client_id: config.clientId, logout_uri: redirect}));
}
export async function request(data, signal) {
  const headers = {'Content-Type': 'application/json', 'X-Go-Beyond': 'cloud'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(config.api, { method: 'POST', cache: 'no-store',
    headers, signal, body: JSON.stringify(data), referrerPolicy: 'no-referrer' });
  const body = await response.json().catch(() => null);
  if (response.status === 401 && token) {
    sessionStorage.removeItem('gb-cloud-token');
    location.replace('/');
    throw new Error('Sessão expirada.');
  }
  if (!response.ok || !body) throw new Error(body?.detail || 'O serviço não respondeu. Confira a conexão.');
  return body;
}
