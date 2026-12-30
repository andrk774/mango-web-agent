"""Compare the two product mattes on 30 deterministic synthetic fixtures (Playwright)."""
import os
from pathlib import Path
import statistics
from playwright.sync_api import sync_playwright, expect


ROOT=Path(__file__).resolve().parents[1]/'public'/'biz322'
URL='https://business.mango.invalid/'
# Test-only hook to reach the production function without extending its public API.
STUDIO=(ROOT/'studio323.js').read_text(encoding='utf-8').replace(
    'window.MangoStudio=', 'window.testMask=mask;window.MangoStudio=')
SYNTHETIC="""()=>{
  let seed=324;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const findings=[];
  for(let shape=0;shape<6;shape++)for(const level of [10,22,34,46,58]){
    const c=document.createElement('canvas'),w=c.width=211,h=c.height=183;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    const image=ctx.createImageData(w,h),truth=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=(x+.5)/w-.5,v=(y+.5)/h-.5;
      const box=Math.abs(u)<.29&&Math.abs(v)<.32;
      const inside=[
        box,
        (u/.26)**2+(v/.34)**2<1,
        Math.abs(v)<.34&&Math.abs(u)<(v<-.15?.14:.30),
        Math.abs(v)<.34&&Math.abs(u+.18*v)<.28&&u+v<.43,
        box&&((u-.18)**2+(v-.16)**2>.003),
        box||(u>.25&&u<.40&&Math.abs(v-.13)<.012)
      ][shape];
      const p=y*w+x;
      truth[p]=+inside;
      // Mix sensor noise with 1% of isolated, miscoloured pixels.
      const flip=random()<.01;
      const base=inside!==flip?[68+shape*10,118,152]:[174,176,168];
      for(let k=0;k<3;k++)image.data[p*4+k]=base[k]+(2*random()-1)*level+u*18+v*13;
      image.data[p*4+3]=255;
    }
    ctx.putImageData(image,0,0);
    const score=flag=>{
      const m=testMask(c,[],0,flag);
      const alpha=m.getContext('2d').getImageData(0,0,w,h).data;
      let union=0,intersection=0;
      for(let p=0;p<truth.length;p++){
        const predicted=alpha[p*4+3]>=128;
        if(predicted||truth[p])union++;
        if(predicted&&truth[p])intersection++;
      }
      return intersection/union;
    };
    findings.push([shape,level,score(false),score(true)]);
  }
  return findings;
}"""


def run():
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium'),
                             args=['--disable-background-networking'])
        ctx=b.new_context(offline=True,viewport=dict(width=360,height=800))
        p=ctx.new_page()
        p.set_default_timeout(12000)
        errors=[]
        files={
            URL:('text/html; charset=utf-8',"""<!DOCTYPE html><link rel=stylesheet href="style.css">
                <link rel=stylesheet href="studio323.css"><script defer src="studio323.js"></script>
                <main><div id="studio323"></div></main>"""),
            URL+'studio323.js':('text/javascript; charset=utf-8',STUDIO),
            **{URL+n:('text/css',(ROOT/n).read_text(encoding='utf-8')) for n in ('style.css','studio323.css')}
        }

        def serve(r):
            if r.request.url not in files:
                errors.append(r.request.url)
                r.abort()
                return
            mime,data=files[r.request.url]
            r.fulfill(content_type=mime,body=data)

        ctx.route('**/*',serve)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())
        p.goto(URL)
        # A high-contrast clean edge, one-pixel handle and a hole must remain in place.
        assert p.evaluate('''()=>{
          const c=document.createElement('canvas');
          c.width=c.height=220;
          const g=c.getContext('2d',{willReadFrequently:true});
          g.fillStyle='white';g.fillRect(0,0,220,220);
          g.fillStyle='black';g.fillRect(40,40,140,140);g.fillRect(180,100,25,1);
          g.fillStyle='white';g.fillRect(55,55,9,9);
          const a=testMask(c,[],0,true).getContext('2d').getImageData(0,0,220,220).data;
          const src=g.getImageData(0,0,220,220).data;
          for(let i=0;i<src.length;i+=4)if((a[i+3]>=128)!==(src[i]===0))return false;
          return true;
        }''')
        print('PASS clean contour, hole and single-pixel detail')
        results=p.evaluate(SYNTHETIC)
        before=statistics.mean(r[2] for r in results)
        after=statistics.mean(r[3] for r in results)
        print('IoU by noise amplitude')
        for level in (10,22,34,46,58):
            subset=[r for r in results if r[1]==level]
            print(level,*(round(statistics.mean(r[i] for r in subset),4) for i in (2,3)))
        print('Mean IoU %.5f -> %.5f. Improved %d of %d' % (
            before,after,sum(r[3]>r[2] for r in results),len(results)))
        assert len(results)==30 and after>before and sum(r[3]>r[2] for r in results)>=24
        p.evaluate("""()=>{
            window.Suite323={data:()=>({}),dirty:()=>{},error:e=>{throw e}};
            MangoStudio.render()
        }""")
        def click(name):
            p.locator('[data-st="'+name+'"]').click()

        click('retouch')
        click('cut')
        p.locator('[data-st-role=alpha]').check()
        refined=p.locator('[data-st-role=refine]')
        expect(refined).not_to_be_checked()
        def png():
            return p.evaluate("document.querySelector('canvas').toDataURL()")
        baseline=png()
        refined.check()
        assert png()!=baseline
        refined.uncheck()
        assert png()==baseline
        click('original')
        refined.check()
        expect(p.locator('[data-st=cut]')).to_have_attribute('aria-pressed','true')
        click('reset')
        expect(refined).not_to_be_checked()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        b.close()
        print('PASS toggle, comparison, automatic cut, reset, mobile layout and offline isolation')


if __name__=='__main__':
    run()
