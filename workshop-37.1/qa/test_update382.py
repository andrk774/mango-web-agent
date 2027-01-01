"""Portable installer, database preservation and video integrity checks with synthetic data."""
import json
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.update382 import apply, portable


def write(root, name, body):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)


def snapshot(root):
    return {p.relative_to(root).as_posix(): portable.sha(p.read_bytes()) for p in root.rglob('*') if p.is_file()}


def cvd(key, revision):
    return {f'ClamAV/database/{key}.cvd': f'ClamAV-VDB:date:{revision}:10:2:hash:sign:user:1797143192'.encode().ljust(512),
            f'ClamAV/database/{key}-{revision}.cvd.sign': b'test signature'}


class OfflineUpdate(unittest.TestCase):
    def replace(self, field, value):
        change = patch.object(apply, field, value)
        change.start()
        self.addCleanup(change.stop)

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name).resolve()
        self.old = self.folder / 'Моя установка 38.1.1 r3'
        self.new = self.folder / 'Mango-38.2'
        self.bundle = self.folder / portable.PREFIX
        program = {n: n.encode() for n in sorted(apply.REQUIRED | apply.SEEDS) if n != apply.INDEX}
        for key, revision in apply.MINIMUM.items():
            program.update(cvd(key, revision))
        verifier = ROOT / portable.VERIFIER
        pin = runpy.run_path(str(verifier))['INDEX_PIN'].encode()
        program[portable.VERIFIER] = verifier.read_bytes().replace(pin, b'@MANGO382-INDEX@')
        for name in portable.INSTALLER:
            program['tools/update382/' + name] = (portable.HERE / name).read_bytes()
        self.replace('ENGINE', {n: portable.sha(program[n]) for n in apply.ENGINE})
        self.replace('MAIN', {n: apply.ENGINE[n] for n in apply.MAIN})
        base = {n: portable.sha(data) for n, data in program.items() if '382' not in n and '38.2' not in n}
        for name in base:
            write(self.old, name, program[name])
        index = apply.release_index({n: ['old', d] for n, d in base.items()})
        write(self.old, apply.BASE_INDEX, index)
        self.replace('BASE_HASH', portable.sha(index))
        write(self.old, 'demo/index.html', b'my project')
        write(self.old, 'demo/.mango35/tasks.txt', b'my private tasks')
        write(self.old, 'GPU-Models/sample.gguf', b'local model')
        write(self.old, 'app/guard376.sqlite3', b'private profile')
        self.before = snapshot(self.old)
        with ZipFile(self.folder / 'patch.zip', 'x') as z, ZipFile(self.folder / 'full.zip', 'x') as full:
            self.files, self.bootstrap = portable.package(program.items(), base, z, full)
        with ZipFile(self.folder / 'patch.zip') as z:
            z.extractall(self.folder)
        self.replace('MANIFEST_HASH', portable.sha(self.bootstrap['manifest.json']))

    def test_full_kit_and_standalone_zip_match(self):
        self.assertIn(apply.MANIFEST_HASH.encode(), self.bootstrap['apply.py'])
        self.assertEqual(self.files['runtime-win64/python.exe'][0], 'old')
        for name in apply.ENGINE.keys() | apply.VIDEO:
            self.assertEqual(self.files[name][0], 'new', name)
        self.assertEqual(apply.install(self.old, self.bundle), self.new)
        self.assertEqual((self.new / apply.LINK).read_text(encoding='utf-8'), str(self.old / 'demo'))
        actual = snapshot(self.new)
        del actual[apply.LINK]
        with ZipFile(self.folder / 'full.zip') as full:
            expected = {n.removeprefix(portable.FOLDER): portable.sha(full.read(n)) for n in full.namelist()}
        self.assertEqual(actual, expected)
        self.assertEqual(snapshot(self.old), self.before)
        verify = runpy.run_path(str(self.new / portable.VERIFIER))['verify']
        self.assertTrue(verify()['ok'])
        write(self.new, 'app/video-ru382.tar.gz', b'corrupt')
        self.assertEqual(verify()['changed'], 1)

    def test_preserve_linked_project_models_and_repeat_refusal(self):
        project = self.folder / 'Mango-37.9/demo'
        write(project, 'Документы/заметки.txt', b'saved text')
        write(self.old, apply.LINK, str(project).encode())
        (self.old / 'demo').rename(self.old / 'unused')
        earlier = self.folder / 'Mango-38.0'
        write(earlier, 'app/server.py', b'')
        write(earlier, 'GPU-Models/other.gguf', b'second model')
        write(self.old, apply.MODELS, json.dumps([earlier.name]).encode())
        before = snapshot(self.folder)
        apply.install(self.old, self.bundle)
        self.assertEqual((self.new / apply.LINK).read_text(encoding='utf-8'), str(project))
        self.assertEqual(json.loads((self.new / apply.MODELS).read_bytes()), [self.old.name, earlier.name])
        self.assertFalse((self.new / 'GPU-Models/sample.gguf').exists())
        self.assertEqual(before, {k: v for k, v in snapshot(self.folder).items() if not k.startswith(self.new.name + '/')})
        after = snapshot(self.folder)
        with self.assertRaises(FileExistsError):
            apply.install(self.old, self.bundle)
        with self.assertRaisesRegex(ValueError, 'уже есть'):
            apply.install(self.new, self.bundle)
        self.assertEqual(snapshot(self.folder), after)

    def test_only_pinned_source_and_manifest(self):
        write(self.old, 'MANGO381-SHA256.txt', b'mixed')
        with self.assertRaisesRegex(ValueError, 'других версий'):
            apply.install(self.old, self.bundle)
        (self.old / 'MANGO381-SHA256.txt').unlink()
        index = (self.old / apply.BASE_INDEX).read_bytes()
        write(self.old, apply.BASE_INDEX, index + b'changed')
        with self.assertRaisesRegex(ValueError, 'списка файлов'):
            apply.install(self.old, self.bundle)
        write(self.old, apply.BASE_INDEX, index)
        write(self.bundle, 'manifest.json', self.bootstrap['manifest.json'] + b' ')
        with self.assertRaisesRegex(ValueError, 'описания обновления'):
            apply.install(self.old, self.bundle)
        self.assertFalse(self.new.exists())

    def test_bad_program_video_or_cvd_never_published(self):
        for name in ('runtime-win64/python.exe', 'app/video-render382.js', 'app/video-ru382.tar.gz',
                     'ClamAV/bin/clamscan.exe', *apply.MAIN):
            src = (self.old if self.files[name][0] == 'old' else self.bundle / 'payload') / name
            data = src.read_bytes()
            src.write_bytes(data[:-1])
            with self.assertRaisesRegex(ValueError, 'Контрольная сумма'):
                apply.install(self.old, self.bundle)
            src.write_bytes(data)
            self.assertFalse(self.new.exists())
            self.assertFalse(list(self.folder.glob('.mango-382-*')))
            self.assertEqual(snapshot(self.old), self.before)

    def test_newer_pair_transferred_only_when_verified(self):
        daily = cvd('daily', apply.MINIMUM['daily'] + 1)
        main = cvd('main', apply.MINIMUM['main'] + 1)
        for name, data in {**daily, **main}.items():
            write(self.old, name, data)
        before = snapshot(self.old)

        def validate(stage, scratch):
            self.assertEqual(snapshot(stage / 'ClamAV/bin').get('clamscan.exe'),
                             apply.ENGINE['ClamAV/bin/clamscan.exe'])
            return (scratch / 'db/daily.cvd').is_file()

        with patch.object(apply, 'scanner_accepts', side_effect=validate) as validator:
            apply.install(self.old, self.bundle)
            self.assertEqual(validator.call_count, 2)
        new = snapshot(self.new)
        for name, data in daily.items():
            self.assertEqual(new[name], portable.sha(data))
        for name, expected in apply.MAIN.items():
            self.assertEqual(new[name], expected)
        self.assertNotIn(f"ClamAV/database/daily-{apply.MINIMUM['daily']}.cvd.sign", new)
        self.assertEqual(snapshot(self.old), before)

    def test_builder_rejects_unverified_release_and_private_data(self):
        with self.assertRaisesRegex(ValueError, 'Expected Mango'):
            portable.from_r3(self.folder / 'patch.zip')
        for name in ('demo/notes.txt', 'GPU-Models/local.gguf', 'app/guard376.sqlite3',
                     'app/models375.json', 'app/project373.txt', 'profile/video382/project.json',
                     'ClamAV/database/unknown.cvd'):
            with self.assertRaises(ValueError):
                apply.check_release(name)


if __name__ == '__main__':
    unittest.main()
