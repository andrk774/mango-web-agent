"""Optional, requires the five local programs, ffprobe and pdftotext."""
from pathlib import Path
import sys,os,tempfile,subprocess,json,struct,zlib
ROOT=Path(__file__).resolve().parents[1]
def verify(path):
    data=path.read_bytes()
    if path.suffix=='.pdf':
        txt=subprocess.check_output(['pdftotext',str(path),'-']).decode()
        assert 'Отчёт' in txt and txt.count('Заявок')==1,txt
    if path.suffix=='.glb':
        size=struct.unpack_from('<I',data,12)[0]
        scene=json.loads(data[20:20+size])
        assert len(scene['nodes'])==5
    if path.suffix=='.mp4':
        duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(path)]))
        assert 4.9<=duration<=5.1,duration
    if path.suffix=='.png':
        assert struct.unpack_from('>II',data,16)==(1280,720)
        assert (data[25] in (0,4))==path.name.startswith('Gray')
    print(path.name,len(data),'verified',flush=True)

def main():
    with tempfile.TemporaryDirectory() as d:
        tmp=Path(d).resolve()
        body='Керамика\nЗанятия по субботам\nОткрыта запись'
        for steps,text,filename in [('unique odt pdf','Отчёт\nЗаявок 25\nЗаявок 25','Example.pdf'),
                               ('svg png',body,'Color.png'),('svg png gray',body,'Gray.png'),
                               ('svg png video',body,'Video.mp4'),('bars','5 9 3 7 12','Chart.glb')]:
            r=subprocess.run([sys.executable,'-I','-B',str(ROOT/'app/mango_cli372.py'),'--json','run',
                *steps.split(),'--timeout','90','--out',filename],cwd=tmp,input=text.encode(),capture_output=True,
                env=dict(os.environ,MANGO36_HOME=str(tmp/'profiles')))
            assert r.returncode==0,(r.stdout,r.stderr)
            verify(tmp/filename)
            if os.getenv('MANGO_EXAMPLE_DIR'):
                (Path(os.environ['MANGO_EXAMPLE_DIR'])/filename).write_bytes((tmp/filename).read_bytes())
if __name__=='__main__':main()
