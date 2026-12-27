"""Local creative projects. The hub owns the profile lock and session checks."""
import json
import re
import shutil

from project import atomic, check, dump, guarded, now, text, uid

MIB = 1 << 20


def command(root, data):
    folder = guarded(root, 'creative372/marker').parent
    items = []
    for path in folder.glob('*.mcreative'):
        if not re.fullmatch(r'[a-f0-9]{32}', path.stem):
            continue
        file = guarded(root, 'creative372/'+path.name)
        with file.open('rb') as stream:
            entry = json.loads(stream.readline(4096))
        check(entry['id'] == file.stem)
        entry['bytes'] = file.stat().st_size
        items.append(entry)
    items.sort(key=lambda x: x['at'], reverse=True)
    op = data['action']
    if op == 'list':
        return {'items': items}
    ident = data.get('id', '')
    check(isinstance(ident, str) and (not ident or re.fullmatch('[a-f0-9]{32}', ident)))
    item = next((entry for entry in items if entry['id'] == ident), None)
    check(not ident or item, 'Откройте проект из списка текущего профиля')
    if op == 'open':
        check(item)
        path = guarded(root, 'creative372/'+ident+'.mcreative')
        check(path.stat().st_size <= 12*MIB)
        with path.open('rb') as stream:
            return dict(**json.loads(stream.readline(4096)), project=json.loads(stream.read()))
    check(op == 'save')
    board = data['project']
    check(type(board) is dict and board.get('schema') == 'mango-creative-1')
    check(isinstance(board['pages'], list) and 1 <= len(board['pages']) <= 24)
    check(isinstance(board['tasks'], list) and len(board['tasks']) <= 120)
    name = text(data['name'], 90)
    if not item:
        check(len(items) < 100, 'Не более 100 проектов в профиле')
        ident = uid()
    path = guarded(root, 'creative372/'+ident+'.mcreative')
    if item:
        check(item['revision'] == data.get('revision'),
              'Проект изменён в другой вкладке. Сохраните как копию.')
    else:
        check(not path.exists())
    meta = dict(id=ident, revision=uid(), name=name, at=now())
    payload = dump(meta) + b'\n' + dump(board)
    check(len(payload) <= 12*MIB, 'Проект больше 12 МиБ. Сохраните на диск или уменьшите число изображений.')
    others = [entry for entry in items if entry['id'] != ident]
    check(sum(row['bytes'] for row in others)+len(payload) <= 256*MIB, 'В студии заполнены 256 МиБ. Используйте экспорт проекта.')
    check(shutil.disk_usage(root).free > len(payload)+16*MIB, 'Мало места для сохранения')
    atomic(path, payload)
    meta['bytes'] = len(payload)
    items = [meta]+others
    return dict(saved=meta, items=items)
