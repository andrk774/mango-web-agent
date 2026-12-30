"""Local-only telemetry contract and integration checks for python and python.exe.

Use temporary files and fake launchers. No settings window is actually opened.
"""
import ctypes as c
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import desk378
import monitor379 as m


class Metrics(unittest.TestCase):
    def test_intervals_resets_and_idle(self):
        self.assertIsNone(m._rate(700, 300, 5))
        self.assertIsNone(m._rate(None, 400, 2))
        self.assertIsNone(m._rate(500, 500, 0))
        self.assertEqual(m._rate(422, 722, 2), 150)
        self.assertEqual(m._rate(422, 422, 2), 0)
        self.assertIsNone(m._percent(-4, 2))
        self.assertIsNone(m._percent(0, 0))
        self.assertEqual(m._percent(150, 500), 30)
        self.assertEqual(m._percent(11, 10), 100)

    def test_busiest_gpu_engine(self):
        self.assertIsNone(m._busiest([]))
        self.assertEqual(m._busiest([
            ('pid_7_luid_1_phys_0_eng_0_engtype_3D', 21.5),
            ('pid_8_luid_1_phys_0_eng_0_engtype_3D', 60),
            ('pid_8_luid_1_phys_0_eng_1_engtype_Copy', 15),
            ('pid_8_luid_2_phys_0_eng_0_engtype_3D', 70),
        ]), 81.5)

    def test_no_detail_no_pid_enumeration_and_cache(self):
        monitor = m._Monitor()
        with patch.object(m, '_WINDOWS', False), \
                patch.object(m, '_linux_sample', return_value={'total': 50, 'idle': 10}) as sample, \
                patch.object(m, '_linux_processes', return_value=[(7, 'Test', 3, 4, 80)]) as processes:
            for _ in range(3):
                shallow = monitor.sample(False)
                self.assertIsNone(shallow['processCount'])
                self.assertEqual(shallow['processes'], [])
            processes.assert_not_called()
            self.assertEqual(monitor.sample(True)['processCount'], 1)
            self.assertEqual(monitor.sample(True)['processCount'], 1)
            self.assertEqual(monitor.sample(False)['processes'], [])
            sample.assert_called_once()
            processes.assert_called_once()
        with self.assertRaises(ValueError):
            m.snapshot('true')

    def test_reused_pid_and_background_samples(self):
        monitor = m._Monitor()
        samples = [dict(total=n*400, idle=n*300, rxBps=n*2048) for n in range(1, 6)]
        processes = [
            [(7, 'First', 1, 10, 800), (8, 'Second', 1, 10, 400)],
            [(7, 'New', 2, 90, 800), (8, 'Second', 1, 170, 400)],
            [(7, 'New', 2, 100, 800)],
            [(7, 'New', 2, 200, 700)],
        ]
        with patch.object(m, '_WINDOWS', False), \
                patch.object(m, '_linux_sample', side_effect=samples), \
                patch.object(m, '_linux_processes', side_effect=processes), \
                patch.object(m.time, 'monotonic', side_effect=[0, 2, 4, 6, 120]):
            initial = monitor.sample(True)
            self.assertIsNone(initial['cpu'])
            self.assertIsNone(initial['rxBps'])
            background = monitor.sample(False)
            self.assertEqual(background['cpu'], 25)
            self.assertEqual(background['rxBps'], 1024)
            rows = monitor.sample(True)['processes']
            self.assertEqual(rows[0], dict(pid=8, name='Second', cpu=20., ram=400))
            self.assertIsNone(rows[1]['cpu'])
            self.assertEqual(monitor.sample(True)['processes'][0]['cpu'], 2.5)
            resumed = monitor.sample(True)
            self.assertIsNone(resumed['cpu'])
            self.assertIsNone(resumed['rxBps'])
            self.assertIsNone(resumed['processes'][0]['cpu'])

    def test_live_sampler(self):
        monitor = m._Monitor()
        try:
            monitor.sample(True)
            time.sleep(m._MIN_INTERVAL + 0.1)
            sample = monitor.sample(True)
            self.assertTrue(json.dumps(sample, allow_nan=False))
            self.assertEqual(sample['scope'], 'system')
            self.assertIsNotNone(sample['cpu'])
            for key in ('cpu', 'gpu'):
                if sample[key] is not None:
                    self.assertTrue(0 <= sample[key] <= 100)
            for key in ('rxBps', 'txBps', 'readBps', 'writeBps'):
                if sample[key] is not None:
                    self.assertGreaterEqual(sample[key], 0)
            for key in ('ram', 'disk'):
                self.assertGreater(sample[key+'Total'], 0)
                self.assertTrue(0 <= sample[key+'Used'] <= sample[key+'Total'])
            self.assertGreaterEqual(sample['processCount'], len(sample['processes']))
            self.assertLessEqual(len(sample['processes']), m._MAX_ROWS)
            self.assertTrue(sample['processes'])
            for row in sample['processes']:
                self.assertEqual(set(row), {'name', 'pid', 'cpu', 'ram'})
                self.assertNotIn('\\', row['name'])
                if row['cpu'] is not None:
                    self.assertTrue(0 <= row['cpu'] <= 100)
        finally:
            monitor.close()


