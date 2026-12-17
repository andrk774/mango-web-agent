// Build a companion page without writing to the Forma installation.
// node assets/build-forma.cjs ../mango-kit work/forma-unity.html
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const [base, target] = process.argv.slice(2);
if (!base || !target) throw Error('Specify the Forma root and destination HTML file.');
const source = path.resolve(base);
const output = path.resolve(target);
const input = path.join(source, 'Forma.html');
if (output===input) throw Error('Choose a separate output for the companion page.');
const old = fs.readFileSync(input);
fs.mkdirSync(path.dirname(output),{recursive:true});
const temp = fs.mkdtempSync(path.join(path.dirname(output),'forma-build-'));
const studio = path.join(temp,'studio');
function patch(name, marker, change) {
  const file=path.join(studio,name);
  const original=fs.readFileSync(file,'utf8');
  if (original.split(marker).length!==2) throw Error('Unknown Forma source layout in '+name);
  fs.writeFileSync(file,original.replace(marker,()=>change));
}
try {
  fs.mkdirSync(studio);
  for (const f of ['app.js','mesh.js','shapes.js','ui.html','build.cjs'])
    fs.copyFileSync(path.join(source,'studio',f),path.join(studio,f));
  fs.symlinkSync(path.join(source,'engine'),path.join(temp,'engine'),'dir');
  fs.symlinkSync(path.join(source,'studio/node_modules'),path.join(studio,'node_modules'),'dir');
  const build=()=>execFileSync(process.execPath,[path.join(studio,'build.cjs')]);
  build();
  const page = path.join(temp,'Forma.html');
  if(!old.equals(fs.readFileSync(page)))throw Error('Forma has unpublished edits. Build the current source first.');
  patch('mesh.js',"const unity=type==='unity',","const unity=type==='unity'||type==='unitypackage',");
  const save='download(zipSync(files,{level:4}),';
  patch('mesh.js',save,"if(type==='unitypackage')return window.mangoUnityExport(zipSync(files,{level:4}));\n  "+save);
  patch('app.js',".textContent={unity:",".textContent={unitypackage:'Пакет создаётся на личном сервере Mango. Импортируйте через Assets → Import Package → Custom Package.',unity:");
  build();
  const script=fs.readFileSync(path.join(__dirname,'forma-bridge.js'),'utf8');
  const html=fs.readFileSync(page,'utf8').replace('<head>','<head><meta name="mango-unity" content="1">').replace('</body>',()=>'<script>'+script+'</script></body>');
  if(!html.includes('window.mangoUnityExport'))throw Error('Missing Unity bridge.');
  fs.writeFileSync(output,html);
  fs.writeFileSync(output+'.sha256',crypto.createHash('sha256').update(old).digest('hex'));
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
