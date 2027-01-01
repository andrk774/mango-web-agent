/* Portable store-only ZIP. Never extract paths or fetch a URL from project metadata. */
'use strict';
(() => {
 const C=VideoCore382,utf=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true});
 const chunk=2*1024**2;
 const valid=ok=>C.check(ok,'Повреждён проект Mango Video Studio или выбран другой ZIP.');
 const crcTable=Uint32Array.from({length:256},(_,v)=>{
   for(let i=0;i<8;i++)v=v&1?0xedb88320^(v>>>1):v>>>1;
   return v;
 });
 async function crc(blob){
   let n=-1;
   for(let p=0;p<blob.size;p+=chunk){
     const bytes=new Uint8Array(await blob.slice(p,p+chunk).arrayBuffer());
     for(let j=0;j<bytes.length;j++)n=crcTable[(n^bytes[j])&255]^(n>>>8);
   }
   return (~n)>>>0;
 }
 function header(...fields){
   const out=[];
   for(let n of fields){
     const wide=Array.isArray(n);if(wide)n=n[0];
     out.push(n,n>>>8);if(wide)out.push(n>>>16,n>>>24);
   }
   return Uint8Array.from(out);
 }
 function snapshot(project,assets){
   const media=[],files=[];
   const refs=new Set(project.clips.map(c=>c.asset).filter(Boolean));
   for(const id of refs){
     const {file}=assets.get(id);
     media.push({id,name:file.name.slice(0,180),size:file.size,type:file.type});files.push(file);
   }
   C.check(media.length<=48&&files.reduce((n,f)=>n+f.size,0)<=C.bytes,'В проекте допустимо до 48 файлов и 120 МиБ.');
   const doc=JSON.stringify({project,media});parse(doc);return {doc,files};
 }
 function parse(doc){
   valid(typeof doc==='string'&&doc.length<=512*1024&&utf.encode(doc).length<=512*1024);
   const {media,project}=JSON.parse(doc);
   valid(project?.version===382&&Array.isArray(media)&&media.length<=48);
   const ids=new Set();let size=0;
   for(const a of media){
     valid(typeof a.id==='string'&&/^[a-f0-9]{24}$/.test(a.id)&&!ids.has(a.id));
     valid(typeof a.name==='string'&&a.name.length<=180&&typeof a.type==='string'&&a.type.length<=120);
     valid(Number.isInteger(a.size)&&a.size>0&&(size+=a.size)<=C.bytes);ids.add(a.id);
   }
   return {media,project};
 }
 async function pack(s){
   parse(s.doc);
   const blobs=[new Blob([utf.encode(s.doc)]),...s.files],dir=[],data=[];
   let pos=0;
   for(let i=0;i<blobs.length;i++){
     const b=blobs[i],name=utf.encode(i?'media/'+i:'project.json');
     const flags=[20,0,0,0,33,[await crc(b)],[b.size],[b.size],name.length,0];
     const prefix=header([0x04034b50],...flags);
     data.push(prefix,name,b);
     dir.push(header([0x02014b50],20,...flags,0,0,0,[0],[pos]),name);
     pos+=prefix.length+name.length+b.size;
   }
   const central=new Blob(dir),n=blobs.length;
   return new Blob([...data,central,header([0x06054b50],0,0,n,n,[central.size],[pos],0)],{type:'application/zip'});
 }
 async function unpack(file){
   valid(file.size>=22&&file.size<=C.bytes+1024**2);
   const view=async(p,len)=>new DataView(await file.slice(p,p+len).arrayBuffer());
   const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
   const last=await view(file.size-22,22),n=u16(last,10);
   let p=0,q=u32(last,16),doc,media;
   const files=[],center=q;
   valid(u32(last,0)===0x06054b50&&!u32(last,4)&&u16(last,8)===n&&!u16(last,20)&&n>=1&&n<=49&&u32(last,12)+q===file.size-22);
   for(let i=0;i<n;i++){
     const h=await view(p,30),d=await view(q,46);
     const size=u32(h,18),len=u16(h,26),name=i?'media/'+i:'project.json';
     valid(u32(h,0)===0x04034b50&&u32(d,0)===0x02014b50&&u32(d,42)===p);
     valid(!u32(h,6)&&len===name.length&&!u16(h,28)&&u32(h,22)===size&&size===(i?media[i-1].size:Math.min(size,512*1024)));
     for(let k=0;k<26;k++)valid(h.getUint8(4+k)===d.getUint8(6+k));
     valid(!u32(d,32)&&decode.decode(await view(p+30,len))===name&&decode.decode(await view(q+46,len))===name);
     p+=30+len;q+=46+len;
     const b=file.slice(p,p+size);p+=size;
     valid(p<=center&&await crc(b)===u32(h,14));
     if(i)files.push(b);
     else {doc=decode.decode(await b.arrayBuffer());media=parse(doc).media;valid(n===media.length+1)}
   }
   valid(p===center&&q===file.size-22);
   return {doc,files};
 }

 // Android isolates origins by profile. Store project and media together in one transaction.
 async function local(){
   const db=await new Promise((resolve,reject)=>{
     const open=indexedDB.open('mango-video382',1);
     open.onupgradeneeded=()=>open.result.createObjectStore('drafts');
     open.onerror=()=>reject(open.error);open.onsuccess=()=>resolve(open.result);
   });
   let rev=0;
   function transaction(data,backup=false,previous=false){
     return new Promise((resolve,reject)=>{
       const tx=db.transaction('drafts',data?'readwrite':'readonly');
       const store=tx.objectStore('drafts'),read=store.get('main');
       let result,conflict=false,prior;
       read.onsuccess=()=>{
         result=read.result;
         if(!data&&!previous)return;
         if(rev!==(result?.rev||0)){conflict=true;tx.abort();return}
         if(previous){prior=store.get('previous');return}
         if(backup&&result)store.put(result,'previous');
         store.put({...data,rev:rev+1},'main');
       };
       tx.oncomplete=()=>{rev=data?rev+1:result?.rev||0;resolve(previous?prior.result:result)};
       tx.onabort=()=>reject(Error(conflict?'Черновик изменён в другом окне.':'Не удалось записать черновик. Проверьте свободное место.'));
     });
   }
   return {load:()=>transaction(),previous:()=>transaction(null,false,true),save:transaction};
 }
 async function desktop(){
   let rev=0,known=new Set(),identity={};
   async function hub(obj,binary=false){
     const r=await fetch('/api/hub',{method:'POST',headers:{'X-Workshop':sessionStorage.workshop||'','Content-Type':'application/json'},
       body:JSON.stringify({op:'video382',...identity,rev,...obj})});
     if(!r.ok)throw Error((await r.json()).error||'Проверьте доступ к текущему профилю.');
     return binary?r.blob():r.json();
   }
   const {user,epoch}=await hub({op:'init'});identity={user,epoch};
   const hashes=new WeakMap();
   async function load(previous=false){
     const data=await hub({action:previous?'previous':'load'});
     if(!previous)rev=data.rev;
     if(!data.rev)return;
     const files=[],{media}=parse(data.doc);
     let i=0;
     for(const m of media){
       const parts=[];
       for(let offset=0;offset<m.size;offset+=chunk){
         const key=data.chunks[i++],blob=await hub({action:'get',key,previous},true);
         valid(blob.size===Math.min(chunk,m.size-offset));parts.push(blob);known.add(key);
       }
       files.push(new Blob(parts));
     }
     valid(i===data.chunks.length);return {doc:data.doc,files};
   }
   async function save({doc,files},backup=false){
     const chunks=[];
     for(const file of files){
       const keys=hashes.get(file)||[];
       for(let p=0;p<file.size;p+=chunk){
         let key=keys[p/chunk],bytes;
         if(!key){
           bytes=new Uint8Array(await file.slice(p,p+chunk).arrayBuffer());
           key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
           keys.push(key);
         }
         if(!known.has(key)){
           bytes??=new Uint8Array(await file.slice(p,p+chunk).arrayBuffer());
           let s='';
           for(let j=0;j<bytes.length;j+=32768)s+=String.fromCharCode(...bytes.subarray(j,j+32768));
           await hub({action:'put',key,data:btoa(s)});
         }
         chunks.push(key);
       }
       hashes.set(file,keys);
     }
     const next=await hub({action:'commit',doc,chunks,backup});
     rev=next.rev;known=new Set(chunks);
   }
   return {load,previous:()=>load(true),save};
 }
 window.VideoFiles382={snapshot,parse,pack,unpack,storage:()=>window.MangoMobile374||location.protocol!=='http:'?local():desktop()};
})();
