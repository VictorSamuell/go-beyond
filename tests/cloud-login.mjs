// All origins intercepted in Chromium. No AWS account or connection is used.
import { chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
const host = 'https://go-beyond.example.test';
const domain = 'https://login.example.test';
const api = 'https://api.example.test/cloud';
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let badState = true, exchanged = 0, challenge, signedOut = false;
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === host) {
      if (url.pathname === '/cloud-config.json') return route.fulfill({json:{api,domain,clientId:'client'}});
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      assert.match(file, /^(index.html|favicon.svg|assets\/[\w.-]+)$/);
      const type = {js:'application/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html'}[file.split('.').at(-1)];
      return route.fulfill({body:await readFile('dist-cloud/' + file),contentType:type});
    }
    if (request.method() === 'OPTIONS') return route.fulfill({status:204, headers:{
      'access-control-allow-origin': host, 'access-control-allow-headers':'authorization,content-type,x-go-beyond',
      'access-control-allow-methods':'POST'}});
    const headers = { 'access-control-allow-origin':host };
    if (url.origin === domain && url.pathname === '/oauth2/authorize') {
      const params = url.searchParams;
      assert.equal(params.get('code_challenge_method'),'S256');
      assert.equal(params.get('redirect_uri'),host+'/');
      challenge = params.get('code_challenge');
      const state = badState ? 'mismatch' : params.get('state');
      return route.fulfill({contentType:'text/html',body:'<script>location.replace("' + host + '/?code=fake&state=' + state + '")</script>'});
    }
    if (url.origin === domain && url.pathname === '/oauth2/token') {
      const params = new URLSearchParams(request.postData());
      assert.equal(createHash('sha256').update(params.get('code_verifier')).digest('base64url'),challenge);
      assert.equal(params.has('client_secret'),false);
      exchanged++;
      return route.fulfill({headers,json:{access_token:'sample-access-token'}});
    }
    if (url.href === api) {
      assert.equal(request.headers().authorization, 'Bearer sample-access-token');
      return route.fulfill({headers,json:request.postDataJSON().op === 'list' ?
        {items:[],cursor:''} : {used:1,limit:300,ready:true}});
    }
    if (url.origin === domain && url.pathname === '/logout') {
      signedOut = true;
      return route.fulfill({contentType:'text/html',body:'<script>location.replace("' + host + '/")</script>'});
    }
    errors.push(url.origin); return route.abort();
  });
  await page.goto(host);
  await page.getByText('Entrar com Amazon Cognito').click();
  await expect(page.locator('#app')).toContainText('Login interrompido');
  assert.equal(exchanged,0);
  badState=false;
  await page.getByText('Voltar ao início').click();
  await page.getByText('Entrar com Amazon Cognito').click();
  await expect(page.locator('#cloud-quota')).toContainText('1/300');
  assert.equal(exchanged,1);
  assert.equal(page.url(),host+'/');
  await page.locator('#logout').click();
  await expect(page.locator('#access-form')).toBeVisible();
  assert.ok(signedOut);
  assert.deepEqual(errors,[]);
  console.log('OK: fluxo simulado do Cognito com PKCE, state inválido, token da API e logout.');
} finally { await browser.close(); }
