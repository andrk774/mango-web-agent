"""File conversion and optional, server-configured connectors for Mango 6."""

import csv
import email
import imaplib
import io
import json
import os
import re
import shutil
import smtplib
import ssl
import subprocess
import tempfile
import zipfile
from email.message import EmailMessage
from email.policy import SMTP, default
from email.utils import parseaddr
from pathlib import Path
from urllib.parse import quote, urlsplit
from xml.sax.saxutils import escape

import aiohttp
import localbox91
import eco32
import asyncio

import documents as docs
from net import Problem


def convert(title, text, fmt):
    if not text.strip() or docs.clean(text) != text:
        raise Problem("Введите текст без управляющих символов.")
    if fmt == "md":
        return text.encode()
    if fmt in ("xlsx", "csv"):
        try:
            rows = list(csv.reader(io.StringIO(text), strict=True))
        except csv.Error:
            raise Problem("Проверьте кавычки в CSV.") from None
        if (
            not rows
            or not rows[0]
            or len(rows) > 1001
            or any(len(row) > 50 or any(len(x) > 10000 for x in row) for row in rows)
        ):
            raise Problem("Допустимо до 1001 строки, 50 столбцов и 10 000 символов в ячейке.")

        def value(x):
            if re.fullmatch(r"-?(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?", x):
                # Preserve decimal spelling in CSV and values beyond Excel's 15 significant digits.
                if fmt == "csv" or len(x.replace(".", "").lstrip("-0")) > 15:
                    return x
                return float(x) if "." in x else int(x)
            return docs.safeval(x)

        if fmt == "csv":
            out = io.StringIO()
            csv.writer(out).writerows([[value(v) for v in row] for row in rows])
            return out.getvalue().encode("utf-8-sig")
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        wb = Workbook()
        sheet = wb.active
        sheet.freeze_panes = "A2"
        for i, row in enumerate(rows):
            sheet.append([value(v) if i else docs.safeval(v) for v in row])
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.fill = PatternFill("solid", fgColor="5146DF")
            cell.font = Font(color="FFFFFF", bold=True)
            sheet.column_dimensions[cell.column_letter].width = 24
        buf = io.BytesIO()
        wb.save(buf)
        return buf.getvalue()
    if fmt == "odt":
        # Generate a minimal ODF document. No macros, remote resources or embedded HTML.
        buf = io.BytesIO()
        mime = "application/vnd.oasis.opendocument.text"
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("mimetype", mime)
            z.writestr(
                "META-INF/manifest.xml",
                '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:media-type="'
                + mime
                + '" manifest:full-path="/"/><manifest:file-entry manifest:media-type="text/xml" manifest:full-path="content.xml"/></manifest:manifest>',
            )
            body = (
                '<text:h text:outline-level="1">'
                + escape(title)
                + "</text:h>"
                + "".join("<text:p>" + escape(row) + "</text:p>" for row in text.splitlines())
            )
            z.writestr(
                "content.xml",
                '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2"><office:body><office:text>'
                + body
                + "</office:text></office:body></office:document-content>",
            )
        return buf.getvalue()
    if fmt == "pdf" and shutil.which("soffice"):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            (path / "report.odt").write_bytes(convert(title, text, "odt"))
            try:
                subprocess.run(
                    [
                        "soffice",
                        "-env:UserInstallation=" + (path / "profile").as_uri(),
                        "--headless",
                        "--convert-to",
                        "pdf",
                        "report.odt",
                    ],
                    cwd=path,
                    timeout=35,
                    check=True,
                    capture_output=True,
                )
                return (path / "report.pdf").read_bytes()
            except (OSError, subprocess.SubprocessError):
                raise Problem("LibreOffice не завершил экспорт.") from None
    return docs.export(dict(title=title), dict(report=text), fmt)


