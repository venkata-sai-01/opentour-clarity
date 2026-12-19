const assert=require('node:assert/strict');
const {generateKeyPair,SignJWT}=require('jose');
const {verify}=require('../cloud-identity');
const infer=require('../api/infer'),account=require('../api/account');
async function call(handler,body,headers={},method='POST'){
 const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data}};
 await handler({method,headers:{'content-type':'application/json',...headers},body},res);
 return res;
}
(async()=>{
 delete process.env.GOOGLE_CLIENT_ID;
 delete process.env.CLARITY_REQUIRE_LOGIN;
 assert.equal((await call(account,{},{} ,'GET')).data.configured,false);
 process.env.GOOGLE_CLIENT_ID='test.apps.googleusercontent.com';
 const {nonce}= (await call(account,{},{} ,'GET')).data;
 const {privateKey,publicKey}=await generateKeyPair('RS256');
 const token=await new SignJWT({nonce}).setSubject('9').setAudience(process.env.GOOGLE_CLIENT_ID).setIssuer('https://accounts.google.com').setProtectedHeader({alg:'RS256'}).setIssuedAt().setExpirationTime('5m').sign(privateKey);
 const req={headers:{authorization:'Bearer '+token,cookie:'__Host-clarity='+nonce}};
 assert.equal((await verify(req,publicKey)).role,'student');
 process.env.CLARITY_ROLES='{"9":"teacher"}';
 assert.equal((await verify(req,publicKey)).role,'teacher');
 await assert.rejects(verify({headers:{...req.headers,cookie:'__Host-clarity='+'0'.repeat(64)}},publicKey));
 process.env.GOOGLE_CLIENT_ID='other.apps.googleusercontent.com';
 await assert.rejects(verify(req,publicKey));
 assert.equal((await call(account,{})).code,401);
 assert.equal((await call(infer,{})).code,400);
 const draft='A kitten is sleeping on the rug.';
 const run=async source=>(await call(infer,{draft,source}));
 process.env.CLARITY_REQUIRE_LOGIN='1';
 assert.equal((await run(draft)).code,401);
 delete process.env.CLARITY_REQUIRE_LOGIN;
 if(require('fs').existsSync('cloud-model/model_quantized.onnx')){
  assert.ok((await run(draft)).data.cosine>0.999);
  assert.ok((await run('A small cat is asleep.')).data.cosine>(await run('Quantum mechanics describes atoms.')).data.cosine);
  assert.equal((await run('a '.repeat(270))).code,422);
  console.log('ONNX model passed');
 }
 console.log('Account and input checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
