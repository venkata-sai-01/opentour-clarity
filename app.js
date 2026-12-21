const $ = id => document.getElementById(id);
let report, reviewState, references = [];
const names = new Intl.DisplayNames(['en'],{type:'language'});
function populate(id,codes) {
  for (const code of [...codes].sort((a,b)=>names.of(a).localeCompare(names.of(b)))) {
    $(id).add(new Option(names.of(code)+' ('+code+')',code));
  }
  $(id).value = 'en';
}
populate('lang',languages);
populate('aiLang',aiLanguages);
let version = 0,checkedWriting=null;
function reset(message='Run a new comparison to update your report.') {
  version++;
  if(running)cancelComparison();
  $('position').textContent='0 / 0';
  $('score').className='';$('bar').className='';
  report = reviewState = null;
  window.reviewTools?.clear();
  $('reviewBar').hidden=$('skipHit').hidden=true;
  $('reportTitle').textContent = $('status').textContent = '';
  if($('s').value!==checkedWriting){
    $('signal').textContent='';$('writingMeter').hidden=true;
    $('segments').replaceChildren();
  }
  $('detail').textContent = message;
  $('score').textContent = '—';
  $('bar').value = 0;
  $('sources').replaceChildren();
  $('passages').replaceChildren();$('categories').replaceChildren();
  $('save').disabled = true;
  window.deskUpdate?.();
}
for (const key of ['s','r','quotes','length','lang','mode','title','bib','autoScan','abstract','template','overlaps','small']) $(key).oninput = () => reset();
let running=null;
function cancelComparison(){
  if(running){running.worker.terminate();running.resolve(null);running=null;}
  $('cancelCheck').hidden=true;
  $('check').disabled=false;
}
$('cancelCheck').onclick=()=>reset('Comparison cancelled.');
function compareLarge(args){
  return new Promise((resolve,reject)=>{
    const worker=new Worker('compare-worker.js');
    running={worker,resolve};
    $('cancelCheck').hidden=false;$('check').disabled=true;
    $('status').textContent='Comparing passages…';
    const finish=()=>{worker.terminate();running=null;$('cancelCheck').hidden=true;$('check').disabled=false;};
    worker.onmessage=({data})=>{finish();if(data.error)reject(Error(data.error));else resolve(data.result);};
    worker.onerror=()=>{finish();reject(Error('Comparison unavailable. Split a large file into chapters or retry online.'));};
    worker.postMessage(args);
  });
}
const percent = x => x.toFixed(1)+'%';

