"""Offline Office policy tests. Only inert XML labels and blank placeholder members."""
import base64
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import depot372
import office37
import offline372
from project import dump, sha


def archive(items):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w', zipfile.ZIP_DEFLATED) as target:
        for name, body in items.items():
            target.writestr(name, body)
    return data.getvalue()


def document(extra=None):
    items = {'[Content_Types].xml': '<Types/>',
             'word/document.xml': '<document><p><r><t>Отчёт</t></r></p></document>',
             '_rels/.rels': '<Relationships><Relationship Target="word/document.xml" '
                            'Type="officeDocument"/></Relationships>'}
    items.update(extra or {})
    return archive(items)


def request(raw):
    return dict(name='Отчёт.docx', body=base64.b64encode(raw).decode())


class EditorPolicy(unittest.TestCase):
    def test_passive_round_trip(self):
        data = document()
        rows, output = office37.process(data, 'docx', {'0':'Итого'})
        self.assertEqual(rows[0]['value'], 'Отчёт')
        edited = office37.openfile(request(output))
        self.assertEqual(edited['rows'][0]['value'], 'Итого')
        self.assertEqual(office37.process(data, 'docx', {})[1], data)

    def test_reject_before_text_or_repack(self):
        for part in (
            {'word/vbaProject.bin': b''},
            {'word/embeddings/placeholder.dat': b''},
            {'word/activeX/control.xml': '<label/>'},
            {'[Content_Types].xml':'<Types><Default ContentType="application/vnd.office.macroEnabled"/></Types>'},
            {'word/_rels/document.xml.rels':'<Relationships><Relationship Target="label" '
                'TargetMode="External" Type="reference"/></Relationships>'},
            {'word/_rels/document.xml.rels':'<Relationships><Relationship Target="label" '
                'Type="oleObject"/></Relationships>'},
            {'word/header1.xml':'<header><embeddedObject/></header>'},
            {'word/_rels/document.xml.rels':'<Relationships>'},
        ):
            with self.subTest(part=part), patch.object(office37, 'readxml') as editing:
                raw = document(part)
                for edits in ({}, {'0':'Обзор'}):
                    with self.assertRaisesRegex(ValueError, 'Защита'):
                        office37.process(raw, 'docx', edits)
                editing.assert_not_called()

    def test_old_copy_unchanged(self):
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder).resolve()
            saved = request(document({'word/embeddings/placeholder.txt':b''}))
            saved.update(id='a'*32, revision='b'*32, at=1, changes={}, annotations=[])
            path = home/('doc-'+saved['id']+'.json')
            before = dump(saved)
            path.write_bytes(before)
            for action in ('resume','save','export'):
                with self.subTest(action=action), self.assertRaises(ValueError):
                    office37.command(home, dict(saved,op=action))
                self.assertEqual(path.read_bytes(), before)
            self.assertEqual(office37.command(home, {'op':'shelf'})[0]['name'], saved['name'])

    def test_library_and_data_pack(self):
        doc = document({'word/activeX/control.xml':'<label/>'})
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder).resolve()
            name = 'Отчёт.docx'
            path = home/name
            path.write_bytes(doc)
            self.assertRaises(ValueError, offline372.readtext, path, 'docx')
            self.assertRaises(ValueError, depot372.archive, [(name,doc)], 'Data', 'v1')
            meta = dict(format='Mango/1', name='Data', version='v1',
                        files=[dict(name=name, size=len(doc), sha256=sha(doc))])
            pack = home/'Data.mango-pack'
            pack.write_bytes(archive({name:doc, 'manifest.json':json.dumps(meta)}))
            self.assertRaises(ValueError, depot372.install, pack, home, lambda:True)
            self.assertEqual(depot372.inventory(home), [])
            self.assertEqual(path.read_bytes(), doc)


if __name__ == '__main__':
    unittest.main()
