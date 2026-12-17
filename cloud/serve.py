"""Run the loopback preview until Ctrl+C or a stop signal from this checkout."""
import asyncio
from pathlib import Path
import sys
import time

import uvicorn

RUNTIME = Path(__file__).resolve().parents[1] / '.runtime'
STOP = RUNTIME / 'stop-preview'


async def serve():
    RUNTIME.mkdir(exist_ok=True)
    started = time.time_ns()
    server = uvicorn.Server(uvicorn.Config('cloud.preview:app', host='127.0.0.1', port=5184, access_log=False))

    async def watch():
        while not server.should_exit:
            await asyncio.sleep(1)
            if STOP.exists() and STOP.stat().st_mtime_ns >= started:
                server.should_exit = True

    task = asyncio.create_task(watch())
    try:
        await server.serve()
    finally:
        task.cancel()


if __name__ == '__main__':
    if '--stop' in sys.argv:
        RUNTIME.mkdir(exist_ok=True)
        STOP.touch()
        print('Sinal de encerramento enviado para a prévia.')
    else:
        asyncio.run(serve())
