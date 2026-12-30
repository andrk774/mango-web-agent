"""Mango offline data packs. Only flat, declarative data files can be installed."""
import csv
import hashlib
import html
import io
import json
import re
import shutil
import tempfile
import zipfile
from pathlib import Path

import office37
from formats372 import checked_entries, read_json
from project import check, dump, guarded, safe, sha, text

M = 1024*1024
PREVIEW = set('md txt pdf png jpg jpeg webp docx pptx xlsx csv'.split())
EXT = PREVIEW | {'zim','pmtiles','geojson'}
HEAD = ['Файл','Размер, байт','Группа','Состояние','SHA-256']


def component(name):
    name = text(name,110)
    check(safe(name) and '/' not in name and not re.search(r'[<>*?|"]',name) and
          Path(name).suffix[1:].lower() in EXT, 'Пакет содержит недопустимое имя или формат')
    return name


def archive(files, title, version):
    stream = io.BytesIO()
    check(0 < len(files) <= 128)
    data = dict(format='Mango/1',name=text(title,50),version=text(version,20),files=[])
    used = set()
    with zipfile.ZipFile(stream,'w',zipfile.ZIP_DEFLATED) as z:
        for name,raw in files:
            name = component(name)
            check(name.casefold() not in used and raw,'Одинаковые имена или пустые файлы')
            office37.check_import(raw, Path(name).suffix.lower()[1:])
            used.add(name.casefold())
            data['files'].append(dict(name=name,size=len(raw),sha256=sha(raw)))
            z.writestr(name,raw)
        z.writestr('manifest.json',dump(data))
    return stream.getvalue()


def install(path, home, alive):
    # Expanded packages commit with one directory rename. Never replace earlier versions.
    with zipfile.ZipFile(path) as z:
        names = [i.filename for i in checked_entries(z,129,8*1024*M+65536)]
        check(len(names)>1, 'В пакете нет файлов')
        check('manifest.json' in names and z.getinfo('manifest.json').file_size <= 65536)
        data = read_json(z.read('manifest.json'),65536)
        check(type(data) is dict and data.get('format')=='Mango/1' and
              type(data.get('files')) is list and all(type(f) is dict for f in data['files']),
              'Повреждена опись пакета')
        files = data['files']
        title,version = text(data['name'],50),text(data['version'],20)
        listed = [component(f['name']) for f in files]
        check(sorted(listed+['manifest.json'])==sorted(names))
        size = sum(z.getinfo(name).file_size for name in listed)
        check(size <= 8*1024*M and size+32*M < shutil.disk_usage(home).free,'Недостаточно места для пакета с запасом 32 МиБ')
        folder = home/'Packs'
        check(folder.resolve()==folder and not folder.is_symlink())
        folder.mkdir(exist_ok=True)
        target = folder/sha(dump([title.casefold(),version.casefold()]))[:24]
        check(not target.exists() and not target.is_symlink(),'Эта версия уже установлена')
        with tempfile.TemporaryDirectory(dir=folder,prefix='.install-') as td:
            tmp = Path(td)/'ready'
            tmp.mkdir()
            for item,name in zip(files,listed):
                hashed = hashlib.sha256()
                check(type(item['size']) is int and 0 < item['size']==z.getinfo(name).file_size)
                kind = Path(name).suffix.lower()[1:]
                if kind in office37.PART:
                    check(item['size']<=office37.MAX,'Нужен файл Office до 8 МиБ')
                with z.open(name) as src,guarded(tmp,name).open('xb') as dst:
                    while block:=src.read(M):
                        check(alive(),'Сеанс закрыт')
                        hashed.update(block)
                        dst.write(block)
                check(hashed.hexdigest()==item['sha256'],'Контрольная сумма не совпала · '+name)
                if kind in office37.PART:
                    office37.check_import(guarded(tmp,name).read_bytes(), kind)
            (tmp/'.manifest').write_bytes(dump(data))
            check(alive() and not target.exists() and not target.is_symlink())
            tmp.rename(target)
        return dict(name=title,version=version,size=size,count=len(files))


def inventory(home):
    folder = home/'Packs'
    if not folder.is_dir() or folder.resolve()!=folder:
        return []
    rows = []
    for path in folder.iterdir():
        if re.fullmatch('[a-f0-9]{24}',path.name):
            try:
                p = guarded(folder,path.name+'/.manifest')
                check(p.stat().st_size<=65536)
                data = json.loads(p.read_bytes())
                rows.append(dict(id=path.name,name=text(data['name'],50),version=text(data['version'],20),
                                 count=len(data['files'])))
            except (OSError,ValueError,TypeError,KeyError):
                continue
    return rows


def export(rows,excel):
    def lines():
        yield HEAD
        for r in rows:
            yield [r['name'],str(r['size']),str(r.get('group','')),r['state'],r.get('digest','')]
    if not excel:
        s = io.StringIO(newline='')
        w = csv.writer(s,delimiter=';',quoting=csv.QUOTE_ALL)
        for row in lines():
            w.writerow(["'"+v if v.lstrip().startswith(('=','+','-','@')) else v for v in row])
        return s.getvalue().encode('utf-8-sig')
    buf = io.BytesIO()
    ns = 'http://schemas.openxmlformats.org/'
    rel = ns+'officeDocument/2006/relationships'
    ss = ns+'spreadsheetml/2006/main'
    types = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
    def link(kind,target):
        return f'<Relationships xmlns="{ns}package/2006/relationships"><Relationship Id="rId1" Type="{rel}/{kind}" Target="{target}"/></Relationships>'
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as out:
        out.writestr('[Content_Types].xml',f'<Types xmlns="{ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="{types}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="{types}worksheet+xml"/></Types>')
        out.writestr('_rels/.rels',link('officeDocument','xl/workbook.xml'))
        out.writestr('xl/_rels/workbook.xml.rels',link('worksheet','worksheets/sheet1.xml'))
        out.writestr('xl/workbook.xml',f'<workbook xmlns="{ss}" xmlns:r="{rel}"><sheets><sheet name="Mango" sheetId="1" r:id="rId1"/></sheets></workbook>')
        with out.open('xl/worksheets/sheet1.xml','w') as f:
            f.write(f'<worksheet xmlns="{ss}"><cols><col min="1" max="1" width="54" customWidth="1"/><col min="2" max="4" width="23" customWidth="1"/><col min="5" max="5" width="68" customWidth="1"/></cols><sheetData>'.encode())
            for i,row in enumerate(lines(),1):
                cells = ''.join(f'<c t="inlineStr"><is><t>{html.escape(v)}</t></is></c>' if j!=1 or i==1 else f'<c><v>{v}</v></c>' for j,v in enumerate(row))
                f.write(f'<row r="{i}">{cells}</row>'.encode())
            f.write(f'</sheetData><autoFilter ref="A1:E{len(rows)+1}"/></worksheet>'.encode())
    return buf.getvalue()
