"""Offline checks for the bounded local attachment worker."""
import asyncio
from unittest.mock import patch
import base64
import unittest
import io
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import attachments12 as media


class Attachments(unittest.IsolatedAsyncioTestCase):
    async def test_worker(self):
        pic=Image.new('RGB',(750,110),'white')
        ImageDraw.Draw(pic).text((15,25),'Mango Test Document',font=ImageFont.truetype('DejaVuSans.ttf',42),fill='black')
        data=io.BytesIO()
        pic.save(data,'PNG')
        text,_=await media.extract(data.getvalue(),'.png')
        self.assertIn("Mango",text)
        text,_=await media.extract((root/'public/video-demo.mp4').read_bytes(),'.mp4')
        self.assertIn("с ·",text)

    async def test_limit_and_revoke(self):
        m=media.Attachments()
        def f(i):
            return dict(post=i,key=str(i)+'-0',mime='text/plain',encoded=base64.b64encode(b'fixture').decode())
        m.receive([f(12),f(1),f(1),dict(f(2),mime='application/exe'),f(3)],{1,2,3})
        self.assertEqual(len(m.pending),2)
        m.receive([f(i) for i in range(4,14)],set(range(4,14)))
        self.assertEqual(len(m.pending),media.COUNT)
        self.assertIsNone(m.allowance())
        began=asyncio.Event()
        async def slow(*a):
            began.set()
            await asyncio.sleep(15)
        with patch.object(media,'extract',slow):
            m.start({1,3})
            await asyncio.wait_for(began.wait(),2)
            self.assertEqual(len(m.pending),2)
            m.clear()
            with self.assertRaises(asyncio.CancelledError):
                await m.task
            self.assertFalse(m.pending or m.items)

    async def test_file_errors_are_isolated(self):
        m=media.Attachments()
        m.pending=[(1,'.mp4',b'bad video'),(2,'.txt',b'test')]
        m.start({1,2})
        await m.task
        self.assertFalse(m.selected(0)['text'])
        self.assertEqual(m.selected(1)['text'],'test')

if __name__=='__main__':unittest.main()
