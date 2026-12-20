"""CPU command line and postprocessing. Reuse skips Torch and model imports."""
# The portable interpreter points at the base engine in python313._pth.
# Put the side-by-side update first, including in spawned workers.
if __name__ == '__main__':
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import argparse, json, sys, time
from pathlib import Path

def text_main(generate=None):

    a=argparse.ArgumentParser()
    a.add_argument('--text',required=True)
    a.add_argument('--out',required=True,type=Path)
    a.add_argument('--steps',type=int,default=28,choices=[16,28,48,64])
    a.add_argument('--seed',type=int,default=17)
    a.add_argument('--grid',type=int,choices=[48,64,72,96,128],default=72)
    a.add_argument('--atlas',type=int,choices=[0,1024,2048,4096,8192],default=0)
    a.add_argument('--refine',action='store_true')
    a.add_argument('--keep-parts',action='store_true')
    cache=a.add_mutually_exclusive_group()
    cache.add_argument('--reuse',type=Path)
    cache.add_argument('--capture',type=Path)
    opts=a.parse_args()
    from mesh_cache import save_raw
    start=time.monotonic()
    if opts.reuse:
        print('Подготовка сохранённой сетки')
        mesh=json.loads(opts.reuse.read_bytes())
    else:
        mesh=generate(opts.text,opts.seed,opts.steps,opts.grid)
        save_raw(opts.capture,mesh)
    if opts.atlas or opts.refine:
        from finish import enhance
        mesh=enhance(mesh,resolution=opts.atlas,clean=not opts.keep_parts,refine=opts.refine)
    with opts.out.open('x',encoding='utf8') as out:json.dump(mesh,out,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    print('triangles',len(mesh['triangles'])//3,'seconds',round(time.monotonic()-start,1))

def photo_main(generate=None):

    parser=argparse.ArgumentParser()
    parser.add_argument('--image',required=True,type=Path)
    parser.add_argument('--grid',type=int,choices=[96,160,224,256,320],default=160)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--keep-background',action='store_true')
    parser.add_argument('--atlas',type=int,choices=[0,1024,2048,4096,8192],default=0)
    parser.add_argument('--adaptive',action='store_true')
    parser.add_argument('--refine',action='store_true')
    parser.add_argument('--detail',action='store_true')
    parser.add_argument('--relief',type=int,choices=range(101),default=0)
    parser.add_argument('--recover',action='store_true')
    parser.add_argument('--novel',choices=['auto','free','round','case'])
    parser.add_argument('--compare',action='store_true')
    parser.add_argument('--guided',action='store_true')
    parser.add_argument('--upscale',action='store_true')
    parser.add_argument('--delight',action='store_true')
    parser.add_argument('--face-budget',type=int,choices=(100000,268000,480000),default=268000)
    parser.add_argument('--openings',action='store_true')
    parser.add_argument('--wall',type=int,choices=(0,3,5,8),default=0)
    parser.add_argument('--keep-parts',action='store_true')
    parser.add_argument('--fusion',choices=['hull','round','neural','volume'],default='hull')
    for key in ('right','back','left'):parser.add_argument('--'+key,type=Path)
    cache=parser.add_mutually_exclusive_group()
    cache.add_argument('--reuse',type=Path)
    cache.add_argument('--capture',type=Path)
    opts=parser.parse_args()
    from mesh_cache import save_raw
    start=time.monotonic()
    from finish import enhance, foreground, has_mask
    extras={k:getattr(opts,k) for k in ('right','back','left') if getattr(opts,k)}
    if opts.novel and (opts.recover or extras or opts.fusion!='hull'):parser.error('Expected a single photo')
    if not opts.novel and (opts.upscale or opts.delight or opts.face_budget!=268000):
        parser.error('HD controls require --novel')
    matte=None
    from selection import read_guides
    guide_views=read_guides(opts.image) if opts.guided else {}
    if opts.wall and (opts.fusion!='volume' or not (opts.left or opts.right)):
        parser.error('Use --wall with --fusion volume and at least one side photo')
    if opts.openings and (opts.keep_background or not (opts.novel or opts.recover or opts.fusion=='volume')):
        parser.error('Use --openings with volume recovery and background removal')
    if opts.recover and extras:parser.error('Use --fusion volume with multiple pictures')
    if opts.fusion in ('volume','neural') and not extras:parser.error('Add another view')
    views={}
    limit=max(1024,opts.atlas)
    def photo_mesh():
        if opts.reuse:
            print('Подготовка сохранённой сетки')
            return json.loads(opts.reuse.read_bytes())
        if opts.novel or opts.recover or opts.fusion=='volume':
            from reconstruct import generate as recover
            result=recover(dict(front=opts.image,**extras),views,opts.grid,not opts.keep_background,opts.adaptive,openings=opts.openings,wall=opts.wall,profile=opts.novel,matte=matte,face_budget=opts.face_budget,compare=opts.compare,other=guide_views)
        else:
            result=generate(opts.image,opts.grid,not opts.keep_background,adaptive=opts.adaptive)
        save_raw(opts.capture,result)
        return result
    if extras:
        from hull import visual_hull
        views={k:foreground(path,not opts.keep_background,limit,openings=opts.openings) for k,path in dict(front=opts.image,**extras).items()}
        if opts.fusion in ('neural','volume'):
            if any(not has_mask(obj) for obj in views.values()):raise ValueError('Missing mask')
            mesh=photo_mesh()
            if opts.fusion=='neural':mesh['source']=f'TripoSR · цвет с {len(views)} сторон'
        else:
            mesh=visual_hull(views,opts.grid,rounded=opts.fusion=='round')
    else:
        if opts.novel:
            from novel import object_photo
            print('Подготовка предмета и маски')
            from preprocess import prepare_input
            obj,matte=object_photo(opts.image,not opts.keep_background,opts.openings,4096 if opts.grid==320 or opts.atlas>=4096 else 2048)
            views['front']=prepare_input(obj,opts.upscale,opts.delight)
        elif opts.atlas or opts.detail or opts.recover or opts.relief:
            obj=foreground(opts.image,not opts.keep_background,limit,openings=opts.openings)
            if has_mask(obj):views['front']=obj
        mesh=photo_mesh()
        if opts.novel:
            mesh['novel'].update(delight=opts.delight,inputSize=list(views['front'].size),
                                 upscaled=views['front'].size!=obj.size)
    if opts.novel or opts.atlas or extras or opts.refine or opts.detail or opts.recover or opts.relief:
        mesh=enhance(mesh,views,opts.atlas,clean=not opts.keep_parts,refine=opts.refine,detail=opts.detail,relief=opts.relief)
    with opts.out.open('x',encoding='utf8') as out:json.dump(mesh,out,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    print('triangles',len(mesh['triangles'])//3,'seconds',round(time.monotonic()-start,1))

if __name__=='__main__':
    from local_weights import offline
    offline()
    if '--reuse' not in sys.argv:raise SystemExit('Expected --reuse')
    if '--image' in sys.argv:photo_main()
    else:text_main()
