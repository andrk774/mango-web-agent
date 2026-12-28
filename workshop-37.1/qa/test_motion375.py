"""Draft storage bounds. The editor performs PNG decoding before posting a draft."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
from motion374 import draft


class TurntableDraftTests(unittest.TestCase):
    def test_frame_budget_and_revision(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            frame='data:image/png;base64,'+'A'*160000
            def save(frames,rev=1):
                data={'version':2,'frames':frames,'scenes':[{'subject':'turntable'}]}
                return draft(root,{'action':'save','value':json.dumps(data),'rev':rev})
            doc=save([frame]*24,0)
            self.assertEqual(doc['rev'],1)
            with self.assertRaises(ValueError):
                save([frame]*2,0)
            for frames in ([],[frame],[frame]*25,[frame+'A'*17000]*24,
                           ['https://invalid',frame],[frame,None],[frame+'A'*660000,frame]):
                with self.assertRaises(ValueError):
                    save(frames)
            stored=draft(root,{'action':'load'})
            self.assertEqual(stored['rev'],1)
            self.assertEqual(json.loads(stored['value'])['frames'],[frame]*24)
