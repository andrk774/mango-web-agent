"""Offline media timing tests. Use Chromium, Python Playwright and FFmpeg."""
import base64
import os
from pathlib import Path
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1] / 'app'


def ff(*args):
    return subprocess.check_output(['ffmpeg', '-hide_banner', '-loglevel', 'error', *args])


def test():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        # Moving square, two seconds of red, then two of blue.
        # A test tone starts at the colour change.
        sample = Path(tmp) / 'source.webm'
        ff('-f', 'lavfi', '-i', 'color=red:s=128x72:r=24:d=2',
           '-f', 'lavfi', '-i', 'color=blue:s=128x72:r=24:d=2',
           '-f', 'lavfi', '-i', 'sine=frequency=500:duration=4',
           '-f', 'lavfi', '-i', 'color=white:s=12x12:r=24:d=4',
           '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[bg];'
           '[bg][3:v]overlay=x=28*t:y=6[v];[2:a]volume=0:enable=lt(t\\,2)[a]',
           '-map', '[v]', '-map', '[a]', '-c:v', 'libvpx', '-g', '24', '-c:a', 'libopus', str(sample))
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                     args=['--disable-background-networking'])
        page = browser.new_page(offline=True)
        for name in ('video-core382.js', 'video-render382.js', 'motion-export374.js'):
            page.add_script_tag(path=str(APP / name))
        result = page.evaluate("""async encoded => {
            const C=VideoCore382,R=VideoRender382,encoder=MangoExport374;
            const file=new File([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],'source.webm',{type:'video/webm'});
            const a=await R.loadMedia(file);
            if(!a.audio)throw Error('Source audio not decoded');
            const assets=new Map([['sample',a]]),surface=document.createElement('canvas');
            surface.width=128;surface.height=72;
            const pixel=()=>Array.from(surface.getContext('2d').getImageData(64,36,1,1).data);
            const p=C.empty(),c=C.clip({asset:'sample',len:2,speed:2});
            p.clips.push(c);
            C.split(p,c,1);
            C.validate(p,assets);
            const edit=R.renderer(surface,p,assets);
            for(let i=0;i<220;i++){
              await edit.frame(i%2?1.75:.35);
              if(pixel()[i%2?2:0]<180)throw Error('Stale seek frame '+i);
            }
            await edit.frame(.35);const red=pixel();
            await edit.frame(1.75);const blue=pixel();
            await edit.frame(0);await edit.frame(0,'live');const first=pixel();
            edit.pause();
            const audio=await C.mix(p,assets);
            const files={},durations={};
            for(const format of ['webm','mp4'].filter(fmt=>encoder.formats(true).includes(fmt))){
                const data=await encoder.render({format,canvas:surface,duration:C.duration(p),audio,
                   draw:(t,live)=>edit.frame(t,live?'live':'still')});
                edit.pause();
                const reopened=await R.loadMedia(new File([data],'edited.'+format,{type:data.type}));
                durations[format]=[reopened.length,reopened.audio?.duration];
                R.dispose(reopened);
                files[format]=await new Promise(resolve=>{
                   const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);
                   reader.readAsDataURL(data);
                });
            }
            // Two copies of the same video, one positioned at its first frame.
            p.clips.push(C.clip({lane:1,asset:'sample',len:1}));
            const start=performance.now();
            const duplicate=R.renderer(surface,p,assets);
            await duplicate.frame(0);
            const delay=performance.now()-start,overlay=pixel();
            // Trim away three seconds and start the second layer at the new offset.
            const layer=p.clips.at(-1);
            layer.len=4;
            C.trim(layer,3,true);
            C.pack(p,1);
            C.validate(p,assets);
            const trimmed=R.renderer(surface,p,assets);
            await trimmed.frame(0);
            const trim=pixel();
            // Splitting a clip alone must not add a dip to existing in/out fades.
            const faded=C.clip({asset:'sample',len:4,fade:.4,transition:'fade'});
            const q={...C.empty(),clips:[faded]};
            C.split(q,faded,3);
            const transition=R.renderer(surface,q,assets);
            await transition.frame(2.98);
            const seam=pixel();
            const tone=(await C.mix(q,assets,16000)).getChannelData(0);
            const peak=Math.max(...tone.slice(47920,48080));
            R.dispose(a);
            return {red,blue,first,delay,overlay,seam,peak,trim,durations,files};
        }""", base64.b64encode(sample.read_bytes()).decode())
        files = result.pop('files')
        print('Frames and layer delay (ms)', result)
        browser.close()
        for ext, encoded in files.items():
            video, audio = result['durations'][ext]
            assert 1.8 < video < 2.4 and 1.8 < audio < 2.4
            output = Path(tmp) / ('edited.' + ext)
            output.write_bytes(base64.b64decode(encoded))
            colors = ff('-i', str(output), '-vf', 'fps=10,scale=1:1,format=rgb24', '-f', 'rawvideo', '-')
            strip = ff('-i', str(output), '-vf', 'fps=10,crop=128:2:0:10,scale=128:1,format=gray',
                       '-f', 'rawvideo', '-')
            # Detect a moving white patch, ignoring compression noise.
            x = [next((i for i, y in enumerate(strip[k:k+128]) if y > 180), -1)
                 for k in range(0, len(strip), 128)]
            print('motion', x)
            assert 0 <= x[2] <= 30 and x[16] > x[2] + 45
            pcm = ff('-i', str(output), '-ac', '1', '-ar', '8000', '-f', 'u8', '-')
            frames = ''.join('R' if r > 180 else 'B' if b > 180 else '-' for r,b in zip(colors[::3],colors[2::3]))
            wave = ''.join('+' if max(pcm[i:i+800]) > 130 else '-' for i in range(0,len(pcm),800))
            print(ext, frames, wave, flush=True)
            assert 18 <= len(frames) <= 23 and frames[1:8]=='R'*7 and frames[13:18]=='B'*5
            assert 14500 <= len(pcm) <= 18500 and wave[1:8]=='-'*7 and wave[13:18]=='+'*5
        assert result['seam'][2] > 180 and result['peak'] > .075
        assert files and result['red'][0] > 180 and result['blue'][2] > 180
        assert result['first'][0] > 180 and result['trim'][2] > 180
        assert result['delay'] < 3000 and result['overlay'][0] > 180


if __name__ == '__main__':
    test()
