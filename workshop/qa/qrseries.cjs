const qr=require('../app/qrcode.js'),random=require('node:crypto').randomBytes;
for(let i=0;i<Number(process.argv[2]||200);i++){
 const s='mangobridge://hub/'+(i%2?'127.0.0.1':'192.168.210.100')+'/38610/'+random(32).toString('hex')+'/'+random(32).toString('base64url');
 const m=qr(0,process.argv[3]||'Q');m.addData(s);m.make();
 console.log(s+' '+m.createDataURL(5,20).split(',')[1]);
}
