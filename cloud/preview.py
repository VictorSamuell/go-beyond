"""Loopback-only Cloud preview with its own users, sessions and SQLite library."""
import hashlib
import hmac
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import sqlite3
import tempfile
import time
from contextlib import closing

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend.app import ROOT, RUNTIME, lifespan, run_job, vision_ready
from .service import Problem, ai_request, check, library, string

test_id = os.getenv('GB_TEST_DB', '')
DB = RUNTIME / (f'test-{test_id}.sqlite' if re.fullmatch('[a-f0-9]{32}', test_id) else 'preview.sqlite')
app = FastAPI(lifespan=lifespan, docs_url=None, openapi_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['127.0.0.1', 'localhost', 'testserver'])
sessions = {}
attempts = {}


def connect():
    db = sqlite3.connect(DB)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS accounts(email TEXT PRIMARY KEY, salt BLOB, password BLOB);
    CREATE TABLE IF NOT EXISTS prints(owner TEXT, id TEXT, version TEXT, metadata TEXT, original BLOB,
        PRIMARY KEY(owner,id));
    CREATE TABLE IF NOT EXISTS usage(owner TEXT, month TEXT, calls INTEGER, PRIMARY KEY(owner,month));
    """)
    return db


class PreviewStore:
    def __init__(self, db):
        self.db = db

    def page(self, user, cursor):
        rows = self.db.execute('SELECT metadata FROM prints WHERE owner=? AND id>? ORDER BY id LIMIT 21',
                               (user, cursor)).fetchall()
        data = [json.loads(r[0]) for r in rows[:20]]
        return {'items': data, 'cursor': data[-1]['id'] if len(rows) > 20 else ''}

    def read(self, user, uid):
        row = self.db.execute('SELECT original FROM prints WHERE owner=? AND id=?', (user, uid)).fetchone()
        if not row:
            raise Problem(404, 'Print não encontrado.')
        return row[0]

    def save(self, user, meta, expected, raw):
        uid = meta['id']
        if expected is None:
            result = self.db.execute('INSERT OR IGNORE INTO prints VALUES(?,?,?,?,?)',
                                     (user, uid, meta['version'], json.dumps(meta), raw))
        else:
            row = self.db.execute('SELECT metadata FROM prints WHERE owner=? AND id=?', (user, uid)).fetchone()
            if not row:
                raise Problem(409, 'Print removido. Sincronize a biblioteca.')
            meta['mime'] = json.loads(row[0])['mime']
            result = self.db.execute('UPDATE prints SET version=?, metadata=? WHERE owner=? AND id=? AND version=?',
                                     (meta['version'], json.dumps(meta), user, uid, expected))
        if not result.rowcount:
            raise Problem(409, 'Outra sessão já salvou este print. Sincronize antes de editar.')

    def remove(self, user, uid, expected):
        if not self.db.execute('DELETE FROM prints WHERE owner=? AND id=? AND version=?',
                               (user, uid, expected)).rowcount:
            raise Problem(409, 'O print mudou. Sincronize antes de excluir.')

    def status(self, user):
        row = self.db.execute('SELECT calls FROM usage WHERE owner=? AND month=?',
                              (user, time.strftime('%Y-%m', time.gmtime()))).fetchone()
        return {'used': row[0] if row else 0, 'limit': 300, 'ready': vision_ready(), 'user': user}

    def reserve(self, user):
        result = self.db.execute("""INSERT INTO usage VALUES(?,?,1)
            ON CONFLICT(owner,month) DO UPDATE SET calls=calls+1 WHERE calls<300""",
            (user, time.strftime('%Y-%m', time.gmtime())))
        if not result.rowcount:
            raise Problem(429, 'Limite mensal de IA atingido.')


def login(db, data):
    email = string(data.get('email'), 254, True).lower().strip()
    password = string(data.get('password'), 128, True)
    check(re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email) and len(password) >= 10,
          'Use um e-mail válido e uma senha de teste com ao menos 10 caracteres.')
    now = time.monotonic()
    recent = [t for t in attempts.get(email, []) if now - t < 60]
    if len(recent) >= 8:
        raise Problem(429, 'Aguarde um minuto antes de tentar de novo.')
    attempts[email] = recent + [now]
    row = db.execute('SELECT salt,password FROM accounts WHERE email=?', (email,)).fetchone()
    salt = row[0] if row else secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)
    if data['op'] == 'register':
        if row:
            raise Problem(409, 'E-mail já cadastrado nesta prévia. Use Entrar.')
        db.execute('INSERT INTO accounts VALUES(?,?,?)', (email, salt, digest))
    elif not row or not hmac.compare_digest(row[1], digest):
        raise Problem(401, 'E-mail ou senha incorretos.')
    token = secrets.token_urlsafe(32)
    for expired in [key for key, (_, expiry) in sessions.items() if expiry <= now]:
        sessions.pop(expired)
    sessions[token] = (email, now + 3600)
    attempts.pop(email, None)
    return {'token': token}


@app.get('/cloud-config.json')
def settings():
    return JSONResponse({'preview': True, 'api': '/api/cloud'}, headers={'Cache-Control': 'no-store'})


@app.post('/api/cloud')
async def api(request: Request):
    try:
        if request.headers.get('origin') != str(request.base_url).rstrip('/') or request.headers.get('x-go-beyond') != 'cloud':
            raise Problem(403, 'Origem não autorizada.')
        if not 0 < int(request.headers.get('content-length', '0')) <= 4700000:
            raise Problem(413, 'Requisição muito grande.')
        data = await request.json()
        check(isinstance(data, dict))
        op = data.get('op')
        token = request.headers.get('authorization', '').removeprefix('Bearer ')
        with closing(connect()) as db, db:
            if op in ('login', 'register'):
                return login(db, data)
            user, expiry = sessions.get(token, ('', 0))
            if not user or expiry <= time.monotonic():
                sessions.pop(token, None)
                raise Problem(401, 'Sessão expirada.')
            if op == 'logout':
                sessions.pop(token, None)
                return {'ok': True}
            store = PreviewStore(db)
            if op != 'ai':
                return library(store, user, data)
            mode, raw, _, chat = ai_request(data)
            if not vision_ready():
                raise Problem(503, 'Instale o Qwen local para usar a IA na prévia.')
            store.reserve(user)
        path = None
        try:
            if raw:
                from PIL import Image
                import io
                with Image.open(io.BytesIO(raw)) as original:
                    check(original.width * original.height <= 4000000)
                    original.verify()
                with tempfile.NamedTemporaryFile(dir=RUNTIME, delete=False) as out:
                    path = Path(out.name)
                    out.write(raw)
            if mode == 'ocr':
                chat = {'question': 'Transcreva apenas o texto visível da imagem. Sem texto, retorne apenas [VAZIO].',
                        'ocr': '', 'history': []}
            result = await run_job(request, '', path, 'vision', 'auto', chat=chat)
            if mode == 'ocr':
                return {'text': '' if result['answer'] == '[VAZIO]' else result['answer'], 'engine': 'vision',
                        'needsReview': True}
            return result
        finally:
            if path:
                path.unlink(missing_ok=True)
    except Problem as exc:
        return JSONResponse({'detail': str(exc)}, status_code=exc.status)
    except (ValueError, OSError):
        return JSONResponse({'detail': 'Formato de dados inválido.'}, status_code=400)


# Windows can map .mjs to text/plain, which browsers refuse for module workers.
mimetypes.add_type('text/javascript', '.mjs')
app.mount('/', StaticFiles(directory=ROOT / 'dist-cloud', html=True), name='site')
