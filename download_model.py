"""Optional local language model. No access token required."""
import hashlib,sys,urllib.request,shutil
from pathlib import Path
SHA='6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
URL='https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf'
def check(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()==SHA
def main():
    target=Path(__file__).resolve().parent/'models'/'qwen.gguf'
    target.parent.mkdir(exist_ok=True)
    if not target.exists() and '--verify' not in sys.argv:
        tmp=target.with_suffix('.part')
        print('Downloading Qwen2.5 1.5B Instruct (1.12 GB)')
        with urllib.request.urlopen(URL,timeout=300) as r,tmp.open('wb') as out:shutil.copyfileobj(r,out,1024*1024)
        if not check(tmp):raise SystemExit('Invalid SHA-256')
        tmp.rename(target)
    if not target.is_file() or not check(target):raise SystemExit('Missing or invalid model')
    print('Qwen SHA-256 OK',SHA)
if __name__=='__main__':main()

