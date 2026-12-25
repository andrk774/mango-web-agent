"""Offline quality controls and roundtrip through glTF. Playwright with Chromium."""
from pathlib import Path
import tempfile,json,struct,sys,os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
def inspect(file):
    data=file.read_bytes()
    assert data[:4]==b'glTF'
    doc=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
    tri=sum(doc['accessors'][v['indices'] if 'indices' in v else v['attributes']['POSITION']]['count']//3 for mesh in doc['meshes'] for v in mesh['primitives'])
    print(file.name,'triangles',tri,'images',len(doc.get('images',[])),flush=True)
    assert tri>0
    return tri,doc
with sync_playwright() as pw,tempfile.TemporaryDirectory() as d:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    p=b.new_page(offline=True,viewport=dict(width=1440,height=942))
    p.on('pageerror',lambda e:print('Page error',e.message[:140],flush=True))
    net=[]
    p.on('request',lambda r:net.append(1) if r.url.startswith('http') else None)
    p.set_default_timeout(15000)
    p.set_content((root/'Forma.html').read_text(),timeout=65000)
    if p.locator('#robotLab #back').is_visible():p.locator('#robotLab #back').click()
    if len(sys.argv)>1:
        p.locator('#load').first.set_input_files(sys.argv[1]);p.wait_for_timeout(1600)
    p.locator('[data-panel=export]').first.evaluate('e=>e.click()')
    def save(id,name):
        path=Path(d)/name
        try:
            with p.expect_download(timeout=20000) as info:p.locator('#export #'+id).first.evaluate('e=>e.click()')
            info.value.save_as(path)
        finally:print(p.locator('#qReport').text_content(),flush=True)
        return path
    before,doc=inspect(save('save','full.glb'))
    if len(sys.argv)>1 and Path(sys.argv[1]).name=='quality-sample.glb':assert len(doc.get('images',[]))==2 and before==2976
    for name,size in [('high',8192),('game',4096),('mobile',2048)]:
        p.select_option('#qPreset',name)
        recipe=save('qSave',name+'.json')
        assert json.loads(recipe.read_text())['size']==size
    if doc.get('images'):
        target=save('save','mobile.glb')
        _,mobile=inspect(target)
        raw=target.read_bytes()
        start=28+struct.unpack_from('<I',raw,12)[0]
        sizes=[]
        for img in mobile.get('images',[]):
            view=mobile['bufferViews'][img['bufferView']]
            pos=start+view.get('byteOffset',0)
            if raw[pos:pos+4]==b'\x89PNG':
                sizes.append(struct.unpack_from('>II',raw,pos+16))
        print('mobile textures',sizes,flush=True)
        assert all(max(v)<=2048 for v in sizes)
        if Path(sys.argv[1]).name=='quality-sample.glb':assert sizes==[(2048,128)]
    p.fill('#qCount','100');p.uncheck('#qTexture')
    after,reduced=inspect(save('save','smaller.glb'));assert after<=before and not reduced.get('images')
    p.check('#qMerge')
    merged,without=inspect(save('save','merged.glb'))
    assert 0<merged<=before and not without.get('images')
    if len(sys.argv)>1 and Path(sys.argv[1]).name=='quality-sample.glb':assert merged<before
    with p.expect_download() as output:p.locator('#qSave').click()
    assert json.loads(output.value.path().read_bytes())['merge']
    p.set_input_files('#qFile',str(recipe))
    from playwright.sync_api import expect
    expect(p.locator('#qMerge')).not_to_be_checked()
    expect(p.locator('#qMerge')).to_be_disabled()
    assert p.locator('#qCount').input_value()=='20000' and p.is_checked('#qTexture')
    p.set_input_files('#qFile',dict(name='invalid.json',mimeType='application/json',buffer=b'{"schema":"bad"}'))
    from playwright.sync_api import expect
    expect(p.locator('#qReport')).to_contain_text('Некорректный профиль')
    assert p.locator('#qCount').input_value()=='20000' and p.is_checked('#qTexture')
    p.select_option('#qPreset','print')
    stl=save('save','mesh.stl').read_bytes()
    assert struct.unpack_from('<I',stl,80)[0]==before
    p.locator('#qReset').click()
    assert inspect(save('save','restored.glb'))[0]==before
    p.select_option('#export #format','gltf')
    assert json.loads(save('save','test.gltf').read_bytes())['meshes']
    p.set_viewport_size(dict(width=390,height=800))
    print('mobile width',p.evaluate('document.documentElement.scrollWidth'),flush=True)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth') and not net
    b.close()
