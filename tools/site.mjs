import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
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
for(const file of [...scripts,'studio4.js','review4.js','catalog4.json','studio3.js','exports3.js','vault.html','vault.js','cloud.html','cloud.js','quick.html','quick.js','quick.css','app.webmanifest','offline.js','Clarity.ipynb','6c7d9beaa2b498019fc39fef375f4a8d.txt','clarity.jpg','index.html','robots.txt','sitemap.xml','style.css','studio.css','writing-heads.json','writing-features.mjs','research-models.json','compare-worker.js','model-worker.js'])
  copyFileSync(file,'dist/public/'+file);
copyFileSync('examples/sample_report.html','dist/public/sample_report.html');
copyFileSync('fingerprints.js','dist/public/fingerprints.js');
for(const [src,name] of [
  ['pdf-lib/dist/pdf-lib.min.js','pdf-lib.min.js'],['pdf-lib/LICENSE.md','PDFLIB-LICENSE'],['fflate/umd/index.js','fflate.js'],['fflate/LICENSE','FFLATE-LICENSE'],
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

// Render the project mark locally at both install sizes.
const sharp=resolve('sharp');
const makeIcon=createRequire(import.meta.url)(sharp);
const mark='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#123e37"/><path d="M6 7h8l12 13-12 13H6l12-13z" fill="white"/><path d="M18 7h7l12 13-12 13h-7l11-13z" fill="#7beacf"/></svg>';
for(const size of [192,512])await makeIcon(Buffer.from(mark)).resize(size,size).png().toFile('dist/public/icon'+size+'.png');

// Package a side panel that requires no host permissions.
const {zipSync,strToU8}=await import('fflate');
const bundle={};
for(const file of [...scripts,'style.css','studio.css','compare-worker.js','research-models.json','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','vendor/LICENSE','LICENSE'])
  bundle[file]=readFileSync(file);
for(const file of ['manifest.json','panel.js','background.js'])bundle[file]=readFileSync('extension/'+file);
bundle['index.html']=strToU8(readFileSync('index.html','utf8').replace('</body>','<script src="panel.js"></script></body>'));
writeFileSync('dist/public/coach.zip',zipSync(bundle));
if(process.env.VERCEL==='1'||process.env.MINILM_FILES)await import('./cloud.mjs');
const {build}=await import('esbuild');
await build({stdin:{contents:"export {AuthClient} from '@supabase/auth-js'",resolveDir:process.cwd()},bundle:true,platform:'browser',format:'esm',outfile:'dist/public/vendor/auth4.js',minify:true});
