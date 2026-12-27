"""Parsing rules shared by the local worker, agent checks and sales reports."""
import csv
import io
import re


def csv_reader(source):
    # Only inspect the first header field. A sample can end inside a data cell.
    source=source.removeprefix('\ufeff')
    header=re.match(r'[\r\n]*(?:"(?:[^"]|"")*"|[^",;\t\r\n]*)([,;\t])',source)
    delimiter=header[1] if header else ','
    return csv.reader(io.StringIO(source,newline=''),delimiter=delimiter,strict=True)


def json_pairs(items):
    result=dict(items)
    if len(result)!=len(items):
        raise ValueError('В JSON повторяется ключ')
    return result
