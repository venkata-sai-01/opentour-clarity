const {verify}=require('../cloud-identity');
const fs=require('node:fs'),path=require('node:path');
let ready,active=0;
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
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 const fail=(code,error)=>res.status(code).json({error});
 if(req.method!=='POST')return fail(405,'POST only');
 if(!req.headers['content-type']?.startsWith('application/json'))return fail(415,'Use JSON.');
 const {draft,source}=req.body||{};
 if(![draft,source].every(x=>typeof x==='string'&&x.trim()&&x.length<=1600))return fail(400,'Use two passages of up to 1,600 characters each.');
 let user;
 if(req.headers.authorization||process.env.CLARITY_REQUIRE_LOGIN==='1'){
   try{user=await verify(req)}catch{return fail(401,'Please sign in again.')}
 }
 if(active>=3)return fail(429,'Server busy. Try again shortly.');
 active++;
 try{
   ready??=openModel().catch(e=>{ready=null;throw e});
   const model=await ready;
   const a=await embed(model,draft),b=await embed(model,source);
   if(!a||!b)return fail(422,'Use shorter passages with 1–254 content tokens each.');
   const cosine=a.reduce((s,x,i)=>s+x*b[i],0);
   return res.status(200).json({model:'all-MiniLM-L6-v2',dimensions:a.length,cosine:Math.min(1,Math.max(-1,cosine)),role:user?.role||'guest'});
 }catch(e){
   console.error('MiniLM runtime failure',e.code||e.name);
   return fail(503,'Model unavailable. Try again later.');
 }finally{active--}
};
