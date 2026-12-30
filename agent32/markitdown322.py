"""One selected document per worker. No URLs, plugins, tools or automatic remote fallback."""
import io
import sys
import zipfile
from pathlib import Path


def offline(event, args):
    if event in {'socket.connect','socket.getaddrinfo','socket.sendto','socket.gethostbyname',
                 'subprocess.Popen','os.system','os.exec','os.spawn'}:
        raise PermissionError('Offline only')


def convert(data, ext):
    if len(data)>20*1024**2 or not data:
        raise ValueError
    if ext in ('docx','pptx','xlsx','epub'):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if len(z.infolist())>2400 or sum(i.file_size for i in z.infolist())>60*1024**2:
                raise ValueError
            if any(i.flag_bits & 1 or '..' in i.filename.split('/') or i.filename.startswith(('/','\\')) for i in z.infolist()):
                raise ValueError
    from markitdown import StreamInfo
    from markitdown.converters import (HtmlConverter, DocxConverter, XlsxConverter,
                                      XlsConverter, PdfConverter, PptxConverter, EpubConverter)
    kinds={'docx':DocxConverter,'pptx':PptxConverter,'xlsx':XlsxConverter,'xls':XlsConverter,
           'pdf':PdfConverter,'epub':EpubConverter,'html':HtmlConverter,'htm':HtmlConverter}
    converter=kinds[ext]()
    result=converter.convert(io.BytesIO(data),stream_info=StreamInfo(extension='.'+ext))
    if len(result.markdown)>1000000:
        raise ValueError
    return result.markdown


if __name__=='__main__':
    sys.addaudithook(offline)
    # The optional runtime is beside the embedded Windows interpreter, never the input file.
    addon=Path(sys.executable).resolve().parent.parent/'Mango-MarkItDown'
    if (addon/'markitdown/__init__.py').is_file():
        sys.path.insert(0,str(addon))
    try:
        result=convert(sys.stdin.buffer.read(20*1024**2+1),sys.argv[1])
        sys.stdout.buffer.write(result.encode('utf-8'))
    except Exception:
        sys.exit(2)
