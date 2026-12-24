"""One-shot extraction of loaded, permitted attachments in a signed channel study."""
import asyncio
import base64
import json
import os
from pathlib import Path
import shutil
import signal
import sys
import tempfile

from fastapi import HTTPException

COUNT = 6
ATTEMPTS = 32
EACH = 6 * 1024**2
TOTAL = 16 * 1024**2
MIME = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp",
    "audio/ogg": ".ogg", "audio/opus": ".opus", "audio/mpeg": ".mp3",
    "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/mp4": ".m4a",
    "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov",
    "application/pdf": ".pdf", "text/plain": ".txt", "text/csv": ".csv",
    "text/markdown": ".md", "application/json": ".json",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
}
# Injected only into the history pass, after the normal channel / rights checks.
# Never click a download button or dereference a network URL, even on Telegram.
COLLECT = r"""
 const files=[];
 if(media){
   const permitted=new Set(rows.map(row=>row.id)), tried=new Set(media.tried);
   const deny='.MessageReply,.quoted-message,.embedded-message,.reply-message,.web-page,.WebPage,.LinkPreview,.Avatar,.Reactions,.MessageMeta,.emoji,.sticker,[class*="spoiler" i],[class*="paid-media" i],[class*="protected" i],[class*="no-forward" i],.hide-on-print,.is-ttl,[hidden],[aria-hidden=true]';
   const eligible=(post,el)=>el.isConnected && el.closest('.Message')===post &&
     post.closest('.MessageList')===list && post.matches('.allow-selection') &&
     !el.closest(deny) && el.getClientRects().length && getComputedStyle(el).visibility==='visible'
     && getComputedStyle(el).opacity!=='0';
   const here=()=>location.hash==='#'+peer && one(root,'.MessageList')===list &&
     one(root,'.MiddleHeader .ChatInfo')===header && one(header,'.fullName')===name &&
     name.innerText.replace(/\s+/g,' ').trim()===title && one(header,'.status')===status &&
     !list.matches('.hide-on-print,.is-protected,.is-animating,.select-mode-active') &&
     !list.querySelector('.Message.is-protected,.Message.hide-on-print');
   const source=el=>el.tagName==='A'?el.href:(el.currentSrc||el.src);
   const deadline=performance.now()+2100;
   let bytes=media.bytes, left=media.count;
   outer: for(const post of [...posts].reverse()){
     const number=Number(post.dataset.messageId);
     if(!permitted.has(number))continue;
     const urls=new Set();
     const candidates=post.querySelectorAll('a[download],.media-inner img,.media-content img,img.media-photo,img.full-media,.Photo img,video,audio');
     for(const [index,el] of [...candidates].entries()){
       if(!left||!bytes||files.length>=media.attempts||performance.now()>=deadline)break outer;
       const key=number+'-'+index;
       if(tried.has(key)||!eligible(post,el))continue;
       const url=source(el);
       if(!/^blob:https:\/\/web\.telegram\.org\/[0-9a-f-]{36}$/i.test(url)||urls.has(url))continue;
       if(el.tagName==='IMG' && (el.naturalWidth<100||el.naturalHeight<70||el.matches('.thumbnail,.preview,.blurred')))continue;
       urls.add(url);
       const item={key,post:number};
       files.push(item);
       if(!here())return fail('scope');
       try{
         const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(1400)});
         const size=Number(response.headers.get('content-length'));
         const mime=(response.headers.get('content-type')||'').split(';')[0].toLowerCase();
         if(!response.ok || !media.types.includes(mime) || !size || size>Math.min(media.each,bytes)){
           if(response.body)await response.body.cancel();
           continue;
         }
         const blob=await response.blob();
         if(blob.size!==size)continue;
         const encoded=await new Promise((resolve,reject)=>{
           const reader=new FileReader();
           reader.onload=()=>resolve(reader.result.split(',')[1]);
           reader.onerror=reject;reader.readAsDataURL(blob);
         });
         if(!here())return fail('scope');
         if(!eligible(post,el)||Number(post.dataset.messageId)!==number||source(el)!==url)continue;
         Object.assign(item,{mime,encoded});
         bytes-=size;left--;
       }catch{/* An unavailable attachment must not stop text reading. */}
     }
   }
   if(files.length&&!here())return fail('scope');
 }
"""


