import base64
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import factory37
import motion374


class MotionTests(unittest.TestCase):
    def test_profile(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            left,right=root/'left',root/'right'
            left.mkdir()
            right.mkdir()
            load={'action':'load'}
            doc=json.dumps({'version':1,'scenes':[{'title':'Привет'}]})
            save={'action':'save','value':doc,'rev':0}
            self.assertEqual(motion374.draft(left,save)['rev'],1)
            with self.assertRaises(ValueError):
                motion374.draft(left,save)
            self.assertEqual(motion374.draft(left,load)['value'],doc)
            self.assertIsNone(motion374.draft(right,load)['value'])
            with self.assertRaises(ValueError):
                motion374.draft(left,dict(save,rev=1,value='x'*131073))

    def test_storyboard(self):
        plan=factory37.local({'skill':'storyboard'},'', 'Рассвет в горах. Маяк на море!')
        self.assertEqual(plan,'Рассвет в горах | Рассвет в горах.\nМаяк на море | Маяк на море!')
        self.assertTrue(all(len(line)<=260 for line in factory37.local({'skill':'storyboard'},'','Я'*400).splitlines()))
        with self.assertRaises(ValueError):
            factory37.local({'skill':'storyboard'},'','Текст. '*20)

    def test_voice_input_and_encoding(self):
        text='Какие краски у заката?'
        sample=b'RIFF'+bytes(4)+b'WAVE'+bytes(40)
        with patch.dict(os.environ,{'SystemRoot':'C:/Windows'}),patch.object(sys,'platform','win32'), \
             patch('motion374.subprocess.run',return_value=SimpleNamespace(stdout=sample)) as run:
            for item in [1,None,' ','А'*261]:
                with self.assertRaises(ValueError):
                    motion374.voice(dict(text=item))
            run.assert_not_called()
            self.assertEqual(base64.b64decode(motion374.voice(dict(text='  '+text))['wav']),sample)
            argv=run.call_args.args[0]
            self.assertEqual(base64.b64decode(run.call_args.kwargs['input']).decode(),text)
            self.assertNotIn(text,str(argv))
            self.assertIn('System.Speech',base64.b64decode(argv[-1]).decode('utf-16le'))

    def test_voice_missing(self):
        with patch.object(sys,'platform','linux'),patch('motion374.shutil.which',return_value=None):
            for _ in range(2):
                with self.assertRaisesRegex(ValueError,'локального голоса'):
                    motion374.voice(dict(text='Пример'))
