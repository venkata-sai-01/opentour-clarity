// Package the exact quantized TMR release for same-origin browser inference.
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
const repo='onnx-community/tmr-ai-text-detector-ONNX';
const rev='b9aa251e5bcda7e429fcc936767d921435945b60';
const prefix=repo+'/resolve/'+rev;
const base=join('dist/public/models',prefix);
const files={
  'config.json':'d9d45b537b9cf386a0ce958f8b2f840b0529ed846e45c4e26bc53a62dcb06f1f',
  'tokenizer.json':'1f33749d010b4d63908e5c174c341622cb45039dd73a139dcd95bd74cc7e304b',
  'tokenizer_config.json':'288b4077af1ffb3beead6d96fccfc93beb2df9b689cbb038c4eb329165efc43a',
  'onnx/model_quantized.onnx':'a1ff8a917090467375ceaf47667459e431217d5691df463c57b7194624f3ff79'
};
async function download(file){
  if(process.env.TMR_FILES)return readFileSync(join(process.env.TMR_FILES,file));
  for(let n=0;n<3;n++){
    try{
      const r=await fetch('https://huggingface.co/'+prefix+'/'+file,{signal:AbortSignal.timeout(130000)});
      if(!r.ok)throw Error('Model download HTTP '+r.status);
      return Buffer.from(await r.arrayBuffer());
    }catch(e){if(n===2)throw e;await new Promise(ok=>setTimeout(ok,1000*(n+1)));}
  }
}
await Promise.all(Object.entries(files).map(async([file,digest])=>{
  const bytes=await download(file);
  if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Model checksum mismatch for '+file);
  const target=join(base,file);
  mkdirSync(dirname(target),{recursive:true});
  writeFileSync(target,bytes);
  console.log('Verified',file,bytes.length);
}));
writeFileSync('dist/public/models/LICENSE.txt',[
  'TMR RoBERTa by Oxidane (2025). ONNX conversion by onnx-community.',
  'https://huggingface.co/Oxidane/tmr-ai-text-detector',
  'https://huggingface.co/'+repo+'/tree/'+rev,
  'MIT License','Copyright (c) 2025 Oxidane and contributors',
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
  'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
  'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'
].join('\n\n'));
writeFileSync('dist/public/models/version.json',JSON.stringify({repo,rev,files}));
