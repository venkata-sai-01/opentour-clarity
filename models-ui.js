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
    }else if(['mask','summarize','translate','sentiment'].includes(task)){
      select=$('extraID');
    }else{
      openTool('discovery',true);select=$('engine');
    }
    select.value=m.id===52?'mini':String(m.id);
    select.dispatchEvent(new Event('input'));
    select.dispatchEvent(new Event('change'));
    select.focus();select.scrollIntoView({block:'center'});
  }
  const python=m=>Boolean(m.weightMB)||m.id===66;
  const labels={mask:'Missing word',summarize:'Summary',translate:'To English',sentiment:'Financial sentiment'};
  const codes={68:'es_XX',72:'spa_Latn',73:'es',74:'hin_Deva'};
  function compute(m){
    $('computePanel').hidden=false;
    $('computeName').textContent=m.name+' · select ID '+m.id;
    const details=[m.weightMB?'About '+(m.weightMB/1000).toFixed(2)+' GB of Python weights. Allow extra disk space and memory.':'The language determines the download size.'];
    if(m.runtime==='onnx')details.push('Select CPU for the ONNX runner.');
    if(m.gated)details.push('Requires publisher access.');
    if(m.customCode)details.push('Review the pinned Python implementation before enabling it.');
    if(m.id===66||m.id===229||m.id===74)details.push('Additional toolkit required. See setup instructions.');
    $('computeInfo').textContent=details.join(' ');
    $('computeName').focus();
    $('computePanel').scrollIntoView({block:'center'});
  }
  function directory(){
    const filter=$('modelFilter').value.toLowerCase(),box=$('modelRows');
    box.replaceChildren();
    $('computePanel').hidden=true;
    const whereFilter=$('modelWhere').value;
    for(const m of registry){
      if(![m.name,m.id,m.task,m.browserTask||'',m.repo].join(' ').toLowerCase().includes(filter))continue;
      if(whereFilter==='browser'&&!m.browser||whereFilter==='compute'&&!python(m)||whereFilter==='private'&&m.browser)continue;
      const row=document.createElement('p'),link=document.createElement('a');
      link.href=m.id===66?'https://github.com/facebookresearch/LASER':'https://huggingface.co/'+m.repo;
      link.textContent=m.id+' · '+m.name;
      const where=privateServer?'Local Python':m.browser?'Browser option':'Private runner';
      const size=m.weightMB&&(privateServer||!m.browser)?' · ~'+(m.weightMB>1000?(m.weightMB/1000).toFixed(1)+' GB':m.weightMB+' MB'):'';
      row.append(link,' · '+where+' · '+(privateServer?m.task:(m.browserTask||m.task))+' · '+m.license+size+(m.gated?' · access required':''));
      if(m.browser&&deviceModels){
        const use=document.createElement('button');use.textContent='Use · '+m.mb+' MB';
        use.onclick=()=>selectModel(m);row.append(' ',use);
      }else if(privateServer&&m.task!=='classifier'){
        const use=document.createElement('button');use.textContent='Open runner';
        use.onclick=()=>{$('runnerID').value=String(m.id);$('runnerID').onchange();$('runnerInput').focus()};
        row.append(' ',use);
      }
      if(python(m)&&!privateServer){
        const button=document.createElement('button');button.textContent='Compute options';
        button.onclick=()=>compute(m);row.append(' ',button);
      }
      box.append(row);
    }
    $('modelCount').textContent=box.children.length+' of '+registry.length+' models';
  }
  $('modelWhere').onchange=directory;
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
      if(deviceModels&&labels[m.browserTask||m.task]){
        $('extraID').add(new Option(m.name+' · '+labels[m.browserTask||m.task],String(m.id)));
      }else if(m.task==='classifier'&&deviceModels&&m.browser){
        $('writingChoice').add(new Option(m.name+' · HC3 pilot · '+m.mb+' MB',String(m.id)));
      }else if(m.task==='embed'||m.task==='laser'){
        if(m.id!==52)$('engine').add(new Option(m.name+(m.mb&&deviceModels?' · '+m.mb+' MB':''),String(m.id)));
      }else if(m.task==='edit')$('editorChoice').add(new Option(m.name+(m.mb&&deviceModels?' · '+m.mb+' MB':'')+' · '+m.license,String(m.id)));
    }
    $('editRun').disabled=!$('editorChoice').options.length;
    if(deviceModels)$('extraID').onchange();
    if(privateServer)$('runnerID').onchange();
    directory();
    const showDirectory=()=>{if(location.hash==='#models'&&!$('classroom'))$('toModels').click()};
    showDirectory();
    window.addEventListener('hashchange',showDirectory);
    window.dispatchEvent(new CustomEvent('registry-ready',{detail:rows}));
  }).catch(()=>{$('modelRows').textContent=note.textContent='Model list unavailable. Reload the site.';});
  const extra=()=>registry.find(m=>String(m.id)===$('extraID').value);
  $('extraID').onchange=()=>{
    const m=extra();
    if(!m)return;
    $('extraResult').textContent='';
    $('extraLang').hidden=m.task!=='translate';
    $('extraCode').value=codes[m.id]||'';
    const hints={
      summarize:'Enter a short passage for a summary.',
      mask:'Type one sentence with [MASK] in place of a word. Results are token suggestions.',
      sentiment:'Enter a financial sentence to estimate positive, neutral or negative sentiment.',
      translate:'Translate a short passage into English. The default source is Spanish. '+({
        68:'Use hi_IN for Hindi or te_IN for Telugu.',72:'Use hin_Deva for Hindi or tel_Telu for Telugu.',73:'Use hi for Hindi or fr for French.'
      })[m.id]
    };
    $('extraHint').textContent=hints[m.browserTask||m.task]+' First use downloads about '+m.mb+' MB.';
  };
  $('extraStop').onclick=stopModel;
  $('extraAction').onclick=async()=>{
    const m=extra(),model=$('extraID').value,text=$('extraInput').value.trim(),target=$('extraResult');
    const mask=m?.browserTask==='mask',source=$('extraCode').value.trim();
    if(!m||!text||mask&&text.split('[MASK]').length!==2||m.task==='translate'&&!source){target.textContent='Check your input above.';return}
    $('extraAction').disabled=true;
    try{
      target.textContent='Running on your device…';
      const r=await onDevice({model,text,mask,edit:true,source,experiment:!mask&&model!=='53'},target);
      target.textContent=model===$('extraID').value&&text===$('extraInput').value.trim()&&source===$('extraCode').value.trim()?(mask?r.suggestions.join(' · '):r.text):'Input changed. Run again.';
    }catch(e){target.textContent=e.message}
    finally{$('extraAction').disabled=false}
  };
  $('checkPrivate').onclick=async()=>{
    if(!privateServer)return;
    const box=$('runnerResult');
    box.textContent='Checking the selected device…';
    try{
      const info=await local('model-check',{model:$('runnerID').value,mode:$('runnerMode').value});
      box.textContent=info.status+' · No inference performed.';
    }catch(e){box.textContent=e.message}
  };
  $('runnerID').onchange=()=>{
    const m=registry.find(x=>x.id===Number($('runnerID').value));
    $('runnerMode').querySelector('[value="4bit"]').disabled=![20,21,23,24,211,212,228,233,234].includes(m.id);
    $('runnerMode').querySelector('[value="cuda"]').disabled=[30,66,229].includes(m.id);
    if($('runnerMode').selectedOptions[0]?.disabled)$('runnerMode').value='cpu';
    $('runnerLang').hidden=m.task!=='translate';
    $('runnerCode').value=codes[m.id]||'';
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
      const result=await local('model-run',{mode:$('runnerMode').value,model:$('runnerID').value,text:$('runnerInput').value,source:$('runnerCode').value.trim()});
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
