const fs=require('fs'),{buildSync}=require('esbuild'),z=require('zlib');process.chdir(__dirname);
const bundle=buildSync({absWorkingDir:__dirname,entryPoints:['start.js'],loader:{'.html':'text','.css':'text'},bundle:true,minify:true,format:'iife',write:false,legalComments:'inline'}).outputFiles[0].text;
// The distributed HTML already contains the bundled demonstration meshes.
const bundled=fs.existsSync('../Forma.html')?fs.readFileSync('../Forma.html','utf8').match(/window\.FORMA_SAMPLES=({[^;]+});/):null;
const samples=bundled?JSON.parse(bundled[1]):{};
for(const [name,file] of [['Корги · фото','corgi-detail'],['Гриб · текст','mushroom-detail'],['Робот · текст','robot'],['Гриб · 64³','mushroom']]){
 const p='../engine/'+file+'.forma.json';
 if(fs.existsSync(p))samples[name]=z.deflateSync(fs.readFileSync(p)).toString('base64');
}
samples['Футляр · 6 видов']=z.deflateSync(fs.readFileSync('../examples/case/case.forma.json')).toString('base64');
const notices=['three','fflate'].map(m=>fs.readFileSync('./node_modules/'+m+'/LICENSE','utf8')).join('\n');
const demo=Object.fromEntries(['front','right','back'].map(k=>[k,fs.readFileSync('../examples/rear/'+k+'.png').toString('base64')]));
const draco='node_modules/three/examples/jsm/libs/draco/gltf/';
const license=fs.readFileSync('../engine/third_party/Apache-2.0.txt','utf8');
const codecs='/* Google Draco, Copyright The Draco Authors. Apache 2.0.\
'+license+'*/\
window.DRACO_WASM="'+fs.readFileSync(draco+'draco_decoder.wasm').toString('base64')+'";window.DRACO_WRAPPER='+JSON.stringify(fs.readFileSync(draco+'draco_wasm_wrapper.js','utf8'))+';\
';
const data=require('./lab/build.cjs')+'/*! Humanoit modules, adapted for Mango Forma 3D.\n'+fs.readFileSync('humanoit/LICENSE','utf8')+'*/\n'+codecs+'/*\n'+fs.readFileSync('third_party/meshoptimizer-LICENSE.txt','utf8')+'\n'+notices+'\n*/\nwindow.CASE_INPUT='+JSON.stringify(fs.readFileSync('../examples/case/front.png').toString('base64'))+';window.PAWN_INPUT='+JSON.stringify(fs.readFileSync('../examples/pawn/front.png').toString('base64'))+';window.REAR_INPUTS='+JSON.stringify(demo)+';window.SR_INPUT='+JSON.stringify(fs.readFileSync('../examples/corgi-input.png').toString('base64'))+';window.FORMA_SAMPLES='+JSON.stringify(samples)+';\n'+bundle;
const out=process.env.FORMA_OUT||'..';
fs.writeFileSync(out+'/Forma.build',fs.readFileSync('ui.html','utf8').replace('/*FORMA_STUDIO_CSS*/',fs.readFileSync('studio.css','utf8')+'\n'+fs.readFileSync('avatar.css','utf8')).replace('/*BUNDLE*/',()=>data.replace(/<\/script/gi,'<\\/script')));
fs.renameSync(out+'/Forma.build',out+'/Forma.html');
const full=fs.readFileSync(out+'/Forma.html','utf8');
fs.writeFileSync(out+'/Characters.html','<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=Forma.html#character"><a href="Forma.html#character">Персонажи</a>');
console.log('Forma.html',fs.statSync(out+'/Forma.html').size, Object.keys(samples));

