from pathlib import Path
import sys, tempfile, unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'app'))
import coreload


class Counters(unittest.TestCase):
    def test_linux(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)/'stat'
            p.write_text("cpu 5 7 8 9\ncpu0 2 1 3 4 5 6 7 8 999 888\ncpu4 1 1 1 1\nintr 7\n")
            self.assertEqual(coreload.linux_ticks(p),{0:(9,36),4:(1,4)})

    def test_deltas(self):
        xs=coreload.percentages({1:(50,90), 3:(9,20), 7:(5,90)}, {1:(51,100), 3:(0,10), 4:(9,15)})
        self.assertEqual(xs,[{'index':1,'load':90.0},{'index':3,'load':None},{'index':4,'load':None}])

    def test_groups(self):
        class Windows:
            @staticmethod
            def GetActiveProcessorGroupCount(): return 2
            @staticmethod
            def NtQuerySystemInformationEx(kind, index, length, data, size, written):
                data[0].idle=index._obj.value + 4
                data[0].kernel=9
                data[0].user=6
                written._obj.value=coreload.ctypes.sizeof(coreload._CPU)
                return 0
        with patch.object(coreload.ctypes,'windll',create=True) as win:
            win.ntdll=win.kernel32=Windows
            self.assertEqual(coreload.windows_ticks(),{0:(4,15),64:(5,15)})

    def test_failure_and_cache(self):
        with patch.object(coreload.sys,'platform','linux'), patch.object(coreload.time,'monotonic',side_effect=[0,0.2,1,2]), patch.object(coreload,'linux_ticks',side_effect=[{2:(9,10)},{2:(9,20)},OSError()]):
            c=coreload.CoreMonitor()
            self.assertIsNone(c.sample()[0]['load'])
            self.assertEqual(c.sample()[0]['load'],100)
            self.assertEqual(c.sample(),[])

if __name__=='__main__':unittest.main()
