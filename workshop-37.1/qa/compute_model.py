"""Opt-in real GGUF test. Run with a local llama-cpp-python runtime and trusted model."""
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'app'))
from server import Workshop,Project,dump


def exercise(model):
    with tempfile.TemporaryDirectory() as tmp:
        os.environ['MANGO36_HOME']=tmp+'/user'
        app=Workshop(Project(Path(tmp)),models=[model])
        def run(op,**args):
            return app.dispatch(app.key,'gpu',dump(dict(op=op,**args)))
        try:
            data=run('computeInfo',profile='quiet')
            first=data['models'][0]
            assert first['ready'],first['reason']
            print(first['arch'], first['ctx'],first['threads'],first['batch'],flush=True)
            state=run('computeCompare',index=0,profile='quiet',stamp=first['stamp'])
            limit=time.monotonic()+650;label=''
            while state['status']=='running' and time.monotonic()<limit:
                if state['stage']!=label:
                    label=state['stage'];print(label,flush=True)
                time.sleep(.3)
                state=run('computeStatus')
            assert state['status']=='done',state
            result=state['result']
            for side in ['before','after']:
                t=result[side]
                print(side,t['backend'],t['context'],t['peakMiB'],t['metrics'],flush=True)
                assert t['metrics']['decode']>0 and t['metrics']['prefill']>0
            assert result['after']['metrics']['batch']==first['batch']
            run('computeApply',profile='quiet')
            assert app.gpu.choose(0)==0
            answer=app.gpu.route(model,'Сколько будет 2+3? Ответь одной цифрой.',threading.Event(),180,90)
            assert answer['body'] and answer['context']==first['ctx']
            print('PASS · inference with active profile',answer['backend'],answer['seconds'],flush=True)
            run('computeReset')
        finally:
            run('computeStop')
            app.sync.close_event.set()
            app.sync.stop(True)


if __name__=='__main__':
    exercise(Path(sys.argv[1]).resolve())
