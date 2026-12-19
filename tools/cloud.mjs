import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {basename,join} from 'node:path';
const base='https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/';
const files={
 'onnx/model_quantized.onnx':'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
 'tokenizer.json':'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0'
};
mkdirSync('cloud-model',{recursive:true});
await Promise.all(Object.entries(files).map(async([file,digest])=>{
 for(let attempt=0;attempt<3;attempt++){
  try{
   const name=basename(file);
   const data=process.env.MINILM_FILES?readFileSync(join(process.env.MINILM_FILES,name)):
    Buffer.from(await (await fetch(base+file,{signal:AbortSignal.timeout(90000)})).arrayBuffer());
   if(createHash('sha256').update(data).digest('hex')!==digest)throw Error('Invalid model asset '+file);
   writeFileSync(join('cloud-model',name),data);
   return;
  }catch(error){if(attempt===2)throw error}
 }
}));
