"""The Python store accepts the exact snapshot created by the browser ledger."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import business322


@unittest.skipUnless(shutil.which('node'),'Node.js is required for the browser snapshot')
class TestFinance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.snapshot=json.loads(subprocess.check_output(
            ['node','tests/finance324.cjs','--snapshot'],cwd=ROOT))

    def test_old_and_new(self):
        business322.validate(self.snapshot)
        uz,ru=self.snapshot['docs']
        self.assertNotIn('currency',ru)
        self.assertEqual(uz['currency'],'UZS')
        for code in ['EUR','USD','UZS','RUB']:
            copy={**uz,'currency':code,'country':'UZ'}
            business322.validate({**self.snapshot,'docs':[copy,ru]})

    def test_reject_invalid_snapshots(self):
        uz,ru=self.snapshot['docs']
        changes=[
            {'currency':'BTC'},{'currency':None},{'country':'unknown'},{'country':'RU'},
            {'purchaseId':False},{'purchaseId':'!invalid'},{'stock':True},{'direction':'income'},
            {'kind':'contract'},{'inn':'12345678'},{'account':'100'},{'bik':'1'},
            {'paid':'1 ₽'},{'declaredTotal':'2500000 RUB'}
        ]
        for change in changes:
            with self.subTest(change=change), self.assertRaises(ValueError):
                business322.validate({**self.snapshot,'docs':[{**uz,**change},ru]})


if __name__=='__main__':
    unittest.main()
