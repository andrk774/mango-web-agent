"""Run from workshop-37.1. Only generated documents and temporary directories."""
import base64
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
from formats372 import checked_entries, read_json
import depot372
import office37
import packets371


class Imports(unittest.TestCase):
    def test_json(self):
        self.assertEqual(read_json(b'\xef\xbb\xbf{"rows":[1,2]}', 1024), {'rows':[1,2]})
        self.assertEqual(read_json('"я"', 4), 'я')
        self.assertRaises(ValueError, read_json, '"я"', 3)
        for text in ('{"a":0,"\\u0061":2}', '[1,', '9007199254740992', '1e400',
                     '['*33+'0'+']'*33, b'\xff'):
            with self.assertRaises(ValueError):
                read_json(text, 1024)
        self.assertIsInstance(read_json('['*32+'0'+']'*32, 1024), list)

    def test_post(self):
        row = dict(id='1'*32, title='Отчёт', body='Готов', sender='Тест', files=[])
        packet = lambda items: json.dumps(dict(format='MangoPost/1', items=items)).encode()
        self.assertEqual(packets371.portable(packet([row]))[0]['title'], 'Отчёт')
        for items in ([row, row], [None], [dict(row, files={})], [dict(row, body=12)]):
            self.assertRaises(ValueError, packets371.portable, packet(items))

    def test_pdf_envelope(self):
        def open_file(data):
            return office37.openfile(dict(name='Счёт.pdf', body=base64.b64encode(data).decode()))

        self.assertEqual(open_file(b'%PDF-1.7\n%%EOF\n')['kind'], 'pdf')
        self.assertRaises(ValueError, open_file, b'%PDF-1.7\n')
        self.assertRaises(ValueError, open_file, b'text')

    def test_packages(self):
        blob = depot372.archive([('Отчёт.txt', b'example')], 'demo', 'v1')
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            self.assertEqual(len(checked_entries(archive, 2, 1024)), 2)
            self.assertRaises(ValueError, checked_entries, archive, 1, 1024)
            self.assertRaises(ValueError, checked_entries, archive, 2, 1)
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder).resolve()
            path = base/'test.mango-pack'
            path.write_bytes(blob)
            self.assertEqual(depot372.install(path, base, lambda:True)['count'], 1)
            self.assertRaises(ValueError, depot372.install, path, base, lambda:True)
            original, = (base/'Packs').glob('*/Отчёт.txt')
            self.assertEqual(original.read_bytes(), b'example')


if __name__ == '__main__':
    unittest.main()
