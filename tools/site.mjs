import {readFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
const resolve=createRequire(import.meta.url).resolve;
const pdf=dirname(resolve('pdfjs-dist/package.json'));
mkdirSync('vendor',{recursive:true});
mkdirSync('dist/public/vendor',{recursive:true});
for(const file of ['pdf.min.mjs','pdf.worker.min.mjs','LICENSE']){
  const path=file==='LICENSE'?join(pdf,file):join(pdf,'legacy','build',file);
  copyFileSync(path,'vendor/'+file);
  copyFileSync(path,'dist/public/vendor/'+file);
}
const hf=join(dirname(resolve('@huggingface/transformers')),'transformers.min.js');
// Serve the exact ONNX runtime paired with this Transformers.js install.
for(const suffix of ['mjs','wasm']){
  const asset='ort-wasm-simd-threaded.jsep.'+suffix;
  copyFileSync(join(dirname(hf),asset),'dist/public/vendor/'+asset);
}
copyFileSync(hf,'vendor/transformers.min.js');
copyFileSync(hf,'dist/public/vendor/transformers.min.js');
copyFileSync(join(dirname(hf),'..','LICENSE'),'dist/public/vendor/TRANSFORMERS-LICENSE');
const scripts=Array.from(readFileSync('index.html','utf8').matchAll(/script src="([^"]+)"/g),m=>m[1]);
for(const file of [...scripts,'Clarity.ipynb','6c7d9beaa2b498019fc39fef375f4a8d.txt','clarity.jpg','index.html','robots.txt','sitemap.xml','style.css','studio.css','writing-heads.json','writing-features.mjs','research-models.json','compare-worker.js','model-worker.js'])
  copyFileSync(file,'dist/public/'+file);
copyFileSync('examples/sample_report.html','dist/public/sample_report.html');
copyFileSync('fingerprints.js','dist/public/fingerprints.js');
for(const [src,name] of [
  ['tesseract.js/dist/tesseract.min.js','tesseract.min.js'],
  ['tesseract.js/dist/worker.min.js','worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
  ['tesseract.js/LICENSE.md','TESSERACT-LICENSE'],['tesseract.js-core/LICENSE','TESSERACT-CORE-LICENSE']
])copyFileSync(join('node_modules',src),'dist/public/vendor/'+name);
await import('./guides.mjs');
await import('./features.mjs');
if(process.env.VERCEL==='1'||process.env.TMR_FILES||process.env.BUNDLE_TMR==='1')await import('./model.mjs');
