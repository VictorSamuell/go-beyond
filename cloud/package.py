"""Build offline. Only --publish makes AWS calls, and requires a configured AWS CLI."""
import argparse
import json
from pathlib import Path
import subprocess
import textwrap
import time
import urllib.request
from zipfile import ZipFile, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUTPUT = ROOT / '.runtime' / 'release'
STACK = OUTPUT / 'go-beyond.yaml'
SITE = OUTPUT / 'go-beyond-cloud.zip'


def package(settings=None):
    OUTPUT.mkdir(parents=True, exist_ok=True)
    shared = (HERE / 'service.py').read_text(encoding='utf-8')
    handler = (HERE / 'aws_handler.py').read_text(encoding='utf-8')
    fields = (ROOT / 'backend' / 'context_fields.py').read_text(encoding='utf-8')
    handler = handler.replace('from backend.context_fields import DESCRIPTION_PROMPT, extract_context', '')
    code = fields + '\n' + shared + '\n' + handler.replace('from .service import Problem, library, ai_request, check', '')
    compile(code, 'index.py', 'exec')
    template = (HERE / 'stack.yaml.in').read_text(encoding='utf-8')
    template = template.replace('          # INSERT_HANDLER', textwrap.indent(code, ' ' * 10))
    if len(template.encode()) > 51200:
        raise ValueError('A infraestrutura excede o tamanho máximo do modelo local.')
    STACK.write_text(template, encoding='utf-8', newline='\n')
    with ZipFile(SITE, 'w', ZIP_DEFLATED) as bundle:
        dist = ROOT / 'dist-cloud'
        for file in [dist / 'index.html', dist / 'favicon.svg', *sorted((dist / 'assets').rglob('*'))]:
            if file.is_file() and (file.suffix in ('.html', '.js', '.mjs', '.css', '.svg', '.wasm', '.icc', '.bcmap', '.ttf', '.pfb') or file.name.startswith('LICENSE')):
                bundle.write(file, file.relative_to(dist).as_posix())
        if settings:
            bundle.writestr('cloud-config.json', json.dumps(settings))
    print('Pacote gerado em', OUTPUT)


def publish(args):
    def aws(*parts):
        result = subprocess.run(['aws', *parts, '--region', args.region, '--output', 'json', '--no-cli-pager'],
                                check=True, capture_output=True, encoding='utf-8')
        return json.loads(result.stdout or '{}')

    current = aws('sts', 'get-caller-identity')['Account']
    if args.account != current:
        raise SystemExit('A conta AWS ativa não corresponde ao número informado.')
    subprocess.run(['aws', 'cloudformation', 'deploy', '--region', args.region, '--stack-name', args.stack,
        '--template-file', str(STACK), '--capabilities', 'CAPABILITY_IAM', '--no-fail-on-empty-changeset',
        '--parameter-overrides', f'PerUser={args.limit}', f'GlobalCalls={args.total}'], check=True)
    stack = aws('cloudformation', 'describe-stacks', '--stack-name', args.stack)['Stacks'][0]
    out = {v['OutputKey']: v['OutputValue'] for v in stack['Outputs']}
    package(dict(api=out['Api'], domain=out['Domain'], clientId=out['Client']))
    branch = ['--app-id', out['App'], '--branch-name', 'main']
    deployment = aws('amplify', 'create-deployment', *branch)
    upload = urllib.request.Request(deployment['zipUploadUrl'], data=SITE.read_bytes(),
                                    headers={'Content-Type': 'application/zip'}, method='PUT')
    with urllib.request.urlopen(upload, timeout=90) as response:
        if response.status != 200:
            raise SystemExit('Falha ao enviar a interface.')
    job = ['--job-id', deployment['jobId']]
    aws('amplify', 'start-deployment', *branch, *job)
    for _ in range(90):
        status = aws('amplify', 'get-job', *branch, *job)['job']['summary']['status']
        if status == 'SUCCEED':
            print('Site', out['Website'], 'Cognito', out['Pool'])
            return
        if status in ('FAILED', 'CANCELLED'):
            raise SystemExit('Publicação interrompida. Confira o Amplify.')
        time.sleep(10)
    raise SystemExit('Confira o andamento no Amplify.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--publish', action='store_true')
    parser.add_argument('--region', choices=['us-east-1', 'sa-east-1'], default='us-east-1')
    parser.add_argument('--account')
    parser.add_argument('--limit', type=int, default=300)
    parser.add_argument('--total', type=int, default=1000)
    parser.add_argument('--stack', default='go-beyond-cloud')
    args = parser.parse_args()
    package()
    if args.publish:
        if not args.account:
            parser.error('Informe --account com o número da conta de destino.')
        publish(args)
