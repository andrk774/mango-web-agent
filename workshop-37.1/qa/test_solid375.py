"""Native export accepts only a bounded binary STL. Point SCULTA_TEST at a local test build for parity."""
import base64
import hashlib
import json
import os
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import solid375


def tetra():
    a,b,c,d = (0,0,0),(10,0,0),(0,10,0),(0,0,10)
    return bytes(80)+struct.pack('<I',4)+b''.join(
        struct.pack('<12fH',0,0,0,*triangle,0) for triangle in
        (a+c+b,a+b+d,b+c+d,c+a+d))


def request(mesh,fmt='glb'):
    return dict(mesh=base64.b64encode(mesh).decode(),format=fmt)


class TestNative375(unittest.TestCase):
    def test_binary(self):
        binary=solid375.ENGINE.read_bytes()
        self.assertEqual(hashlib.sha256(binary).hexdigest(),solid375.SHA256)
        header=struct.unpack_from('<I',binary,60)[0]
        self.assertEqual(binary[header:header+6],b'PE\0\0\x64\x86')

    def test_rejected(self):
        for data in [request(tetra(),'../../x'),request(b'abc'),request(tetra()[:-1]),
                     request(tetra()[:96]+struct.pack('<f',float('nan'))+tetra()[100:])]:
            with self.assertRaises(ValueError):
                solid375.convert(Path('never-called'),data)

    @unittest.skipUnless(os.environ.get('SCULTA_TEST') or sys.platform=='win32','Нужна сборка Sculta для этой системы')
    def test_real_convert(self):
        exe=Path(os.environ.get('SCULTA_TEST',solid375.ENGINE)).resolve()
        convert=lambda fmt:solid375.convert(exe,request(tetra(),fmt))
        self.assertIn(b'10.000000',convert('obj'))
        self.assertIn(b'ISO-10303-21',convert('step'))
        glb=convert('glb')
        self.assertEqual(glb[:4],b'glTF')
        size=struct.unpack_from('<I',glb,12)[0]
        doc=json.loads(glb[20:20+size])
        acc=doc['accessors'][0]
        for lower,upper in zip(acc['min'],acc['max']):
            self.assertAlmostEqual(upper-lower,.01,6)
