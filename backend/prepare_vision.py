import argparse
import json
from .environment import configure, block_external_network, MODELS, ROOT

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--download-only', action='store_true')
    parser.add_argument('--offline', action='store_true')
    parser.add_argument('--image')
    args = parser.parse_args()
    configure(offline=args.offline)
    from .vision import MODEL_ID, MODEL_DIR, REVISION, VisionReader
    if not args.offline:
        from .download_vision import download_model
        download_model()
    if args.download_only:
        return
    configure(offline=True)
    block_external_network()
    from PIL import Image, ImageDraw
    if args.image:
        with Image.open(args.image) as source:
            image = source.copy()
    else:
        image = Image.new('RGB', (512, 512), 'white')
        draw = ImageDraw.Draw(image)
        draw.rectangle((70, 140, 220, 300), fill='blue')
        draw.ellipse((280, 140, 440, 300), fill='red')
    reader = VisionReader()
    try:
        result = reader.describe(image)
        (ROOT / 'test-results').mkdir(exist_ok=True)
        (ROOT / 'test-results' / 'vision-smoke.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
        (MODELS / 'vision.ready').write_text(REVISION + '\n', encoding='utf-8')
        print(json.dumps(result, ensure_ascii=False), flush=True)
    finally:
        reader.close()

if __name__ == '__main__':
    main()
