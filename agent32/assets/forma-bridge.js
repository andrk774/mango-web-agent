window.addEventListener('load',async()=>{
 const match=location.hash.match(/^#mango=(photo|skin)-([a-f0-9]{20})$/);
 if(!match)return;
 try{
  const r=await fetch('/agent/api/files/'+match[2],{headers:{'X-Mango':'1'},cache:'no-store'});
  if(!r.ok)throw Error();
  const blob=await r.blob();
  if(!/^image\/(png|webp|jpeg)$/.test(blob.type))throw Error();
  const input=document.getElementById(match[1]),transfer=new DataTransfer();
  transfer.items.add(new File([blob],'Mango.'+blob.type.split('/')[1],{type:blob.type}));
  if(match[1]==='photo')document.getElementById('pic').click();
  input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  history.replaceState(null,'',location.pathname);
 }catch{alert('Не удалось загрузить изображение Mango. Проверьте файл в библиотеке.')}
});

// Optional adapter used by the Forma companion build. Existing ZIP/GLB exports stay local.
if (document.getElementById('format') && document.getElementById('save') &&
    document.querySelector('meta[name="mango-unity"]')) {
 const format=document.getElementById('format');
 format.add(new Option('Unity · .unitypackage (Mango)','unitypackage'),1);
 window.mangoUnityExport=async bytes=>{
  if(bytes.length>40*1024*1024)throw Error('Модель больше 40 МБ. Скачайте Unity ZIP.');
  const data=new FormData();
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const folder='Forma_'+Array.from(hash.slice(0,6),x=>x.toString(16).padStart(2,'0')).join('');
  data.append('options',JSON.stringify({source:'files',folder}));
  data.append('files',new Blob([bytes],{type:'application/zip'}),'Forma.zip');
  const r=await fetch('/agent/api/plugins/unity/export/unitypackage',{
   headers:{'X-Mango':'1'},method:'POST',body:data
  });
  if(!r.ok){
   const err=await r.json().catch(()=>({}));
   throw Error(typeof err.detail==='string'?err.detail:'Не удалось упаковать модель. Попробуйте Unity ZIP.');
  }
  const blob=await r.blob();
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=folder+'.unitypackage';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 };
}
