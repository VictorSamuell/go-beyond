"""Download official models and run a local smoke test. Explicit installation only."""
import argparse
import json
from .environment import configure, ROOT

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('engine', choices=['paddleocr', 'paddleocr-vl'])
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    configure(offline=args.offline)
    if args.offline:
        from .environment import block_external_network
        block_external_network()
    from PIL import Image, ImageDraw, ImageFont
    from .engines import load_engine, infer
    image = Image.new('RGB', (1200, 700), 'white')
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 38)
    for y, text in [(80, 'CERTIFICADO DE ASTRONOMIA'), (180, 'Medalha de Ouro em 2025'), (280, 'Olimpíada Brasileira de Astronomia'), (380, 'Participação na modalidade presencial')]:
        draw.text((50, y), text, font=font, fill='black')
    pipeline = load_engine(args.engine)
    result = infer(pipeline, args.engine, image)
    print(json.dumps(result, ensure_ascii=False), flush=True)
    folder = ROOT / 'test-results'
    folder.mkdir(exist_ok=True)
    (folder / f'{args.engine}-smoke.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    if args.offline:
        if 'CERTIFICADO' not in result['text'].upper():
            raise RuntimeError('O teste local não reconheceu o documento de controle.')
        (ROOT / '.models' / f'{args.engine}.ready').write_text('offline-tested\n', encoding='utf-8')
    pipeline.close()

if __name__ == '__main__':
    main()
