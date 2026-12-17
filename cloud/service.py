"""Wire format shared by the offline preview and the AWS handler."""
import base64
import hashlib
import json
import re
from datetime import datetime
from uuid import uuid4

MAX_BYTES = 3 * 1024 * 1024
COLLECTIONS = ('Tecnologia', 'Estudos', 'Receitas', 'Compras', 'Ideias', 'Outros')


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def check(condition, message='Dados inválidos.'):
    if not condition:
        raise Problem(400, message)


def string(value, limit, required=False):
    check(isinstance(value, str) and len(value) <= limit and (not required or value.strip()),
          f'Campo inválido ou maior que {limit} caracteres.')
    return value


def key(value):
    check(re.fullmatch('[0-9a-f]{64}', string(value, 64)))
    return value


def version(value):
    check(re.fullmatch('[0-9a-f]{32}', string(value, 32)))
    return value


def image(data, limit=MAX_BYTES):
    try:
        raw = base64.b64decode(string(data, 4 * limit // 3 + 4), validate=True)
    except ValueError as exc:
        raise Problem(400, 'Imagem inválida.') from exc
    check(0 < len(raw) <= limit, 'Imagem acima do limite.')
    if raw.startswith(b'\x89PNG\r\n\x1a\n'):
        return raw, 'png'
    if raw.startswith(b'\xff\xd8\xff'):
        return raw, 'jpeg'
    if raw.startswith(b'RIFF') and raw[8:12] == b'WEBP':
        return raw, 'webp'
    raise Problem(400, 'A Cloud aceita PNG, JPEG e WebP.')


def record(data):
    check(isinstance(data, dict))
    meta = {'id': key(data.get('id')), 'version': uuid4().hex}
    for field, size in [('title', 160), ('filename', 300), ('createdAt', 40), ('category', 24),
                        ('text', 40000), ('notes', 12000), ('description', 2000)]:
        meta[field] = string(data.get(field, ''), size, field in ('title', 'createdAt', 'filename'))
    try:
        datetime.fromisoformat(meta['createdAt'])
    except ValueError as exc:
        raise Problem(400, 'Data inválida.') from exc
    check(meta['category'] in COLLECTIONS and isinstance(data.get('favorite'), bool))
    meta['favorite'] = data['favorite']
    tags = data.get('tags', [])
    check(isinstance(tags, list) and len(tags) <= 12)
    meta['tags'] = [string(t, 60) for t in tags]
    meta['ocrStatus'] = 'error' if data.get('ocrStatus') == 'error' else 'done'
    preview = string(data.get('thumbnail'), 30000, True)
    check(preview.startswith('data:image/jpeg;base64,'))
    check(image(preview.split(',', 1)[1], 22500)[1] == 'jpeg')
    meta['thumbnail'] = preview
    check(len(json.dumps(meta, ensure_ascii=False).encode()) < 200000, 'Texto e miniatura grandes demais.')
    return meta


def library(store, user, data):
    op = data.get('op')
    if op == 'list':
        cursor = data.get('cursor')
        return store.page(user, key(cursor) if cursor else '')
    if op == 'image':
        raw = store.read(user, key(data.get('id')))
        return {'image': base64.b64encode(raw).decode('ascii')}
    if op == 'save':
        meta = record(data.get('item'))
        expected = data['item'].get('version')
        raw = None
        if expected is None:
            raw, fmt = image(data.get('image'))
            check(hashlib.sha256(raw).hexdigest() == meta['id'], 'Imagem divergente.')
            meta['mime'] = 'image/' + fmt
        else:
            version(expected)
        store.save(user, meta, expected, raw)
        return meta
    if op == 'remove':
        store.remove(user, key(data.get('id')), version(data.get('version')))
        return {'removed': True}
    if op == 'status':
        return store.status(user)
    raise Problem(400, 'Operação desconhecida.')


def ai_request(data):
    mode = data.get('mode')
    check(mode in ('library', 'print', 'ocr', 'describe'))
    raw, fmt, chat = None, None, None
    if mode != 'library':
        raw, fmt = image(data.get('image'), 1500000)
    if mode in ('library', 'print'):
        c = data.get('chat')
        check(isinstance(c, dict))
        history = c.get('history', [])
        check(isinstance(history, list) and len(history) <= 3 and all(isinstance(t, dict) for t in history))
        chat = {'question': string(c.get('question'), 1000, True),
                'history': [{'question': string(t.get('question'), 1000, True),
                             'answer': string(t.get('answer'), 1500, True)} for t in history]}
        if mode == 'library':
            sources = c.get('sources')
            check(isinstance(sources, list) and 1 <= len(sources) <= 6)
            check(type(c.get('total')) is int and type(c.get('matches')) is int
                  and len(sources) <= c['matches'] <= c['total'] <= 1000000)
            chat.update(sources=[string(s, 1300, True) for s in sources], total=c['total'], matches=c['matches'])
        else:
            chat['ocr'] = string(c.get('ocr', ''), 4000)
    return mode, raw, fmt, chat
