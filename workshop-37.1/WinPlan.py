"""Mango WinRust companion. Configuration changes are local interactive CLI only."""
import os, sys, json, argparse, uuid, hashlib, datetime
from pathlib import Path
ADV=r'Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'
RULES={36:('LaunchTo',1,(1,2,3),10),39:('HideFileExt',0,(0,1),10),68:('TaskbarAl',0,(0,1),11)}
def require(ok,why='Неверный профиль'):
    if not ok:raise ValueError(why)
def profile(obj,win):
    require(type(obj)==dict and set(obj)=={'schema','os','rules','apply'} and obj['schema']=='mango.win/1')
    require(obj['os']==win,'Профиль для другой версии Windows')
    a,b=obj['rules'],obj['apply']
    require(type(a)==list and type(b)==list and len(a)<=109 and len(b)<=3)
    require(all(type(i)==int and 1<=i<=109 for i in a+b) and len(set(a))==len(a) and len(set(b))==len(b))
    require(all(i in a and i in RULES and RULES[i][3]<=win for i in b),'За пределами разрешённого списка')
    return b

class Registry:
    def __init__(self):
        import winreg as w
        self.w=w
        v=sys.getwindowsversion()
        require(v.major==10 and v.product_type==1,'Нужна Windows 10 или 11')
        self.win=11 if v.build>=22000 else 10
        self.user=os.environ['USERPROFILE']
    def policies(self):
        w=self.w
        for hive in (w.HKEY_CURRENT_USER,w.HKEY_LOCAL_MACHINE):
            for sub in [r'Software\Policies\Microsoft\Windows\Explorer',r'Software\Microsoft\Windows\CurrentVersion\Policies\Explorer']:
                try:
                    with w.OpenKey(hive,sub) as k:
                        require(w.QueryInfoKey(k)[:2]==(0,0),'Обнаружены политики Проводника. Обратитесь к администратору.')
                except FileNotFoundError:pass
    def read(self,i):
        w=self.w
        with w.OpenKey(w.HKEY_CURRENT_USER,ADV) as k:
            try:v,t=w.QueryValueEx(k,RULES[i][0])
            except FileNotFoundError:return None
            require(t==w.REG_DWORD and v in RULES[i][2],'Неизвестный тип или значение')
            return [t,v]
    def write(self,i,value):
        w=self.w
        with w.OpenKey(w.HKEY_CURRENT_USER,ADV,0,w.KEY_SET_VALUE) as k:
            if value is None:w.DeleteValue(k,RULES[i][0])
            else:w.SetValueEx(k,RULES[i][0],0,w.REG_DWORD,value[1])
    def apps(self):
        w=self.w
        rows=[]
        for hive,who in [(w.HKEY_CURRENT_USER,'user'),(w.HKEY_LOCAL_MACHINE,'machine')]:
            for view in [w.KEY_WOW64_64KEY,w.KEY_WOW64_32KEY]:
                try:
                    with w.OpenKey(hive,r'Software\Microsoft\Windows\CurrentVersion\Uninstall',0,w.KEY_READ|view) as k:
                        for index in range(w.QueryInfoKey(k)[0]):
                            try:
                                with w.OpenKey(k,w.EnumKey(k,index)) as sub:
                                    def read(name):
                                        try:return str(w.QueryValueEx(sub,name)[0])[:400]
                                        except OSError:return None
                                    item={n:read(n) for n in ['DisplayName','DisplayVersion','Publisher','EstimatedSize','ParentDisplayName']}
                                    if item['DisplayName'] and dict(scope=who,**item) not in rows:rows.append(dict(scope=who,**item))
                            except OSError:continue
                except FileNotFoundError:pass
        return rows

def plan(reg,ids):
    reg.policies()
    return [dict(id=i,before=reg.read(i),after=[4,RULES[i][1]]) for i in ids]
def reverse(reg,old):
    require(old['win']==reg.win and old['user']==reg.user and old['path']==ADV)
    reg.policies()
    out=[]
    for x in reversed(old['items']):
        i=x['id']
        require(type(i)==int and i in RULES and RULES[i][3]<=reg.win and x['after']==[4,RULES[i][1]])
        before=x['before']
        require(before is None or before in [[4,j] for j in RULES[i][2]])
        if x.get('state') not in ('done','pending'):continue
        v=reg.read(i)
        if v==before:continue
        require(v==x['after'],'Сторонняя правка. Отмена остановлена.')
        out.append(dict(id=i,before=v,after=before))
    return out
