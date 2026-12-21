// Original offsets are preserved, including line endings and whitespace.
const PaperReview=(()=>{
  const rules=[
    [/\bthe the\b/gi,'the'],[/\bthese results shows\b/gi,'these results show'],
    [/\bthis study demonstrate\b/gi,'this study demonstrates'],[/\bthe findings suggests\b/gi,'the findings suggest'],
    [/\bin order to\b/gi,'to'],[/\bdue to the fact that\b/gi,'because'],
    [/\bat the present time\b/gi,'now'],[/\ba large number of\b/gi,'many'],
    [/\bhas the ability to\b/gi,'can'],[/\bis able to\b/gi,'can'],
    [/\bmake use of\b/gi,'use'],[/\bon a daily basis\b/gi,'daily'],
    [/\bin the event that\b/gi,'if'],[/\bin spite of the fact that\b/gi,'although']
  ];
  function simplify(text){
    for(const [re,to] of rules)text=text.replace(re,m=>/^[A-Z]/.test(m)?to[0].toUpperCase()+to.slice(1):to);
    return text.replace(/ +([,.;!?])/g,'$1');
  }
  function passages(text,language='en'){
    const out=[],seg=typeof Intl.Segmenter==='function'?new Intl.Segmenter(language,{granularity:'sentence'}):null;
    let skipped=0,quote=false;
    for(const line of text.matchAll(/[^\r\n]+/g)){
      const raw=line[0];
      if(/^\s*(?:#+\s*|[\d.]+\s+)?(?:references|bibliography|works cited|संदर्भ|सन्दर्भ|మూలాలు|సూచనలు)\s*:?\s*$/i.test(raw))break;
      const quoted=quote||/["“”«»]/u.test(raw);
      if((raw.match(/["“”«»]/gu)||[]).length%2)quote=!quote;
      if(quoted||/^\s*(?:>|#{1,6} |[-*] )|[$\\={}<>]|\t/.test(raw)){
        skipped++;continue;
      }
      const sentences=seg?seg.segment(raw):[{segment:raw,index:0}];
      for(const {index,segment} of sentences){
        const before=segment.trim();
        if(!before)continue;
        if(before.length>900||/[\[\]]|\([^)]*\d{4}[^)]*\)|https?:|doi:|10\.\d{4,9}\/|‘.*?’/i.test(before)||
          (before.match(/[\p{L}\p{M}]+/gu)||[]).length<3){skipped++;continue}
        out.push({before,start:line.index+index+segment.indexOf(before)});
      }
    }
    return {out,skipped};
  }
  function safe(before,after){
    const facts=s=>JSON.stringify(s.match(/[-+]?\d+(?:[.,]\d+)*%?|\b(?:not|never|no|without|cannot)\b|[\[\]“”"\\$]/gi)||[]);
    return after.length>0&&after.length<=before.length*1.6&&after.length>=before.length*.5&&facts(before)===facts(after);
  }
  function apply(text,rows){
    let end=0;
    const output=[];
    for(const {before,after,start} of rows){
      if(start<end||text.slice(start,start+before.length)!==before||!safe(before,after))throw Error('Review the latest draft before applying changes.');
      output.push(text.slice(end,start),after);end=start+before.length;
    }
    return output.join('')+text.slice(end);
  }
  return {simplify,passages,safe,apply};
})();
if(typeof module!=='undefined')module.exports=PaperReview;
else (()=>{
  if(!document.querySelectorAll||!document.getElementById('paperStudio'))return;
  const paper=$('s'),method=$('batchMethod'),note=$('paperStatus'),box=$('suggestions'),bar=$('paperProgress');
  let revision=0,base='',edits=[],running=false;
  function updateCounts(){
    const n=(paper.value.match(/\S+/gu)||[]).length;
    const r=references.length+$('r').value.split(/^---[ \t]*\r?$/m).filter(v=>v.trim()).length;
    if(n&&$('draftStatus').textContent==='Add your paper to start a comparison.')$('draftStatus').textContent='';
    if(r&&$('refStatus').textContent.startsWith('Add a comparison source below'))$('refStatus').textContent='';
    $('paperSize').textContent=n.toLocaleString();$('sourceSize').textContent=r.toLocaleString();
    $('readyNote').textContent=!n?'Upload or paste a draft to get started.':!r?'Add a source for similarity, or revise your draft now.':'Ready to compare with '+r+' source'+(r===1?'':'s')+'.';
    $('reviewCount').textContent=n.toLocaleString()+' words';
  }
  $('toSource').onclick=()=>{$('reference').scrollIntoView();$('r').focus({preventScroll:true})};
  $('toModels').onclick=()=>{openTool('sourceEvidence',true);$('modelList').open=true;$('modelList').scrollIntoView()};
  for(const b of document.querySelectorAll('[data-review]'))b.onclick=()=>{
    if(!paper.value.trim()){window.showDesk('workspace');paper.focus();$('draftStatus').textContent='Upload your paper or paste text below to start.';return}
    window.showDesk('revise');$('paperStudio').scrollIntoView({block:'start'});
  };
  window.addEventListener('registry-ready',({detail:rows})=>{
    for(const m of rows)if(m.task==='edit'&&(privateServer||deviceModels&&m.browser)){
      method.add(new Option(m.name+(deviceModels?' · '+m.mb+' MB':' · Python'),String(m.id)));
    }
  });
  function state(busy){
    running=busy;$('stopReview').hidden=bar.hidden=!busy;
    method.disabled=$('startReview').disabled=busy;
  }
  function clear(){
    revision++;edits=[];note.textContent='';box.replaceChildren();$('batchBar').hidden=true;
    $('allChanges').checked=false;
    if(running&&deviceModels&&job?.box===note)stopModel();
    state(false);
  }
  for(const key of ['s','r','lang'])$(key).addEventListener('input',()=>{clear();updateCounts()});
  for(const key of ['removeRefs','attach','prior','example'])$(key).addEventListener('click',()=>queueMicrotask(()=>{clear();updateCounts()}));
  new MutationObserver(updateCounts).observe($('fileList'),{childList:true});
  updateCounts();
  method.onchange=()=>{
    clear();
    $('methodNote').textContent=method.value==='rules'?'English clarity rules run offline.':'First use downloads model files. Check technical terms, citations and claims. Large models can be slow on phones.';
  };
  $('stopReview').onclick=()=>{clear();note.textContent='Stopped. Your draft is unchanged.'};
  function selection(){
    const n=edits.filter(e=>e.check.checked).length;
    $('applyBatch').disabled=!n;
    $('applyBatch').textContent=n?'Apply '+n+' edit'+(n===1?'':'s'):'Apply selected edits';
    $('allChanges').checked=n===edits.length;$('allChanges').indeterminate=n>0&&n<edits.length;
  }
  $('allChanges').onchange=()=>{for(const e of edits)e.check.checked=$('allChanges').checked;selection()};
  function offer(row,after){
    const card=document.createElement('label'),check=document.createElement('input');
    check.type='checkbox';check.onchange=selection;
    const old=document.createElement('del'),updated=document.createElement('ins');
    old.textContent=row.before;updated.textContent=after;card.append(check,old,updated);
    box.append(card);edits.push({...row,after,check});
  }
  $('startReview').onclick=async()=>{
    clear();base=paper.value;
    if(!base.trim()){note.textContent='Add a draft in My paper first.';return}
    if($('lang').value!=='en'){note.textContent='Whole-paper suggestions are for English. Use the passage editor below for other languages.';return}
    const id=revision,model=method.value;
    state(true);
    try{
      const {out,skipped}=PaperReview.passages(base);
      let blocked=0;
      bar.max=out.length||1;bar.value=0;
      for(const [i,row] of out.entries()){
        if(id!==revision)return;
        note.textContent='Checking sentence '+(i+1)+' of '+out.length+'…';
        const text=row.before;
        let after;
        if(model==='rules'){
          after=PaperReview.simplify(text);
          if(i%100===0)await new Promise(resolve=>setTimeout(resolve,0));
        }else{
          const result=await(deviceModels?onDevice({text,model,edit:true},note):local('revise',{text,model}));
          after=result.text.trim();
        }
        if(id!==revision||paper.value!==base)return;
        bar.value=i+1;
        if(after===text)continue;
        if(PaperReview.safe(text,after))offer(row,after);
        else blocked++;
      }
      note.textContent=edits.length+' suggestions from '+out.length+' eligible sentences. '+skipped+' sections skipped. '+blocked+' potentially unsafe changes withheld.';
    }catch(e){if(id===revision)note.textContent='Review incomplete. '+e.message+' You can use the instant method instead.'}
    finally{if(id===revision){state(false);$('batchBar').hidden=!edits.length;selection()}}
  };
  $('applyBatch').onclick=async()=>{
    try{
      const chosen=edits.filter(e=>e.check.checked);
      await window.applyPaperReview(base,PaperReview.apply(base,chosen));
    }catch(e){note.textContent=e.message}
  };
})();
