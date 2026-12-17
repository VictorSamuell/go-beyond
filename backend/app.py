import asyncio
import contextlib
import io
import os
import tempfile
from uuid import UUID
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from PIL import Image, UnidentifiedImageError

from .environment import ROOT, RUNTIME, configure
from .chat import LibraryChat, PrintChat
from .manager import EngineManager
from .lifecycle import watch_parent

configure(offline=True)
Image.MAX_IMAGE_PIXELS = 40_000_000
manager = EngineManager(idle_seconds=int(os.environ.get('GO_BEYOND_IDLE_SECONDS', '120')))
ALLOWED_ORIGINS = {'http://127.0.0.1:5180', 'http://localhost:5180', 'http://127.0.0.1:5181'}
MAX_BYTES = 20 * 1024 * 1024
jobs = {}

@asynccontextmanager
async def lifespan(app):
    if os.environ.get('GO_BEYOND_PARENT_PID'):
        watch_parent(int(os.environ['GO_BEYOND_PARENT_PID']))
    task = asyncio.create_task(manager.idle_loop())
    yield
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task
    await manager.release()

app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['127.0.0.1', 'localhost', 'testserver'])
app.add_middleware(CORSMiddleware, allow_origins=list(ALLOWED_ORIGINS), allow_methods=['GET', 'POST'], allow_headers=['X-Go-Beyond', 'Content-Type'])

@app.middleware('http')
async def local_only(request: Request, call_next):
    from starlette.responses import JSONResponse
    origin = request.headers.get('origin')
    if origin and origin not in ALLOWED_ORIGINS:
        return JSONResponse({'detail': 'Origem não permitida.'}, status_code=403)
    if request.method == 'POST' and request.headers.get('x-go-beyond') != 'local':
        return JSONResponse({'detail': 'Cabeçalho local obrigatório.'}, status_code=403)
    try:
        length = int(request.headers.get('content-length', '0') or '0')
    except ValueError:
        return JSONResponse({'detail': 'Tamanho inválido.'}, status_code=400)
    if length > MAX_BYTES + 1024 * 1024:
        return JSONResponse({'detail': 'Imagem maior que 20 MB.'}, status_code=413)
    return await call_next(request)

def installed_engines():
    return [engine for engine in ('paddleocr', 'paddleocr-vl') if (ROOT / '.models' / f'{engine}.ready').exists()]

def vision_ready():
    from .vision import REVISION
    try:
        return (ROOT / '.models' / 'vision.ready').read_text(encoding='utf-8').strip() == REVISION
    except OSError:
        return False

@app.get('/api/ocr/health')
def health():
    return {'status': 'ready', 'engines': installed_engines(), 'defaultEngine': 'paddleocr-vl',
            'visionReady': vision_ready(), 'supportsChat': True, 'supportsLibraryChat': True,
            'loadedEngine': manager.engine, 'busy': manager.lock.locked(), 'idleUnloadSeconds': manager.idle_seconds,
            'localOnly': True}

@app.post('/api/ocr/release')
async def release():
    if manager.lock.locked():
        raise HTTPException(409, 'Aguarde a leitura terminar antes de liberar o leitor.')
    async with manager.lock:
        await manager.release()
    return {'released': True}

@app.post('/api/ocr/cancel')
async def cancel(request_id: str = Form(...)):
    task = jobs.get(request_id)
    if task and not task.done():
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
    return {'cancelled': task is not None}

@app.post('/api/ocr/library-chat')
async def library_chat(request: Request, chat: str = Form(...), request_id: str = Form(...)):
    if not vision_ready():
        raise HTTPException(503, 'O Qwen local não está preparado. Execute instalar-descricao.cmd.')
    try:
        if len(chat) > 100000:
            raise ValueError()
        data = LibraryChat.model_validate_json(chat)
        if not len(data.sources) <= data.matches <= data.total:
            raise ValueError()
    except ValueError as error:
        raise HTTPException(400, 'Confira a pergunta e os trechos da biblioteca.') from error
    return await run_job(request, request_id, None, 'vision', 'auto', chat=data.model_dump())


@app.post('/api/ocr/recognize')
async def recognize(request: Request, file: UploadFile = File(...), engine: str = Form('paddleocr'), rotation: str = Form('auto'), request_id: str = Form(''),
                    chat: str | None = Form(None)):
    if engine not in ('paddleocr', 'paddleocr-vl', 'vision') or rotation not in ('auto', '0', '90', '180', '270'):
        raise HTTPException(400, 'Leitor ou orientação inválidos.')
    options = {}
    if chat is not None:
        if engine != 'vision' or len(chat) > 80000:
            raise HTTPException(400, 'Conversa inválida para este leitor.')
        try:
            options['chat'] = PrintChat.model_validate_json(chat).model_dump()
        except ValueError as error:
            raise HTTPException(400, 'Confira a pergunta e o tamanho do histórico.') from error
    if engine == 'vision' and not vision_ready():
        raise HTTPException(503, 'A descrição visual ainda não está preparada. Execute instalar-descricao.cmd.')
    if engine != 'vision' and engine not in installed_engines():
        raise HTTPException(503, 'Os modelos deste leitor ainda não foram preparados. Execute instalar-leitores.cmd.')
    payload = await file.read(MAX_BYTES + 1)
    await file.close()
    if len(payload) > MAX_BYTES:
        raise HTTPException(413, 'Cada imagem pode ter no máximo 20 MB.')
    try:
        with Image.open(io.BytesIO(payload)) as image:
            if image.format not in ('PNG', 'JPEG', 'WEBP') or image.width * image.height > 40_000_000:
                raise ValueError('Formato ou tamanho inválido.')
            image.verify()
    except (UnidentifiedImageError, ValueError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(400, 'Use uma imagem PNG, JPG ou WebP válida, com até 40 megapixels.') from error
    RUNTIME.mkdir(exist_ok=True)
    descriptor, filename = tempfile.mkstemp(prefix='ocr-', suffix='.image', dir=RUNTIME)
    path = Path(filename)
    try:
        with os.fdopen(descriptor, 'wb') as output:
            output.write(payload)
        return await run_job(request, request_id, path, engine, rotation, **options)
    finally:
        path.unlink(missing_ok=True)


async def run_job(request, request_id, path, engine, rotation, **options):
    if request_id:
        try:
            UUID(request_id)
        except ValueError:
            raise HTTPException(400, 'Identificador inválido.')
        if request_id in jobs:
            raise HTTPException(409, 'Essa leitura já está em andamento.')
    task = asyncio.create_task(manager.recognize(path, engine, rotation, **options))
    try:
        if request_id:
            jobs[request_id] = task
        while not task.done():
            await asyncio.sleep(.25)
            if await request.is_disconnected():
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task
                raise HTTPException(499, 'Leitura cancelada.')
        if task.cancelled():
            raise HTTPException(499, 'Leitura cancelada.')
        return await task
    except asyncio.TimeoutError as error:
        raise HTTPException(504, 'A leitura demorou demais. Tente uma imagem menor.') from error
    except RuntimeError as error:
        raise HTTPException(503, str(error)[:500]) from error
    finally:
        if task is not None and not task.done():
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
        jobs.pop(request_id, None)
