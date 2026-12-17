import asyncio
import json
import os
import sys
import time
from .environment import ROOT, RUNTIME

class EngineManager:
    def __init__(self, idle_seconds=120):
        self.idle_seconds = idle_seconds
        self.lock = asyncio.Lock()
        self.process = None
        self.engine = None
        self.last_used = time.monotonic()
        self.log = None

    async def release(self):
        process, self.process = self.process, None
        self.engine = None
        if process is not None and process.returncode is None:
            if os.name == 'nt':
                # Windows venv Python uses a launcher process. End its worker too.
                killer = await asyncio.create_subprocess_exec(
                    'taskkill', '/PID', str(process.pid), '/T', '/F',
                    stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL,
                    creationflags=0x08000000)
                await killer.wait()
            else:
                process.terminate()
            try:
                await asyncio.wait_for(process.wait(), 5)
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
        if self.log is not None:
            self.log.close()
            self.log = None

    async def recognize(self, path, engine, rotation, *, chat=None):
        # A new request may arrive while the idle timer is releasing the worker.
        # Wait for that cleanup; the lock also keeps all inference sequential.
        async with self.lock:
            start = time.monotonic()
            try:
                if self.engine != engine or self.process is None or self.process.returncode is not None:
                    await self.release()
                    RUNTIME.mkdir(exist_ok=True)
                    self.log = (RUNTIME / 'ocr-worker.log').open('ab')
                    self.process = await asyncio.create_subprocess_exec(
                        sys.executable, '-u', '-m', 'backend.worker', engine,
                        cwd=ROOT, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                        stderr=self.log, limit=4 * 1024 * 1024,
                        env={**os.environ, 'GO_BEYOND_WORKER_PARENT_PID': str(os.getpid()), 'PYTHONUTF8': '1'},
                        creationflags=0x08000000 if os.name == 'nt' else 0)
                    self.engine = engine
                self.process.stdin.write((json.dumps({'path': str(path) if path else None, 'rotation': rotation, 'chat': chat}) + '\n').encode())
                await self.process.stdin.drain()
                async def result():
                    while True:
                        line = await self.process.stdout.readline()
                        if not line:
                            raise RuntimeError('O leitor local encerrou inesperadamente. Veja .runtime/ocr-worker.log.')
                        if line.startswith(b'GO_BEYOND_RESULT '):
                            response = json.loads(line[len(b'GO_BEYOND_RESULT '):])
                            if not response['ok']:
                                raise RuntimeError(response['error'])
                            response['result']['elapsedSeconds'] = round(time.monotonic() - start, 2)
                            return response['result']
                return await asyncio.wait_for(result(), 300)
            except BaseException:
                await self.release()
                raise
            finally:
                self.last_used = time.monotonic()

    async def idle_loop(self):
        while True:
            await asyncio.sleep(min(10, self.idle_seconds))
            if not self.lock.locked() and time.monotonic() - self.last_used >= self.idle_seconds:
                async with self.lock:
                    await self.release()
