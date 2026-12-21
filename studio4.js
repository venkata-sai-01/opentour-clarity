'use strict';
const Studio4=(()=>{
 const storage='clarity-history-4',read=()=>JSON.parse(localStorage.getItem(storage)||'[]');
 const message=s=>el('historyNote').textContent=s;
 const bytes=s=>new TextEncoder().encode(s),decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
 function encode(a){
  let s='';for(let i=0;i<a.length;i+=4096)s+=String.fromCharCode(...a.subarray(i,i+4096));
  return btoa(s);
 }
 async function key(salt){
  const pass=el('historyKey').value;
  if(pass.trim().length<14)throw Error('Use a passphrase of at least 14 characters.');
  const seed=await crypto.subtle.importKey('raw',bytes(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 function refresh(){
  const box=el('versions');box.replaceChildren();
  for(const r of read()){
   const opt=node('option',new Date(r.id).toLocaleString());opt.value=r.id;box.append(opt);
  }
 }
 function bind(name,fn){
  const b=el(name);
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){message(e.name==='OperationError'?'Wrong passphrase or damaged backup.':e.name==='QuotaExceededError'?'Browser storage full. Remove a version or export a backup.':e.message)}finally{b.disabled=false}};
 }
 bind('saveVersion',async()=>{
  const text=Studio.current()?.text||draft.value;
  if(!text.trim())throw Error('Enter a draft first.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const data=bytes(JSON.stringify({text,language:lang.value})),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(salt),data);
  const a=read();if(a.length>=20)throw Error('Remove a saved version first. Limit 20.');
  a.unshift({id:String(Date.now()),iv:encode(iv),salt:encode(salt),data:encode(new Uint8Array(cipher))});
  localStorage.setItem(storage,JSON.stringify(a));refresh();message('Encrypted version saved on this device.');
 });
 async function open(){
  const r=read().find(x=>x.id===el('versions').value);
  if(!r)throw Error('Choose a saved version first.');
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(r.iv)},await key(decode(r.salt)),decode(r.data));
  return JSON.parse(new TextDecoder().decode(data));
 }
 bind('diffVersion',async()=>{
  const old=await open(),now=Studio.current()?.text||draft.value;
  const before=old.text.split('\n'),after=now.split('\n'),box=el('versionDiff');box.replaceChildren();
  let n=0;
  for(let i=0;i<Math.max(before.length,after.length);i++)if(before[i]!==after[i]&&++n<=50){
   const pair=node('div','');pair.className='editPair';pair.append(node('del',before[i]||''),node('ins',after[i]||''));box.append(pair);
  }
  message(n+' line positions differ. Showing up to 50, saved then current.');
 });
 bind('restoreVersion',async()=>{
  const old=await open();
  if(!confirm('Replace your current paper with this saved text? The original layout will be cleared.'))return;
  draft.value=old.text;lang.value=old.language;draft.dispatchEvent(new Event('input'));message('Restored text. Run a new review.');
 });
 bind('removeVersion',async()=>{
  if(!el('versions').value||!confirm('Delete this encrypted version permanently?'))return;
  localStorage.setItem(storage,JSON.stringify(read().filter(r=>r.id!==el('versions').value)));refresh();lock();message('Removed.');
 });
 function lock(){el('historyKey').value='';el('versionDiff').replaceChildren()}
 el('versionLink').onclick=()=>{el('historyPanel').open=true;el('historyPanel').scrollIntoView();el('historyKey').focus()};
 el('historyPanel').ontoggle=()=>{if(!el('historyPanel').open)lock()};
 window.addEventListener('pagehide',lock);
 try{refresh()}catch{message('Browser storage unavailable.')}
 const clock=new Map();
 function progress(id,i,total){
  const bar=el(id),label=el(id+'Info');
  if(!total){clock.delete(id);bar.hidden=true;label.textContent='';return}
  if(i===0||!clock.has(id))clock.set(id,performance.now());
  bar.hidden=false;bar.max=total;bar.value=i;
  const sec=Math.ceil((performance.now()-clock.get(id))/1000*(total-i)/Math.max(1,i));
  label.textContent=Math.floor(i*100/total)+'% · '+i+' of '+total+(i>0&&i<total?' · about '+sec+' s remaining':'');
 }
 let catalog;
 async function inspect(record,refs){
  const box=el('insights');box.replaceChildren();
  const cues=Review4.evidence(record.text,refs,record.language);record.analysis.evidence=cues;
  box.append(node('summary','Claim review and related research · '+cues.length+' cues'));
  box.append(node('p','Word overlap suggests where to look. Verify the full source, citation and context. S numbers refer to your comparison texts.'));
  for(const c of cues)box.append(node('p',c.action+' “'+c.claim+'”'));
  try{
   catalog??=await (await fetch('./catalog4.json')).json();
   if(record!==output)return;
   const ranked=Review4.rank(record.text,catalog,record.language);
   record.analysis.relatedTitles=ranked;
   box.append(node('h3','Related research'),node('p','Compared with '+catalog.length+' OpenAlex titles on plagiarism, machine learning and text mining. Titles alone cannot establish novelty.'));
   if(!ranked.length)box.append(node('p','No related titles found in the sample.'));
   for(const r of ranked){
    const a=node('a',r.title+' ('+r.year+')');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';box.append(a,node('p','Shared terms · '+r.shared.slice(0,10).join(', ')));
   }
  }catch{box.append(node('p','Title index unavailable.'))}
 }
 return {progress,inspect};
})();
