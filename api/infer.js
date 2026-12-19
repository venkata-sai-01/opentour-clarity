const {verify}=require('../cloud-identity');
const {openModel,embed}=require('../encoder3');
let ready,active=0;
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
