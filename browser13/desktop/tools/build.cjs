const esbuild=require('esbuild');
esbuild.buildSync({entryPoints:['src/ui.js'],bundle:true,minify:true,outdir:'dist',
  loader:{'.svg':'dataurl','.wasm':'binary'},target:'chrome140',legalComments:'eof'});
