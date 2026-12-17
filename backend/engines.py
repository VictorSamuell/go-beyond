import time

ENGINES = ('paddleocr', 'paddleocr-vl', 'vision')

def load_engine(name):
    if name == 'vision':
        from .vision import VisionReader
        return VisionReader()
    import torch
    from paddleocr import PaddleOCR, PaddleOCRVL
    from paddlex.inference import load_pipeline_config
    torch.set_num_threads(4)
    device = 'gpu:0' if torch.cuda.is_available() else 'cpu'
    if name == 'paddleocr':
        return PaddleOCR(lang='pt', ocr_version='PP-OCRv6', device=device, engine='transformers',
                         use_doc_orientation_classify=True, use_doc_unwarping=True,
                         use_textline_orientation=True, text_recognition_batch_size=4)
    if name == 'paddleocr-vl':
        config = load_pipeline_config('PaddleOCR-VL-1.8')
        config['batch_size'] = 1
        config['SubModules']['VLRecognition']['batch_size'] = 1
        config['SubModules']['LayoutDetection']['batch_size'] = 1
        return PaddleOCRVL(pipeline_version='v1.8', paddlex_config=config, device=device,
                           engine='transformers',
                           use_doc_orientation_classify=True, use_doc_unwarping=False,
                           use_layout_deform=True, use_queues=False)
    raise ValueError('Leitor desconhecido.')

def infer(pipeline, name, image, *, rotation='auto', chat=None):
    if chat is not None:
        if name != 'vision':
            raise ValueError('A conversa requer o modelo de visão.')
        return pipeline.answer(image, chat, rotation)
    if name == 'vision':
        return pipeline.describe(image, rotation)
    import numpy as np
    from PIL import Image, ImageOps
    image = ImageOps.exif_transpose(image).convert('RGB')
    small_source = max(image.size) < 900
    if rotation != 'auto':
        image = image.rotate(-int(rotation), expand=True, fillcolor='white')
    if name == 'paddleocr' and max(image.size) < 1600:
        scale = min(3, 1600 / max(image.size))
        image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    # OpenCV-based PaddleX input expects BGR.
    array = np.asarray(image)[:, :, ::-1].copy()
    start = time.perf_counter()
    kwargs = {'use_doc_orientation_classify': rotation == 'auto'}
    if name == 'paddleocr-vl':
        kwargs.update(max_new_tokens=3072, max_pixels=1280 * 1280, temperature=0.0)
    pages = list(pipeline.predict(array, **kwargs))
    page = pages[0]
    if name == 'paddleocr':
        texts = [str(t) for t in page['rec_texts']]
        scores = list(page['rec_scores'])
        text = '\n'.join(texts)
        total = sum(max(1, len(t)) for t in texts)
        confidence = round(100 * sum(float(s) * max(1, len(t)) for t, s in zip(texts, scores)) / max(1, total))
        title = next((t for t, s in zip(texts, scores) if float(s) >= .8 and len(t) >= 5), '')[:90]
        return {'text': text, 'confidence': confidence, 'needsReview': confidence < 85 or small_source,
                'suggestedTitle': title, 'engine': name, 'version': 3, 'seconds': round(time.perf_counter() - start, 2), 'rotation': int(rotation) if rotation != 'auto' else 0}
    markdown = page.markdown
    text = markdown['markdown_texts'] if isinstance(markdown, dict) else str(markdown)
    from .text_output import editable_text
    text = editable_text(text)
    # VLMs have no calibrated OCR confidence; do not invent a percentage.
    title = next((line.lstrip('# ').strip() for line in text.splitlines() if len(line.strip()) >= 5 and not line.startswith(('!', '<'))), '')[:90]
    return {'text': text, 'confidence': None, 'needsReview': True, 'suggestedTitle': title,
            'engine': name, 'version': 3, 'seconds': round(time.perf_counter() - start, 2), 'rotation': int(rotation) if rotation != 'auto' else 0}

