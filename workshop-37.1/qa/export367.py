from pathlib import Path
import tempfile,subprocess,sys,json,struct
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    dst=Path(folder)
    subprocess.run(['blender','-b','--factory-startup','--disable-autoexec','--offline-mode','--threads','4','--python-exit-code','17','-P',str(root/'qa/blender367.py'),'--',folder],check=True)
    for n,(texture,pbr,size,limit) in enumerate([(True,True,2048,1100),(True,False,4096,0),(False,False,0,0),(True,True,8192,0)]):
        out=dst/str(n)
        config=dict(schema='forma-quality-1',limit=limit,size=size,texture=texture,pbr=pbr,format='glb')
        recipe=dst/'settings.json';recipe.write_text(json.dumps(config))
        subprocess.run([sys.executable,'-IB',str(root/'FormaLocal.py'),'run','blender','--input',str(dst/'quality-sample.glb'),'--out',str(out),'--preset',str(recipe)],check=True)
        data=(out/'result.glb').read_bytes()
        meta=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
        stats=json.loads((out/'report.json').read_text())
        assert stats['after']>0 and (stats['after']<stats['before'] if limit else stats['after']==stats['before'])
        assert stats['outputTriangles']==stats['after'] and not stats['limitExceeded']
        images=meta.get('images',[])
        assert len(images)==stats['outputImages']
        assert len(images)==int(texture)+int(pbr),len(images)
        start=28+struct.unpack_from('<I',data,12)[0]
        for img in images:
            off=start+meta['bufferViews'][img['bufferView']].get('byteOffset',0)
            assert data[off:off+4]==b'\x89PNG'
            width,height=struct.unpack_from('>II',data,off+16)
            assert width==min(4096,size) and height==width//16,(width,height)
        print('Verified GLB',n,stats['before'],stats['after'],len(images),flush=True)

    cmd=[sys.executable,'-IB',str(root/'FormaLocal.py'),'run','blender','--input',str(dst/'quality-sample.glb'),'--out',str(dst/'explicit'),'--preset',str(recipe),'--limit','800']
    subprocess.run(cmd,check=True)
    stats=json.loads((dst/'explicit'/'report.json').read_text())
    assert stats['limit']==800 and stats['outputTriangles']<=800
    print('Explicit target verified',stats['outputTriangles'])
    for invalid in [None,{},dict(config,pbr=True,texture=False),dict(config,size=3072),dict(config,limit=True)]:
        recipe.write_text(json.dumps(invalid))
        r=subprocess.run([sys.executable,'-IB',str(root/'FormaLocal.py'),'check','blender','--preset',str(recipe)],capture_output=True)
        assert r.returncode!=0 and b'Traceback' not in r.stderr
    print('Invalid profiles correctly rejected')
