import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';

const url = 'http://127.0.0.1:5181/';
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 5181, strictPort: true } });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [], requests = [];
  let held, cancelled = false, mode = 'ok';
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request();
    if (!req.url().startsWith(url) && /^https?:/.test(req.url())) {
      errors.push(req.url());
      return route.abort();
    }
    if (req.url().endsWith('/health')) return route.fulfill({ json: {
      status: 'ready', engines: [], supportsLibraryChat: true, visionReady: mode !== 'offline',
    } });
    if (req.url().endsWith('/cancel')) {
      cancelled = true;
      await held.abort().catch(() => {});
      return route.fulfill({ json: { cancelled: true } });
    }
    if (!req.url().endsWith('/library-chat')) return route.continue();
    const body = req.postDataBuffer().toString();
    assert.equal(req.headers()['x-go-beyond'], 'local');
    assert.ok(!body.includes('name="file"'));
    requests.push(JSON.parse(body.split('name="chat"\r\n\r\n')[1].split('\r\n')[0]));
    if (mode === 'hold') { held = route; return; }
    return route.fulfill({ json: { answer: 'SSD [1] e RAM [2]. <img src="https://example.org">' } });
  });
  await page.goto(url);
  const start = page.locator('#open-library-chat'), dialog = page.locator('#library-chat');
  await start.click();
  await expect(dialog).toContainText('Sua biblioteca está vazia');
  await dialog.locator('.close').click();
  const items = await page.evaluate(() => ['SSD','RAM','Bolo'].map((title, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 50 + index;
    return { title, image: canvas.toDataURL(), text: ['R$ 299','R$ 189','Farinha'][index],
      category: index === 2 ? 'Receitas' : 'Tecnologia', createdAt: '2026-12-0' + (3 - index),
      notes: '', filename: 'print.png', favorite: false };
  }));
  await page.locator('#backup-file').setInputFiles({ name: 'teste.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'recorte', version: 1, items })) });
  await expect(page.locator('.card')).toHaveCount(3);
  await page.getByRole('searchbox').fill('Bolo');
  await expect(page.locator('.card')).toHaveCount(1);
  await start.click();
  const input = dialog.locator('textarea');
  const ask = async q => { await input.fill(q); await input.press('Enter'); };
  await ask('zebras');
  await expect(page.locator('#lib-status')).toContainText('Nenhum print encontrado');
  assert.equal(requests.length, 0);
  await page.locator('#lib-examples button').nth(1).click();
  await expect(dialog.locator('details')).toHaveCount(2);
  assert.equal(requests[0].total, 3);
  assert.equal(requests[0].matches, 2);
  assert.ok(!requests[0].sources.join('').includes('Farinha'));
  assert.ok(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth));
  await expect(dialog.locator('img')).toHaveCount(0);
  await dialog.locator('summary').first().click();
  await dialog.locator('details button').first().click();
  await expect(page.locator('#edit [name=title]')).toHaveValue('SSD');
  await page.locator('#detail .close').click();
  await ask('Qual deles é mais barato?');
  await expect(dialog.locator('.chat-answer')).toHaveCount(2);
  assert.equal(requests.at(-1).history.length, 1);
  await page.locator('#lib-clear').click();
  mode = 'offline';
  await ask('PC');
  await expect(page.locator('#lib-status')).toContainText('instalar-descricao.cmd');
  mode = 'hold';
  await ask('PC');
  await expect.poll(() => Boolean(held)).toBe(true);
  await page.locator('#lib-stop').click();
  await expect.poll(() => cancelled).toBe(true);
  await expect(input).toHaveValue('PC');
  mode = 'ok';
  await ask('PC');
  await expect(dialog.locator('.chat-answer')).toHaveCount(1);
  assert.deepEqual(requests.at(-1).history, []);
  await dialog.locator('.close').click();
  await start.click();
  await expect(dialog.locator('.chat-answer')).toHaveCount(0);
  assert.deepEqual(errors, []);
  console.log('OK: biblioteca inteira, fontes, versão móvel, histórico, serviço indisponível e cancelamento.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
