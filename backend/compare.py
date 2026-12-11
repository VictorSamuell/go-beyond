"""Local benchmark. Runs one engine per process; no images leave this PC."""
import argparse
import json
import subprocess
import sys
import time
import unicodedata
from pathlib import Path
from .environment import ROOT, configure, block_external_network

def normalized(value):
    return ''.join(c for c in unicodedata.normalize('NFD', value.lower()) if unicodedata.category(c) != 'Mn')

def build_fixtures(paths):
    from PIL import Image, ImageDraw, ImageFont
    folder = ROOT / 'test-results' / 'paddle-fixtures'
    folder.mkdir(parents=True, exist_ok=True)
    image = Image.new('RGB', (1400, 900), 'white')
    draw = ImageDraw.Draw(image)
    big = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 46)
    font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 30)
    draw.text((70, 80), 'CERTIFICADO DE ASTRONOMIA', font=big, fill='black')
    lines = ['A Sociedade Astronômica Brasileira concede este certificado a', 'Mariana Oliveira dos Santos', 'Medalha de Ouro', '28ª Olimpíada Brasileira de Astronomia e Astronáutica', 'Participação na modalidade presencial em 2025.', 'Rio de Janeiro, 1 de outubro de 2025.']
    for i, text in enumerate(lines):
        draw.text((70, 190 + 70 * i), text, font=font, fill='black')
    terms = ['certificado', 'mariana oliveira dos santos', 'medalha de ouro', '28', 'astronomia', 'astronautica', 'presencial', '2025', 'rio de janeiro', '1 de outubro']
    fixtures = []
    for name, img in [('documento', image), ('documento-girado', image.rotate(-90, expand=True))]:
        file = folder / f'{name}.png'; img.save(file)
        fixtures.append({'name': name, 'path': str(file), 'terms': terms})
    specs = [((56, 151, 468, 460), 'folha-reduzida', []), ((42, 145, 453, 445), 'certificado-reduzido', ['certificado', 'victor samuel dos santos', 'medalha de ouro', 'astronomia', 'astronautica', '28', '2025', 'rio de janeiro', '1 de outubro'])]
    for path, (box, name, terms) in zip(paths, specs):
        with Image.open(path) as source:
            file = folder / f'{name}.png'; source.crop(box).save(file)
        fixtures.append({'name': name, 'path': str(file), 'terms': terms})
    (folder / 'fixtures.json').write_text(json.dumps(fixtures, ensure_ascii=False), encoding='utf-8')
    return folder / 'fixtures.json'

def run_engine(engine, manifest):
    configure(offline=True); block_external_network()
    import torch
    from PIL import Image
    from .engines import load_engine, infer
    start = time.perf_counter()
    pipeline = load_engine(engine)
    load_time = round(time.perf_counter() - start, 2)
    results = []
    for fixture in json.loads(Path(manifest).read_text(encoding='utf-8')):
        with Image.open(fixture['path']) as image:
            result = infer(pipeline, engine, image)
        actual = normalized(result['text'])
        matched = [term for term in fixture['terms'] if normalized(term) in actual]
        record = {**result, 'fixture': fixture['name'], 'matched': matched, 'expectedTerms': fixture['terms'], 'loadSeconds': load_time, 'peakGpuMB': round(torch.cuda.max_memory_allocated() / 1024**2) if torch.cuda.is_available() else 0}
        results.append(record)
        print(json.dumps({key: record[key] for key in ['engine', 'fixture', 'seconds', 'matched', 'peakGpuMB']}, ensure_ascii=False), flush=True)
    destination = ROOT / 'test-results' / f'comparison-{engine}.json'
    destination.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
    pipeline.close()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--engine', choices=['paddleocr', 'paddleocr-vl'])
    parser.add_argument('--manifest')
    parser.add_argument('screenshots', nargs='*')
    args = parser.parse_args()
    if args.engine:
        run_engine(args.engine, args.manifest)
    else:
        manifest = build_fixtures(args.screenshots)
        for engine in ['paddleocr', 'paddleocr-vl']:
            subprocess.run([sys.executable, '-m', 'backend.compare', '--engine', engine, '--manifest', str(manifest)], cwd=ROOT, check=True)

if __name__ == '__main__':
    main()
