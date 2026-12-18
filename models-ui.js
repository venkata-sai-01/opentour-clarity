(()=>{
  if(!document.querySelectorAll)return;
  const field=$('newWords'),preview=$('editPreview'),note=$('editNote'),accept=$('editAccept');
  const supported=deviceModels||privateServer;
  $('editorModels').hidden=!supported;
  $('distanceLabel').hidden=$('releaseModel').hidden=$('editCancel').hidden=!deviceModels;
  $('releaseModel').onclick=$('editCancel').onclick=stopModel;
  let registry=[],serial=0;
  function selectModel(m){
    const task=m.browserTask||m.task;
    let select;
    if(m.task==='edit'){
      window.showDesk('revise');select=$('batchMethod');
    }else if(task==='classifier'){
      openTool('lab',true);select=$('writingChoice');
    }else if(task==='mask'||task==='summarize'){
      select=$('extraID');
    }else{
      openTool('discovery',true);select=$('engine');
    }
    select.value=m.id===52?'mini':String(m.id);
    select.dispatchEvent(new Event('input'));
    select.dispatchEvent(new Event('change'));
    select.focus();select.scrollIntoView({block:'center'});
  }
  function directory(){
    const filter=$('modelFilter').value.toLowerCase(),box=$('modelRows');
    box.replaceChildren();
    for(const m of registry){
      if(![m.name,m.id,m.task,m.browserTask||'',m.repo].join(' ').toLowerCase().includes(filter))continue;
      const row=document.createElement('p'),link=document.createElement('a');
      link.href=m.id===66?'https://github.com/facebookresearch/LASER':'https://huggingface.co/'+m.repo;
      link.textContent=m.id+' · '+m.name;
      const where=m.browser?'Browser option':'Private runner';
      const size=m.weightMB?' · ~'+(m.weightMB>1000?(m.weightMB/1000).toFixed(1)+' GB':m.weightMB+' MB'):'';
      row.append(link,' · '+where+' · '+(m.browserTask||m.task)+' · '+m.license+size+(m.gated?' · access required':''));
      if(m.browser&&deviceModels){
        const use=document.createElement('button');use.textContent='Use · '+m.mb+' MB';
        use.onclick=()=>selectModel(m);row.append(' ',use);
      }else if(privateServer&&m.task!=='classifier'){
        const use=document.createElement('button');use.textContent='Open runner';
        use.onclick=()=>{$('runnerID').value=String(m.id);$('runnerID').onchange();$('runnerInput').focus()};
        row.append(' ',use);
      }
      box.append(row);
    }
  }
  $('modelFilter').oninput=directory;
  $('writingPicker').hidden=!deviceModels;
  $('writingChoice').onchange=()=>{
    $('writingMeter').hidden=true;$('segments').replaceChildren();$('signal').textContent='';
    $('pilotText').hidden=$('writingChoice').value==='ai';
  };
  fetch('./research-models.json').then(r=>r.json()).then(rows=>{
    registry=rows;
    $('privateRun').hidden=!privateServer;
    $('extraRun').hidden=!deviceModels;
    for(const m of rows){
      if(!(deviceModels&&m.browser||privateServer))continue;
      if(privateServer&&m.task!=='classifier')$('runnerID').add(new Option(m.name+' · '+m.task,String(m.id)));
      if(deviceModels&&(m.browserTask==='mask'||m.task==='summarize')){
        $('extraID').add(new Option(m.name+' · '+(m.browserTask==='mask'?'Missing word':'Summary'),String(m.id)));
      }else if(m.task==='classifier'&&deviceModels&&m.browser){
        $('writingChoice').add(new Option(m.name+' · HC3 pilot · '+m.mb+' MB',String(m.id)));
      }else if(m.task==='embed'||m.task==='laser'){
        if(m.id!==52)$('engine').add(new Option(m.name+(m.mb&&deviceModels?' · '+m.mb+' MB':''),String(m.id)));
      }else if(m.task==='edit')$('editorChoice').add(new Option(m.name+(m.mb&&deviceModels?' · '+m.mb+' MB':'')+' · '+m.license,String(m.id)));
    }
    $('editRun').disabled=!$('editorChoice').options.length;
    if(deviceModels)$('extraID').onchange();
    if(privateServer)$('runnerID').onchange();
    directory();window.dispatchEvent(new CustomEvent('registry-ready',{detail:rows}));
  }).catch(()=>{$('modelRows').textContent=note.textContent='Model list unavailable. Reload the site.';});
  $('extraID').onchange=()=>{
    $('extraResult').textContent='';
    $('extraHint').textContent=$('extraID').value==='53'?'Enter a short passage for a summary.':'Type one sentence with [MASK] in place of a word. Results are token suggestions.';
  };
  $('extraStop').onclick=stopModel;
  $('extraAction').onclick=async()=>{
    const model=$('extraID').value,text=$('extraInput').value.trim(),target=$('extraResult'),mask=model!=='53';
    if(!text||mask&&text.split('[MASK]').length!==2){target.textContent='Check your input above.';return}
    $('extraAction').disabled=true;
    try{
      target.textContent='Running on your device…';
      const r=await onDevice({model,text,mask,edit:true},target);
      target.textContent=model===$('extraID').value&&text===$('extraInput').value.trim()?(mask?r.suggestions.join(' · '):r.text):'Input changed. Run again.';
    }catch(e){target.textContent=e.message}
    finally{$('extraAction').disabled=false}
  };
  $('runnerID').onchange=()=>{
    const m=registry.find(x=>x.id===Number($('runnerID').value));
    $('runnerLang').hidden=m.task!=='translate';
    $('runnerInput').placeholder=['embed','laser'].includes(m.task)?'Two passages separated by --- on its own line':'Enter one passage';
    $('runnerResult').textContent=m.gated?'Requires access from the publisher.':m.customCode?'Requires operator review of the pinned Python code.':'The first download can take several minutes or more.';
  };
  $('runPrivate').onclick=async()=>{
    const btn=$('runPrivate'),out=$('runnerResult');
    if(!privateServer)return;
    const selected=registry.find(m=>String(m.id)===$('runnerID').value);
    if(selected.weightMB>1000&&!confirm('This model has about '+(selected.weightMB/1000).toFixed(1)+' GB of weights. Download missing files and run it on this computer?'))return;
    btn.disabled=true;out.textContent='Running on the local Python service…';
    try{
      const result=await local('model-run',{model:$('runnerID').value,text:$('runnerInput').value,source:$('runnerCode').value.trim()});
      out.textContent=Object.entries(result).map(([k,v])=>k+' · '+v).join(' ');
    }catch(e){out.textContent=e.message}
    finally{btn.disabled=false}
  };
  function reset(){
    serial++;preview.hidden=accept.hidden=true;
    note.textContent=preview.textContent='';
  }
  for(const key of ['newWords','editorChoice','s'])$(key).addEventListener('input',reset);
  for(const key of ['simplify','attribute','quoteSource'])$(key).addEventListener('click',reset);
  const protectedParts=s=>JSON.stringify(s.match(/\[[^\]]+\]|\([^()]*\d{4}[^()]*\)|\$[^$]+\$|https?:\/\/\S+|\d+(?:[.,]\d+)*%?/gu)||[]);
  $('editRun').onclick=async()=>{
    reset();
    const current=serial,text=field.value,model=$('editorChoice').value;
    if(!text.trim()||text.length>900){note.textContent='Use 1–900 characters.';return;}
    $('editRun').disabled=true;
    note.textContent='Preparing suggestion…';
    try{
      const result=await(deviceModels?onDevice({text,model,edit:true},note):local('revise',{text,model}));
      if(serial!==current||text!==field.value)return;
      if(!result.text||result.text===text.trim()){note.textContent='No change suggested.';return;}
      preview.textContent=result.text;preview.hidden=false;
      if(protectedParts(text)!==protectedParts(result.text)){
        note.textContent='A number, formula, link or citation changed. Check the original and edit manually.';return;
      }
      note.textContent='Check meaning, names, quotations and citations before accepting.';
      accept.hidden=false;
      accept.onclick=()=>{
        if(serial!==current||field.value!==text)return reset();
        field.value=result.text;field.dispatchEvent(new Event('input'));field.focus();
      };
    }catch(e){if(current===serial)note.textContent=e.message;}
    finally{$('editRun').disabled=false;}
  };
})();
