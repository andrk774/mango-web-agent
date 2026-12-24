const fs=require('fs'),path=require('path');
const dir=path.resolve(process.argv[2]||'../forma110/Forma-1.1.0/studio');
const bundle=require(path.join(dir,'node_modules','esbuild')).buildSync({
 stdin:{contents:fs.readFileSync(path.join(__dirname,'actor.js'),'utf8'),resolveDir:dir},
 bundle:true,minify:true,format:'iife',write:false,legalComments:'inline'
}).outputFiles[0].text;
const licenses=['node_modules/three/LICENSE','node_modules/fflate/LICENSE','humanoit/LICENSE'].map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n');
fs.writeFileSync(path.join(__dirname,'actor.bundle.js'),'/*\n'+licenses+'\n*/\n'+bundle);
