"""Pinned official model files, downloaded explicitly during installation only."""
import hashlib
import time
import urllib.request
from .vision import MODEL_ID, MODEL_DIR, REVISION

WEIGHTS = [
    ('model-00001-of-00002.safetensors', 4967229296, '30a01a0556622645a3cce87b655bbbbbc1f170c196099f1b666c93202c3339a9'),
    ('model-00002-of-00002.safetensors', 3908490048, '046296a2a387efb43b0c997d5833c789604d168834f6e0d3064bf7bb13d002a6'),
]

def digest(path):
    result = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(8 * 1024 * 1024), b''):
            result.update(block)
    return result.hexdigest()

def download_model():
    from huggingface_hub import snapshot_download
    snapshot_download(MODEL_ID, revision=REVISION, local_dir=MODEL_DIR,
                      allow_patterns=['*.json', '*.txt', 'README.md'])
    for filename, expected_size, expected_hash in WEIGHTS:
        destination = MODEL_DIR / filename
        if destination.exists() and destination.stat().st_size == expected_size and digest(destination) == expected_hash:
            continue
        partial = destination.with_suffix('.download')
        start = time.monotonic(); last_report = start
        sha = hashlib.sha256(); count = 0
        url = f'https://huggingface.co/{MODEL_ID}/resolve/{REVISION}/{filename}'
        with urllib.request.urlopen(url, timeout=60) as source, partial.open('wb') as output:
            while block := source.read(4 * 1024 * 1024):
                output.write(block); sha.update(block); count += len(block)
                if time.monotonic() - last_report >= 10:
                    print(f'{filename}: {count / expected_size:.0%}', flush=True); last_report = time.monotonic()
        if count != expected_size or sha.hexdigest() != expected_hash:
            raise RuntimeError(f'O download de {filename} não passou na verificação SHA-256. Execute a instalação novamente.')
        partial.replace(destination)
        print(f'{filename}: SHA-256 verificado em {time.monotonic() - start:.0f}s.', flush=True)