class DesktopTools(unittest.TestCase):
    def test_fixed_system_actions_and_throttling(self):
        with patch.object(m, '_WINDOWS', True), patch.object(m, '_last_open', -10), \
                patch.object(m, '_system_dir', return_value=Path('System32')), \
                patch.object(m.time, 'monotonic', side_effect=[0, 0.1, 3]), \
                patch.object(os, 'startfile', create=True) as launch:
            for target in ('calc', '../tasks', 'https://example.org', 'startup --option', None):
                with self.assertRaises(ValueError):
                    m.open_settings(target)
            launch.assert_not_called()
            self.assertTrue(m.open_settings('startup')['opened'])
            launch.assert_called_once_with('ms-settings:startupapps', cwd='System32')
            self.assertFalse(m.open_settings('tasks')['opened'])
            self.assertTrue(m.open_settings('tasks')['opened'])
            launch.assert_called_with(str(Path('System32') / 'Taskmgr.exe'), cwd='System32')
        with patch.object(m, '_WINDOWS', False):
            self.assertFalse(m.open_settings('startup')['opened'])

    def test_registry_status(self):
        self.assertTrue(m._approval(b'\x02' + bytes(11)))
        self.assertFalse(m._approval(b'\x03' + bytes(11)))
        for bad in (b'\x02', b'\x03' + bytes(6), bytes(12), b'\x06' + bytes(11), 'enabled', 1):
            self.assertIsNone(m._approval(bad))
        self.assertEqual(m._label('Тест\u202e\x01'), 'Тест')
        self.assertEqual(m.startup()['supported'], m._WINDOWS)

    def test_only_granted_file(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            folder = root / 'Файлы'
            folder.mkdir()
            sample = folder / 'Заказ.txt'
            sample.write_text('тест', encoding='utf8')
            key = 'a'*32
            work = desk378.Workspace(root)
            work.put('folders', {key: str(folder)}, 0)
            target = work.command({'action': 'list'})['files'][0]['id']
            owners = [dict(pid=82, name='Просмотр')]
            with patch.object(m, '_WINDOWS', True), patch.object(m, '_owners', return_value=owners) as lookup:
                for wrong in (str(sample), 'broken', '../file', None, {}):
                    with self.assertRaises(ValueError):
                        m.locks(work, wrong)
                lookup.assert_not_called()
                self.assertEqual(m.locks(work, target), dict(items=owners, supported=True))
                lookup.assert_called_once_with(sample)
                sample.write_text('содержимое изменено', encoding='utf8')
                with self.assertRaises(ValueError):
                    m.locks(work, target)
                work.put('folders', {}, 1)
                with self.assertRaises(ValueError):
                    m.locks(work, target)
                self.assertEqual(lookup.call_count, 1)

    @unittest.skipUnless(m._WINDOWS, 'Windows PDH')
    def test_mock_driver_on_win64(self):
        # Wine lacks physical GPU/adapter providers. Drive the ctypes reader
        # with named instances, one invalid counter and one scalar instead.
        class Provider:
            def PdhOpenQueryW(self, source, data, query):
                query._obj.value = 1
                return 0

            def PdhAddEnglishCounterW(self, query, path, data, handle):
                handle._obj.value = list(m._Performance.paths.values()).index(path) + 1
                return 0

            def PdhCollectQueryData(self, query):
                return 0

            def PdhGetFormattedCounterArrayW(self, handle, fmt, size, count, buf):
                if buf is None:
                    size._obj.value = c.sizeof(m._Counter) * 3
                    return 0x800007D2
                self.rows = (m._Counter * 3)()
                for pos, (valid, value) in enumerate(((0, 45.), (1, 35.), (9, 100.))):
                    item = self.rows[pos]
                    item.name = f'pid_{pos}_luid_0_eng_0_engtype_3D'
                    item.data.status, item.data.value = valid, value
                count._obj.value = 3
                c.memmove(buf, self.rows, c.sizeof(self.rows))
                return 0

            def PdhGetFormattedCounterValue(self, handle, fmt, kind, value):
                value._obj.status = 0
                value._obj.value = 100. * handle.value
                return 0

            def PdhCloseQuery(self, query):
                self.closed = True

        provider = Provider()
        with patch.object(m, '_dll', return_value=provider):
            perf = m._Performance()
            self.assertEqual(perf.read(), {})
            self.assertEqual(perf.read(), dict(readBps=100, writeBps=200, gpu=80, rxBps=80, txBps=80))
            perf.close()
            self.assertTrue(provider.closed)

    @unittest.skipUnless(m._WINDOWS, 'Windows registry')
    def test_never_publish_launch_strings(self):
        with patch.object(m.winreg, 'OpenKey'), patch.object(m.winreg, 'EnumValue', side_effect=[
                ('Example', 'app.exe --private-value', m.winreg.REG_SZ), OSError(), OSError(), OSError()]), \
                patch.object(m.winreg, 'QueryValueEx', side_effect=OSError()):
            self.assertEqual(m.startup()['items'], [dict(name='Example', source='Пользователь', enabled=None)])

    @unittest.skipUnless(m._WINDOWS, 'Windows structures')
    def test_win64_layout_and_restart_manager(self):
        if c.sizeof(c.c_void_p) == 8:
            self.assertEqual(c.sizeof(m._Memory), 64)
            self.assertEqual(c.sizeof(m._Entry), 568)
            self.assertEqual(c.sizeof(m._Counter), 24)
            self.assertEqual(c.sizeof(m._ProcessMemory), 72)
            self.assertEqual(c.sizeof(m._Owner), 668)
        # A real machine can report zero owners. Wine may report unsupported.
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'Тест.txt'
            path.write_bytes(b'unchanged')
            rows = m._owners(path)
            self.assertTrue(rows is None or isinstance(rows, list))
            self.assertEqual(path.read_bytes(), b'unchanged')


if __name__ == '__main__':
    unittest.main(verbosity=2)
