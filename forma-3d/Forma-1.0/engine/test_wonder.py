from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from PIL import Image,ImageDraw
import wonder,server

class ViewTests(TestCase):
    def test_check(self):
        with TemporaryDirectory() as d:
            d=Path(d)
            im=Image.new('RGBA',(128,128))
            draw=ImageDraw.Draw(im)
            draw.ellipse((10,10,117,117),fill='red')
            im.save(d/'input.png')
            ref=wonder.prepare(d/'input.png',d/'condition.png')
            for side in wonder.SIDES:
                im.save(d/(side+'.png'))
            self.assertEqual(set(wonder.check(ref,d)),{'back','right','left'})
            bad=Image.new('RGBA',im.size)
            ImageDraw.Draw(bad).rectangle((10,12,40,117),fill='blue')
            bad.save(d/'back.png')
            self.assertEqual(set(wonder.check(ref,d)),{'right','left'})
            bad.save(d/'front.png')
            with self.assertRaisesRegex(ValueError,'Front mismatch'):wonder.check(ref,d)
    def test_opt_in(self):
        with patch.object(wonder,'installed',return_value=False):
            self.assertEqual(server.start_views({'image':'unused'})[0],503)
            with self.assertRaises(ValueError):server.start_views({'path':'unexpected'})
