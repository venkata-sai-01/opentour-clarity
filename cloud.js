'use strict';
const el=id=>document.getElementById(id);
let credential='',config,timer,controller,version=0,accountVersion=0,expiry;
const statusLine=el('status'),account=el('account');
function reset(){
 version++;clearTimeout(timer);controller?.abort();
 el('result').hidden=true;el('score').textContent='';statusLine.textContent='';
}
function change(){
 reset();
 if(el('live').checked&&el('draft').value.trim()&&el('source').value.trim()){
  statusLine.textContent='Waiting for a pause…';timer=setTimeout(run,1500);
 }
}
async function run(){
 reset();
 const draft=el('draft').value.trim(),source=el('source').value.trim();
 if(!draft||!source){statusLine.textContent='Add both passages first.';return}
 const tag=version,start=performance.now();
 controller=new AbortController();
 statusLine.textContent='Comparing on Vercel…';
 try{
  const r=await fetch(el('gpu').checked?'/api/gpu':'/api/infer',{method:'POST',headers:{'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify({draft,source}),signal:controller.signal});
  const d=await r.json();
  if(tag!==version)return;
  if(!r.ok||!Number.isFinite(d.cosine))throw Error(d.error||'Comparison unavailable.');
  el('score').textContent=d.cosine.toFixed(3);
  el('scale').value=d.cosine;
  el('model').textContent=d.model+' · '+d.dimensions+' dimensions · '+d.role+' · '+((performance.now()-start)/1000).toFixed(2)+' s';
  el('result').hidden=false;
  statusLine.textContent='Cosine similarity '+d.cosine.toFixed(3)+'. See the result below.';
 }catch(e){if(tag===version)statusLine.textContent=e instanceof SyntaxError?'Server unavailable. Try again.':e.message}
}
el('run').onclick=run;
el('draft').oninput=el('source').oninput=el('live').onchange=el('gpu').onchange=change;
el('demo').onclick=()=>{
 if((el('draft').value||el('source').value)&&!confirm('Replace both passages?'))return;
 el('draft').value='Street trees lower summer temperatures by shading the pavement.';
 el('source').value='In summer, tree cover keeps city roads cooler by blocking the sun.';
 change();
};
el('clear').onclick=()=>{
 el('draft').value=el('source').value='';el('live').checked=false;reset();el('draft').focus();
};
async function configure(){
 try{
  config=await (await fetch('/api/account',{cache:'no-store'})).json();
  account.textContent=config.configured?'Guest session':'Guest session · Google sign-in awaits site configuration.';
  el('sign').hidden=!config.configured;
 }catch{account.textContent='Guest session · Sign-in unavailable.'}
}
async function authenticate(response){
 const current=++accountVersion;
 try{
  const r=await fetch('/api/account',{method:'POST',headers:{Authorization:'Bearer '+response.credential}});
  const user=await r.json();
  if(current!==accountVersion)return;
  if(!r.ok)throw Error();
  credential=response.credential;
  account.textContent=user.name+' · '+user.role;
  el('sign').hidden=true;el('logout').hidden=false;
  expiry=setTimeout(signOut,Math.max(0,user.expires*1000-Date.now()));
 }catch{account.textContent='Sign-in could not be verified. Reload and try again.'}
}
async function signOut(){
 accountVersion++;clearTimeout(expiry);credential='';el('logout').hidden=true;
 el('clear').click();window.google?.accounts.id.disableAutoSelect();
 account.textContent='Signed out.';
 await fetch('/api/account',{method:'DELETE'}).catch(()=>{});
 location.reload();
}
el('logout').onclick=signOut;
el('sign').onclick=()=>{
 el('sign').disabled=true;
 const script=document.createElement('script');
 script.src='https://accounts.google.com/gsi/client';
 script.onload=()=>{
  google.accounts.id.initialize({client_id:config.clientId,nonce:config.nonce,callback:authenticate,auto_select:false});
  el('sign').replaceChildren();
  const target=document.createElement('div');
  el('sign').replaceWith(target);target.id='sign';
  google.accounts.id.renderButton(target,{theme:'outline',size:'medium',width:210});
 };
 script.onerror=()=>{account.textContent='Google unavailable. Try again.';el('sign').disabled=false};
 document.head.append(script);
};
el('live').checked=false;
configure();
fetch('/api/gpu').then(r=>r.json()).then(x=>{el('gpuChoice').hidden=!x.enabled}).catch(()=>{});
