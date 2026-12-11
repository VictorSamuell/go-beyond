import asyncio
import io
import unittest
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from PIL import Image
from .app import app, manager, RUNTIME

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        stream = io.BytesIO(); Image.new('RGB', (50, 50), 'white').save(stream, 'PNG')
        self.payload = stream.getvalue()

    def post(self, **kwargs):
        return self.client.post('/api/ocr/recognize', headers={'X-Go-Beyond': 'local'}, **kwargs)

    def test_boundary(self):
        self.assertEqual(self.client.post('/api/ocr/release').status_code, 403)
        self.assertEqual(self.client.get('/api/ocr/health', headers={'Origin': 'https://example.com'}).status_code, 403)
        self.assertEqual(self.client.get('/api/ocr/health', headers={'Host': 'example.com'}).status_code, 400)
        self.assertEqual(self.post(files={'file': ('x.png', self.payload)}, data={'engine': 'unknown'}).status_code, 400)
        with patch('backend.app.installed_engines', return_value=['paddleocr']):
            self.assertEqual(self.post(files={'file': ('x.png', b'not an image')}).status_code, 400)

    def test_success_and_cleanup(self):
        before = set(RUNTIME.glob('ocr-*.image'))
        async def read(path, engine, rotation):
            self.assertTrue(path.exists()); self.assertEqual(engine, 'paddleocr')
            return {'text': 'CERTIFICADO', 'engine': engine}
        with patch('backend.app.installed_engines', return_value=['paddleocr']), patch.object(manager, 'recognize', side_effect=read):
            response = self.post(files={'file': ('x.png', self.payload)})
        self.assertEqual(response.status_code, 200); self.assertEqual(response.json()['text'], 'CERTIFICADO')
        self.assertEqual(set(RUNTIME.glob('ocr-*.image')), before)

    def test_failure_cleanup(self):
        before = set(RUNTIME.glob('ocr-*.image'))
        with patch('backend.app.installed_engines', return_value=['paddleocr']), patch.object(manager, 'recognize', new=AsyncMock(side_effect=RuntimeError('Falha de teste'))):
            response = self.post(files={'file': ('x.png', self.payload)})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(set(RUNTIME.glob('ocr-*.image')), before)

if __name__ == '__main__': unittest.main()
