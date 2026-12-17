import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';

const url = 'http://127.0.0.1:5181/';
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 5181, strictPort: true } });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [], calls = [];
  const answer = 'Objeto azul. <img src="https://example.org/">', question = 'De que cor é?';
  let held, cancelled = false, mode = 'ready';
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const target = request.url();
    if (/^https?:/.test(target) && !target.startsWith(url)) {
      errors.push(target);
      return route.abort();
    }
    if (target.endsWith('/health')) return route.fulfill({ json: {
      status: 'ready', engines: [], supportsChat: true, visionReady: mode !== 'offline',
    } });
    if (target.endsWith('/cancel')) {
      cancelled = true;
      await held?.abort().catch(() => {});
      return route.fulfill({ json: { cancelled: true } });
    }
    if (!target.endsWith('/recognize')) return route.continue();
    assert.equal(request.headers()['x-go-beyond'], 'local');
    const body = request.postDataBuffer().toString();
    assert.ok(body.includes('\r\nvision\r\n'));
    const chat = JSON.parse(body.split('name="chat"\r\n\r\n')[1].split('\r\n')[0]);
    calls.push(chat);
    if (mode === 'hold') { held = route; return; }
    if (mode === 'fail') return route.fulfill({ status: 503, json: { detail: 'Falha simulada.' } });
    return route.fulfill({ json: { answer, engine: 'vision' } });
  });
  await page.goto(url);
  const images = await page.evaluate(() => [80, 90].map(width => {
    const c = document.createElement('canvas');
    c.width = width;
    return c.toDataURL();
  }));
  const items = images.map((image, i) => ({
    title: 'Item ' + i, notes: 'Nota original', text: 'OCR ' + i, category: 'Outros',
    filename: i + '.png', createdAt: new Date().toISOString(), favorite: false, image,
  }));
  await page.locator('#backup-file').setInputFiles({ name: 'teste.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'recorte', version: 1, items })) });
  const open = index => page.getByRole('button', { name: 'Abrir Item ' + index }).click();
  const ask = page.locator('#chat-question'), status = page.locator('#chat-status');
  const chatTab = page.locator('#show-chat');
  const answers = page.locator('.chat-answer p');
  await open(0);
  await page.locator('#edit [name=text]').fill('OCR corrigido');
  await chatTab.click();
  await ask.fill(question);
  await ask.press('Enter');
  await expect(answers).toHaveText(answer);
  await expect(page.locator('#chat-log img')).toHaveCount(0);
  assert.deepEqual(calls[0], { question, ocr: 'OCR corrigido', history: [] });
  for (let i = 1; i <= 4; i++) {
    await ask.fill('Pergunta ' + i);
    await page.locator('#chat-send').click();
    await expect(answers).toHaveCount(i + 1);
  }
  assert.deepEqual(calls[1].history, [{ question, answer }]);
  assert.deepEqual(calls[4].history.map(t => t.question), ['Pergunta 1', 'Pergunta 2', 'Pergunta 3']);
  await page.locator('.chat-answer button').last().click();
  const notes = 'Nota original\n\nPergunta 4\n' + answer;
  await expect(page.locator('[name=notes]')).toHaveValue(notes);
  await page.locator('#edit [type=submit]').click();
  await expect(page.locator('#detail')).toBeHidden();
  await page.reload();
  await open(0);
  await expect(page.locator('[name=notes]')).toHaveValue(notes);
  await chatTab.click();
  await expect(answers).toHaveCount(0);
  await page.locator('#detail .close').click();
  await open(1);
  await chatTab.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#chat-suggestions button').first().click();
  await expect(answers).toHaveCount(1);
  assert.equal(calls.at(-1).ocr, 'OCR 1');
  assert.deepEqual(calls.at(-1).history, []);
  assert.ok(await page.locator('#detail').evaluate(d => d.scrollWidth <= d.clientWidth));
  await page.locator('#chat-clear').click();
  await expect(answers).toHaveCount(0);
  mode = 'offline';
  await ask.fill(question);
  await ask.press('Enter');
  await expect(status).toContainText('instalar-descricao.cmd');
  mode = 'fail';
  await ask.press('Enter');
  await expect(status).toContainText('Falha simulada');
  await expect(ask).toHaveValue(question);
  mode = 'hold';
  await ask.press('Enter');
  await expect.poll(() => Boolean(held)).toBe(true);
  await expect(page.locator('#show-editor')).toBeDisabled();
  await page.locator('#chat-stop').click();
  await expect.poll(() => cancelled).toBe(true);
  await expect(status).toContainText('cancelada');
  await expect(ask).toHaveValue(question);
  mode = 'ready';
  await ask.press('Enter');
  await expect(answers).toHaveCount(1);
  assert.deepEqual(calls.at(-1).history, []);
  assert.deepEqual(errors, []);
  console.log('OK: conversa por print, histórico limitado, anotações, isolamento, erros, cancelamento e tela pequena.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