def xlsx_csv(raw):
    from openpyxl import load_workbook

    try:
        book = load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        try:
            sheet = book.worksheets[0]
            if (sheet.max_row or 0) > 1001 or (sheet.max_column or 0) > 50:
                raise Problem("Лист превышает 1001 строку или 50 столбцов.")
            buf = io.StringIO()
            writer = csv.writer(buf)
            for i, row in enumerate(sheet.iter_rows(values_only=True)):
                if i >= 1001 or len(row) > 50 or buf.tell() > 90000:
                    raise Problem("Слишком большая таблица для редактора.")
                writer.writerow(row)
            if buf.tell() > 90000:
                raise Problem("Слишком большая таблица для редактора.")
            return buf.getvalue()
        finally:
            book.close()
    except Problem:
        raise
    except Exception:
        raise Problem("Не удалось открыть лист XLSX.") from None


def assemble(parts):
    from pypdf import PdfReader, PdfWriter

    writer = PdfWriter()
    try:
        for raw, spec in parts:
            doc = PdfReader(io.BytesIO(raw))
            if doc.is_encrypted or len(doc.pages) > 300:
                raise Problem("Нужен PDF без пароля до 300 страниц.")
            for chunk in (spec.strip() or "1-" + str(len(doc.pages))).split(","):
                if not re.fullmatch(r"\d{1,3}(-\d{1,3})?", chunk.strip()):
                    raise Problem("Пример выбора страниц — 1-3,5,4.")
                ends = list(map(int, chunk.split("-")))
                if (
                    not 1 <= ends[0] <= ends[-1] <= len(doc.pages)
                    or len(writer.pages) + ends[-1] - ends[0] + 1 > 200
                ):
                    raise Problem("Проверьте номера страниц. Максимум 200 страниц в результате.")
                for i in range(ends[0] - 1, ends[-1]):
                    writer.add_page(doc.pages[i], excluded_keys=["/AA", "/Annots"])
        out = io.BytesIO()
        writer.write(out)
        if out.tell() > 24_000_000:
            raise Problem("Результат больше 24 МБ.")
        return out.getvalue()
    except Problem:
        raise
    except Exception:
        raise Problem("Не удалось собрать PDF.") from None


def config(*names):
    return all(os.getenv("MANGO_" + k) for k in names)


def ready():
    return dict(
        cloudbox=eco32.configured() or localbox91.box.selected() or config("CLOUDBOX_DAV", "CLOUDBOX_SESSION") or config("CLOUDBOX_DAV", "CLOUDBOX_USER", "CLOUDBOX_PASSWORD"),
        imap=config("IMAP_HOST", "MAIL_USER", "MAIL_PASSWORD"),
        smtp=config("SMTP_HOST", "MAIL_USER", "MAIL_PASSWORD"),
        git=bool(shutil.which("git") and config("GIT_DIR")),
        firefly=config("FIREFLY_URL", "FIREFLY_TOKEN"),
        libreoffice=bool(shutil.which("soffice")),
    )


def mail(to, title, text):
    if to and not re.fullmatch(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}", to):
        raise Problem("Укажите один адрес получателя.")
    if "\n" in title or "\r" in title:
        raise Problem("Укажите тему в одну строку.")
    msg = EmailMessage(policy=SMTP)
    msg["To"] = to
    msg["Subject"] = title
    msg.set_content(text)
    return msg


def send(to, title, text):
    msg = mail(to, title, text)
    msg["From"] = os.environ["MANGO_MAIL_USER"]
    with smtplib.SMTP_SSL(
        os.environ["MANGO_SMTP_HOST"], 465, timeout=15, context=ssl.create_default_context()
    ) as server:
        server.login(os.environ["MANGO_MAIL_USER"], os.environ["MANGO_MAIL_PASSWORD"])
        server.send_message(msg)


