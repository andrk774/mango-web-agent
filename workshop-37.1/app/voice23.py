"""Offline recognition of bounded 16kHz mono PCM with the Vosk C API."""
import ctypes as c
import hashlib
import json
import os
from pathlib import Path
import threading

BASE = Path(__file__).resolve().parent
MODEL = "vosk-model-small-ru-0.22"
ROOT = Path(os.environ.get("MANGO_VOICE_DIR") or BASE.parent / "voice23").resolve()
LIB = 'libvosk.dll' if os.name == 'nt' else 'libvosk.so'
LOCK = threading.Lock()
_cache = None


def installed():
    return (ROOT / LIB).is_file() and (ROOT / MODEL / "am/final.mdl").is_file()


def _load():
    if not installed():
        raise ValueError("Для распознавания распакуйте голосовой комплект Mango рядом с программой.")
    for name, expected in json.loads((BASE/'voice23.json').read_text()).items():
        if name.endswith('.so' if os.name == 'nt' else '.dll'):
            continue
        path = ROOT / name
        if (not path.is_file() or path.is_symlink() or not path.resolve().is_relative_to(ROOT)
                or hashlib.sha256(path.read_bytes()).hexdigest() != expected):
            raise ValueError("Голосовой комплект повреждён или отличается от проверенной версии.")
    lib = c.CDLL(str(ROOT/LIB))
    ptr, chars, number = c.c_void_p, c.c_char_p, c.c_int
    def bind(name, result, *params):
        op = getattr(lib, 'vosk_'+name)
        op.argtypes = list(params)
        op.restype = result
    bind('set_log_level', None, number)
    bind('model_new', ptr, chars)
    bind('recognizer_new', ptr, ptr, c.c_float)
    bind('recognizer_new_grm', ptr, ptr, c.c_float, chars)
    bind('recognizer_accept_waveform', number, ptr, chars, number)
    bind('recognizer_result', chars, ptr)
    bind('recognizer_final_result', chars, ptr)
    bind('recognizer_free', None, ptr)
    lib.vosk_set_log_level(-1)
    model = lib.vosk_model_new(str(ROOT / MODEL).encode('utf8'))
    if not model:
        raise ValueError("Модель Vosk не загрузилась. Проверьте путь и свободную память.")
    return lib, model


def recognize(data, *, vocabulary=None):
    global _cache
    if not 3200 <= len(data) <= 32000*60 or len(data)%2:
        raise ValueError("Нужна запись длительностью от 0,1 до 60 секунд.")
    if not LOCK.acquire(blocking=False):
        raise ValueError("Дождитесь окончания распознавания.")
    try:
        if _cache is None:
            _cache = _load()
        lib, model = _cache
        if vocabulary:
            grammar = json.dumps([*vocabulary,'[unk]'],ensure_ascii=False).encode('utf8')
            rec = lib.vosk_recognizer_new_grm(model,16000,grammar)
        else:
            rec = lib.vosk_recognizer_new(model,16000)
        if not rec:
            raise ValueError("Недостаточно памяти для распознавания.")
        words = []
        try:
            for i in range(0,len(data),8000):
                buf = data[i:i+8000]
                state = lib.vosk_recognizer_accept_waveform(rec, buf, len(buf))
                if state < 0:
                    raise ValueError("Vosk не прочитал запись.")
                if state:
                    words.append(json.loads(lib.vosk_recognizer_result(rec))['text'])
            words.append(json.loads(lib.vosk_recognizer_final_result(rec))['text'])
            return {'text': ' '.join(words).strip()}
        finally:
            lib.vosk_recognizer_free(rec)
    finally:
        LOCK.release()
