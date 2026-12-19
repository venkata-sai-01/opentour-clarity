const fs=require('node:fs'),path=require('node:path');

async function openModel(){
 const ort=require('onnxruntime-node');
 const {Tokenizer}=await import('@huggingface/tokenizers');
 const dir=path.join(process.cwd(),'cloud-model');
 const tokenizer=new Tokenizer(JSON.parse(fs.readFileSync(path.join(dir,'tokenizer.json'),'utf8')),{});
 const session=await ort.InferenceSession.create(path.join(dir,'model_quantized.onnx'),{intraOpNumThreads:1,interOpNumThreads:1});
 return {session,tokenizer,ort};
}
async function embed({session,tokenizer,ort},text){
 const ids=tokenizer.encode(text).ids;
 if(ids.length<=2||ids.length>256)return null;
 const tensor=values=>new ort.Tensor('int64',BigInt64Array.from(values,BigInt),[1,ids.length]);
 const {last_hidden_state:out}=await session.run({input_ids:tensor(ids),attention_mask:tensor(ids.map(()=>1)),token_type_ids:tensor(ids.map(()=>0))});
 const v=new Float64Array(out.dims[2]);
 for(let i=0;i<out.data.length;i++)v[i%v.length]+=out.data[i];
 const norm=Math.hypot(...v);
 if(!norm||!Number.isFinite(norm))throw Error('Invalid vector');
 return v.map(x=>x/norm);
}
module.exports={openModel,embed};
