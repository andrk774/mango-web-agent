const fs=require('fs'),{buildSync}=require('esbuild'),z=require('zlib');process.chdir(__dirname);
const bundle=buildSync({absWorkingDir:__dirname,entryPoints:['app.js'],bundle:true,minify:true,format:'iife',write:false,legalComments:'inline'}).outputFiles[0].text;
// The distributed HTML already contains the bundled demonstration meshes.
const bundled=fs.existsSync('../Forma.html')?fs.readFileSync('../Forma.html','utf8').match(/window\.FORMA_SAMPLES=({[^;]+});/):null;
const samples=bundled?JSON.parse(bundled[1]):{};
for(const [name,file] of [['Корги · фото','corgi-detail'],['Гриб · текст','mushroom-detail'],['Робот · текст','robot'],['Гриб · 64³','mushroom']]){
 const p='../engine/'+file+'.forma.json';
 if(fs.existsSync(p))samples[name]=z.deflateSync(fs.readFileSync(p)).toString('base64');
}
const notices=['three','fflate'].map(m=>fs.readFileSync('./node_modules/'+m+'/LICENSE','utf8')).join('\n');
const demo=Object.fromEntries(['front','right','back'].map(k=>[k,fs.readFileSync('../examples/rear/'+k+'.png').toString('base64')]));
const data='/*\n'+notices+'\n*/\nwindow.PAWN_INPUT='+JSON.stringify(fs.readFileSync('../examples/pawn/front.png').toString('base64'))+';window.REAR_INPUTS='+JSON.stringify(demo)+';window.SR_INPUT='+JSON.stringify(fs.readFileSync('../examples/corgi-input.png').toString('base64'))+';window.FORMA_SAMPLES='+JSON.stringify(samples)+';\n'+bundle;
fs.writeFileSync('../Forma.build',fs.readFileSync('ui.html','utf8').replace('/*BUNDLE*/',()=>data.replace(/<\/script/gi,'<\\/script')));
fs.renameSync('../Forma.build','../Forma.html');
console.log('Forma.html',fs.statSync('../Forma.html').size, Object.keys(samples));

