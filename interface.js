function openTool(id,scroll=false){
  if(!document.querySelectorAll)return;
  if(scroll&&$('extras').hidden)window.showDesk?.('extras');
  if(document.body.classList.contains('quick'))$('viewMode').click();
  for(const btn of document.querySelectorAll('[data-panel]')){
    const on=btn.dataset.panel===id;
    $(btn.dataset.panel).hidden=!on;
    btn.setAttribute('aria-pressed',String(on));
  }
  if(scroll)$('extras').scrollIntoView({block:'start'});
}
for(const item of document.querySelectorAll?.('[data-panel]')||[])item.onclick=()=>openTool(item.dataset.panel);
openTool('discovery');
if(document.body&&!['localhost','127.0.0.1'].includes(location.hostname))document.body.classList.add('hosted');
let hit=0,typingTimer,relatedTimer;
function jumpTo(index,scroll=true){
  if(!report?.spans.length)return;
  hit=(index+report.spans.length)%report.spans.length;
  $('position').textContent=(hit+1)+' / '+report.spans.length;
  if(!document.querySelectorAll)return;
  $('showSources').click();
  document.querySelectorAll('mark.current,source-metric.current').forEach(n=>n.classList.remove('current'));
  const mark=$('match-'+hit);
  mark.classList.add('current');
  if(scroll)mark.scrollIntoView({block:'center'});
  const ids=report.attribution[hit];
  for(const id of ids)$('source-'+id).classList.add('current');
  const list=$('sources');
  list.scrollTop=$('source-'+ids[0]).getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop;
}
$('prevHit').onclick=()=>jumpTo(hit-1);
$('nextHit').onclick=()=>jumpTo(hit+1);
function live(){
  clearTimeout(typingTimer);clearTimeout(relatedTimer);
  if($('liveRelated').checked&&$('s').value.trim()){
    const refresh=()=>{
      if(!$('liveRelated').checked)return;
      if(job||$('findRelated').disabled){relatedTimer=setTimeout(refresh,1200);return;}
      $('findRelated').click();
    };
    relatedTimer=setTimeout(refresh,$('engine').value==='browser'?800:2400);
  }
  if($('liveAI').checked){
    if(!privateServer&&!deviceModels){
      $('liveAI').checked=false;
      $('signal').textContent='Live classifier checks require the private model server on port 8765.';
    }else if($('s').value.trim().length>=400){
      $('signal').textContent='Waiting for a pause in typing…';
      const retry=()=>{
        if(!$('liveAI').checked)return;
        if(job||$('ai').disabled){typingTimer=setTimeout(retry,800);return;}
        $('ai').click();
      };
      typingTimer=setTimeout(retry,1500);
    }
    else $('signal').textContent='Add '+(400-$('s').value.trim().length)+' more characters of English prose to begin.';
  }
}
for(const key of ['s','r','liveAI','liveRelated'])$(key).addEventListener('input',live);
$('engine').addEventListener('change',()=>{
  $('liveRelated').checked=false;clearTimeout(relatedTimer);
});
$('removeRefs').addEventListener('click',()=>{$('refStatus').textContent='';});
$('example').addEventListener('click',()=>{$('draftStatus').textContent=$('refStatus').textContent='';});
async function publishedSources(input,provider){
  const query=input.trim();
  if(!query||query.length>250)throw Error('Enter a topic or publication title up to 250 characters.');
  if(location.port==='8765')return local('discover',{query,provider});
  const q=encodeURIComponent(query);
  if(deviceModels&&['journal','general'].includes(provider)){
    const res=await fetch('/api/research?source='+provider+'&q='+q,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(18000)});
    if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Open the hosted version for this search.');
    const data=await res.json();
    if(!res.ok)throw Error(data.error||'Search unavailable.');
    const notice=data.providers.map(p=>p.provider+(p.via?' ('+p.via+')':'')+' · '+(p.status==='ok'?p.count:p.status)+(p.direct?' · direct search '+p.direct:'')).join(' | ');
    return {notice,rows:data.rows.map(x=>({title:x.name+' · '+x.rights,body:x.text,url:x.url,category:x.provider+(x.via?' '+x.via:'')}))};
  }
  const url={
    journal:'https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=8&query='+q,
    book:'https://www.googleapis.com/books/v1/volumes?maxResults=8&q='+q,
    web:'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=5&prop=extracts&explaintext=1&exintro=1&exlimit=5&gsrsearch='+q
  }[provider];
  try{
    const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error();
    const data=await res.json(),rows=[];
    const add=(title,body,url)=>{
      if(title&&body)rows.push({title,body:body.replace(/<[^>]*>/g,' ').slice(0,18000),url,category:provider});
    };
    for(const i of data.resultList?.result||[])add(i.title,i.abstractText,'https://europepmc.org/article/'+encodeURIComponent(i.source)+'/'+encodeURIComponent(i.id));
    for(const i of data.items||[])add(i.volumeInfo?.title,i.volumeInfo?.description,'https://books.google.com/books?id='+encodeURIComponent(i.id));
    for(const i of Object.values(data.query?.pages||{}))add(i.title,i.extract,'https://en.wikipedia.org/?curid='+encodeURIComponent(i.pageid));
    return {rows};
  }catch{throw Error('Source provider unavailable. Add a file or paste a linked excerpt instead.');}
}

const privateServer=location.port==='8765'&&['localhost','127.0.0.1'].includes(location.hostname);
const deviceModels=location.protocol==='https:'&&!$('classroom')||location.hostname==='127.0.0.1'&&!privateServer&&!$('classroom');
let machine,job;
function stopModel(){
  machine?.terminate();machine=null;
  $('liveAI').checked=$('liveRelated').checked=false;
  clearTimeout(typingTimer);clearTimeout(relatedTimer);
  if(job)job.reject(Error('Stopped. Model memory released.'));
  job=null;
  for(const key of ['stopAi','stopSearch'])$(key).hidden=true;
}
$('stopAi').onclick=$('stopSearch').onclick=stopModel;
function onDevice(data,box){
  if(!deviceModels)throw Error('Use the public HTTPS site for on-device models or launch the private Python service.');
  if(job)throw Error('A model is busy. Wait for it to finish or press Stop.');
  if(!machine){
    machine=new Worker('model-worker.js',{type:'module'});
    machine.onmessage=({data})=>{
      if(!job)return;
      if(data.progress){
        if(job.text===$('s').value||job.edit)job.box.textContent=data.progress;
        return;
      }
      if(data.error)job.reject(Error('Model unavailable · '+data.error));
      else job.resolve(data.result);
      job=null;
    };
    machine.onerror=()=>{
      job?.reject(Error('The model could not load. Check your browser memory, internet access or try the private service.'));
      stopModel();
    };
  }
  for(const key of ['stopAi','stopSearch'])$(key).hidden=false;
  return new Promise((resolve,reject)=>{job={resolve,reject,box,text:data.text,edit:data.edit};machine.postMessage(data);});
}
if(deviceModels){
  document.body.classList.add('device');
  $('aiLang').value='en';$('aiLang').disabled=true;
}