def inbox():
    with imaplib.IMAP4_SSL(
        os.environ["MANGO_IMAP_HOST"], 993, ssl_context=ssl.create_default_context(), timeout=15
    ) as server:
        server.login(os.environ["MANGO_MAIL_USER"], os.environ["MANGO_MAIL_PASSWORD"])
        status, info = server.select("INBOX", readonly=True)
        if status != "OK":
            raise ValueError
        count = int(info[0])
        rows = []
        if not count:
            return rows
        status, data = server.fetch(
            f"{max(1, count - 9)}:{count}", "(UID BODY.PEEK[HEADER.FIELDS (SUBJECT FROM DATE)])"
        )
        if status != "OK":
            raise ValueError
        for entry in data:
            if isinstance(entry, tuple):
                msg = email.message_from_bytes(entry[1], policy=default)
                rows.append(
                    dict(
                        uid=match[1].decode() if (match:=re.search(rb"UID (\d+)",entry[0])) else "",
                        subject=str(msg.get("Subject", ""))[:160],
                        sender=parseaddr(str(msg.get("From", "")))[1],
                        date=str(msg.get("Date", "")),
                    )
                )
        return rows[::-1]


def git():
    def read(*args):
        return subprocess.run(
            ["git", "--no-optional-locks", "-c", "core.fsmonitor=false", *args],
            cwd=os.environ["MANGO_GIT_DIR"],
            text=True,
            timeout=6,
            capture_output=True,
            check=True,
        ).stdout[:4000]

    return read("status", "--short", "--branch", "--untracked-files=no") + read(
        "log", "-5", "--format=%h %s"
    )


async def remote(service, name="", data=None):
    if service == "cloudbox" and eco32.configured():
        return await asyncio.to_thread(eco32.transfer, name, data)
    if service == "cloudbox" and localbox91.box.selected():
        return await localbox91.box.transfer(name, data)
    env = os.environ
    url = env["MANGO_CLOUDBOX_DAV" if service == "cloudbox" else "MANGO_FIREFLY_URL"].rstrip("/")
    parsed = urlsplit(url)
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.query
        or parsed.fragment
    ):
        raise Problem("Проверьте адрес HTTPS в настройках сервера.")
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20), trust_env=False) as client:
        if service == "cloudbox":
            if name in ("", ".", "..") or "/" in name or "\\" in name:
                raise Problem("Проверьте имя файла.")
            session = env.get("MANGO_CLOUDBOX_SESSION")
            if session:
                if not re.fullmatch(r"[A-Za-z0-9_-]{32,256}", session) or not (parsed.path == "/dav" or parsed.path.startswith("/dav/")) or ".." in parsed.path.split("/"):
                    raise Problem("Проверьте сеанс и адрес WebDAV CloudBox.")
                auth = "Bearer " + session
            else:
                auth = aiohttp.encode_basic_auth(env["MANGO_CLOUDBOX_USER"], env["MANGO_CLOUDBOX_PASSWORD"])
            async with client.put(
                url + "/" + quote(name, safe=""),
                data=data,
                headers={"If-None-Match": "*", "Authorization": auth},
                allow_redirects=False,
            ) as resp:
                if resp.status == 401:
                    raise Problem("Войдите через Mango ID. В строгом режиме пароль WebDAV не поддерживается.")
                if resp.status == 412:
                    raise Problem("Файл уже есть в CloudBox.")
                if resp.status != 201:
                    raise Problem("CloudBox не подтвердил создание файла.")
                return {"created": True}
        async with client.get(
            url + "/api/v1/transactions?limit=100&page=1",
            headers={"Authorization": "Bearer " + env["MANGO_FIREFLY_TOKEN"]},
            allow_redirects=False,
        ) as resp:
            if resp.status != 200:
                raise Problem("Firefly III не вернул операции.")
            raw = bytearray()
            async for chunk in resp.content.iter_chunked(65536):
                raw.extend(chunk)
                if len(raw) > 4_000_000:
                    raise Problem("Ответ Firefly III слишком большой.")
            return [
                dict(
                    amount=t["amount"],
                    currency=t["currency_code"],
                    kind=t["type"],
                    category=t.get("category_name") or "Прочее",
                    date=t["date"][:10],
                )
                for row in json.loads(raw)["data"][:100]
                for t in row["attributes"]["transactions"]
                if t["type"] in ("deposit", "withdrawal")
            ]
