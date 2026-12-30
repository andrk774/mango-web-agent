"""Local document conversion, speech recognition and reports. Nothing is uploaded."""
import io, re, wave, zipfile, subprocess, shutil, threading
from pathlib import Path
from PIL import Image
from net import Problem
from pypdf import PdfReader
from docx import Document
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit

ROOT=Path(__file__).resolve().parent
TYPES={'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','txt':'text/plain','json':'application/json','csv':'text/csv','md':'text/markdown','pdf':'application/pdf','docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
def clean(t):
    return re.sub(r'[\x00-\x08\x0B-\x1F\x7F]','',str(t or ''))[:120000]
def imagecheck(data):
    with Image.open(io.BytesIO(data),formats=['PNG','JPEG','WEBP']) as im:
        if im.width*im.height>22000000 or getattr(im,'is_animated',False):raise Problem('Только неподвижное изображение до 22 Мп.')
        typ=im.get_format_mimetype()
        dims=[im.width,im.height]
        im.verify()
        return typ,dims

def parse(name,data):
    ext=Path(name).suffix.lower().lstrip('.')
    if ext not in TYPES:raise Problem('Поддерживаются PNG, JPG, WebP, TXT, MD, CSV, JSON, DOCX, XLSX и PDF.')
    try:
        typ=TYPES[ext];text='';dims=[]
        if typ.startswith('image/'):
            detected,dims=imagecheck(data)
            if detected!=typ:raise Problem('Расширение не соответствует формату изображения.')
        elif ext=='pdf':
            pdf=PdfReader(io.BytesIO(data),strict=False)
            if pdf.is_encrypted:raise Problem('Зашифрованные PDF не поддерживаются.')
            for p in list(pdf.pages)[:40]:
                text+=(p.extract_text() or '')+'\n'
                if len(text)>120000:break
        elif ext in ('xlsx','docx'):
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if sum(x.file_size for x in z.infolist())>30000000 or len(z.infolist())>1500:raise Problem('Слишком большой документ.')
            if ext=='docx':
                doc=Document(io.BytesIO(data))
                text='\n'.join(p.text for p in doc.paragraphs)
                text+='\n'+'\n'.join('\t'.join(cell.text for cell in r.cells) for t in doc.tables for r in t.rows)
            else:
                from openpyxl import load_workbook
                wb=load_workbook(io.BytesIO(data),read_only=True,data_only=True,keep_links=False)
                for sheet in wb.worksheets[:6]:
                    text+='\n'+sheet.title+'\n'
                    for row in sheet.iter_rows(max_row=1500,max_col=30,values_only=True):
                        text+='\t'.join(str(v)[:512] for v in row if v is not None)+'\n'
                        if len(text)>120000:break
                wb.close()
        else:
            text=data.decode('utf-8-sig')
            if '\0' in text:raise ValueError
        return typ,clean(text),dims
    except Problem:raise
    except Exception:raise Problem('Не удалось прочитать документ. Проверьте расширение и кодировку UTF-8.')
def ocr(data):
    try:
        imagecheck(data)
        args=['tesseract','stdin','stdout','--psm','6','-l','eng']
        if (ROOT/'models/rus.traineddata').exists():
            args[-1]='rus+eng' if (ROOT/'models/eng.traineddata').exists() else 'rus'
            args+=['--tessdata-dir',str(ROOT/'models')]
        p=subprocess.run(args,input=data,capture_output=True,timeout=35,check=True)
        return clean(p.stdout.decode()).strip()
    except Exception:raise Problem('Не удалось прочитать изображение с помощью Tesseract.')
speech_lock=threading.Lock()
voice=None
import atexit
@atexit.register
def release_voice():
    global voice
    with speech_lock:voice=None
def speech(data):
    import numpy as np
    from pywhispercpp.model import Model
    global voice
    path=ROOT/'models/ggml-tiny.bin'
    if not path.exists():raise Problem('Модель Whisper Tiny не установлена.')
    try:
        with wave.open(io.BytesIO(data),'rb') as r:
            if r.getnchannels()!=1 or r.getsampwidth()!=2 or r.getframerate()!=16000 or r.getnframes()>16000*35:raise ValueError
            samples=np.frombuffer(r.readframes(r.getnframes()),dtype='<i2').astype(np.float32)/32768
        with speech_lock:
            if voice is None:voice=Model(str(path),n_threads=2,print_progress=False,print_realtime=False,print_timestamps=False)
            if not len(samples) or np.max(np.abs(samples))<.003:return ''
            return clean(' '.join(s.text for s in voice.transcribe(samples,language='auto'))).strip()[:600]
    except Exception:raise Problem('Нужна запись WAV 16 кГц до 35 секунд.')
def report(j,r):
    lines=[j['title'],r.get('answer'),r.get('report'),r.get('difference')]
    for i,s in enumerate(r.get('sources',[])):
        lines+=['['+str(i+1)+'] '+s.get('title',''),s.get('url'),s.get('summary')]
    for d in r.get('docs',[]):lines.append(d.get('text'))
    for row in r.get('rows',[]):lines.append(' • '.join(f'{k} = {v}' for k,v in row.items()))
    return clean('\n\n'.join(str(x) for x in lines if x))
def safeval(x):
    s=clean(str(x))[:30000]
    return "'"+s if re.match(r'^\s*[-+=@]',s) else s
def export(j,r,ext):
    buf=io.BytesIO()
    text=report(j,r)
    rows=r.get('rows') or r.get('sources') or [{'Итог':text}]
    if ext=='xlsx':
        from openpyxl import Workbook
        from openpyxl.chart import BarChart,Reference
        from openpyxl.styles import Font,PatternFill
        w=Workbook();s=w.active;s.title='Mango'
        keys=list(dict.fromkeys(k for row in rows for k in row))
        s.append([safeval(k) for k in keys])
        for row in rows:s.append([safeval(row.get(k,'')) for k in keys])
        s.freeze_panes='A2';s.auto_filter.ref=s.dimensions
        for cell in s[1]:
            cell.fill=PatternFill('solid',fgColor='5146DF');cell.font=Font(color='FFFFFF',bold=True)
            s.column_dimensions[cell.column_letter].width=34
        graph=w.create_sheet('Обзор');graph.append(['Источник','Строки'])
        from collections import Counter
        from urllib.parse import urlsplit
        counts=Counter(urlsplit(it.get('URL') or it.get('url') or '').hostname or 'Данные' for it in rows)
        for name,n in counts.most_common(20):graph.append([safeval(name),n])
        chart=BarChart();chart.title='Строки по источникам'
        chart.add_data(Reference(graph,min_col=2,min_row=1,max_row=graph.max_row),titles_from_data=True)
        chart.set_categories(Reference(graph,min_col=1,min_row=2,max_row=graph.max_row));graph.add_chart(chart,'D2')
        w.save(buf)
    elif ext=='docx':
        doc=Document();doc.add_heading('Mango Web Agent',0)
        for i,p in enumerate(text.split('\n\n')):
            if i==0:doc.add_heading(p,1)
            else:doc.add_paragraph(p)
        doc.save(buf)
    elif ext=='pdf':
        font=ROOT/'assets/DejaVuSans.ttf'
        if not font.is_file():font=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
        if not font.is_file():raise Problem('Не найден шрифт DejaVu Sans для PDF. Проверьте поставку программы.')
        if 'MangoSans' not in pdfmetrics.getRegisteredFontNames():pdfmetrics.registerFont(TTFont('MangoSans',str(font)))
        pdf=Canvas(buf,pagesize=(595,842));pdf.setTitle(j['title'][:100])
        def header():
            pdf.setFont('MangoSans',12);pdf.setFillColorRGB(.31,.26,.84)
            pdf.drawString(42,797,'Mango Web Agent');pdf.drawRightString(552,797,str(pdf.getPageNumber()))
            pdf.setFillColorRGB(.10,.15,.24);pdf.setFont('MangoSans',10);return 765
        y=header()
        for para in text.splitlines():
            para=re.sub(r'(\S{60})',r'\1 ',para)
            for line in simpleSplit(para,'MangoSans',10,498) or ['']:
                if y<52:pdf.showPage();y=header()
                pdf.drawString(42,y,line);y-=15
        pdf.save()
    else:raise Problem('Неверный формат.')
    return buf.getvalue()

