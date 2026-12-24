"""Export an allowlisted source tree without user profiles, local DBs, builds or key material."""
from .package29 import *
from io import BytesIO
def source(art,work):
    dist=work/'release'
    out=dist/'Mango-29-GitHub.zip'
    omitted={}
    emitted=set()
    with (verified(art/'Mango-25/Mango-Web-Agent-25-Source.zip','e3751dd107b31f169d06171120286f65f8b08f5414db011045bbd879eb8a9a0e') as web,
          ZipFile(dist/'Mango-29-Windows-x64.zip') as kit,
          ZipFile(out,'x',ZIP_DEFLATED,compresslevel=6) as dst):
        def put(name,data):
            p=Path(name)
            if (name in emitted or p.is_absolute() or len(data)>32*1024**2 or
                p.suffix.lower() in {'.jks','.p12','.sqlite','.key','.pfx','.keystore','.db','.apk','.exe','.pem','.log','.env'} or
                any(k.lower() in {'.git','..','.gradle','.idea','.env','local.properties','credentials.json','config.json','secrets.json'} for k in p.parts)):
                raise ValueError(name)
            if re.search(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{30}',data):raise ValueError(name)
            emitted.add(name)
            dst.writestr('Mango-Web-Agent/'+name,data)
        for n in web.namelist():
            f=n.removeprefix('Mango-Web-Agent/')
            if not f or f.endswith('/'):continue
            data=web.read(n)
            if f.endswith('.apk') or f in ('public/Mango-Devices.zip','public/Mango-PC.zip'):
                omitted[f]=digest(data)
                continue
            if f in REPLACED+UPDATE+['desk20/install22.py','tests/mango22_install.py']:data=(ROOT/f).read_bytes()
            if f=='README.md':
                put('README25.md',data)
                continue
            if f=='.gitignore':data+=b'\ncontrol28/engine/\ncontrol28/*.apk\nvoice23/\nnative/**/build/\nnative/**/bin/\nnative/**/obj/\n**/*.jks\n**/*.keystore\n**/local.properties\nbackup-before-deck-*/\n'
            put(f,data)
        for n in kit.namelist():
            f=n.removeprefix(PREFIX)
            if f.startswith('mobile26/'):put(f,kit.read(n))
        for n in CODE+['build29.py','link_web.py','package.py','package29.py','source29.py','GITHUB29.md','LocalLink.java','CenterActivity.java']:
            put('control28/'+n,(HERE/n).read_bytes())
        for n in TESTS+['control29_stream.py','mobile26_test.py','mobile26_features_test.py','mobile26_support_test.py']:
            if 'tests/'+n not in emitted:put('tests/'+n,(ROOT/'tests'/n).read_bytes())
        put('README.md',(HERE/'GITHUB29.md').read_bytes())
        put('RELEASE-INPUTS.json',json.dumps(omitted,sort_keys=True,indent=2).encode())
        with ZipFile(BytesIO(kit.read(PREFIX+'Source/Android.zip'))) as androidzip:
            for n in androidzip.namelist():put('native/'+n,androidzip.read(n))
        # Restrict to previously published source paths, excluding generated object trees.
        native=work/'Mango-Control-Deck-Source'
        with ZipFile(art/'Mango-Control-Deck/Mango-Control-Deck-1.0-Source.zip') as old:
            for member in old.namelist():
                name=member.removeprefix('Mango-Control-Deck-Source/')
                if name.startswith(('agent/','licenses/')) and not member.endswith('/'):
                    put('native/'+name,(native/name).read_bytes())
    with ZipFile(out) as z:
        assert z.testzip() is None
        print('GitHub source',len(emitted),'files',out.stat().st_size,'bytes')
if __name__=='__main__':source(*map(Path,sys.argv[1:]))
