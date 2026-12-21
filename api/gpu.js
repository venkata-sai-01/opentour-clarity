const {verify}=require('../cloud-identity');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 const fail=(code,error)=>res.status(code).json({error});
 let url;
 try{url=new URL(process.env.GPU_ENDPOINT)}catch{}
 const key=process.env.GPU_TOKEN||'';
 const enabled=url?.protocol==='https:'&&!url.username&&!url.password&&key.length>=32&&!!process.env.GOOGLE_CLIENT_ID;
 if(req.method==='GET')return res.status(200).json({enabled});
 if(req.method!=='POST')return fail(405,'Use POST');
 if(!enabled)return fail(503,'Private GPU service is not configured.');
 if(!req.headers['content-type']?.startsWith('application/json'))return fail(415,'Use JSON');
 const {draft,source}=req.body||{};
 if(![draft,source].every(s=>typeof s==='string'&&s.trim()&&s.length<=1600))return fail(400,'Use two passages of up to 1600 characters');
 let user;
 try{user=await verify(req)}catch{return fail(401,'Sign in first.')}
 if(!['teacher','administrator'].includes(user.role))return fail(403,'GPU access requires a registered reviewer.');
 try{
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(24000),body:JSON.stringify({draft,source})});
  if(response.status===429)return fail(429,'GPU busy. Please retry.');
  if(!response.ok)throw Error();
  const {device,model,cosine,dimensions}=await response.json();
  if(device!=='cuda'||model!=='BGE-M3'||!Number.isFinite(cosine)||dimensions!==1024)throw Error();
  return res.status(200).json({device,model,cosine:Math.max(-1,Math.min(1,cosine)),dimensions,role:user.role});
 }catch{return fail(503,'GPU unavailable. Choose MiniLM to run on the CPU.')}
};
