"""Run using the bundled Windows runtime, with disposable projects, TLS and real mail records."""
import os,sys,tempfile,secrets,socket,platform,hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1] if (Path(__file__).resolve().parents[1]/"app/server.py").exists() else Path.cwd()
sys.path.insert(0,str(root/'app'))
from server import Workshop,Project,dump
from replica import transport,QR
import library371
def ensure(ok,message):
    if not ok:raise RuntimeError(message)
def refuse(fn,*args):
    try:fn(*args)
    except ValueError:return
    raise RuntimeError('Ожидался отказ в доступе')
def check():
    print('Mango 37.1 R2 / '+platform.system()+' / Python '+sys.version.split()[0],flush=True)
    if os.name=='nt':
        import libtorrent
        print('libtorrent',libtorrent.version)
    with tempfile.TemporaryDirectory(prefix='MangoCheck-') as t:
        tmp=Path(t).resolve()
        os.environ['MANGO36_HOME']=str(tmp/'profile')
        project=tmp/'Проверка связи';project.mkdir()
        app=Workshop(Project(project))
        sync=app.sync
        password=secrets.token_urlsafe(32)
        reg=dict(op='register',name='Мой профиль',password=password,create=True)
        def hub(cmd,**params):return app.dispatch(app.key,'hub',dump(dict(op=cmd,**params)))
        def local(cmd,**params):return hub('local',request=dict(op=cmd,**params),**ctx)
        def start():
            app.dispatch(app.key,'mode',dump(dict(lan=True)))
            with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
            sync.command(dict(op='start',ip='127.0.0.1',port=port))
        def desktop(action,**d):return app.dispatch(app.key,'deskpanel',dump(dict(action=action,**d)))
        def pair():
            ticket=desktop('invite',label='Телефон')
            ip,port,pin,secret=QR.fullmatch(ticket['code']).groups()
            link=dict(ip=ip,port=int(port),pin=pin,token=secret)
            credentials=transport(link,dict(op='deckJoin',client='post11'))
            refuse(transport,link,dict(op='deckJoin'))
            link.update(token=credentials['token'])
            return link,credentials['device']
        identity=secrets.token_hex(32)
        def mail(**fields):
            return transport(link,dict(op='deck',device=device,action='mail',cap='mail',generation=generation,identity=identity,**fields))
        def grant():desktop('grant',device=device,cap='mail',on=True,generation=0)
        try:
            sync.command(reg);info=sync.status()
            ensure(info['kind']=='local' and info['active'],'Нет локального профиля')
            ctx=dict(user=info['id'],epoch=sync.task_epoch)
            ensure(not local('state')['mail'],'Ожидался новый профиль')
            print('OK · Создание Mango ID без внешнего провайдера')
            start();link,device=pair();generation=0
            try:mail(probe=True)
            except ValueError:pass
            else:raise RuntimeError('Пропущено разрешение почты')
            refuse(transport,link,dict(op='deck',device=device,action='mail',cap='mail',generation=1,identity=identity,probe=True))
            grant();generation=1
            binding=mail(probe=True);node=binding['node']
            ensure(binding['profile']==info['id'],'Ошибка привязки профиля')
            print('OK · Однократный QR, TLS и разрешение почты')
            msg=dict(id=secrets.token_hex(16),title='Доставка',body='Сообщение с телефона ✓')
            for i in range(2):
                r=mail(node=node,send=[msg],ack=[])
                ensure(r['ack']==[msg['id']],'Нет подтверждения')
            item,=local('state')['mail']
            ensure(item['body']==msg['body'],'Ошибка содержания')
            request=dict(title='Ответ',body='Сообщение с ПК ✓',device=item['origin'],nonce=secrets.token_hex(16))
            k=local('submit',**request)['id']
            ensure(local('submit',**request)['id']==k,'Повторное исходящее')
            ensure(mail(node=node,send=[],ack=[])['items'][0]['id']==k,'Нет отправления')
            print('OK · Телефон → ПК → телефон, имитация потери ответа')
            old_link=link;old_device=device;sync.stop(True)
            refuse(local,'state')
            sync.command(dict(reg,create=False))
            ctx=dict(user=sync.status()['id'],epoch=sync.task_epoch)
            ensure(ctx['user']==info['id'],'Сменился Mango ID')
            start();link,device=pair();grant()
            ensure(mail(probe=True)['node']==node,'Потеряна привязка после входа')
            ensure(mail(node=node,send=[],ack=[])['items'][0]['body']==request['body'],'Потеряна очередь')
            for i in range(2):ensure(not mail(node=node,send=[],ack=[k])['items'],'Повтор после доставки')
            rows=local('state')['mail']
            ensure([m['state'] for m in rows]==['sent','draft','in'],'Повтор или пропажа письма')
            desktop('grant',device=device,cap='mail',on=False,generation=1)
            refuse(transport,link,dict(op='deck',device=device,action='mail',cap='mail',generation=1,identity=identity,probe=True))
            print('OK · Повторный вход, восстановление очереди, защита от дубликатов и отзыв')
            sync.stop(True)
            other=tmp/'Другой проект';other.mkdir();second=Workshop(Project(other))
            try:
                second.sync.command(dict(reg,create=False))
                ensure(second.sync.status()['id']==info['id'],'Другая учётная запись')
                v=second.dispatch(second.key,'hub',dump(dict(op='local',user=ctx['user'],epoch=second.sync.task_epoch,request=dict(op='state'))))
                ensure(not v['mail'] and v['node']!=node,'Смешаны почтовые ящики')
            finally:second.sync.stop(True)
            print('OK · Один локальный Mango ID, отдельные данные проектов')
        finally:sync.stop(True)
    print('PASS · Внутренняя проверка выполнена. Для проверки камеры и Wi-Fi подключите телефон.')
if __name__=='__main__':check()
