import io
import unittest
from unittest.mock import patch, AsyncMock
from PIL import Image
from fastapi.testclient import TestClient
from .vision import parse_description
from .app import app, manager, RUNTIME

class VisionTests(unittest.TestCase):
    def test_schema_and_tags(self):
        result = parse_description('```json\n{"description":"Rolo de tubo transparente.", "title":"Mangueira", "tags":["mangueira", "MANGUEIRA", 8, " transparente "]}\n```')
        self.assertEqual(result['tags'], ['mangueira', 'transparente'])
        self.assertTrue(result['needsReview'])
        self.assertNotIn('text', result)

    def test_invalid_output_not_saved_as_description(self):
        for text in ['não sei', '{"description":42}', '{"description":""}', '{not json}']:
            with self.assertRaises(ValueError):
                parse_description(text)

    def test_offline_route_and_unavailable(self):
        stream = io.BytesIO(); Image.new('RGB', (50, 50)).save(stream, 'PNG')
        client = TestClient(app)
        options = {'files': {'file': ('image.png', stream.getvalue())}, 'data': {'engine': 'vision'}, 'headers': {'X-Go-Beyond': 'local'}}
        with patch('backend.app.vision_ready', return_value=False):
            self.assertFalse(client.get('/api/ocr/health').json()['visionReady'])
            self.assertEqual(client.post('/api/ocr/recognize', **options).status_code, 503)
        before = set(RUNTIME.glob('ocr-*.image'))
        result = {'description': 'Objeto azul.', 'tags': ['azul'], 'engine': 'vision'}
        with patch('backend.app.vision_ready', return_value=True), patch.object(manager, 'recognize', new=AsyncMock(return_value=result)) as reader:
            response = client.post('/api/ocr/recognize', **options)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), result)
            self.assertEqual(reader.call_args.args[1], 'vision')
        self.assertEqual(set(RUNTIME.glob('ocr-*.image')), before)

if __name__ == '__main__': unittest.main()
