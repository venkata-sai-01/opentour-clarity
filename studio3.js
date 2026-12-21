'use strict';
const $=el;
const Studio=(()=>{
 let original=null,edits=[],snapshot=null,revision=0,job=null,verifyVersion=0,modelScores=[];
 const say=(id,s)=>el(id).textContent=s;
 const notify=s=>say('editStatus',s);
 const parts=text=>text.split(/\n|(?<=[.!?।])\s+/u).map(s=>s.trim()).filter(Boolean);
 const citation=/\[\d+[^]*?\]|\([^)]*(?:19|20)\d\d[^)]*\)/u;
 const headers=/^(?:[IVX0-9.]+\s+)?(abstract|introduction|related work|background|methods?|methodology|results?|discussion|conclusions?|references|bibliography|acknowledg(?:e)?ments?)\b/i;
 const lockedLine=/^\s*(?:fig(?:ure)?\.?\s*\d|table\s|algorithm\s|equation\s|eq\.|[|#>]|[\d.]+\s*$)|[|≈±→≤≥∑∫√×÷^_]| {4}|\t/i;
 function expire(){
  snapshot=null;el('finished').hidden=true;say('finalText','');say('comparison','');say('exportState','');
 }
 function cancel(finished=false){
  revision++;
  if(job){job.terminate();job=null;if(finished!==true)notify('Stopped. Review any completed suggestions.')}
  el('stopEdit').hidden=true;el('rewrite').disabled=false;el('recheck').disabled=false;
 }
 function clearEdits(){Studio4.progress('editMeter',0,0);
  cancel();expire();edits=[];el('changes').replaceChildren();el('decide').hidden=true;notify('');
 }
 window.cancelEditing=cancel;
 window.clearOriginal=()=>{original=null;say('readNote','')};
 draft.addEventListener('input',clearOriginal);
 window.resetStudio=()=>{
  clearEdits();Studio4.progress('doiMeter',0,0);verifyVersion++;el('editor').hidden=true;modelScores=[];
  for(const id of ['signals','doiList','doiState'])say(id,'');
  el('verifyAll').disabled=false;
 };
 async function readFiles(input,main){
  const files=Array.from(input.files),id=main?'readNote':'fileNote',mine=el('mine').checked;
  input.value='';
  if(!files.length)return;
  if(main&&draft.value&&!confirm('Replace your draft with the selected paper?'))return;
  if(!main&&files.length+selected.length>12){say(id,'Choose up to 12 comparison files and search results combined.');return}
  const control=new AbortController();
  el('sourceFiles').disabled=el('paperFile').disabled=el('demo').disabled=draft.readOnly=true;
  try{
   const notes=[];
   for(const file of files){
    const result=await Documents.read(file,v=>say(id,v),control.signal);
    if(result.text.length>100000)throw Error('Use a section under 100,000 characters or open the full editor.');
    if(main){
     original={...result,file};draft.value=result.text;
     if(original.text!==draft.value)original.text=draft.value;
     lang.value=/[\u0c00-\u0c7f]{3}/.test(result.text)?'te':/[\u0900-\u097f]{3}/.test(result.text)?'hi':'en';
    }else selected.push({name:(mine?'Prior work · ':'File · ')+file.name,text:result.text,own:mine});
    notes.push([file.name,...result.flags].join(' · '));invalidate();
   }
   say(id,notes.join(' / ')+' · Verify extraction before editing.');
  }catch(e){say(id,e.message)}
  finally{el('sourceFiles').disabled=el('paperFile').disabled=el('demo').disabled=draft.readOnly=false}
 }
 el('paperFile').onchange=e=>readFiles(e.target,true);
 el('sourceFiles').onchange=e=>readFiles(e.target,false);
 function metrics(record,refs){
  clearEdits();el('editor').hidden=true;el('signals').replaceChildren();
  const text=record.text,lines=text.split('\n'),sections=lines.map(l=>l.trim().match(headers)?.[1]).filter(Boolean);
  const claims=parts(text).filter(l=>/\b(?:significant(?:ly)?|improv(?:ed|es)|outperform\w*|demonstrat\w*|according to|previous studies)\b|\d+%/i.test(l)&&!citation.test(l));
  const cues=record.comparison.spans.flatMap(([a,b],i)=>{
   const before=Math.max(0,text.lastIndexOf('\n',a)+1,a-80),end=text.indexOf('\n',b);
   return citation.test(text.slice(before,Math.min(b+100,end<0?text.length:end)))?[]:[{passage:text.slice(a,Math.min(b,a+160)),sources:record.comparison.attribution[i].map(j=>'S'+(j+1))}];
  });
  const fingerprints=fingerprintScan(text,refs,record.language).rows;
  const sample=words(text).slice(0,4000),docs=refs.map(r=>words(r.text).slice(0,4000));
  const bm=Evidence.bm25(sample,docs);
  const methods=refs.map((r,i)=>({source:i+1,rank:bm[i],shared:fingerprints.find(f=>f.index===i).shared,phrases:Evidence.aho(sample,docs[i])})).sort((a,b)=>b.rank-a.rank);
  const previous=refs.filter(r=>r.own);
  const self=previous.length?compare(text,previous.map(x=>x.text),record.comparison.n,record.comparison.excludeQuotes,record.language,record.comparison.bibliography).score:null;
  const related=methods.filter(m=>m.rank>0).slice(0,3).map(m=>refs[m.source-1].name);
  const format=[/^.+/m.test(lines[0])&&lines[0].trim().length<180,/^\s*abstract\b/im.test(text),/^\s*(?:index terms|key ?words)\b/im.test(text),/^[IVX]+\.\s+\S/m.test(text),/\[\d+\]/.test(text),/^\s*references\s*$/im.test(text)];
  const missing=['short title line','Abstract','Keywords','Roman-numbered headings','numbered citations','References'].filter((_,i)=>!format[i]);
  record.analysis={sections,claims,cues,methods,priorOverlap:self,related,missing,modelScores};
  const box=el('signals');
  box.append(node('h3','Review priorities'),node('p',(record.searchSummary?record.searchSummary.count+' public results in last search · ':'')+refs.length+' texts compared · '+cues.length+' highlights without nearby citation cues · '+claims.length+' claims to review'+(self===null?'':' · '+self.toFixed(1)+'% prior-work overlap')));
  const details=node('details','');details.append(node('summary','Evidence and conference structure'));
  details.append(node('p','IEEE-style checklist · '+(missing.length?'Check '+missing.join(', '):'Six common structure cues found')+'. Check the conference template separately.'));
  if(sections.length)details.append(node('p','Detected sections · '+sections.slice(0,30).join(' / ')));
  if(related.length)details.append(node('p','Related sources to inspect for prior work · '+related.join(' / ')+'. Ranking cannot establish novelty.'));
  for(const m of methods)details.append(node('p','S'+m.source+' · BM25 '+m.rank.toFixed(2)+' · '+m.shared+' shared fingerprints · '+m.phrases+' matching phrase occurrences'));
  if(methods.length)details.append(node('p','Winnowing uses the draft and selected texts. BM25 and Aho–Corasick inspect the first 4,000 words per text. The exact overlap score covers all eligible words.'));
  for(const c of cues.slice(0,15))details.append(node('p','Check '+c.sources.join(', ')+' for attribution · “'+c.passage+'”'));
  for(const c of claims.slice(0,10))details.append(node('p','Check evidence · '+c.slice(0,210)));
  details.append(node('p','Heuristics can miss citations. Full cue lists are in the JSON report. AI authorship is not included in similarity.'));
  box.append(details,node('p',''));box.lastChild.id='modelsSummary';
  Studio4.inspect(record,refs);if(modelScores.length)combineScores(modelScores);
 }
 window.measurePaper=metrics;
 window.combineScores=scores=>{
  modelScores=scores;
  if(!output)return;
  output.analysis.modelScores=scores;
  const fused=output.analysis.fused=Review4.fusion(scores);
  const distinct=new Set(scores.map(s=>s.pair)).size;
  say('modelsSummary',scores.length?'Top semantic matches · '+scores.map(s=>s.model.split('/').pop()+' '+s.cosine.toFixed(3)+(s.relevance==null?'':' · rerank '+s.relevance.toFixed(3))).join(' / ')+(scores.length>1?(distinct>1?' · Models chose different source passages. Inspect both.':' · Both models selected the same passage.'):''):'No completed semantic comparisons.');
  if(scores.length>1&&fused.length){
   const x=fused[0];
   el('modelsSummary').append(node('strong',' Combined ranking · '+x.models.length+' of '+scores.length+' models returned this pair in their top ten.'),node('span',' “'+x.draft+'” ↔ “'+x.source+'” · '+x.name));
  }
 };
 async function verifyAll(){
  if(!output)return;
  if(privacy.checked){say('doiState','Turn off privacy mode in step 2 for online DOI lookup.');return}
  const lines=output.text.split('\n'),ids=new Map();
  for(const line of lines)for(const m of line.matchAll(/10\.\d{4,9}\/[-._;()/:a-z0-9]+/ig)){
   const id=m[0].replace(/[.,;:]+$/,'').toLowerCase();if(!ids.has(id))ids.set(id,line);
  }
  if(!ids.size){say('doiState','No DOI found. This check covers only references with a DOI.');return}
  if(!confirm('Send '+Math.min(30,ids.size)+' DOI identifiers to Crossref, OpenAlex and Semantic Scholar through OpenTour? No surrounding text is sent.'))return;
  const tag=++verifyVersion,log=el('doiList'),checks=[];log.replaceChildren();el('verifyAll').disabled=true;
  const current=output;current.references=checks;Studio4.progress('doiMeter',0,Math.min(30,ids.size));
  try{
   for(const [id,line] of [...ids].slice(0,30)){
    if(checks.length)await new Promise(done=>setTimeout(done,1050));
    if(tag!==verifyVersion||privacy.checked||current!==output)break;
    say('doiState','Checking DOI '+(checks.length+1)+' of '+Math.min(30,ids.size));
    let result={id,status:'Provider unavailable'};
    try{
     const r=await fetch('/api/references?doi='+encodeURIComponent(id),{signal:request.signal});
     if(r.ok){
      const m=await r.json(),hit=m.checks.find(r=>r.status==='resolved'),surname=hit?.author?.split(' ').at(-1),year=line.match(/\b(?:19|20)\d{2}\b/)?.[0];
      const flags=[];
      if(m.years.length>1)flags.push('registry years differ');
      if(year&&hit?.year&&year!==String(hit.year))flags.push('year differs');
      if(surname&&!line.toLowerCase().includes(surname.toLowerCase()))flags.push('first surname absent on DOI line');
      result={...m,id,title:hit?.title,year:hit?.year,status:!hit?'Unconfirmed. Review manually.':flags.length?flags.join(', '):'DOI resolved'};
     }else if(r.status===404)result.status='No Crossref record. Check another registry.';
    }catch{}
    if(tag!==verifyVersion||privacy.checked||current!==output)break;
    checks.push(result);Studio4.progress('doiMeter',checks.length,Math.min(30,ids.size));
    log.append(node('p',[id,result.status,result.title,result.year,result.checks?.map(c=>c.provider+' '+c.status).join(' / ')].filter(Boolean).join(' · ')));
   }
  }finally{if(tag===verifyVersion){
   el('verifyAll').disabled=false;
   say('doiState',checks.filter(r=>r.found).length+' DOI records resolved · '+checks.length+' checked of '+ids.size+' detected (limit 30). Review flagged details. Metadata does not verify claims.');
  }}
 }
 el('verifyAll').onclick=verifyAll;
 function propose(row,after){
  const card=node('article',''),toggle=node('input','');toggle.type='checkbox';
  const label=node('label','');label.append(toggle,' Accept edit '+(edits.length+1));
  const pair=node('div','');pair.className='editPair';
  pair.append(node('del',row.before),node('ins',after));
  card.append(label,pair);el('changes').append(card);
  edits.push({...row,after,toggle});toggle.onchange=expire;el('decide').hidden=false;
 }
 function infer(model,text){
  return new Promise((resolve,reject)=>{
   job.onerror=()=>reject(Error('Model unavailable. Try offline editing.'));
   job.onmessage=({data})=>{
    if(data.progress)notify(data.progress);
    else if(data.error)reject(Error(data.error));else resolve(data.result.text);
   };
   job.postMessage({model,text,edit:true});
  });
 }
 async function rewrite(mode,imported){
  if(!output)return;
  clearEdits();
  const text=output.text,tag=revision,model=el('method').value;
  if(lang.value!=='en'&&model!=='rules'){notify('Choose offline rules for Telugu or Hindi.');return}
  if(!mode&&model!=='rules'&&privacy.checked){notify('Turn off privacy mode to download the model or use offline editing.');return}
  const terms=el('terms').value.split(',').map(x=>x.trim()).filter(Boolean);
  const locked=new Set(original?.locked||[]),ranges=[];
  let offset=0;
  text.split('\n').forEach((s,i)=>{if(locked.has(i)||lockedLine.test(s)||headers.test(s)||i===0&&lang.value==='en'&&s.length<130&&!/[.!?]$/.test(s))ranges.push([offset,offset+s.length]);offset+=s.length+1});
  const {out}=PaperReview.passages(text,lang.value);Studio4.progress('editMeter',0,out.length);
  let index=0,blocked=0,fallbacks=0;
  el('stopEdit').hidden=false;el('rewrite').disabled=el('recheck').disabled=true;
  try{
   const sentences=[];
   if(!mode&&model!=='rules')job=new Worker('model-worker.js',{type:'module'});
   for(const [i,row] of out.entries()){
    if(tag!==revision)return;
    if(i&&i%80===0){await new Promise(done=>setTimeout(done,0));if(tag!==revision)return}
    Studio4.progress('editMeter',i,out.length);
    const before=row.before;
    while(index<ranges.length&&ranges[index][1]<row.start)index++;
    if((ranges[index]&&ranges[index][0]<=row.start)||/[∑≥≤±|=<>]/u.test(before)){blocked++;continue}
    let after=lang.value==='en'?PaperReview.simplify(before):Review4.simplify(before,lang.value);
    if(mode==='export'){sentences.push(row);continue}
    if(mode==='import'){
     const result=imported.get(row.start);
     if(!result||result.before!==before)continue;
     if(typeof result.after!=='string')continue;
     after=result.after.trim();
    }else if(model!=='rules'){
     notify('Editing sentence '+(i+1)+' of '+out.length);
     const generated=(await infer(model,before)).trim();
     if(generated===before&&after!==before)fallbacks++;
     else after=generated;
    }
    if(tag!==revision)return;
    if(before===after)continue;
    const protect=[...terms,...(before.match(/\b(?:[A-Z]{2,}[a-z0-9]*|[A-Za-z]+[-/][A-Za-z0-9-]+|[A-Za-z]+\d+\w*)\b/g)||[])];
    if(!PaperReview.safe(before,after)||/[\r\n]/.test(after)||protect.some(t=>before.split(t).length!==after.split(t).length)){blocked++;continue}
    propose(row,after);
   }
   Studio4.progress('editMeter',out.length,out.length);
   if(mode==='export'){
    const link=node('a','');link.download='sentences.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify({sentences})],{type:'application/json'}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    notify(sentences.length+' eligible sentences exported.');return;
   }
   if(output)output.analysis.suggestions=edits.length;
   notify(edits.length+(edits.length===1?' suggestion':' suggestions')+' across '+out.length+(out.length===1?' eligible sentence. ':' eligible sentences. ')+blocked+' additional passages protected. '+(fallbacks?'Rule-based alternatives for unchanged model output · '+fallbacks+'. ':'')+'Unselected text stays unchanged.');
  }catch(e){notify('Editing stopped early. '+e.message)}
  finally{if(tag===revision)cancel(true)}
 }
 el('terms').oninput=el('method').onchange=clearEdits;
 el('goEdit').onclick=()=>{el('editor').hidden=false;el('editor').scrollIntoView();rewrite()};
 el('sendJob').onclick=()=>rewrite('export');
 el('loadJob').onchange=async e=>{
  const f=e.target.files[0],base=output,tag=revision;e.target.value='';
  if(!f)return;
  try{
   if(f.size>8000000)throw Error();
   const {sentences}=JSON.parse(await f.text());
   if(base!==output||tag!==revision)return;
   if(!Array.isArray(sentences)||!sentences.some(r=>typeof r.after==='string')||sentences.some(r=>!Number.isInteger(r.start)||r.start<0||typeof r.before!=='string'||!base.text.startsWith(r.before,r.start)))throw Error();
   await rewrite('import',new Map(sentences.map(r=>[r.start,r])));
  }catch{notify('Load edited sentence JSON for this exact paper.')}
 };
 el('rewrite').onclick=()=>rewrite();el('stopEdit').onclick=cancel;
 for(const id of ['approve','reject'])el(id).onclick=()=>{expire();for(const e of edits)e.toggle.checked=id==='approve'};
 el('recheck').onclick=()=>{
  if(!output)return;
  const chosen=edits.filter(e=>e.toggle.checked).map(({toggle,...edit})=>edit);
  try{
   const text=PaperReview.apply(output.text,chosen),base=output.comparison,refs=sources();
   const result=compare(text,refs.map(r=>r.text),base.n,base.excludeQuotes,base.language,base.bibliography);
   const valid=refs.some(r=>words(r.text).length>=base.n)&&Math.min(base.total,result.total)>=base.n;
   const score=valid?'Exact overlap '+base.score.toFixed(1)+'% → '+result.score.toFixed(1)+'% using the same sources and filters.':'No comparable score. Add a source and enough eligible words.';
   snapshot={text,chosen,original,base:output,comparison:result};
   say('comparison',(chosen.length?chosen.length+' edits applied. ':'No edits applied. Text unchanged. ')+score+' Semantic results refer to the original only.');
   say('finalText',text);say('exportState','');
   el('originalChoice').hidden=!original?.layout||!chosen.length;
   el('finished').hidden=false;el('finished').scrollIntoView();
  }catch(e){notify(e.message)}
 };
 return {current:()=>snapshot};
})();
