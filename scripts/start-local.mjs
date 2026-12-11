import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile, mkdir, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import net from 'node:net';
import { preview, createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const python = path.join(root, '.venv-ocr', 'Scripts', 'python.exe');
const dev = process.argv.includes('--dev');
const processes = [];
let server, closing = false, ownsState = false;
async function ensurePortFree(port) {
  await new Promise((resolve, reject) => {
    const socket = net.createServer(); socket.once('error', () => reject(new Error(`A porta ${port} já está em uso. Encerre a outra instância antes de iniciar.`)));
    socket.listen(port, '127.0.0.1', () => socket.close(resolve));
  });
}
async function stop(exitCode = 0) {
  if (closing) return; closing = true;
  await server?.close?.();
  server?.httpServer?.close();
  for (const child of processes) child.kill();
  if (ownsState) await unlink(path.join(root, '.runtime', 'launcher.json')).catch(() => {});
  process.exit(typeof exitCode === 'number' ? exitCode : 0);
}
process.on('SIGINT', stop); process.on('SIGTERM', stop);
try {
  await ensurePortFree(5180);
  if (existsSync(python)) {
    await ensurePortFree(5182);
    const child = spawn(python, ['-m', 'uvicorn', 'backend.app:app', '--host', '127.0.0.1', '--port', '5182', '--no-access-log'], {
      cwd: root, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, GO_BEYOND_PARENT_PID: String(process.pid), PYTHONUTF8: '1' },
    });
    processes.push(child);
    child.on('exit', code => { if (!closing && code !== 0) console.error('O serviço local encerrou. O Leitor leve continua disponível.'); });
    child.on('error', error => console.error('Falha ao iniciar o leitor local:', error.message));
    const deadline = Date.now() + 15000;
    let ready = false;
    while (!ready && Date.now() < deadline) {
      try { ready = (await fetch('http://127.0.0.1:5182/api/ocr/health', { signal: AbortSignal.timeout(500) })).ok; } catch { /* Starting Python. */ }
      if (!ready) await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (!ready) console.error('O serviço local não ficou disponível. Confira as mensagens acima ou escolha o Leitor leve.');
  } else { console.log('Leitor leve disponível. Execute instalar-leitores.cmd para preparar PaddleOCR.'); }
  if (dev) { server = await createServer(); await server.listen(); }
  else { server = await preview(); }
  await mkdir('.runtime', { recursive: true });
  await writeFile('.runtime/launcher.json', JSON.stringify({ pid: process.pid, root, startedAt: new Date().toISOString() }));
  ownsState = true;
  console.log('\nGo Beyond: http://127.0.0.1:5180/\nCtrl+C encerra o aplicativo e os leitores. Não inicia com o Windows.\n');
} catch (error) { console.error(error.message); await stop(1); }
