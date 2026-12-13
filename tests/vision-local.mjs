import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
const origin = 'http://127.0.0.1:5180';
const imagePath = process.argv[2];
if (!imagePath) throw new Error('Informe o caminho de uma imagem para o teste visual local.');
const app = spawn(process.execPath, ['scripts/start-local.mjs'], { windowsHide: true, stdio: 'inherit', env: { ...process.env, GO_BEYOND_IDLE_SECONDS: '3' } });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const health = () => fetch(`${origin}/api/ocr/health`, { signal: AbortSignal.timeout(2000) }).then(r => r.json());
async function until(check, timeout = 30000) { const end = Date.now() + timeout; while (Date.now() < end) { try { const value = await check(); if (value) return value; } catch {} await delay(250); } throw new Error('Timeout no teste local'); }
let browser;
try {
  const ready = await until(health); assert.equal(ready.visionReady, true);
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const external = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (/^https?:/.test(url) && !url.startsWith(origin)) { external.push(url); return route.abort(); }
    return route.continue();
  });
  await page.goto(origin);
  const ocrPromise = page.waitForResponse(response => response.url().endsWith('/api/ocr/recognize'), { timeout: 315000 });
  const resultPromise = page.waitForResponse(response => response.url().endsWith('/api/ocr/recognize') && response.request().postDataBuffer().toString().includes('\r\nvision\r\n'), { timeout: 630000 });
  await page.locator('#files').setInputFiles({ name: 'imagem.png', mimeType: 'image/png', buffer: await readFile(imagePath) });
  const ocr = await ocrPromise;
  const reading = await ocr.json(); assert.equal(ocr.status(), 200, JSON.stringify(reading));
  assert.equal(reading.engine, ready.defaultEngine);
  const response = await resultPromise; const result = await response.json(); assert.equal(response.status(), 200, JSON.stringify(result));
  await expect(page.locator('#status')).toContainText('1 print(s) adicionado(s)', { timeout: 300000 });
  await page.getByRole('searchbox').fill(process.argv[3] || result.tags[0]);
  await expect(page.locator('.card')).toHaveCount(1);
  await page.locator('.card-open').click();
  await expect(page.locator('textarea[name=description]')).toHaveValue(result.description);
  await expect(page.locator('[name=text]')).toHaveValue(reading.text);
  await page.screenshot({ path: 'test-results/vision-real-detail.png', fullPage: true });
  await until(async () => { const h = await health(); return !h.busy && h.loadedEngine === null; }, 15000);
  // Start another real request, cancel during model loading and verify release.
  await page.locator('#describe-image').click(); await until(async () => (await health()).busy);
  await page.locator('#cancel-description').click();
  await expect(page.locator('#visual-status')).toContainText('cancelada');
  await until(async () => { const h = await health(); return !h.busy && h.loadedEngine === null; }, 15000);
  assert.deepEqual(external, []);
  await writeFile('test-results/vision-integrated.json', JSON.stringify({ reading, result, search: process.argv[3] || result.tags[0], idleRelease: true, cancel: true, externalRequests: external }, null, 2));
  console.log('OK: descrição real offline, busca na interface, liberação de memória e cancelamento.');
} finally { await browser?.close(); app.kill(); }