def store(p,obj):
    tmp=p.with_suffix('.tmp')
    with tmp.open('x',encoding='utf8') as f:
        json.dump(obj,f,ensure_ascii=False,indent=2);f.flush();os.fsync(f.fileno())
    tmp.replace(p)
def commit(reg,items,path,undo=False):
    require(not path.exists())
    state=dict(win=reg.win,user=reg.user,path=ADV,items=items,undo=undo,when=datetime.datetime.now().isoformat())
    reg.policies()
    require(all(reg.read(x['id'])==x['before'] for x in items),'Предпросмотр устарел')
    store(path,state)
    for x in items:
        if x['before']==x['after']:continue
        reg.policies()
        require(reg.read(x['id'])==x['before'],'Состояние изменилось')
        x['state']='pending';store(path,state)
        reg.write(x['id'],x['after'])
        require(reg.read(x['id'])==x['after'],'Запись не подтверждена')
        x['state']='done';store(path,state)
def verify(path,expected):
    
    require(path.is_file() and path.suffix.lower() in ('.msi','.exe'))
    h=hashlib.sha256()
    with path.open('rb') as f:
        for b in iter(lambda:f.read(1048576),b''):h.update(b)
    require(h.hexdigest()==expected.lower(),'Не совпадает SHA-256')
    # Native trust provider, cache only. Do not run an installer or check revocation online.
    import ctypes as c
    D=c.c_uint32;P=c.c_void_p
    class File(c.Structure):
        _fields_=[('size',D),('name',c.c_wchar_p),('handle',P),('known',P)]
    class Trust(c.Structure):
        _fields_=[('size',D),('policy',P),('sip',P),('ui',D),('rev',D),('choice',D),('file',c.POINTER(File)),('action',D),('state',P),('url',P),('flags',D),('context',D),('settings',P)]
    info=File(c.sizeof(File),str(path.resolve()))
    data=Trust(c.sizeof(Trust),None,None,2,0,1,c.pointer(info),0,None,None,0x1010)
    guid=c.create_string_buffer(uuid.UUID('00aac56b-cd44-11d0-8cc2-00c04fc295ee').bytes_le)
    check=c.WinDLL('wintrust.dll',winmode=0x800).WinVerifyTrust
    require(check(None,c.byref(guid),c.byref(data))==0,'Доверие к подписи не подтверждено локально')
    print('Локальная подпись и SHA-256 совпали. Отзыв сертификата в сети не проверялся.')
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode',choices=['preview','apply','undo','inventory','verify','settings'])
    p.add_argument('value',nargs='?');p.add_argument('--sha256')
    args=p.parse_args()
    require(sys.platform=='win32','Доступно только на Windows 10/11')
    reg=Registry()
    if args.mode=='settings':return os.startfile('ms-settings:appsfeatures')
    require(bool(args.value),'Укажите файл или номер журнала')
    path=Path(args.value)
    if args.mode=='inventory':
        rows=reg.apps()
        with path.open('x',encoding='utf8') as f:json.dump(rows,f,ensure_ascii=False,indent=2)
        print(len(rows),'записей');return
    if args.mode=='verify':return verify(path,args.sha256 or '')
    root=Path(os.environ['LOCALAPPDATA'])/'Mango'/'WinPlan'
    undo=args.mode=='undo'
    if undo:
        require(uuid.UUID(args.value).hex==args.value)
        saved=json.loads((root/(args.value+'.json')).read_bytes())
        require(not saved['undo'])
        items=reverse(reg,saved)
    else:
        require(path.stat().st_size<65536)
        obj=json.loads(path.read_bytes())
        ids=profile(obj,reg.win)
        print('Только справочно',sorted(set(obj['rules'])-set(ids)))
        items=plan(reg,ids)
    print('HKCU',ADV,'· только текущий пользователь · потребуется повторный вход')
    for x in items:print(RULES[x['id']][0],x['before'],'→',x['after'])
    if args.mode=='preview' or not items:return
    if not sys.stdin.isatty() or input('Подтвердите вводом MANGO > ')!='MANGO':return
    root.mkdir(parents=True,exist_ok=True)
    token=uuid.uuid4().hex
    print('Журнал',token,flush=True)
    commit(reg,items,root/(token+'.json'),undo)
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,KeyError,TypeError,EOFError) as exc:sys.exit(str(exc))
