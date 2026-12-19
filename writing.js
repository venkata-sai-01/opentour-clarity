// In-tab history. The downloadable activity summary deliberately omits all text.
(()=>{
  const editor=$('s');
  let revisions=[],pastes=0,pasteWords=0,edits=0,active=0,last=null;
  let timer=null,scheduled=null,position=0,trimmed=0,stored=0;
  const wordCount=value=>tokens(value,$('lang').value).length;
  function refresh(){
    const words=wordCount(editor.value);
    $('stats').textContent=words+' words · '+pastes+' pastes · '+revisions.length+' revisions';
    $('activityStats').textContent=words+' words · '+edits+' edits · '+Math.round(active/1000)+' active seconds · '+
      pastes+' pastes ('+pasteWords+' words pasted)';
    $('history').textContent=revisions.map((r,i)=>(trimmed+i+1)+'. '+r.time+' · '+r.words+' words · '+r.kind).join('\n');
    $('historyNav').hidden=!revisions.length;
    $('frame').max=String(Math.max(1,revisions.length));
    $('replay').disabled=!revisions.length;
  }
  function stop(){
    clearInterval(timer);timer=null;
    $('replay').textContent='Replay ▷';
  }
  function show(i){
    if(!revisions[i])return;
    position=i;
    const r=revisions[i];
    $('frame').value=String(i+1);
    $('frameNumber').textContent=(i+1)+' of '+revisions.length;
    $('frameBack').disabled=i===0;
    $('frameNext').disabled=i===revisions.length-1;
    $('playback').textContent=r.text;
    const delta=i?r.words-revisions[i-1].words:0;
    $('frameInfo').textContent=r.kind+' · '+r.words+' words'+(i?' ('+(delta>0?'+':'')+delta+')':'')+
      ' · '+r.pastes+' pastes so far'+(trimmed?' · '+trimmed+' older revisions removed to limit memory':'');
  }
  function save(kind='Manual'){
    clearTimeout(scheduled);
    if(!editor.value.trim()||revisions.at(-1)?.text===editor.value)return;
    stop();
    const text=editor.value;
    revisions.push({time:new Date().toISOString(),text,kind,words:wordCount(text),pastes,pasteWords,edits,activeMs:active});
    stored+=text.length;
    while(revisions.length>1&&(revisions.length>100||stored>6000000)){
      stored-=revisions.shift().text.length;trimmed++;
    }
    refresh();show(revisions.length-1);
  }
  editor.addEventListener('input',event=>{
    if(event?.isTrusted||event?.inputType==='format'){
      const now=Date.now();
      if(last!==null)active+=Math.max(0,Math.min(30000,now-last));
      last=now;edits++;
    }
    clearTimeout(scheduled);
    if($('autoHistory').checked)scheduled=setTimeout(()=>save('Automatic'),5000);
    refresh();
  });
  $('autoHistory').onchange=()=>{
    clearTimeout(scheduled);
    if($('autoHistory').checked)save('Starting point');
  };
  $('lang').addEventListener('change',refresh);
  editor.addEventListener('paste',event=>{
    pastes++;
    pasteWords+=wordCount(event?.clipboardData?.getData('text/plain')||'');
    refresh();
  });
  $('snapshot').onclick=()=>save();
  $('frame').oninput=()=>{stop();show(Number($('frame').value)-1)};
  $('frameBack').onclick=()=>{stop();show(position-1)};
  $('frameNext').onclick=()=>{stop();show(position+1)};
  $('replay').onclick=()=>{
    if(timer){stop();return}
    if(!revisions.length)return;
    show(position===revisions.length-1?0:position);
    if(revisions.length===1)return;
    $('replay').textContent='Pause';
    timer=setInterval(()=>{
      show(position+1);
      if(position===revisions.length-1)stop();
    },1000);
  };
  $('exportActivity').onclick=()=>downloadFile('writing-activity.json',JSON.stringify({
    words:wordCount(editor.value),edits,pastes,pasteWords,activeMs:active,olderRevisionsRemoved:trimmed,
    revisions:revisions.map(({text,...counts})=>counts)
  },null,2));
  $('clearHistory').onclick=()=>{
    stop();clearTimeout(scheduled);
    revisions=[];pastes=pasteWords=active=edits=position=trimmed=stored=0;last=null;
    $('playback').textContent=$('frameInfo').textContent=$('frameNumber').textContent='';
    $('autoHistory').checked=false;
    refresh();
  };
  $('print').onclick=()=>window.print();
  refresh();
})();
