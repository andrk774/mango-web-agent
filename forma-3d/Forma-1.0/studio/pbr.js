import {zipSync,strToU8} from 'fflate';
import {download,canvas} from './mesh.js';

// Process one texture at a time, in strips. Never allocate four raw 8K images.
export async function exportMaps(mat,n,progress){
 const c=canvas(n,n),ctx=c.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw Error('Браузеру не хватило памяти для карты. Уменьшите разрешение.');
 const files={},names=['BaseColor','Roughness','Metallic','Normal'];
 const color=mat.color.clone().convertLinearToSRGB();
 const factors=[[color.r,color.g,color.b],mat.roughness,mat.metalness,null];
 const maps=[mat.map,mat.roughnessMap,mat.metalnessMap,mat.normalMap];
 try{
  for(const [i,name] of names.entries()){
   progress(name+' · '+(i+1)+' / 4');
   await new Promise(resolve=>setTimeout(resolve,20));
   const tex=maps[i];
   ctx.clearRect(0,0,n,n);
   if(tex?.image){
    ctx.save();
    if(tex.flipY){ctx.translate(0,n);ctx.scale(1,-1)}
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(tex.image,0,0,n,n);ctx.restore();
    if(i<3){
     for(let y=0;y<n;y+=128){
      const patch=ctx.getImageData(0,y,n,128),data=patch.data;
      for(let k=0;k<data.length;k+=4){
       if(i===0){for(let j=0;j<3;j++)data[k+j]*=factors[0][j]}
       else{const a=data[k+i]*factors[i];data[k]=data[k+1]=data[k+2]=a;data[k+3]=255}
      }
      ctx.putImageData(patch,0,y);
     }
    }
   }else{
    const channel=Math.round((factors[i]||0)*255);
    ctx.fillStyle=i===0?'#'+mat.color.getHexString():i===3?'#8080ff':'rgb('+channel+','+channel+','+channel+')';
    ctx.fillRect(0,0,n,n);
   }
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
   if(!blob)throw Error('Недостаточно памяти. Уменьшите размер карты.');
   files[name+'.png']=new Uint8Array(await blob.arrayBuffer());
  }
  const report={size:n,normalScale:mat.normalScale.toArray(),vertexColorsOmitted:!!mat.vertexColors,
    source:Object.fromEntries(names.map((k,i)=>[k,maps[i]?.image?[maps[i].image.width,maps[i].image.height]:'constant']))};
  files['material.json']=strToU8(JSON.stringify(report,null,2));
  download(zipSync(files,{level:0}),'Forma-PBR-'+n+'.zip','application/zip');
  progress('4 карты PNG · '+n+' px. Однородные параметры сохранены сплошным цветом.'+(mat.vertexColors?' Цвет вершин хранится в GLB.':''));
 }finally{c.width=c.height=1}
}
