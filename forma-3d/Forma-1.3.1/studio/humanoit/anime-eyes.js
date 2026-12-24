// Derived from Humanoit src/portrait/anime-eyes.js (MIT), 7c9c8984a696cb7cc65d9bc0a5bf421b79cc6da4. See LICENSE.
import * as T from 'three'
import {lerp,sat} from './surface.js'

// Head-local dimensions, expressed in head heights. Each eye has its own
// curved aperture. Gaze moves the iris behind the lid, without stretching
// the pupil or changing the shape of its reflections as the lid closes.
const center=.1855,level=.409,radius=.0905
const steps=48,bands=12
// A textured material survives GLB export. Keep the analytic lids and gaze.
function eyeMaterial(){ return new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,toneMapped:false}) }
function grid(count,bands,material,name){
  const geometry=new T.BufferGeometry(),indices=[]
  const stride=bands+1
  const position=new T.BufferAttribute(new Float32Array((count+1)*stride*3),3)
  position.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  for(let i=0;i<count;i++)for(let j=0;j<bands;j++){
    const k=i*stride+j
    indices.push(k,k+stride,k+1,k+1,k+stride,k+stride+1)
  }
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name
  return mesh
}

function eye(group,side,depth,inks,shape){
  const label=side===1?'Left':'Right'
  const material=eyeMaterial(side)
  const iris=grid(steps,bands,material,label+' eye')
  group.add(iris)
  const vertices=iris.geometry.attributes.position
  const uv=new T.BufferAttribute(new Float32Array(vertices.count*2),2)
  const opening=new T.BufferAttribute(new Float32Array(vertices.count),1)
  iris.geometry.setAttribute('uv',uv)
  iris.geometry.setAttribute('opening',opening)
  for(let i=0;i<vertices.count;i++)opening.setX(i,(i%(bands+1))/bands)

  // Use the same depth function for lids and cornea. The latter recedes
  // into the outline so a lowered lid never cuts through the iris.
  function put(attr,k,u,v,offset){
    const x=side*(center*shape.gap+radius*u*shape.size),y=level+radius*v*shape.size
    attr.setXYZ(k,x,y,depth(x,y)+offset)
  }
  function commit(mesh){
    mesh.geometry.attributes.position.needsUpdate=true
    mesh.geometry.computeBoundingSphere()
  }
  function line(name,ink,offset,relief=0){
    // A tiny brow ridge prevents a flat stroke from vanishing as the
    // camera crosses the tangent of the forehead.
    const stride=relief?3:2
    const mesh=grid(steps,stride-1,ink,label+' '+name)
    group.add(mesh)
    const attr=mesh.geometry.attributes.position
    return curve=>{
      let prev=curve(0),p=prev
      for(let i=0;i<=steps;i++){
        const next=curve(Math.min(1,(i+1)/steps))
        const dx=next[0]-prev[0],dy=next[1]-prev[1]
        const scale=.5*p[2]/Math.max(1e-6,Math.hypot(dx,dy))
        const k=stride*i
        put(attr,k,p[0]+dy*scale,p[1]-dx*scale,offset)
        if(relief)put(attr,k+1,p[0],p[1],offset+relief*p[2])
        put(attr,k+stride-1,p[0]-dy*scale,p[1]+dx*scale,offset)
        prev=p;p=next
      }
      commit(mesh)
    }
  }
  const lid=line('upper lid',inks.lash,.0058)
  const wing=line('lash wing',inks.lash,.0056)
  const flick=line('outer lash',inks.lash,.0056)
  const fold=line('lid crease',inks.crease,.003)
  const brow=line('brow',inks.brow,.003,.037)
  let lastBlink,lastRaise,lastSmile,lastX,lastY
  return channels=>{
    const blink=sat(channels['blink'+label]??0)
    const raise=sat(channels['brow'+label]??0),smile=sat(channels.smile??0)
    const gaze=new T.Vector2()
    gaze.set(side*T.MathUtils.clamp(channels.lookX??0,-1,1)*.38,T.MathUtils.clamp(channels.lookY??0,-1,1)*.31)
    if(lastBlink===blink&&lastRaise===raise&&lastSmile===smile&&lastX===gaze.x&&lastY===gaze.y)return
    lastX=gaze.x;lastY=gaze.y
    lastBlink=blink;lastRaise=raise;lastSmile=smile
    const arch=t=>Math.pow(Math.sin(Math.PI*t),.645)
    const corner=t=>(.16-.01*t)*(1-arch(t))
    const closed=t=>arch(t)*(-.285+smile*.52)
    const top=t=>corner(t)+lerp(arch(t)*(.611+.201*(t-.5)),closed(t),blink)
    const bottom=t=>corner(t)+lerp(arch(t)*(-.751+smile*.247),closed(t),blink)
    iris.visible=blink<.999
    if(iris.visible){
      for(let i=0;i<=steps;i++){
        const t=i/steps,u=2*t-1,low=bottom(t),high=top(t)
        for(let j=0;j<=bands;j++){
          const f=j/bands,k=i*(bands+1)+j,v=lerp(low,high,f)
          put(vertices,k,u,v,.0015+.0006*(1-u*u)*4*f*(1-f))
          uv.setXY(k,.5+(side*(u-gaze.x))*.36,.5+(v-gaze.y+.04)*.36)
        }
      }
      uv.needsUpdate=true
      commit(iris)
    }
    // Continue around the outer corner in one ribbon. The denser
    // samples near the turn give both edges a common tangent.
    lid(f=>{
      if(f>.75){
        const u=(f-.75)*4,t=u*u
        return [1-.254*t,bottom(1-.127*t),.274*(1-.25*blink)*(1-u)]
      }
      const t=1-(1-f/.75)**2
      const width=(.168+.178*t)*Math.min(1,t*5)*(1-.25*blink)
      return [2*t-1,top(t)+width*.28*(1-t*t*t),width]
    })
    const wingBase=top(.912)
    wing(t=>[.824+.483*t,wingBase+.014-.264*t+.126*t*t,.216*(1-t)*(1-.35*blink)])
    const flickBase=top(.801)
    flick(t=>[.602+.461*t,flickBase+.012+.158*t*t,.21*(1-t)])
    fold(t=>[1.21*t-.918,.768+.316*t-.241*t*t+.142*Math.sin(Math.PI*t)-.29*blink,.059*arch(t)])
    brow(t=>[-1.072+t*2.26,1.444+.242*Math.pow(Math.sin(Math.PI*t),.825)+raise*(.27-.08*t),
      .161*arch(t)*(1.42-1.108*t)])
  }
}

export function createAnimeEyes(depth,shape={size:1,gap:1}){
  const group=new T.Group()
  group.name='Anime eyes'
  const ink=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false})
  const inks={lash:ink(0x43252a),crease:ink(0xbd9282),brow:ink(0x674539)}
  const eyes=[eye(group,1,depth,inks,shape),eye(group,-1,depth,inks,shape)]
  function update(channels={}){
    for(const apply of eyes)apply(channels)
  }
  function dispose(){
    const materials=new Set()
    for(const child of group.children){
      child.geometry.dispose()
      materials.add(child.material)
    }
    for(const material of materials)material.dispose()
    group.removeFromParent()
    group.clear()
  }
  update()
  return {group,update,dispose,level}
}

