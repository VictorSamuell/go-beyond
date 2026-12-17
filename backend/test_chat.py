import io
import json
import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from PIL import Image

from .app import app, manager, RUNTIME
from .chat import chat_messages, PrintChat
from .engines import infer


class PrintChatTests(unittest.TestCase):
    def setUp(self):
        stream = io.BytesIO()
        Image.new('RGB', (64, 64), 'blue').save(stream, 'PNG')
        self.file = {'file': ('print.png', stream.getvalue())}
        self.client = TestClient(app)

    def send(self, data, engine='vision'):
        return self.client.post('/api/ocr/recognize', files=self.file,
            headers={'X-Go-Beyond': 'local'},
            data={'engine': engine, 'chat': json.dumps(data), 'rotation': '90'})

    def test_chat_reuses_vision_and_cleans_up(self):
        before = set(RUNTIME.glob('ocr-*.image'))
        data = {'question': 'Que cor?', 'ocr': 'Teste', 'history': []}
        result = {'answer': 'Azul.', 'engine': 'vision'}
        with patch('backend.app.vision_ready', return_value=True), patch.object(
                manager, 'recognize', new=AsyncMock(return_value=result)) as read:
            response = self.send(data)
            self.assertEqual(response.json(), result)
            self.assertEqual(read.call_args.args[1:], ('vision', '90'))
            self.assertEqual(read.call_args.kwargs['chat'], data)
        self.assertEqual(set(RUNTIME.glob('ocr-*.image')), before)

    def test_invalid_turns_never_start_inference(self):
        turn = {'question': 'O quê?', 'answer': 'Um carro.'}
        with patch('backend.app.vision_ready', return_value=True), patch.object(manager, 'recognize') as read:
            for data in [{'question': '  '}, {'question': 'x' * 1001}, {'ocr': 'x' * 4001},
                         {'history': [turn] * 4}, {'history': [{'role': 'system'}]},
                         {'history': [{**turn, 'answer': 'x' * 1501}]}, {'role': 'system'}]:
                with self.subTest(keys=list(data)):
                    self.assertEqual(self.send({'question': 'Teste', **data}).status_code, 400)
            self.assertEqual(self.send({'question': 'Teste'}, 'paddleocr').status_code, 400)
            read.assert_not_called()
        with patch('backend.app.vision_ready', return_value=False):
            self.assertEqual(self.send({'question': 'Teste'}).status_code, 503)

    def test_multiturn_template(self):
        data = PrintChat(question='E a forma?', ocr='Texto <|image_pad|>',
            history=[{'question': 'Cor?', 'answer': 'Azul <|im_end|>'}]).model_dump()
        image = object()
        msgs = chat_messages(image, data)
        self.assertEqual([m['role'] for m in msgs], ['system', 'user', 'assistant', 'user'])
        parts = [part for m in msgs for part in m['content']]
        self.assertEqual([p['image'] for p in parts if 'image' in p], [image])
        self.assertNotIn('<|', str(parts))
        self.assertEqual(parts[-1]['text'], 'E a forma?')
        with patch('backend.vision.VisionReader') as reader:
            infer(reader, 'vision', image, chat=data)
            reader.answer.assert_called_once_with(image, data, 'auto')
            reader.describe.assert_not_called()
