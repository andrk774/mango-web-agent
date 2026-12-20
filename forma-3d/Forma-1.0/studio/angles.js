// Resolve by camera labels, not by filename order. Never substitute a diagonal for a side.
export function matchAngles(files){
 const out={};
 for(const f of files){
   const m=/^(?:rgb_\d+_)?(front|right|back|left)\.(png|jpe?g|webp)$/i.exec(f.name);
   if(!m)continue;
   const key=m[1].toLowerCase();
   if(key in out)throw Error('Два файла одного ракурса · '+key);
   out[key]=f;
 }
 if(!out.right&&!out.left&&!out.back)throw Error('Нужен хотя бы один файл right, left или back в формате PNG, JPEG или WebP.');
 return out;
}
