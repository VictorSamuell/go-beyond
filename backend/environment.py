import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / '.models'
RUNTIME = ROOT / '.runtime'

def configure(*, offline=True):
    MODELS.mkdir(exist_ok=True)
    RUNTIME.mkdir(exist_ok=True)
    os.environ['HF_HOME'] = str(MODELS / 'huggingface')
    os.environ['PADDLE_PDX_CACHE_HOME'] = str(MODELS / 'paddlex')
    os.environ['PADDLE_HOME'] = str(MODELS / 'paddle')
    os.environ['PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK'] = 'True'
    os.environ['PADDLE_PDX_MODEL_SOURCE'] = 'huggingface'
    os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
    os.environ['HF_HUB_DISABLE_XET'] = '1'
    os.environ['DO_NOT_TRACK'] = '1'
    os.environ['TOKENIZERS_PARALLELISM'] = 'false'
    os.environ['HF_HUB_DISABLE_SYMLINKS_WARNING'] = '1'
    os.environ['OMP_NUM_THREADS'] = '4'
    if offline:
        os.environ['HF_HUB_OFFLINE'] = '1'
        os.environ['TRANSFORMERS_OFFLINE'] = '1'
    else:
        os.environ.pop('HF_HUB_OFFLINE', None)
        os.environ.pop('TRANSFORMERS_OFFLINE', None)

def block_external_network():
    """Fail closed if a library attempts a network connection during inference."""
    import ipaddress
    import socket
    original = socket.socket.connect
    def local_connect(sock, address):
        if isinstance(address, tuple):
            host = str(address[0])
            try:
                allowed = ipaddress.ip_address(host).is_loopback
            except ValueError:
                allowed = host.lower() == 'localhost'
            if not allowed:
                raise OSError('Go Beyond bloqueou uma conexão externa durante a leitura local.')
        return original(sock, address)
    socket.socket.connect = local_connect

