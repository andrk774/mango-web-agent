"""Parsing rules shared by the local worker, agent checks and sales reports."""
import csv
import io
import re
import json
import math
import unicodedata


def csv_reader(source):
    # Only inspect the first header field. A sample can end inside a data cell.
    source=source.removeprefix('\ufeff')
    header=re.match(r'[\r\n]*(?:"(?:[^"]|"")*"|[^",;\t\r\n]*)([,;\t])',source)
    delimiter=header[1] if header else ','
    return csv.reader(io.StringIO(source,newline=''),delimiter=delimiter,strict=True)


def json_pairs(items):
    result=dict(items)
    if len(result)!=len(items):
        raise ValueError('В JSON повторяется ключ')
    return result


def read_json(text, byte_limit):
    """Bound structured imports before native parsing, matching the Android WebView."""
    if not isinstance(text, (bytes, str)) or len(text) > byte_limit:
        raise ValueError('Проверьте размер JSON')
    if isinstance(text, bytes):
        text = text.decode('utf-8-sig')
    elif len(text.encode('utf-8')) > byte_limit:
        raise ValueError('Проверьте размер JSON')
    else:
        text = text.removeprefix('\ufeff')
    depth, fields = 0, 1
    quoted = escaped = False
    for ch in text:
        if quoted:
            if escaped:
                escaped = False
            elif ch == '\\':
                escaped = True
            elif ch == '"':
                quoted = False
        elif ch == '"':
            quoted = True
        elif ch in '[{':
            depth += 1
            if depth > 32:
                raise ValueError('В JSON допускается до 32 уровней')
        elif ch in ']}':
            depth -= 1
            if depth < 0:
                raise ValueError('Неверная структура JSON')
        elif ch in ',:':
            fields += 1
            if fields > 250000:
                raise ValueError('Слишком много полей в JSON')

    def number(token):
        num = float(token)
        if not math.isfinite(num) or (num.is_integer() and abs(num) > 9007199254740991):
            raise ValueError('Число JSON вне допустимого диапазона')
        return int(token) if re.fullmatch(r'-?\d+', token) else num

    return json.loads(text, object_pairs_hook=json_pairs, parse_int=number,
                      parse_float=number, parse_constant=number)


def checked_entries(archive, count, total):
    """Validate paths and declared sizes before any member is opened."""
    entries = archive.infolist()
    if not 0 < len(entries) <= count or sum(i.file_size for i in entries) > total:
        raise ValueError('Слишком много файлов или превышен объём распаковки')
    names = set()
    for entry in entries:
        path = entry.filename.removesuffix('/')
        if (entry.orig_filename != entry.filename or len(path) > 4096
                or re.search(r'[\\:\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]', path)
                or any(not part or part.endswith((' ', '.')) for part in path.split('/'))):
            raise ValueError('Недопустимый путь в ZIP')
        key = unicodedata.normalize('NFC', path).casefold()
        if key in names:
            raise ValueError('Повтор имени в ZIP')
        names.add(key)
        if (entry.flag_bits & 1 or entry.compress_type not in (0, 8)
                or entry.external_attr >> 28 not in (0, 4, 8)
                or entry.is_dir() and entry.file_size):
            raise ValueError('Не поддерживаются ссылки, шифрование или способ сжатия ZIP')
    return entries
