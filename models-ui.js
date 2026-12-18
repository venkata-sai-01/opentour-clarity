(()=>{
  if(!document.querySelectorAll)return;
  const field=$('newWords'),preview=$('editPreview'),note=$('editNote'),accept=$('editAccept');
  const supported=deviceModels||privateServer;
  $('editorModels').hidden=!supported;
  $('distanceLabel').hidden=$('releaseModel').hidden=$('editCancel').hidden=!deviceModels;
  $('releaseModel').onclick=$('editCancel').onclick=stopModel;
  let registry=[],serial=0;
  function directory(){
    const filter=$('modelFilter').value.toLowerCase(),box=$('modelRows');
    box.replaceChildren();
    for(const m of registry){
      if(![m.name,m.id,m.task,m.repo].join(' ').toLowerCase().includes(filter))continue;
      const row=document.createElement('p'),link=document.createElement('a');
      link.href=m.id===66?'https://github.com/facebookresearch/LASER':'https://huggingface.co/'+m.repo;
      link.textContent=m.id+' · '+m.name;
      const where=m.browser?'Browser option':m.task==='classifier'?'Training required':'Private setup';
      row.append(link,' · '+where+' · '+m.task+' · '+m.license+(m.gated?' · access required':''));
      box.append(row);
    }
  }
  $('modelFilter').oninput=directory;
  fetch('./research-models.json').then(r=>r.json()).then(rows=>{
    registry=rows;
    for(const m of rows){
      if(!(deviceModels&&m.browser||privateServer))continue;
      if(m.task==='embed'||m.task==='laser'){
        if(m.id!==52)$('engine').add(new Option('Model · '+m.name,String(m.id)));
      }else if(m.task==='edit')$('editorChoice').add(new Option(m.name+' · '+m.license,String(m.id)));
    }
    $('editRun').disabled=!$('editorChoice').options.length;
    directory();
  }).catch(()=>{$('modelRows').textContent=note.textContent='Model list unavailable. Reload the site.';});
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
