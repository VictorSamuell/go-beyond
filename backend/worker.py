import json
import os
import sys
import traceback
from .environment import configure, block_external_network
from .lifecycle import watch_parent

def main():
    configure(offline=True)
    watch_parent(int(os.environ.get('GO_BEYOND_WORKER_PARENT_PID', os.getppid())))
    block_external_network()
    from PIL import Image
    from .engines import load_engine, infer
    pipeline = None
    for line in sys.stdin:
        try:
            request = json.loads(line)
            if pipeline is None:
                pipeline = load_engine(sys.argv[1])
            if request['path'] is None:
                result = infer(pipeline, sys.argv[1], None, chat=request['chat'])
            else:
                with Image.open(request['path']) as image:
                    result = infer(pipeline, sys.argv[1], image, rotation=request.get('rotation', 'auto'),
                                   chat=request.get('chat'))
            response = {'ok': True, 'result': result}
        except Exception as error:
            traceback.print_exc(file=sys.stderr)
            response = {'ok': False, 'error': str(error)}
        print('GO_BEYOND_RESULT ' + json.dumps(response, ensure_ascii=True), flush=True)
    if pipeline is not None:
        pipeline.close()

if __name__ == '__main__':
    main()