async function local(route,payload) {
  if(route==='extract'&&$('classroom')&&location.hostname==='127.0.0.1'){
    if(!confirm('Send this file to your local classroom server for extraction?'))throw Error('Cancelled');
    const res=await fetch('/room/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'extract',...payload})});
    const data=await res.json();
    if(!res.ok)throw Error(data.detail||'Import unavailable');
    return data;
  }
  if(route==='coach'&&$('classroom')){
    if(!confirm('Send this text to the classroom server and its Ollama instance for coaching?'))throw Error('Cancelled');
    const res=await fetch('/room/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'coach',text:payload.text,question:payload.question,history:payload.history})});
    const data=await res.json();
    if(!res.ok)throw Error(data.detail||'Coaching unavailable');
    return data;
  }
  if (!['127.0.0.1','localhost'].includes(location.hostname) || location.port!=='8765')
    throw Error('Run python local/server.py and open http://127.0.0.1:8765 for this tool.');
  const response = await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
$('mode').onchange = () => {
  $('modeNote').textContent = $('mode').value==='english'
    ? 'Select your draft language and add English sources. Highlights refer to the English translation. Requires browser translation or the local model.'
    : 'Compare against sources in the draft language.';
};
async function translate(text,lang) {
  if (lang==='en') throw Error('Choose the original draft language first.');
  const options={sourceLanguage:lang,targetLanguage:'en'};
  if (globalThis.Translator && await Translator.availability(options)!=='unavailable') {
    const translator=await Translator.create(options);
    try { return await translator.translate(text); }
    finally { translator.destroy(); }
  }
  if (!translated.includes(lang)) throw Error('No translator available for this language on this device.');
  return (await local('translate',{text,lang})).text;
}
$('check').onclick = async () => {
  reset();
  const request=version, n=Number($('length').value);
  const entries = [...$('r').value.split(/^---[ \t]*\r?$/m).filter(x=>x.trim()).map((text,i)=>({name:'Source '+(i+1),text})), ...references];
  const refs=entries.map(x=>x.text);
  const originalLang=$('lang').value, english=$('mode').value==='english';
  const lang=english?'en':originalLang;
  let s=$('s').value;
  if (!s.trim() || (!$('autoScan').checked && !refs.length)) {
    const missing=s.trim()?'Add a comparison source below or use Revise to edit without sources.':'Add your paper to start a comparison.';
    $(s.trim()?'refStatus':'draftStatus').textContent=missing;
    $(s.trim()?'r':'s').focus?.();
    $('status').textContent='Add your draft and a source of at least '+n+' words.';
    return;
  }
  if (english) {
    $('status').textContent='Translating to English…';
    $('check').disabled=true;
    try { s=await translate(s,originalLang); }
    catch(e){ if (request===version) $('status').textContent=e.message; return; }
    finally { $('check').disabled=false; }
    if (request!==version) return;
  }
  $('status').textContent='';
  if ($('autoScan').checked) {
    try {
      const {rows}=await local('scan',{lang,text:s,n});
      if(request!==version) return;
      for (const row of rows) {
        entries.push({name:row.title,url:row.url,text:row.body});
        refs.push(row.body);
      }
      $('status').textContent=rows.length+' local candidates checked (maximum 24).';
    } catch(e){$('status').textContent=e.message;return;}
  }
  const volume=refs.reduce((v,x)=>v+x.length,s.length);
  if(s.length>1000000||volume>3500000||refs.length>50){
    $('status').textContent='Compare a smaller selection. Use up to 1 million draft characters and 50 sources, with 3.5 million characters combined.';return;
  }
  if(!refs.length||(volume<50000&&!refs.some(x=>tokens(x,lang).length>=n))) {
    $('status').textContent='No comparable sources found. Add a reference or change the filters.';
    $('r').focus?.();
    return;
  }
  const args=[s,refs,n,$('quotes').checked,lang,$('bib').checked,{abstract:$('abstract').checked,template:$('template').value,small:$('small').checked}];
  let result;
  try{
    result=volume>50000&&typeof Worker!=='undefined'&&location.protocol!=='file:'?await compareLarge(args):compare(...args);
  }catch(e){$('status').textContent=e.message;return;}
  if(!result||request!==version)return;
  $('status').textContent=result.sources.length===1?'1 source checked.':result.sources.length+' sources checked.';
  if(result.spans.length>4000){$('status').textContent='Over 4,000 separate highlights. Increase the minimum phrase length or split the paper.';return;}
  if (result.total<n) {
    $('status').textContent='Use at least '+n+' eligible words in your draft.';
    $('s').focus?.();
    return;
  }
  reviewState={base:result,entries,s,originalLang,english,offSources:new Set(),offSpans:new Set()};
  renderReview();
  if (typeof window.showDesk==='function') window.showDesk('report');
  $('similarityReportHeading').focus?.();
};

function renderReview(selected=0,focusSource=null){
  const {base,entries,s,originalLang,english,offSources,offSpans}=reviewState;
  const result=reviewMatches(base,offSources,offSpans);
  const active=entries.length-offSources.size;
  $('sources').replaceChildren();
  $('passages').replaceChildren();
  $('categories').replaceChildren();
  $('showSources').click();
  $('position').textContent='0 / 0';
  $('reviewBar').hidden=false;
  $('skipHit').hidden=!result.spans.length;
  $('coverage').textContent=active+' of '+entries.length+' sources included';
  const unique=result.matched-result.shared;
  const bars=$('breakdown').children;
  if(bars.length){
    bars[0].style.width=(100*unique/result.total)+'%';
    bars[1].style.width=(100*result.shared/result.total)+'%';
  }
  $('uniqueCount').textContent=unique+' words · one source';
  $('sharedCount').textContent=result.shared+' words · multiple sources';
  $('otherCount').textContent=(result.total-result.matched)+' words · unmatched';
  $('restoreReview').disabled=!(offSpans.size||offSources.size);
  $('changes').textContent=$('restoreReview').disabled?'':
    'Before review '+percent(base.score)+' · '+offSources.size+' sources and '+offSpans.size+' highlights excluded.';
  $('reportTitle').textContent=[$('title').value,english?'English translation':''].filter(Boolean).join(' · ');
  $('score').className=$('bar').className=scoreBand(result.score);
  $('score').textContent=result.score>0&&result.score<0.1?'<0.1%':percent(result.score);
  $('bar').value = result.score;
  $('detail').textContent = result.matched+' of '+result.total+' eligible words matched. '+result.excluded+' excluded.'+(result.ignored?' '+result.ignored+' short matches ignored.':'');
  result.sources.forEach((item,i)=>{
    item.name=entries[i].name;
    const row=document.createElement('source-metric');
    row.id='source-'+i;row.tabIndex=-1;
    if(item.included)row.show((i+1)+'. '+item.name,item);
    else {
      row.className='mutedSource';
      const heading=document.createElement('strong');
      heading.textContent=(i+1)+'. '+item.name+' · Excluded';
      row.append(heading);
    }
    const toggle=document.createElement('button');
    toggle.id='toggleSource-'+i;
    toggle.textContent=item.included?'Exclude source':'Restore source';
    toggle.disabled=item.included&&active===1;
    toggle.setAttribute?.('aria-label',toggle.textContent+' '+(i+1));
    if(toggle.disabled)toggle.title='Keep at least one source selected.';
    toggle.onclick=()=>{
      if(item.included)offSources.add(i);
      else offSources.delete(i);
      renderReview(0,i);
    };
    row.append(toggle);
    if (/^https?:\/\//i.test(entries[i].url||'')) {
      const link=document.createElement('a');
      link.href=item.url=entries[i].url;
      link.rel='noopener noreferrer';
      link.target='_blank';
      link.textContent='Open source ↗';
      row.append(link);
    }
    const excerpt=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='View comparison text';
    excerpt.append(summary,entries[i].text);
    row.append(excerpt);
    $('sources').append(row);
  });
  let pos = 0;
  for (const [k,[start,end]] of result.spans.entries()) {
    const mark = document.createElement('mark');
    mark.textContent = s.slice(start,end);
    mark.id='match-'+k;mark.tabIndex=0;
    if(result.attribution[k].length>1)mark.className='sharedMatch';
    mark.onclick=()=>{jumpTo(k,false);if(typeof matchMedia==='function'&&matchMedia('(max-width:800px)').matches)$('source-'+result.attribution[k][0]).focus();};
    mark.onkeydown=e=>{if(e.key==='Enter')mark.onclick();};
    $('passages').append(s.slice(pos,start),mark);
    const ids=result.attribution[k];
    const item=document.createElement('li');
    const group=typeof window.matchCue==='function'?window.matchCue(s,start,end):'Match';
    if(item.dataset)item.dataset.cue=group;
    item.textContent=group+' · '+(ids.length>1?'Multiple sources':'Single source')+' · '+mark.textContent.slice(0,120);
    item.tabIndex=0;item.onclick=()=>jumpTo(k);item.onkeydown=e=>{if(e.key==='Enter')jumpTo(k);};
    $('categories').append(item);
    for(const i of ($('overlaps').checked?ids:ids.slice(0,1))){
      const cite=document.createElement('a');
      cite.href='#source-'+i;
      cite.textContent='['+(i+1)+']';
      $('passages').append(cite);
    }
    pos = end;
  }
  $('passages').append(s.slice(pos));
  report = {...result,excludeAbstract:!!$('abstract').checked,hasTemplate:!!$('template').value.trim(),originalLang,translatedToEnglish:english,submission:s};
  window.reviewTools?.render();
  $('save').disabled = false;
  if(result.spans.length)jumpTo(Math.min(selected,result.spans.length-1),false);
  window.deskUpdate?.();
  window.researchAudit?.();
  if(focusSource!==null)$('toggleSource-'+focusSource)?.focus?.();
}
$('skipHit').onclick=()=>{
  if(!report?.spans.length)return;
  reviewState.offSpans.add(report.originalIds[hit]);
  renderReview(hit);
};
$('restoreReview').onclick=()=>{
  if(!reviewState)return;
  reviewState.offSources.clear();
  reviewState.offSpans.clear();
  renderReview();
};
$('save').onclick = () => {
  if (!report) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({...report,title:$('title').value,feedback:$('feedback').value},null,2)],{type:'application/json'}));
  a.download = 'similarity-report.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('download').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([$('s').value], {type:'text/plain'}));
  a.download = 'draft.txt';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('example').onclick = () => {
  if (($('s').value || $('r').value || references.length) && !confirm('Replace the draft and sources with an example?')) return;
  $('clearHistory').click();
  $('r').value='Urban trees cool nearby streets by providing shade and reducing heat.';
  $('s').value='Urban trees cool nearby streets by providing shade. Our study also measures humidity at noon.';
  const demo=$('demoLang').value||'en';
  if(demo==='te'){
    $('r').value='పట్టణాల్లో చెట్లు నీడను అందించి వీధులను చల్లగా ఉంచుతాయి.';
    $('s').value='పట్టణాల్లో చెట్లు నీడను అందించి వీధులను చల్లగా ఉంచుతాయి. మా బృందం మధ్యాహ్నం ఉష్ణోగ్రతలను కొలిచింది.';
  }else if(demo==='es'){
    $('r').value='Los árboles dan sombra y refrescan las calles de la ciudad.';
    $('s').value='Los árboles dan sombra y refrescan las calles de la ciudad. Nuestro equipo midió la temperatura al mediodía.';
  }else if(demo==='pt'){
    $('r').value='As árvores fazem sombra e refrescam as ruas da cidade.';
    $('s').value='As árvores fazem sombra e refrescam as ruas da cidade. Nossa equipe mediu a temperatura ao meio-dia.';
  }else if(demo==='hi'){
    $('r').value='शहरों में पेड़ छाया देकर सड़कों को ठंडा रखते हैं।';
    $('s').value='शहरों में पेड़ छाया देकर सड़कों को ठंडा रखते हैं। हमारी टीम ने दोपहर में तापमान मापा।';
  }
  const campus=demo==='campus';
  $('lang').value=campus?'en':demo;
  $('length').value=campus?'8':'5';
  $('abstract').checked=$('bib').checked=$('quotes').checked=false;
  $('overlaps').checked=true;
  $('small').checked=$('autoScan').checked=false;
  $('title').value='Urban shade';$('template').value='';
  $('mode').value='same';
  $('mode').onchange();
  $('rf').value=$('sf').value=$('fileList').textContent='';
  references=[];
  if(demo==='thousand'){
    const w=Array.from({length:1000},(_,i)=>'term'+(i+1));
    $('lang').value='en';$('length').value='4';
    $('s').value=w.join(' ');$('r').value='';
    $('title').value='1,000-word example · synthetic sources';
    references=[['Website A',0,120],['Research paper B',200,280],['Student paper C',400,450]]
      .map(([name,a,b])=>({name,text:w.slice(a,b).join(' ')}));
    $('fileList').textContent=references.map(x=>x.name).join(' · ');
  }
  if(campus){
    $('title').value='Campus walk';
    $('s').value="A cooler walk across campus\n\nI mapped the route from the library to the bus stop at noon. The shaded stretch felt cooler, even near the busy gate.\n\nTrees reduce surface temperatures by blocking direct sunlight from reaching the pavement. I found the biggest difference beside the library. Our field notes add that “a shaded bench can make the wait more comfortable for commuters.”\n\nNext week I will repeat the walk after sunset to compare the two routes.\n\nReferences\nCampus field notes on shade and pedestrian comfort in summer.";
    $('r').value='';
    references=[
      {
            "name": "Campus field notes",
            "text": "Trees reduce surface temperatures by blocking direct sunlight from reaching the pavement. Measure at noon. Campus field notes on shade and pedestrian comfort in summer."
      },
      {
            "name": "Commute diary",
            "text": "I noticed that a shaded bench can make the wait more comfortable for commuters."
      },
      {
            "name": "Lecture notes",
            "text": "By blocking direct sunlight from reaching the pavement, trees help keep streets cool."
      }
];
    $('fileList').textContent=references.map(x=>x.name).join(' · ');
  }
  $('s').dispatchEvent(new Event('input'));
  $('check').click();
};
$('search').onclick=()=>findSources(false);
$('discover').onclick=()=>findSources(true);
async function findSources(external){
  const box=$(external?'found':'library');
  box.textContent='Searching…';
  try {
    const lang=$('mode').value==='english'?'en':$('lang').value;
    const data=external
      ?await publishedSources($('topic').value,$('provider').value)
      :await local('search',{query:$('query').value,lang});
    box.textContent=data.notice||(data.rows.length?'':'No matching sources.');
    for (const row of data.rows) {
      const button=document.createElement('button');
      button.textContent='Add '+(row.category||row.kind)+' · '+row.title;
      button.onclick=()=>{
        references.push({name:(row.category?row.category+' · ':'')+row.title,url:row.url,text:row.body});
        $('fileList').textContent=references.map(r=>r.name).join(' · ');
        button.disabled=true;
        $('r').dispatchEvent(new Event('input'));
      };
      box.append(button);
    }
  } catch(e){box.textContent=e.message;}
};
$('manuscript').onclick=()=>{
  for(const id of ['quotes','abstract','bib','overlaps'])$(id).checked=true;
  $('length').value='8';reset('Manuscript settings applied. Add references and check similarity.');
};
$('aiLang').onchange=$('para').onchange=$('pretrained').onchange=()=>{
  $('segments').replaceChildren();
  $('pretrained').disabled=$('aiLang').value!=='en'||$('para').checked||$('useCustom').checked;
  if($('pretrained').disabled)$('pretrained').checked=false;
  $('signal').textContent='';
  $('para').disabled=$('aiLang').value!=='en';
  if ($('para').disabled) $('para').checked=false;
  version++;
};
$('ai').onclick=async()=>{
  const lang=$('aiLang').value, request=version, draft=$('s').value;
  const model=$('writingChoice').value||'ai';
  const current=()=>deviceModels?draft===$('s').value&&model===($('writingChoice').value||'ai'):request===version;
  checkedWriting=null;$('writingMeter').hidden=true;
  $('ai').disabled=true;
  $('segments').replaceChildren();$('signal').textContent='Checking local model…';
  try {
    const data=deviceModels?await onDevice({model,classify:true,text:$('s').value},$('signal')):await local('classify',{lang,text:$('s').value,paraphrase:$('para').checked,baseline:$('pretrained').checked,custom:$('useCustom').checked});
    if(!current())return;
    checkedWriting=draft;
    for(const part of data.sentences){
      const row=document.createElement('li');
      if(deviceModels){
        const title=document.createElement('strong'),passage=document.createElement('p');
        title.textContent='Characters '+(part.start+1)+'–'+part.end+' · signal '+part.score.toFixed(3);
        passage.textContent=part.text;
        row.append(title,passage);
      }else row.textContent=(part.score==null?'Skipped':part.score.toFixed(3))+' · '+part.text;
      $('segments').append(row);
    }
    if(deviceModels){
      $('writingMeter').hidden=false;
      $('writingBar').value=data.mean;
      $('writingValue').textContent=data.mean.toFixed(3)+' / 1';
      $('signal').textContent=data.label+' · mean signal '+data.mean.toFixed(3)+' / 1 · '+data.assessed.toLocaleString()+' of '+data.total.toLocaleString()+' characters analyzed.'+(data.assessed<data.total?' Sampled passages only.':'')+' This score cannot establish authorship.';
      return;
    }
    $('signal').textContent=data.label+' · '+data.assessed+' of '+data.total+' characters assessed. '+percent(data.flagged*100)+' crossed the 0.5 threshold. This does not measure the share written by AI. '+(data.validation==null?'No local validation.':'Held-out balanced accuracy '+percent(data.validation*100)+'.');
  } catch(e){if(current())$('signal').textContent=e.message;}
  finally{$('ai').disabled=false;}
};
$('detect').onclick=async()=>{
  const text=$('s').value, current=version;
  if (!text.trim()) { $('status').textContent='Add a draft before identifying its language.'; return; }
  try {
    let lang;
    if (globalThis.LanguageDetector && await LanguageDetector.availability()!=='unavailable') {
      const detector=await LanguageDetector.create();
      try { lang=(await detector.detect(text))[0]?.detectedLanguage?.split('-')[0]; }
      finally { detector.destroy(); }
    } else lang=(await local('detect',{text})).lang;
    if (current!==version) return;
    if (!languages.includes(lang)) throw Error('Choose the draft language manually.');
    $('lang').value=lang;
    $('lang').dispatchEvent(new Event('input'));
    $('lang').dispatchEvent(new Event('change'));
    $('status').textContent='Suggested '+names.of(lang)+'. Check the selection before comparing.';
  } catch(e) { $('status').textContent=e.message; }
};
