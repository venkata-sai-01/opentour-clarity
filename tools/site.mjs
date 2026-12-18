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
copyFileSync(hf,'vendor/transformers.min.js');
copyFileSync(hf,'dist/public/vendor/transformers.min.js');
copyFileSync(join(dirname(hf),'..','LICENSE'),'dist/public/vendor/TRANSFORMERS-LICENSE');
const scripts=Array.from(readFileSync('index.html','utf8').matchAll(/script src="([^"]+)"/g),m=>m[1]);
for(const file of [...scripts,'index.html','robots.txt','sitemap.xml','style.css','studio.css','compare-worker.js','model-worker.js'])
  copyFileSync(file,'dist/public/'+file);
copyFileSync('examples/sample_report.html','dist/public/sample_report.html');