async def extract(raw, ext):
    """One bounded child at a time. Discard its temporary input even on cancellation."""
    import material12
    async with material12.gate:
        with tempfile.TemporaryDirectory(prefix="mango-tg-") as folder:
            if shutil.disk_usage(folder).free < 256*1024**2 + len(raw):
                raise OSError("low storage")
            path = Path(folder) / "input"
            path.write_bytes(raw)
            env = {k: os.environ[k] for k in ("PATH", "PYTHONPATH", "LANG", "LD_LIBRARY_PATH") if k in os.environ}
            env.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="2", HOME=folder, TMPDIR=folder)
            proc = await asyncio.create_subprocess_exec(
                sys.executable, "-B", str(Path(__file__).resolve()), str(path), ext,
                stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL, env=env, start_new_session=True)
            try:
                output, _ = await asyncio.wait_for(proc.communicate(), timeout=100)
            finally:
                if proc.returncode is None:
                    try:
                        if os.name == "posix":
                            os.killpg(proc.pid, signal.SIGKILL)
                        else:
                            proc.kill()
                    except ProcessLookupError:
                        pass
                    await proc.wait()
            if proc.returncode:
                raise ValueError("unreadable")
            return json.loads(output)


class Attachments:
    def __init__(self):
        self.tried = set()
        self.bytes = 0
        self.pending = []
        self.items = []
        self.task = None

    def allowance(self):
        if len(self.pending)>=COUNT or len(self.tried)>=ATTEMPTS or self.bytes>=TOTAL:
            return None
        return dict(count=COUNT-len(self.pending), bytes=TOTAL-self.bytes, each=EACH,
                    types=list(MIME), attempts=ATTEMPTS-len(self.tried), tried=list(self.tried))

    def receive(self, files, posts):
        for file in files:
            key = file["key"]
            if not self.allowance() or key in self.tried or file["post"] not in posts:
                continue
            self.tried.add(key)
            ext = MIME.get(file.get("mime"))
            encoded = file.pop("encoded", "")
            if not ext or not encoded or len(encoded)>4*((EACH+2)//3):
                continue
            try:
                data = base64.b64decode(encoded, validate=True)
            except ValueError:
                continue
            if 0<len(data)<=min(EACH, TOTAL-self.bytes):
                self.bytes += len(data)
                self.pending.append((file["post"], ext, data))

    def start(self, posts):
        self.pending = [row for row in self.pending if row[0] in posts]
        if self.pending:
            self.task = asyncio.create_task(self.run())

    async def run(self):
        while self.pending:
            post, ext, data = self.pending[0]
            try:
                text, detail = await extract(data, ext)
                if not text:
                    raise ValueError("no text")
            except Exception:
                text, detail = "", "Не удалось извлечь текст. Проверьте файл и локальные модели."
            self.items.append(dict(post=post, format=ext[1:].upper(), detail=detail, text=text))
            self.pending.pop(0)
            del data

    def progress(self):
        return dict(busy=bool(self.task and not self.task.done()), pending=len(self.pending),
                    skipped=len(self.tried)-len(self.pending)-len(self.items),
                    limited=len(self.tried)>=ATTEMPTS or len(self.pending)+len(self.items)>=COUNT or self.bytes>=TOTAL,
                    items=[dict(row,text=row["text"][:1200],truncated=len(row["text"])>1200) for row in self.items])

    def selected(self, index):
        if type(index) is not int or not 0<=index<len(self.items):
            raise HTTPException(404, "Вложение недоступно.")
        return dict(self.items[index])

    def clear(self):
        if self.task:
            self.task.cancel()
        self.pending.clear()
        self.items.clear()
        self.tried.clear()


if __name__ == "__main__":
    if sys.platform.startswith("linux"):
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (3*1024**3,)*2)
        resource.setrlimit(resource.RLIMIT_CPU, (85,)*2)
        resource.setrlimit(resource.RLIMIT_FSIZE, (32*1024**2,)*2)
    import material12
    value, label = material12.read_material(Path(sys.argv[1]), sys.argv[2])
    sys.stdout.buffer.write(json.dumps([value[:120000], label], ensure_ascii=False).encode())
