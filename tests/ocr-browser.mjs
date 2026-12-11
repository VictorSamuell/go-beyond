import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 5181, strictPort: true } });
await server.listen();
const browser = await chromium.launch();
const context = await browser.newContext();
const external = [];
await context.route('**/*', route => {
  const url = route.request().url();
  if (/^https?:/.test(url) && !url.startsWith('http://127.0.0.1:5181/')) { external.push(url); return route.abort(); }
  return route.continue();
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const results = [];
try {
  await page.goto('http://127.0.0.1:5181/');
  await page.evaluate(async () => {
    window.oldWorker = await (await import('/tests/ocr-baseline.js')).baselineWorker();
    window.readNew = (await import('/src/ocr.js')).recognizeDetailed;
  });
  const fixtures = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 700;
    const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 1000, 700);
    c.fillStyle = '#222'; c.font = 'bold 42px Arial'; c.fillText('CERTIFICADO DE ASTRONOMIA', 40, 100);
    c.font = '28px Arial';
    ['Olimpíada Brasileira de Astronomia', 'Medalha de Ouro em 2025', 'Participação na modalidade presencial', 'Rio de Janeiro, 1 de outubro de 2025.'].forEach((line, index) => c.fillText(line, 40, 190 + index * 75));
    const result = [{ name: 'documento', image: canvas.toDataURL(), expectedRotation: 0 }];
    for (const angle of [90, 180, 270]) {
      const rotated = document.createElement('canvas'); rotated.width = angle % 180 ? 700 : 1000; rotated.height = angle % 180 ? 1000 : 700;
      const ctx = rotated.getContext('2d'); ctx.translate(rotated.width / 2, rotated.height / 2); ctx.rotate(angle * Math.PI / 180); ctx.drawImage(canvas, -500, -350);
      result.push({ name: `girado-${angle}`, image: rotated.toDataURL(), expectedRotation: (360 - angle) % 360 });
    }
    const low = document.createElement('canvas'); low.width = 620; low.height = 434;
    const lc = low.getContext('2d'); lc.fillStyle = '#bdbdbd'; lc.fillRect(0, 0, 620, 434); lc.globalAlpha = .45; lc.drawImage(canvas, 0, 0, 620, 434);
    result.push({ name: 'contraste-baixo', image: low.toDataURL(), expectedRotation: 0 });
    return result;
  });
  const optional = process.argv.slice(2);
  const rectangles = [[56, 151, 412, 309], [42, 145, 411, 300]];
  for (let index = 0; index < optional.length; index++) {
    const image = 'data:image/png;base64,' + (await readFile(optional[index])).toString('base64');
    const cropped = await page.evaluate(async ({ image, rectangle }) => {
      const bitmap = await createImageBitmap(await (await fetch(image)).blob());
      const [x, y, w, h] = rectangle;
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(bitmap, x, y, w, h, 0, 0, w, h); bitmap.close(); return canvas.toDataURL();
    }, { image, rectangle: rectangles[index] });
    fixtures.push({ name: `captura-reduzida-${index + 1}`, image: cropped });
  }
  for (const fixture of fixtures) {
    const result = await page.evaluate(async ({ image, name }) => {
      const blob = await (await fetch(image)).blob();
      const { data: before } = await window.oldWorker.recognize(blob);
      const start = performance.now();
      const after = await window.readNew(blob);
      const clean = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
      const words = ['certificado', 'astronomia', 'medalha', 'ouro', '2025', 'presencial', 'janeiro'];
      return { name, before: before.text, after: after.text, beforeMatches: words.filter(word => clean(before.text).includes(word)).length, afterMatches: words.filter(word => clean(after.text).includes(word)).length, rotation: after.rotation, needsReview: after.needsReview, suggestedTitle: after.suggestedTitle, confidence: after.confidence, seconds: Math.round((performance.now() - start) / 100) / 10 };
    }, fixture);
    results.push(result);
    console.log(JSON.stringify({ ...result, before: undefined, after: undefined }));
    if (fixture.expectedRotation !== undefined) {
      assert.equal(result.rotation, fixture.expectedRotation, `Orientação ${fixture.name}`);
      assert.equal(result.afterMatches, 7, `Palavras recuperadas em ${fixture.name}`);
      assert.ok(result.afterMatches >= result.beforeMatches);
    }
  }
  // Exercise the actual upload/re-read UI with a sideways document.
  await page.locator('#files').setInputFiles({ name: 'documento-girado.png', mimeType: 'image/png', buffer: Buffer.from(fixtures[1].image.split(',')[1], 'base64') });
  await expect(page.locator('#status')).toContainText('1 print(s) adicionado(s)', { timeout: 180000 });
  await page.locator('.card-open').click();
  await expect(page.locator('[name=text]')).toHaveValue(/CERTIFICADO/);
  await page.locator('#ocr-mode').selectOption('document');
  await page.locator('#ocr-rotation').selectOption('270');
  await page.locator('#retry').click();
  await expect(page.locator('#detail-status')).toContainText('Leitura concluída', { timeout: 180000 });
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.locator('#detail')).not.toBeVisible();
  await page.reload();
  await page.locator('.card-open').click();
  await expect(page.locator('[name=text]')).toHaveValue(/CERTIFICADO/);
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/ocr-detail-v2.png', fullPage: true });
  await writeFile('test-results/ocr-comparison.json', JSON.stringify(results, null, 2));
  assert.deepEqual(external, []); assert.deepEqual(errors, []);
  console.log('PASS: comparação real, quatro orientações, contraste, releitura e persistência sem serviços externos.');
} finally { await context.close(); await browser.close(); await server.close(); }
