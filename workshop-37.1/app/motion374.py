"""Offline narration and one profile-scoped storyboard. No remote services."""
from pathlib import Path
import base64
import json
import os
import shutil
import subprocess
import sys
import threading
from project import guarded, atomic, dump, check

_voice = threading.Lock()

# Send text as data on stdin. Never interpret user text as PowerShell or SSML.
_SPEAK = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$reader = [Console]::In.ReadToEnd()
$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($reader))
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$stream = New-Object System.IO.MemoryStream
try {
  $lang = if ($text -match '[А-Яа-яЁё]') { 'ru' } else { 'en' }
  $voice = $speaker.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq $lang } | Select-Object -First 1
  if (-not $voice) { throw 'Missing offline voice' }
  $speaker.SelectVoice($voice.VoiceInfo.Name)
  $speaker.SetOutputToWaveStream($stream)
  $speaker.Speak($text)
  $speaker.SetOutputToNull()
  $bytes = $stream.ToArray()
  [Console]::OpenStandardOutput().Write($bytes,0,$bytes.Length)
} finally {
  $speaker.Dispose()
  $stream.Dispose()
}
"""

def voice(data):
    text = data.get('text')
    check(isinstance(text,str) and 0 < len(text.strip()) <= 260, 'Укажите до 260 знаков на сцену.')
    text=text.strip()
    check(_voice.acquire(False), 'Дождитесь завершения озвучки.')
    unavailable = 'Нет доступного локального голоса для этого языка. Выберите свою аудиозапись.'
    try:
        if sys.platform == 'win32':
            shell = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
            args = [str(shell), '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand',
                    base64.b64encode(_SPEAK.encode('utf-16le')).decode('ascii')]
            payload = base64.b64encode(text.encode())
        else:
            exe = shutil.which('espeak-ng') or shutil.which('espeak')
            check(bool(exe), unavailable)
            lang = 'ru' if any('А' <= c <= 'я' or c in 'Ёё' for c in text) else 'en'
            args = [exe, '-v', lang, '--stdout', '--stdin']
            payload = text.encode('utf-8')
        audio = subprocess.run(args, input=payload, stdout=subprocess.PIPE,
                               stderr=subprocess.DEVNULL, timeout=35, check=True).stdout
        check(44 < len(audio) <= 12*1024*1024 and audio[:4]==b'RIFF' and audio[8:12]==b'WAVE',unavailable)
        return dict(wav=base64.b64encode(audio).decode('ascii'))
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError(unavailable) from exc
    finally:
        _voice.release()

def draft(root, data):
    path=guarded(root, 'motion374.json')
    saved=json.loads(path.read_bytes()) if path.exists() else dict(rev=0, value=None)
    if data.get('action')=='load':
        return saved
    check(data.get('action')=='save' and type(data.get('rev')) is int and data['rev']==saved['rev'],
          'Черновик изменился в другой вкладке. Сохраните свой вариант в файл.')
    value=data.get('value')
    check(isinstance(value,str) and len(value.encode())<=(4096+128)*1024,'Слишком большой черновик.')
    project=json.loads(value)
    check(isinstance(project,dict) and project.get('version') in (1,2) and
          isinstance(project.get('scenes'),list) and 1<=len(project['scenes'])<=18 and 'audio' not in project)
    if project['version']==2:
        frames=project.pop('frames',None)
        check(isinstance(frames,list) and 2<=len(frames)<=24 and
              all(isinstance(frame,str) and frame.startswith('data:image/png;base64,') and len(frame)<=800*1024 for frame in frames)
              and sum(map(len,frames))<=4*1024**2, 'Проверьте кадры 3D.')
        check(len(dump(project))<=128*1024,'Слишком большой черновик.')
    else:
        check(len(value.encode())<=128*1024,'Слишком большой черновик.')
    rev=saved['rev']+1
    atomic(path,dump(dict(rev=rev,value=value)))
    return dict(rev=rev)
