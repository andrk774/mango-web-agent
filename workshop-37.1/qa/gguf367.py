from pathlib import Path
import sys,os,tempfile,shutil,socket
from unittest.mock import patch
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'app'))
from server import Workshop,Project,dump,uid
with tempfile.TemporaryDirectory() as td, patch('socket.create_connection',side_effect=AssertionError('WAN')),patch('socket.getaddrinfo',side_effect=AssertionError('DNS')):
    tmp=Path(td);os.environ.update(MANGO36_HOME=str(tmp/'accounts'),MANGO_DEVICE_ONLY='1')
    m=Path(sys.argv[1]).resolve()
    a=Workshop(Project(Path(shutil.copytree(root/'demo',tmp/'demo'))),models=[m])
    for kind,q,b in [('chat','Сколько будет 2+3? Ответь одной цифрой.',''),('doc','Извлеки срок поставки.','Груз прибудет 18 июня.'),('code','Какое число вернёт f()?','def f(): return 3+5')]:
        v=a.dispatch(a.key,'taskpanel',dump(dict(action='run',profile='guest',id=uid(),kind=kind,model=0,name=m.name,question=q,body=b)))
        assert v['answer'] and v['peak']
        print(kind,v['backend'],v['seconds'],v['peak'],v['answer'][:130],flush=True)
