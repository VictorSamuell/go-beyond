import { preview } from 'vite';
import { spawn } from 'node:child_process';
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 5181, strictPort: true } });
try {
  const exitCode = await new Promise((resolve, reject) => {
    const process = spawn(globalThis.process.execPath, ['tests/browser.mjs'], { stdio: 'inherit', env: { ...globalThis.process.env, APP_URL: 'http://127.0.0.1:5181/' } });
    process.on('error', reject); process.on('exit', resolve);
  });
  if (exitCode !== 0) process.exitCode = 1;
} finally { await new Promise(resolve => server.httpServer.close(resolve)); }
