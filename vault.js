'use strict';
const $=id=>document.getElementById(id);
const encode=s=>new TextEncoder().encode(s);
function b64(a){
 let s='';
 for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));
 return btoa(s);
}
const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(salt){
 const phrase=$('phrase').value;
 if(phrase.trim().length<14)throw Error('Enter a separate passphrase of at least 14 characters.');
 const seed=await crypto.subtle.importKey('raw',encode(phrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function fileText(){
 const f=$('file').files[0];
 if(!f||f.size>6000000)throw Error('Choose a file up to 6 MB.');
 return f.text();
}
async function protect(){
 const file=$('file').files[0];
 if(!file||file.size>4000000)throw Error('Choose a PDF or DOCX under 4 MB or a JSON report under 2.1 MB.');
 const data=new Uint8Array(await file.arrayBuffer());
 const binary=/\.(pdf|docx)$/i.test(file.name);
 if(binary){
  const sig=String.fromCharCode(...data.slice(0,5));
  if(/\.pdf$/i.test(file.name)?sig!=='%PDF-':!sig.startsWith('PK'))throw Error('Invalid file signature.');
 }else{
  if(file.size>2100000)throw Error('Use a JSON report under 2.1 MB.');
  try{JSON.parse(new TextDecoder().decode(data))}catch{throw Error('Choose a PDF, DOCX or JSON report.')}
 }
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,...(binary?{additionalData:encode('OT2')}:{})},await key(salt),data);
 return [binary?'OT2':'OT1',b64(salt),b64(iv),b64(new Uint8Array(encrypted))].join('.');
}
function download(text,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function restore(text){
 const fields=text.split('.');
 if(fields.length!==4||!['OT1','OT2'].includes(fields[0])||text.length>6000000)throw Error('Choose an OpenTour backup file.');
 try{
  const salt=unpack(fields[1]),iv=unpack(fields[2]);
  if(salt.length!==16||iv.length!==12)throw Error();
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv,...(fields[0]==='OT2'?{additionalData:encode('OT2')}:{})},await key(salt),unpack(fields[3]));
  download(data,fields[0]==='OT1'?'clarity-report.json':new Uint8Array(data)[0]===37?'manuscript.pdf':'manuscript.docx');
 }catch{throw Error('Check the passphrase and backup file. No data was restored.')}
}
function bind(button,fn,box='note'){
 button.onclick=async()=>{
  button.disabled=true;$(box).textContent='Working…';
  try{$(box).textContent=await fn()||'Done.'}
  catch(e){$(box).textContent=e.message}
  finally{button.disabled=false}
 };
}
bind($('protect'),async()=>{const payload=await protect();download(payload,'clarity.'+payload.slice(0,3).toLowerCase())},'status');
bind($('restore'),async()=>restore(await fileText()),'status');
let config,token='',generation=0;
function clear(){
 generation++;token='';$('items').replaceChildren();$('history').hidden=true;$('login').hidden=false;
 for(const id of ['email','password','phrase','file'])$(id).value='';
}
async function api(path,method='GET',body,session=token){
 const headers={apikey:config.key,'Content-Type':'application/json'};
 if(session)headers.Authorization='Bearer '+session;
 const r=await fetch(config.url+path,{method,headers,cache:'no-store',redirect:'error',body:body?JSON.stringify(body):undefined});
 if(!r.ok){
  if(r.status===401&&session)clear();
  throw Error(path.startsWith('/auth/')?'Account request failed. Check your credentials or email confirmation.':'Backup request failed. Check sign-in and database setup.');
 }
 const text=await r.text();return text?JSON.parse(text):null;
}
const table='/rest/v1/clarity_reports';
async function list(){
 const version=generation;
 const rows=await api(table+'?select=id,created_at&order=created_at.desc&limit=50');
 if(version!==generation)return;
 $('items').replaceChildren();
 for(const row of rows){
  const card=document.createElement('article');
  card.textContent=new Date(row.created_at).toLocaleString()+' ';
  const path=table+'?id=eq.'+encodeURIComponent(row.id);
  function add(label,fn){const b=document.createElement('button');b.textContent=label;bind(b,fn);card.append(b)}
  add('Download encrypted',async()=>{
   const result=await api(path+'&select=envelope');
   if(version===generation&&result.length)download(result[0].envelope,'clarity.'+result[0].envelope.slice(0,3).toLowerCase());
  });
  add('Delete',async()=>{
   if(!confirm('Delete this encrypted backup permanently?'))return 'Cancelled.';
   await api(path,'DELETE');if(version===generation)await list();
  });
  $('items').append(card);
 }
 return rows.length+' recent backups shown (up to 50).';
}
async function login(newUser){
 const email=$('email').value.trim(),password=$('password').value;
 if(!email||!password||!$('email').checkValidity())throw Error('Enter an email and account password.');
 if(password===$('phrase').value)throw Error('Use a different password for your account.');
 $('password').value='';
 const result=await api('/auth/v1/'+(newUser?'signup':'token?grant_type=password'),'POST',{email,password},'');
 if(!result.access_token)return 'Check your email for confirmation, then sign in.';
 token=result.access_token;generation++;$('history').hidden=false;$('login').hidden=true;
 return list();
}
bind($('signin'),()=>login(false));bind($('signup'),()=>login(true));
bind($('refresh'),list);
bind($('logout'),async()=>{const old=token;clear();await api('/auth/v1/logout','POST',undefined,old);return 'Signed out.'});
bind($('upload'),async()=>{
 const version=generation,envelope=await protect();
 if(version!==generation||!token)return 'Please sign in.';
 await api(table,'POST',{envelope});if(version===generation)return list();
});
fetch('/api/vault',{cache:'no-store'}).then(r=>r.json()).then(c=>{
 if(!c.configured)throw Error();
 config=c;$('login').hidden=false;googleLogin().catch(()=>{$('note').textContent='Google sign-in unavailable. Use email.'});
 $('availability').textContent='Sign in by email to save encrypted reports to Supabase. Your account, timestamps and file sizes are visible to the service. Downloads work without signing in.';
}).catch(()=>{$('availability').textContent='Cloud backups are unavailable. You can still encrypt and restore files on this device.'});

// Only the PKCE verifier must survive the redirect. Keep login tokens in memory.
async function googleLogin(){
 const redirectTo=location.origin+'/vault.html';
 const url=new URL(location.href),code=url.searchParams.get('code');
 if(code||url.searchParams.has('error'))history.replaceState({},'',redirectTo);
 const settings=await api('/auth/v1/settings','GET',undefined,'');
 if(!settings.external?.google)return;
 const {AuthClient}=await import('./vendor/auth4.js');
 const storage={
  getItem:k=>k.endsWith('-code-verifier')?sessionStorage.getItem(k):null,
  setItem:(k,v)=>{if(k.endsWith('-code-verifier'))sessionStorage.setItem(k,v)},
  removeItem:k=>sessionStorage.removeItem(k)
 };
 const client=new AuthClient({url:config.url+'/auth/v1',headers:{apikey:config.key},flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:false,persistSession:true,storage,storageKey:'clarity-v4'});
 $('googleLogin').hidden=false;
 bind($('googleLogin'),async()=>{
  const {error}=await client.signInWithOAuth({provider:'google',options:{redirectTo}});
  if(error)throw Error('Google login unavailable.');
  return 'Opening Google…';
 });
 if(code){
  const {data,error}=await client.exchangeCodeForSession(code);
  if(error||!data.session)throw Error('Retry Google sign-in.');
  token=data.session.access_token;generation++;$('history').hidden=false;$('login').hidden=true;
  $('note').textContent=await list();
 }
}
