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
 if(!f||f.size>3000000)throw Error('Choose a file up to 3 MB.');
 return f.text();
}
async function protect(){
 const text=await fileText();
 try{JSON.parse(text)}catch{throw Error('Choose a JSON report first.')}
 if(encode(text).length>2100000)throw Error('Use a JSON report under 2.1 MB.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(salt),encode(text));
 return ['OT1',b64(salt),b64(iv),b64(new Uint8Array(encrypted))].join('.');
}
function download(text,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function restore(text){
 const fields=text.split('.');
 if(fields.length!==4||fields[0]!=='OT1'||text.length>3000000)throw Error('Choose an OpenTour .ot1 file.');
 try{
  const salt=unpack(fields[1]),iv=unpack(fields[2]);
  if(salt.length!==16||iv.length!==12)throw Error();
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(salt),unpack(fields[3]));
  download(data,'clarity-report.json');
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
bind($('protect'),async()=>download(await protect(),'clarity.ot1'),'status');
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
   if(version===generation&&result.length)download(result[0].envelope,'clarity.ot1');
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
 config=c;$('login').hidden=false;
 $('availability').textContent='Sign in by email to save encrypted reports to Supabase. Your account, timestamps and file sizes are visible to the service. Downloads work without signing in.';
}).catch(()=>{$('availability').textContent='Cloud backups are unavailable. You can still encrypt and restore files on this device.'});
