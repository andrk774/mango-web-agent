// Derived from Humanoit src/portrait/anime-mouth.js (MIT), 7c9c8984a696cb7cc65d9bc0a5bf421b79cc6da4. See LICENSE.
import * as T from 'three'
import {sat,smooth} from './surface.js'

function ribbon(group,name,segments,rows,depth,clearance,neutral,halfWidth={value:1}){
  const geometry=new T.BufferGeometry()
  const count=(segments+1)*rows
  const position=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  const index=[]
  for(let i=0;i<segments;i++)for(let j=0;j<rows-1;j++){
    const k=i*rows+j
    index.push(k,k+1,k+rows,k+1,k+rows+1,k+rows)
  }
  geometry.setIndex(index)
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,toneMapped:false,depthWrite:false})
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name
  group.add(mesh)
  let id=0
  function point(x,y,tint,alpha=1){
    position.setXYZ(id,x,y,depth(x,y)+clearance)
    color.setXYZW(id++,tint.r,tint.g,tint.b,alpha)
  }
  return draw=>{
    id=0
    for(let i=0;i<=segments;i++)draw(2*i/segments-1,point)

    position.needsUpdate=color.needsUpdate=true
    geometry.computeBoundingSphere()
  }
}

export function createAnimeMouth(depth){
  const group=new T.Group()
  group.name='Anime articulation'
  const neutral={value:1},halfWidth={value:0}
  // The lip crease is narrower than one skull facet. Leave a small
  // clearance for the difference between analytic and triangulated depth.
  const mouth=ribbon(group,'Mouth · lip line, enamel, cavity and tongue',56,18,depth,.0026,neutral,halfWidth)
  const nose=ribbon(group,'Nose · underside accent',10,5,depth,.0015)
  const ink=new T.Color(0x935949),shade=new T.Color(0xc07968)
  const enamel=new T.Color(0xfff4ec),throat=new T.Color(0x572333)
  const tongue=new T.Color(0xe27f82),root=new T.Color(0xbb5566)
  const upper=new T.Color()
  let lastJaw,lastSmile,lastPucker
  function update({jawOpen=0,smile=0,pucker=0}={}){
    if(lastJaw===jawOpen&&lastSmile===smile&&lastPucker===pucker)return
    lastJaw=jawOpen;lastSmile=smile;lastPucker=pucker
    const jaw=sat(jawOpen),round=sat(pucker),grin=sat(smile)*(1-round)
    const width=.071+.024*grin-.041*round+.002*jaw
    halfWidth.value=width
    const opened=smooth(.01,.18,jaw)
    neutral.value=(1-opened)*(1-grin)*(1-round)
    upper.copy(ink).lerp(throat,.8*opened)
    mouth((u,point)=>{
      // Carry the same closed crease around the dimple, so the
      // profile stroke still lies directly on the cheek when turning.
      const x=(width+.092*neutral.value)*u,t=u*u,falloff=Math.sqrt(1-t)
      const arch=(.003+.014*grin)*t
      const top=.1517+arch+.004*grin-.002*round-.075*jaw*(.13*(1-grin)+.34*round)*(1-falloff)
      const height=.075*jaw*falloff*(1-.38*t*(1-round))
      const bottom=top-height
      const edge=(.0037+.0006*round)*Math.pow(falloff,.64)
      // A neutral mouth has two fine strokes with a light break in
      // the centre. Join them continuously as the jaw starts to move.
      const gap=neutral.value*(1-smooth(.004,.024,Math.abs(x)))
      const weight=(.72+.28*opened)*(1-.91*gap)
      point(x,top+1.8*edge,upper,0)
      point(x,top+.8*edge,upper,weight)
      point(x,top,upper,weight)

      // Taper the enamel into the dark corners and reveal the tongue
      // from below. The strips collapse beneath the ink at full closure.
      const teeth=height*(.16+.18*grin)*(1-round)*(1-smooth(.55,.95,Math.abs(u)))
      point(x,top,enamel,opened)
      point(x,top-teeth,enamel,opened)
      point(x,top-teeth,throat,opened)
      const tip=bottom+height*.42*(1-t*(1-.61*round))
      const high=top-teeth
      point(x,(2*high+tip)/3,throat,opened)
      point(x,(high+2*tip)/3,throat,opened)
      point(x,tip,throat,opened)
      point(x,tip,tongue,opened)
      point(x,(tip+bottom)/2,tongue,opened)
      point(x,bottom,root,opened)
      point(x,bottom,ink,weight)
      point(x,bottom-.8*edge,ink,weight)
      point(x,bottom-1.8*edge,ink,0)

      const low=top-.075*jaw-.029
      point(x,low+.014,shade,0)
      point(x,low,shade,.31*(1-smooth(0,.65,Math.abs(x/width))))
      point(x,low-.013,shade,0)
    })
    nose((u,point)=>{
      const x=.009*u,y=.252-.003*u
      const opacity=.65*(1-u*u)**2
      point(x,y+.025,shade,0)
      point(x,y+.007,shade,opacity*.59)
      point(x,y,ink,opacity)
      point(x,y-.004,shade,opacity*.63)
      point(x,y-.011,shade,0)
    })
  }
  function dispose(){
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
    group.removeFromParent()
    group.clear()
  }
  update()
  return {group,update,dispose}
}

