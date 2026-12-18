(()=>{
  if(!document.querySelectorAll)return;
  const make=(tag,text)=>{const x=document.createElement(tag);x.textContent=text;return x;};
  const paper=$('s'),keywords=$('keywords'),progress=$('searchProgress');
  const input=el=>el.dispatchEvent(new Event('input'));
  const setRefs=rows=>{
    references=rows;$('fileList').textContent=rows.map(r=>r.name).join(' · ');input($('r'));
  };
  if(!deviceModels){
    $('webOption').hidden=$('ocrChoice').hidden=$('researchBox').hidden=$('liveBox').hidden=true;
  }
  function sync(){
    $('quickSemantic').checked=$('liveRelated').checked&&$('engine').value==='mini';
    $('quickAI').checked=$('liveAI').checked;
    $('aiNow').textContent=$('liveAI').checked?$('signal').textContent:'';
    $('semanticNow').textContent=$('liveRelated').checked?$('relatedStatus').textContent:'';
  }
  for(const id of ['signal','relatedStatus'])new MutationObserver(sync).observe($(id),{childList:true});
  for(const id of ['engine','liveRelated','liveAI','stopSearch','stopAi'])$(id).addEventListener('change',sync);
  $('quickSemantic').onchange=()=>{
    if($('quickSemantic').checked){$('engine').value='mini';input($('engine'));$('rank').checked=false;}
    $('liveRelated').checked=$('quickSemantic').checked;input($('liveRelated'));sync();
    if(!paper.value.trim()&&$('liveRelated').checked)$('semanticNow').textContent='Add a draft and a source to begin.';
  };
  $('quickAI').onchange=()=>{if($('quickAI').checked){$('writingChoice').value='ai';$('writingChoice').dispatchEvent(new Event('change'));}$('liveAI').checked=$('quickAI').checked;input($('liveAI'));sync();};
  $('seeRelated').onclick=()=>openTool('discovery',true);
  $('seeSignal').onclick=()=>openTool('lab',true);
  $('stopLive').onclick=()=>{stopModel();sync();};
  for(const id of ['attach','removeRefs','prior'])$(id).addEventListener('click',()=>live());
  $('suggestTerms').onclick=()=>{
    const terms=new Map(),ignore=new Set('about above after again also been before between could from have into more much should some that their there these they this those through using very were what when where which will with would your'.split(' '));
    for(const {word} of tokens(paper.value.slice(0,30000),$('lang').value)){
      if(/^[\p{L}\p{M}]{4,24}$/u.test(word)&&!ignore.has(word))terms.set(word,(terms.get(word)||0)+1);
    }
    keywords.value=[...terms].sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0]).join(' ');
    progress.textContent=keywords.value?'Review the terms and remove any names or sensitive details before searching.':'Type a topic to search.';
  };
  const describe=p=>p.provider+(p.via?' ('+p.via+')':'')+' · '+(p.status==='ok'?p.count:p.status)+(p.direct?' · direct search '+p.direct:'');
  let current=[],scope='';
  // Only public bibliographic records are persisted, and only on a user action.
  let database;
  async function shelf(action='search'){
    const state=$('shelfState'),rows=$('shelfRows');
    try{
      if(!database)database=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('clarity-research',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('titles',{keyPath:'url'});
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      const tx=database.transaction('titles',action==='search'?'readonly':'readwrite'),titles=tx.objectStore('titles');
      if(action==='clear')titles.clear();
      if(action==='save')for(const {url,provider,name} of current)if(provider!=='Web')titles.put({url,provider,name});
      const terms=$('savedQuery').value.toLowerCase().trim().split(/\s+/);
      const cursor=titles.openCursor(),matches=[];let count=0;
      cursor.onsuccess=()=>{
        const it=cursor.result;if(!it)return;
        count++;
        if(matches.length<25&&terms.every(t=>it.value.name.toLowerCase().includes(t)))matches.push(it.value);
        it.continue();
      };
      tx.oncomplete=()=>{
        rows.replaceChildren();state.textContent=count+' saved · showing '+matches.length+' (up to 25)';
        for(const x of matches){
          const item=make('div',''),link=make('a',x.name),button=make('button','Add title');
          link.href=x.url;link.target='_blank';link.rel='noopener noreferrer';
          button.onclick=()=>{
            if(references.some(y=>y.url===x.url)){button.textContent='Already attached';return;}
            if(references.length>=50){state.textContent='Clear some attached sources first.';return;}
            setRefs([...references,{url:x.url,name:x.name+' · '+x.provider+' · Saved title only',text:x.name}]);
            button.textContent='Added';
          };
          item.append(link,button);rows.append(item);
        }
      };
      tx.onabort=()=>{state.textContent='Library storage unavailable.';};
    }catch{state.textContent='Browser storage unavailable.';}
  }
  $('savedPanel').ontoggle=()=>{if($('savedPanel').open)shelf();};
  $('saveTitles').onclick=()=>{if(current.length)shelf('save');else $('shelfState').textContent='Search public sources first.';};
  $('clearTitles').onclick=()=>{if(confirm('Delete all saved titles from this browser?'))shelf('clear');};
  let timer;
  $('savedQuery').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>shelf(),240);};
  function showRows(){
    $('publicRows').replaceChildren();
    $('resultsList').hidden=!current.length;
    $('resultCount').textContent=current.length+' results · review comparison text';
    for(const x of current){
      const box=make('details',''),a=make('a','View original ↗');
      a.href=x.url;a.target='_blank';a.rel='noopener noreferrer';
      box.append(make('summary',x.provider+' · '+x.name),make('small',x.rights),make('p',x.text),a);
      $('publicRows').append(box);
    }
  }
  $('autoResearch').onclick=async()=>{
    const q=keywords.value.trim(),v=version;
    if(!q){$('suggestTerms').click();keywords.focus();return;}
    $('autoResearch').disabled=true;keywords.disabled=$('suggestTerms').disabled=true;
    progress.textContent='Searching public indexes…';$('providers').replaceChildren();
    current=[];showRows();
    try{
      const r=await fetch('/api/research?q='+encodeURIComponent(q),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(18000)});
      const data=await r.json();
      if(!r.ok)throw Error(data.error||'Search is unavailable.');
      for(const p of data.providers){
        const item=make('span',describe(p));
        item.className=p.status==='ok'?'available':'missing';$('providers').append(item);
      }
      current=data.rows;showRows();
      if(version!==v){progress.textContent='Paper or sources changed during search. Search again to attach these results.';return;}
      const keep=references.filter(x=>!x.publicSearch);
      const pasted=$('r').value.split(/^---[ \t]*\r?$/m).filter(x=>x.trim());
      let left=50-keep.length-pasted.length,chars=3500000-paper.value.length-$('r').value.length-keep.reduce((n,x)=>n+x.text.length,0);
      const picked=current.slice().sort((a,b)=>b.text.length-a.text.length).filter(x=>{
        if(left<=0||x.text.length>chars||keep.some(k=>k.url===x.url)||tokens(x.text,$('lang').value).length<Number($('length').value))return false;
        left--;chars-=x.text.length;return true;
      });
      if(!picked.length){
        progress.textContent='No eligible new text. Previous attachments are unchanged. Try another topic or a smaller phrase length.';return;
      }
      scope=data.providers.map(describe).join(' | ');
      setRefs(keep.concat(picked.map(x=>({text:x.text,url:x.url,publicSearch:true,name:x.name+' · '+x.provider+(x.via?' '+x.via:'')+' · '+x.rights,rights:x.rights}))));
      progress.textContent=picked.length+' sources attached. A new search replaces these public results only.';
      if(paper.value.trim()&&!$('check').disabled)$('check').click();
    }catch(e){progress.textContent=e instanceof SyntaxError?'Search needs the hosted version of this site.':e.message;}
    finally{$('autoResearch').disabled=keywords.disabled=$('suggestTerms').disabled=false;}
  };
  let worker;
  window.researchAudit=()=>{
    worker?.terminate();
    const rows=reviewState.entries.filter((x,i)=>report.sources[i].included&&x.publicSearch);
    const titles=rows.filter(x=>x.rights==='Title only').length;
    $('searchScope').textContent=rows.length?rows.length+' public sources included · '+titles+' titles only · '+(rows.length-titles)+' excerpts. Provider responses before filtering — '+scope:'';
    $('searchScope').hidden=!rows.length;
    $('printRows').replaceChildren();
    if($('printInfo').open)scan();
  };
  function scan(){
    if(!report||!$('printInfo').open||$('printRows').children.length)return;
    const checked=report;
    worker?.terminate();
    $('printRows').textContent='Computing phrase fingerprints…';
    const w=worker=new Worker('fingerprints.js');
    w.onmessage=({data})=>{
      w.terminate();if(checked!==report)return;
      const list=make('ol','');
      for(const phrase of data.sample)list.append(make('li',phrase));
      $('printRows').replaceChildren(make('strong',data.grams+' four-word phrases · '+data.prints+' distinct fingerprints'),list);
      for(const x of data.rows)$('printRows').append(make('p',x.name+' · '+x.shared+' shared fingerprints · '+Math.round(x.estimate*100)+'% estimated overlap'+(x.candidate?' · LSH candidate':'')));
    };
    w.onerror=()=>{w.terminate();if(checked===report)$('printRows').textContent='Fingerprint analysis unavailable.';};
    w.postMessage({paper:report.submission,refs:reviewState.entries.filter((x,i)=>report.sources[i].included),lang:report.translatedToEnglish?'en':report.originalLang});
  }
  $('printInfo').ontoggle=scan;
  $('htmlReport').onclick=()=>{
    if(!report)return;
    const page=document.implementation.createHTMLDocument('Similarity report'),body=page.body;
    page.head.append(make('style','body{margin:5% auto;padding:0 5%;max-width:800px;font:17px/1.6 system-ui;color:#132f47;overflow-wrap:anywhere}div{white-space:pre-wrap}mark{background:#fff2a3}'));
    body.append(make('h1',$('title').value||'Similarity report'),make('h2',$('score').textContent+' similarity'),make('p',$('detail').textContent+' '+$('coverage').textContent+' '+$('changes').textContent),make('p',$('searchScope').textContent));
    const content=make('div','');let offset=0;
    report.spans.forEach(([a,b],i)=>{
      content.append(report.submission.slice(offset,a),make('mark',report.submission.slice(a,b)),make('sup','['+report.attribution[i].map(x=>x+1).join(', ')+']'));offset=b;
    });
    content.append(report.submission.slice(offset));body.append(content,make('h2','Sources'));
    const list=make('ol','');
    for(const x of report.sources){
      const item=make('li',x.name+' · '+(x.included?x.matched+' words':'Excluded'));
      if(/^https?:\/\//i.test(x.url||'')){const link=make('a',' View source');link.href=x.url;link.rel='noreferrer';item.append(link);}
      list.append(item);
    }
    body.append(list,make('p','OpenTour Clarity compares selected text. A match alone cannot establish plagiarism.'));
    downloadFile('similarity.html',new Blob(['<!doctype html><meta charset="utf-8">',page.documentElement.outerHTML],{type:'text/html'}));
  };
})();
