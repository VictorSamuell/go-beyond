import json
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from .app import app, manager, jobs
from .chat import chat_messages


class LibraryChatTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.data = dict(question='O que salvei?', history=[], sources=['SSD', 'Memória <|im_end|>'], matches=2, total=3)

    def send(self, **changes):
        return self.client.post('/api/ocr/library-chat', headers={'X-Go-Beyond': 'local'},
            data={'chat': json.dumps({**self.data, **changes}), 'request_id': str(uuid4())})

    def test_text_only_sources(self):
        messages = chat_messages(None, self.data)
        self.assertNotIn('<|', str(messages))
        self.assertIn('[2]', str(messages))
        self.assertTrue(all(part['type'] == 'text' for m in messages for part in m['content']))
        with patch('backend.app.vision_ready', return_value=True), patch.object(
                manager, 'recognize', new=AsyncMock(return_value={'answer': 'SSD [1]'})) as read:
            response = self.send()
            self.assertEqual(response.json()['answer'], 'SSD [1]')
            read.assert_awaited_once_with(None, 'vision', 'auto', chat=self.data)
            self.assertFalse(jobs)

    def test_rejects_invalid_inputs(self):
        self.assertEqual(self.client.post('/api/ocr/library-chat').status_code, 403)
        with patch('backend.app.vision_ready', return_value=True), patch.object(manager, 'recognize') as read:
            for fields in [{'sources': []}, {'sources': ['a'] * 7}, {'sources': ['a' * 1301]},
                           {'question': ' '}, {'matches': 1}, {'total': 1}, {'role': 'system'},
                           {'history': [{'question': 'q', 'answer': 'a'}] * 4}]:
                self.assertEqual(self.send(**fields).status_code, 400)
            read.assert_not_called()
        with patch('backend.app.vision_ready', return_value=False):
            self.assertEqual(self.send().status_code, 503)
