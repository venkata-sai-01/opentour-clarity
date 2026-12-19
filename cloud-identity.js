let googleKeys;
const client=()=>{
 const id=(process.env.GOOGLE_CLIENT_ID||'').trim();
 return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id)?id:null;
};
async function verify(req,keys){
 const {createRemoteJWKSet,jwtVerify}=await import('jose');
 googleKeys??=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
 keys??=googleKeys;
 const id=client();
 const auth=req.headers.authorization||'';
 const nonce=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-clarity=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!id||!nonce||!auth.startsWith('Bearer ')||auth.length>8192)throw Error('Sign in required');
 const {payload}=await jwtVerify(auth.slice(7),keys,{
  algorithms:['RS256'],audience:id,issuer:['accounts.google.com','https://accounts.google.com'],
  requiredClaims:['exp','iat','sub','nonce'],maxTokenAge:'1h'
 });
 if(!payload.sub||payload.nonce!==nonce||payload.azp&&payload.azp!==id)throw Error('Sign in again');
 let roles={};
 try{roles=JSON.parse(process.env.CLARITY_ROLES||'{}')}catch{}
 const role=roles?.[payload.sub];
 return {name:String(payload.name||'Google user').slice(0,90),role:['teacher','administrator'].includes(role)?role:'student',expires:payload.exp};
}
module.exports={client,verify};
