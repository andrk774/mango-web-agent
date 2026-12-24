"""Text and screen hints for a consented session. No shell, external URLs or files."""
import base64
import io
import os
from pathlib import Path
import re
import subprocess

from PIL import Image, ImageOps

MODELS = Path(os.environ['MANGO_OCR_MODELS']) if os.environ.get('MANGO_OCR_MODELS') else Path(__file__).resolve().parent.parent / 'models'
CATEGORIES = (
    ('Mango Mobile Bridge', r'mobile bridge|остановить показ|экран в эфире'),
    ('Настройки', r'настройки|settings|подключенные устройства|подключённые устройства'),
    ('Календарь', r'календарь|calendar'),
    ('Калькулятор', r'калькулятор|calculator'),
    ('Браузер', r'https?://|chrome|поиск или введите|search or type'),
    ('Видео', r'youtube|shorts|просмотров|подписаться'),
    ('Переписка', r'telegram|написать сообщение|whatsapp'),
    ('Запрос разрешения', r'разрешить|предоставить доступ|allow access'),
)


def recognize(frame):
    try:
        raw = base64.b64decode(frame, validate=True)
        with Image.open(io.BytesIO(raw), formats=['JPEG']) as pic:
            w, h = pic.size
            if min(w,h) < 24 or max(w,h)>3200 or w*h>3_000_000:
                return {'error':'Кадр не подходит для распознавания.'}
            gray = pic.convert('L')
        factor = min(2.5, 1800/max(w,h))
        gray = gray.resize((round(w*factor),round(h*factor)),Image.Resampling.LANCZOS)
        if gray.resize((1,1)).getpixel((0,0)) < 116:
            gray = ImageOps.invert(gray)
        buf = io.BytesIO()
        ImageOps.autocontrast(gray, cutoff=1).save(buf,format='PNG')
        args = ['tesseract','stdin','stdout','--psm','11','-l','eng']
        if (MODELS/'rus.traineddata').is_file():
            args[-1]='rus+eng' if (MODELS/'eng.traineddata').is_file() else 'rus'
            args.extend(['--tessdata-dir', str(MODELS)])
        result = subprocess.run(args,input=buf.getvalue(),capture_output=True,check=True,
                                timeout=8,env={**os.environ,'OMP_THREAD_LIMIT':'1'})
        lines = []
        for line in result.stdout.decode('utf-8',errors='replace').splitlines():
            line = ' '.join(line.split())
            if len(line)>1 and any(c.isalnum() for c in line):
                lines.append(line[:190])
        text = '\n'.join(lines)[:1800]
        kind = next((title for title,pattern in CATEGORIES if re.search(pattern,text,re.I)), 'Экран')
        return dict(text=text,kind=kind,width=w,height=h)
    except (ValueError,OSError,subprocess.SubprocessError, Image.DecompressionBombError):
        return {'error':'Не удалось распознать кадр. Проверьте Tesseract и языковые данные.'}
