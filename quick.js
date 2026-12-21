'use strict';
const el=id=>document.getElementById(id);
const node=(tag,s)=>{const n=document.createElement(tag);n.textContent=s;return n};
const action=(parent,label,fn)=>{const b=node('button',label);b.onclick=fn;parent.append(b)};
const draft=el('draft'),ref=el('ref'),lang=el('language'),privacy=el('private');
const words=s=>tokens(s,lang.value).map(t=>t.word);
let searchSummary=null,selected=[],output,epoch=0,worker,request=new AbortController();
function stop(){Studio4.progress('modelMeter',0,0);worker?.terminate();worker=null;el('semantic').disabled=false;el('pair').replaceChildren()}
function invalidate(){
  window.resetStudio?.();
  el('report').hidden=true;output=null;stop();
  for(const id of ['evidence','citations','origin','excerpt'])el(id).replaceChildren();
  el('back').onclick=el('forward').onclick=el('origin').onchange=null;
  el('message').textContent='';
  el('count').textContent=words(draft.value).length+' words';
  el('selected').replaceChildren();
  selected.forEach((r,i)=>action(el('selected'),'Remove · '+r.name.slice(0,50),()=>{selected.splice(i,1);invalidate()}));
}
draft.oninput=ref.oninput=lang.onchange=invalidate;
privacy.onchange=()=>{
  request.abort();request=new AbortController();epoch++;stop();window.cancelEditing?.();
  el('network').hidden=privacy.checked;
  el('boundary').textContent=privacy.checked?'Local review only. Turn this off to search online or download models.':'Online tools enabled. Your paper stays here. Only approved queries and DOI lookups leave this page.';
  el('search').disabled=el('verify').disabled=false;
  el('providers').textContent='';el('record').replaceChildren();el('results').replaceChildren();
};
for(const id of ['quotes','bibliography','phrase'])el(id).onchange=invalidate;
el('demo').onclick=()=>{
  if((draft.value||ref.value||selected.length)&&!confirm('Replace the current example and sources?'))return;
  window.clearOriginal?.();selected=[];lang.value='en';el('quotes').checked=el('bibliography').checked=false;el('phrase').value='5';
  draft.value='Abstract\nUrban trees cool nearby streets by providing shade. We measured temperatures at three sites [1].\nMethods\nWe measured each site at noon.\nResults\nThe shaded paths stayed cooler. We make use of local observations in order to explain this result.';
  ref.value='On sunny days, urban trees cool nearby streets by providing shade and blocking direct sunlight.';
  invalidate();
};
const indexKey='clarity-public-index-2';
function library(){
  try{return JSON.parse(localStorage.getItem(indexKey)||'[]').filter(x=>x&&['name','text','url','provider','rights'].every(k=>typeof x[k]==='string')&&/^https:\/\//i.test(x.url)).slice(0,750)}
  catch{return []}
}
el('erase').onclick=()=>{localStorage.removeItem(indexKey);el('providers').textContent='Index cleared on this device.';el('results').replaceChildren()};
function rank(rows,auto=false){
  const terms=new Set(words(el('query').value));
  const paper=draft.value.slice(0,30000);
  const windows=new Map(),list=tokens(paper,lang.value);
 for(let i=0;i+5<=list.length;i++){
   const key=list.slice(i,i+5).map(t=>t.word).join(' ');
   if(!windows.has(key))windows.set(key,[]);
   windows.get(key).push(i);
 }
 const scored=rows.map(r=>{
    const positions=new Set();
    for(const key of phrases(tokens(r.text,lang.value),5))
      for(const start of windows.get(key)||[])for(let k=start;k<start+5;k++)positions.add(k);
    const hits=positions.size;
    const common=[...new Set(words(r.name+' '+r.text))].filter(w=>terms.has(w)).length;
    return {r,hits,common};
  }).sort((a,b)=>b.hits-a.hits||b.common-a.common);
  const box=el('results');box.replaceChildren();
  if(auto&&draft.value.trim()){
   const shortlist=scored.filter(s=>(s.hits||s.common)&&s.r.rights!=='Title only'&&!selected.some(r=>r.url===s.r.url)).slice(0,Math.max(0,Math.min(5,12-selected.length)));
   if(shortlist.length){
    selected.push(...shortlist.map(s=>s.r));invalidate();el('check').click();
   }else el('providers').textContent+=' No new matching excerpts available.';
  }
 const academic=rows.filter(r=>['OpenAlex','Crossref','arXiv','Europe PMC'].includes(r.provider));
 if(academic.length)action(box,'Save academic records to local index',()=>{
   const merged=[...new Map([...academic,...library()].map(r=>[r.url,r])).values()].slice(0,750);
   try{localStorage.setItem(indexKey,JSON.stringify(merged));el('providers').textContent=merged.length+' records indexed locally. The latest 750 are retained.'}
   catch{el('providers').textContent='Local storage unavailable.'}
 });
  for(const {r,hits,common} of scored.filter(s=>s.hits||s.common).slice(0,12)){
    const card=node('article',''),link=node('a',r.name);
    link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';
    card.append(link,node('p',r.provider+' · '+r.rights+' · '+hits+' matching words in first 30,000 draft characters'),node('p',r.text.slice(0,300)));
    action(card,'Use for review',()=>{
      if(selected.length>=12){el('providers').textContent='Remove a source first. Limit 12.';return}
      if(!selected.some(x=>x.url===r.url))selected.push(r);
      invalidate();el('selected').scrollIntoView({block:'nearest'});
    });
    if(['OpenAlex','Crossref','arXiv','Europe PMC'].includes(r.provider))action(card,'Index on device',()=>{
      const a=[r,...library().filter(x=>x.url!==r.url)].slice(0,750);
      try{localStorage.setItem(indexKey,JSON.stringify(a));el('providers').textContent=a.length+' records saved locally. Search the index with keywords.'}
      catch{el('providers').textContent='Local storage unavailable.'}
    });
    box.append(card);
  }
  if(!box.querySelector('article'))box.append(node('p','No matching records. Try fewer terms.'));
}
el('suggest').onclick=()=>{
 const counts=new Map();
 for(const w of words(draft.value))if(w.length>3&&/^\p{L}[\p{L}\p{M}]*$/u.test(w)&&!/^(this|that|from|were|with|their|abstract|results|methods|these|have|which|references)$/i.test(w))counts.set(w,(counts.get(w)||0)+1);
 el('query').value=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]).join(' ').slice(0,120);
};
el('library').onclick=()=>{const rows=library();el('providers').textContent=rows.length+' saved records';rank(rows)};
function lookup(id,target,path,show){
 el(id).onclick=async()=>{
   if(privacy.checked)return;
   const i=epoch,box=el(target);
   el(id).disabled=true;box.textContent='Looking up…';
   try{
     const url=path();
     const r=await fetch(url,{signal:request.signal,cache:'no-store'}),data=await r.json();
     if(i!==epoch)return;
     if(url!==path()){box.textContent='Input changed. Please retry.';return}
     if(!r.ok)throw Error(data.error||'Lookup failed.');
     show(data,box);
   }catch(e){if(i===epoch)box.textContent=e instanceof SyntaxError?'Service unavailable. Try the hosted app.':e.message}
   finally{if(i===epoch)el(id).disabled=false}
 };
}
el('query').oninput=()=>{searchSummary=null;el('results').replaceChildren()};
lookup('search','providers',()=>{el('results').replaceChildren();return '/api/research?q='+encodeURIComponent(el('query').value.trim())},(data,box)=>{
 searchSummary={count:data.rows.length,providers:data.providers};
 box.textContent=data.providers.map(p=>p.provider+' '+(p.status==='ok'?p.count:p.status)).join(' · ')+'. Ranked by matching words and keywords. Titles and snippets have limited coverage.';
 rank(data.rows,el('autoSelect').checked);
});
for(const k of ['doi','author','year'])el(k).oninput=()=>el('record').replaceChildren();
lookup('verify','record',()=>'/api/v2?doi='+encodeURIComponent(el('doi').value.trim().replace(/^https?:\/\/doi.org\//i,'')),(m,box)=>{
 const a=el('author').value.trim().toLowerCase(),y=el('year').value.trim();
 const line=[m.authors.join(', '),m.year,m.title,m.publication,'https://doi.org/'+m.doi].filter(Boolean).join('. ');
 box.replaceChildren(node('p',line));
 if(a)box.append(node('p',m.authors.some(n=>n.toLowerCase().split(/\s+/).includes(a))?'Surname found':'Check surname against listed authors'));
 if(y)box.append(node('p',String(m.year)===y?'Year matches':'Check publication year'));
 action(box,'Copy reference for review',async()=>{try{await navigator.clipboard.writeText(line)}catch{box.append(node('p','Select and copy the reference above.'))}});
});
const sources=()=>ref.value.trim()?[{name:'Pasted text',text:ref.value},...selected]:selected;
el('check').onclick=()=>{
 const text=draft.value,refs=sources(),w=words(text);
 if(!w.length){el('message').textContent='Paste a draft first.';return}
 const minimum=Number(el('phrase').value);
 const data=compare(text,refs.map(x=>x.text),minimum,el('quotes').checked,lang.value,el('bibliography').checked);
 const enough=data.total>=minimum&&refs.some(r=>words(r.text).length>=minimum);
 const missing=['Abstract','Introduction','Methods','Results','Conclusion','References'].filter(h=>!new RegExp('^\\s*(?:[\\d.]+\\s+)?'+h+'s?\\b','im').test(text));
 const sentences=text.split(/[.!?।。]+/u).filter(s=>s.trim()).length||1;
 const repeats=w.filter((v,i)=>i&&v===w[i-1]).length;
 const citations=(text.match(/\[\d+(?:[-, ]+\d+)*\]|\([^)\n]*\b(?:19|20)\d\d[a-z]?\)/g)||[]).length;
 const controls=(text.match(/[\u200b\u202a-\u202e\u2060\u2066-\u2069\ufeff]/gu)||[]).length;
 const mixed=(text.match(/[\p{Script=Latin}]+\p{Script=Cyrillic}|\p{Script=Cyrillic}+\p{Script=Latin}/gu)||[]).length;
 const metrics=[[!refs.length?'No sources':!enough?'Too short':data.score.toFixed(1)+'%','Exact word overlap'],[(w.length/sentences).toFixed(1),'Words per sentence'],[repeats,'Repeated words'],[citations,'Citation cues']];
 el('summary').replaceChildren(...metrics.map(([v,label])=>{const d=node('div','');d.append(node('strong',v),label);return d}));
 const findings=[lang.value==='en'?(missing.length?'Check for these English headings or equivalents · '+missing.join(', '):'Six common paper headings found.'):'Structure checks use English headings and were skipped.',
 'Text integrity · '+controls+' invisible or direction controls and '+mixed+' mixed Latin/Cyrillic boundaries. Check context before drawing conclusions.',
 'Only the supplied texts are compared. A match can be properly quoted or cited. A low score cannot establish originality.',
 'Minimum '+minimum+' words · '+data.excluded+' words excluded · Quotes '+(data.excludeQuotes?'excluded':'included')+' · References '+(data.bibliography?'excluded':'included')];
 el('findings').replaceChildren(...findings.map(s=>node('p',s)));
 const box=el('evidence');box.replaceChildren();
 box.append(node('p',!refs.length?'Add comparison text or select search results to measure overlap.':!enough?'Too few eligible words. Add a longer passage and source or adjust exclusions.':data.matched+' of '+data.total+' eligible words match across '+refs.length+' source(s). Each draft word counts once, even when several sources match.'));
 let pos=0;
 data.spans.forEach(([a,b],i)=>{
   box.append(text.slice(pos,a),node('mark',text.slice(a,b)),node('sup',' S'+data.attribution[i].map(n=>n+1).join(', S')));
   pos=b;
 });
 box.append(text.slice(pos));
 el('citations').replaceChildren(...refs.map((r,i)=>{
   const card=node('article','S'+(i+1)+' · '+r.name+' · '+data.sources[i].matched+' matching words · '+(r.rights||'Pasted text'));
   if(/^https:\/\//i.test(r.url)){
    const link=node('a',r.url);link.href=r.url;link.rel='noopener noreferrer';link.target='_blank';card.append('\n',link);
   }
   return card;
 }));
 inspect(data,refs,text);
 if(data.matched)el('citations').prepend(node('p','Review every highlighted passage for attribution. Check the original source and verify its DOI before adding a missing reference.'));
 output={text,searchSummary,language:lang.value,metrics,findings,sources:refs.map(({text,...meta})=>meta),comparison:data};
 window.measurePaper?.(output,refs);
 el('report').hidden=false;el('report').focus();el('report').scrollIntoView();
};
el('print').onclick=()=>window.print();
el('save').onclick=()=>{if(!output)return;const a=node('a','');a.download='clarity-report.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
el('semantic').onclick=()=>{
 if(privacy.checked)return;
 stop();const box=el('pair');
 if(!sources().length||!draft.value.trim()){box.textContent='Add both a draft and a source.';return}
 el('semantic').disabled=true;
 const scores=[];
 const run=()=>{
  const model=queue.shift();
  if(!model){el('semantic').disabled=false;window.combineScores?.(scores);return}
  const line=node('p','Loading '+model);box.append(line);
  const current=worker=new Worker('model-worker.js',{type:'module'});
  function finish(s){if(worker!==current)return;line.textContent=s;Studio4.progress('modelMeter',count-queue.length,count);current.terminate();worker=null;run()}
  current.onerror=()=>finish(model+' unavailable.');
  current.onmessage=({data})=>{
   if(data.progress){line.textContent=data.progress;return}
   const top=data.result?.rows[0];
   const blend=top&&model==='mini'?0.8*top.cosine+0.2*compare(top.draft,[top.source],3).sources[0].vocabulary/100:null;
   if(top&&worker===current)scores.push({rows:data.result.rows,blend,model:data.result.model,cosine:top.cosine,source:top.name,pair:top.source,relevance:top.relevance});
   finish(top?data.result.model+' · best cosine '+top.cosine.toFixed(3)+(blend===null?'':' · combined similarity '+blend.toFixed(3))+' · “'+top.draft+'” ↔ “'+top.source+'” · '+top.name:model+' · '+data.error);
  };
  current.postMessage({model,text:draft.value,refs:sources(),rerank:el('rerank').checked});
 };
 const queue=el('models').value.split(','),count=queue.length;Studio4.progress('modelMeter',0,count);run();
};
el('cancel').onclick=stop;
if('serviceWorker' in navigator&&location.protocol!=='chrome-extension:')navigator.serviceWorker.register('offline.js').catch(()=>{});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();el('install').hidden=false;el('install').onclick=()=>{e.prompt();el('install').hidden=true}});
window.addEventListener('DOMContentLoaded',()=>{privacy.onchange();invalidate()});
function inspect(data,refs,text){
 const marks=el('evidence').querySelectorAll('mark'),picker=el('origin');
 el('trace').hidden=!marks.length;
 if(!marks.length)return;
 let i=0;
 function context(){
  const original=refs[Number(picker.value)].text;
  const range=locateSequence(original,text.slice(...data.spans[i]),data.language);
  const box=el('excerpt');
  if(!range){box.textContent='This highlight joins separate matches. Check the original source for context.';return}
  const [a,b]=range;
  box.replaceChildren((a>90?'…':'')+original.slice(Math.max(0,a-90),a),node('mark',original.slice(a,Math.min(a+400,b))),b>a+400?'…':original.slice(b,b+90)+(b+90<original.length?'…':''));
 }
 function show(k){
  marks[i].classList.remove('active');i=(k+marks.length)%marks.length;marks[i].classList.add('active');
  el('place').textContent=(i+1)+' / '+marks.length;
  picker.replaceChildren(...data.attribution[i].map(j=>new Option('S'+(j+1)+' · '+refs[j].name,String(j))));
  context();
 }
 marks.forEach((mark,k)=>{mark.onclick=()=>{show(k);el('trace').scrollIntoView({block:'center'})}});
 el('back').onclick=()=>show(i-1);el('forward').onclick=()=>show(i+1);
 picker.onchange=context;show(0);
}
el('shareDemo').onclick=async()=>{
 const sample='https://opentour-clarity.vercel.app/quick.html?sample=trees';
 try{await navigator.clipboard.writeText(sample);el('shared').textContent='Sample link copied.'}
 catch{el('shared').textContent=sample}
};
window.addEventListener('DOMContentLoaded',()=>{if(new URLSearchParams(location.search).get('sample')==='trees'&&!draft.value&&!ref.value){
 el('demo').click();el('check').click();
}});
