import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const delay = ms => new Promise(r => setTimeout(r, ms));
const origin = 'http://127.0.0.1:5180';
const app = spawn(process.execPath, ['scripts/start-local.mjs'], { windowsHide: true, stdio: 'inherit', env: { ...process.env, GO_BEYOND_IDLE_SECONDS: '3' } });
const health = () => fetch(`${origin}/api/ocr/health`, { signal: AbortSignal.timeout(2000) }).then(r => r.json());
async function until(fn, timeout = 30000) { const end = Date.now() + timeout; while (Date.now() < end) { try { const value = await fn(); if (value) return value; } catch {} await delay(300); } throw new Error('Timeout'); }
async function read(engine, signal, requestId = crypto.randomUUID()) {
  const form = new FormData(); form.append('request_id', requestId); form.append('engine', engine); form.append('file', new Blob([await readFile('test-results/paddle-fixtures/documento.png')], { type: 'image/png' }), 'controle.png');
  const response = await fetch(`${origin}/api/ocr/recognize`, { method: 'POST', headers: { 'X-Go-Beyond': 'local' }, body: form, signal });
  const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data;
}
try {
  const ready = await until(health); assert.equal(ready.engines.length, 2); assert.equal(ready.loadedEngine, null);
  const result = await read('paddleocr'); assert.match(result.text, /CERTIFICADO/);
  assert.equal((await health()).loadedEngine, 'paddleocr');
  await until(async () => { const h = await health(); return h.loadedEngine === null && !h.busy; }, 15000);
  console.log('OK: leitura real via proxy e liberação automática após inatividade.');
  const vl = await read('paddleocr-vl'); assert.match(vl.text, /CERTIFICADO/);
  const release = await fetch(`${origin}/api/ocr/release`, { method: 'POST', headers: { 'X-Go-Beyond': 'local' } });
  assert.equal(release.status, 200); assert.equal((await health()).loadedEngine, null);
  const controller = new AbortController(); const requestId = crypto.randomUUID(); const request = read('paddleocr-vl', controller.signal, requestId).catch(e => e);
  await until(async () => (await health()).busy);
  const cancelData = new FormData(); cancelData.append('request_id', requestId);
  const cancelled = await fetch(`${origin}/api/ocr/cancel`, { method: 'POST', headers: { 'X-Go-Beyond': 'local' }, body: cancelData });
  assert.equal(cancelled.status, 200); controller.abort(); await request;
  await until(async () => { const h = await health(); return !h.busy && h.loadedEngine === null; }, 15000);
  console.log('OK: PaddleOCR-VL real, liberação manual e cancelamento.');
  // Leave an inference active, then close the launcher: its Python children must exit.
  const closingRequest = read('paddleocr').catch(() => null);
  await until(async () => (await health()).busy);
  app.kill(); await closingRequest;
  await until(async () => { try { await fetch('http://127.0.0.1:5182/api/ocr/health', { signal: AbortSignal.timeout(1000) }); return false; } catch { return true; } });
  await writeFile('test-results/local-service.json', JSON.stringify({ passed: true, paddleSeconds: result.elapsedSeconds, vlSeconds: vl.elapsedSeconds, idleRelease: true, manualRelease: true, cancel: true, parentExit: true }, null, 2));
  console.log('OK: serviço encerrou ao fechar o iniciador.');
} finally { app.kill(); }
