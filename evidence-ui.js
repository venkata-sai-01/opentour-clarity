(()=>{
  if(!document.querySelectorAll)return;
  const words=t=>tokens(t,$('lang').value).map(x=>x.word);
  const output=$('evidenceOutput'),note=$('evidenceNote');
  const refs=()=>[...$('r').value.split(/^---[ \t]*\r?$/m).filter(s=>s.trim()).map((text,i)=>({name:'Source '+(i+1),text})),...references];
  let serial=0;
  function clear(){serial++;note.textContent='';output.replaceChildren();}
  for(const key of ['s','r','lang','rf','sf','distance'])$(key).addEventListener('input',clear);
  for(const key of ['attach','removeRefs','prior','example'])$(key).addEventListener('click',clear);
  const profile=(a,t)=>Evidence.style(a,t).map(x=>x.toFixed(2)).join(' / ');
  $('evidenceRun').onclick=async()=>{
    clear();
    const current=serial,text=$('s').value,list=refs(),distance=$('distance').checked;
    try{
      if(!text.trim()||!list.length)throw Error('Add a paper and at least one source in My paper.');
      if(text.length>30000||list.length>50||list.reduce((s,r)=>s+r.text.length,0)>250000)
        throw Error('Compare a section up to 30,000 characters and up to 50 sources totaling 250,000 characters.');
      const a=words(text),docs=list.map(r=>words(r.text));
      if(!a.length||docs.some(d=>!d.length))throw Error('Each text must include words.');
      const scores=Evidence.bm25(a,docs),prints=fingerprintScan(text,list,$('lang').value);
      const ranked=list.map((r,i)=>({...r,i})).sort((x,y)=>scores[y.i]-scores[x.i]).slice(0,5);
      let vectors;
      if(distance){
        if(a.length>32||ranked.some(r=>docs[r.i].length>32))throw Error('For Word Mover’s Distance use up to 32 words per text, or uncheck the option.');
        const vocab=[...new Set([...a,...ranked.flatMap(r=>docs[r.i])])];
        vectors=new Map(await onDevice({model:'mini',vocab,text},note));
      }
      if(current!==serial)return;
      note.textContent='Top '+ranked.length+' of '+list.length+' sources by BM25. Draft style · '+profile(a,text);
      for(const r of ranked){
        const b=docs[r.i],card=document.createElement('article');
        const line=(tag,s)=>{const el=document.createElement(tag);el.textContent=s;card.append(el);};
        line('strong',r.name+' · BM25 '+scores[r.i].toFixed(3));
        line('p','Shared Winnowing fingerprints '+prints.rows.find(x=>x.index===r.i).shared+
          ' · Aho–Corasick phrase hits '+Evidence.aho(a,b));
        const x=a.slice(0,500),y=b.slice(0,500);
        line('p','Smith–Waterman '+Evidence.align(x,y,true)+' · Global alignment '+Evidence.align(x,y,false)+
          (a.length>500||b.length>500?' · first 500 words each':''));
        line('p','Source style · '+profile(b,r.text));
        if(vectors)line('p','Word Mover’s Distance · '+Evidence.wmd(a,b,vectors).toFixed(4));
        output.append(card);
      }
    }catch(e){if(current===serial)note.textContent=e.message;}
  };
})();
