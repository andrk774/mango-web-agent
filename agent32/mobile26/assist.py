"""Console adapter for the current, explicitly authorized assistant session."""
import argparse
import base64
import json
import socket
import sys
from .server import SOCKET
from .features import ACTIONS


def send(request):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
        client.settimeout(3)
        client.connect(str(SOCKET))
        client.sendall(json.dumps(request).encode()+b'\n')
        with client.makefile('rb') as reply:
            result = json.loads(reply.readline(210000))
    if 'error' in result:
        raise SystemExit(result['error'])
    return result


def main():
    p = argparse.ArgumentParser(description='Mango · просмотр и предложения с ручным подтверждением.')
    p.add_argument('kind', choices=('view', 'read', 'status', 'suggest', 'stop'))
    p.add_argument('action', nargs='?', choices=ACTIONS)
    args = p.parse_args()
    request = {'op':args.kind}
    if args.kind=='suggest':
        if not args.action:p.error('Выберите действие для подтверждения на телефоне.')
        request['action']=args.action
    elif args.action:
        p.error('Действие передаётся только с suggest.')
    try:
        result = send(request)
    except (OSError, ValueError):
        raise SystemExit('Локальный сокет Mango недоступен.')
    frame = result.pop('frame', None)
    if args.kind=='view': result.pop('report',None)
    if args.kind=='view':
        if not frame:
            raise SystemExit('Нет свежего кадра.')
        if sys.stdout.isatty():
            p.error('Передавайте JPEG из stdout в просмотрщик.')
        print(json.dumps(result,ensure_ascii=False),file=sys.stderr)
        sys.stdout.buffer.write(base64.b64decode(frame,validate=True))
    else:
        print(json.dumps(result,ensure_ascii=False))


if __name__=='__main__':
    main()
