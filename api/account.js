const {randomBytes}=require('node:crypto');
const {client,verify}=require('../cloud-identity');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 const cookie=(value,age)=>res.setHeader('Set-Cookie','__Host-clarity='+value+'; Max-Age='+age+'; Secure; Path=/; HttpOnly; SameSite=Strict');
 if(req.method==='GET'){
   const clientId=client();
   if(!clientId)return res.status(200).json({configured:false});
   const existing=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-clarity=([a-f0-9]{64})(?:;|$)/)?.[1];
   const nonce=existing||randomBytes(32).toString('hex');
   cookie(nonce,3600);
   return res.status(200).json({configured:true,clientId,nonce});
 }
 if(req.method==='DELETE'){cookie('',0);return res.status(200).json({signedOut:true})}
 if(req.method!=='POST')return res.status(405).end();
 try{return res.status(200).json(await verify(req))}
 catch{return res.status(401).json({error:'Google verification failed. Sign in again.'})}
};
