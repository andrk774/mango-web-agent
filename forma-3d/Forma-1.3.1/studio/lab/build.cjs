const fs=require('fs'),z=require('zlib');
const read=n=>fs.readFileSync(__dirname+'/vendor/'+n);
const pack=n=>z.deflateSync(read(n),{level:9}).toString('base64');
const text=n=>read(n).toString('utf8');
const licenses=['cannon-LICENSE.txt','license.occt-import-js.txt','license.occt.txt','pdf-LICENSE.txt'].map(n=>'\n'+n+'\n'+text(n)).join('\n');
module.exports='/* Robotics Lab · cannon-es 0.20.0, occt-import-js 0.0.23, OCCT, PDF.js 5.4.624 '+licenses.replaceAll('*/','* /')+'*/\nwindow.labAssets='+JSON.stringify({wasm:pack('occt-import-js.wasm'),occt:pack('occt-import-js.js'),pdf:pack('pdf.min.mjs'),worker:pack('pdf.worker.min.mjs')})+';\n';
