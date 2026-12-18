// Browser-only navigation, revision tools and portable paper exports.
(()=>{
  if(!document.querySelectorAll)return;
  const all=s=>Array.from(document.querySelectorAll(s)),paper=$('s');
  const node=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n;};
  const views=all('[data-view]').map(a=>a.dataset.view);
  const name=()=>$('title').value.trim()||'Untitled paper';
  const title=()=>name().replace(/[^\p{L}\p{N}_ -]/gu,'').trim().slice(0,70)||'paper';
  const save=(filename,content,type='application/json')=>downloadFile(filename,new Blob([content],{type}));
  const json=(file,data)=>save(file+'.json',JSON.stringify(data,null,2));
  const now=()=>new Date().toISOString();
  let activeView='workspace',index=0,groups=[],range=null,edits=[],lastPaper='',previous=null,records=[],events=[];
  const log=event=>events.push({time:now(),event});
  function show(view,historyEntry=true){
    if(!views.includes(view))view='workspace';
    if(activeView==='revise'&&range&&$('newWords').value!==range.part&&range.base===paper.value&&
      !confirm('Discard the wording you have not applied yet?'))return;
    activeView=view;document.body.dataset.page=view;
    for(const id of views)$(id).hidden=id!==view;
    document.querySelector('.intro').hidden=view!=='workspace';
    $('contextBar').hidden=view==='workspace';
    if($('classroom')){
      $('classes').hidden=true; // The authenticated classroom replaces the practice copy.
      $('classroom').hidden=view!=='classes';
    }
    all('[data-view]').forEach(a=>a.dataset.view===view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
    if(historyEntry&&location.hash!=='#'+view)history.pushState(null,'','#'+view);
    update();
    if(view==='revise'){
      groups=[];
      if(report&&!report.translatedToEnglish&&report.submission===paper.value){
        // Combine adjacent fragments split only by overlapping sources. Avoid
        // inserting a citation in the middle of a phrase.
        report.spans.forEach(([l,r],k)=>{
          const prev=groups.at(-1),ids=report.attribution[k];
          if(prev&&/^[ \t]*$/.test(paper.value.slice(prev.r,l))&&ids.some(id=>prev.tail.includes(id))){
            prev.r=r;prev.tail=ids;prev.last=k;
            for(const id of ids)if(!prev.ids.includes(id))prev.ids.push(id);
          }else groups.push({l,r,ids:[...ids],tail:ids,first:k,last:k});
        });
      }
      index=Math.max(0,groups.findIndex(g=>g.first<=hit&&hit<=g.last));loadPassage();
    }
    if(view==='classes')classroom();
    if(view==='extras'&&document.body.classList.contains('quick'))$('viewMode').click();
    window.scrollTo(0,0);
  }
  window.showDesk=show;
  const fromHash=()=>{
    const hash=location.hash.slice(1);
    if(hash.startsWith('source-')||hash.startsWith('match-'))return;
    if(views.includes(hash)||!hash)show(hash,false);
  };
  window.addEventListener('hashchange',fromHash);
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#"]');
    if(a&&views.includes(a.hash.slice(1))&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault();show(a.hash.slice(1));
    }
    if(a?.hash==='#s'){e.preventDefault();show('workspace');paper.focus()}
  });
  for(const b of all('[data-go]'))b.onclick=()=>show(b.dataset.go);
  function tool(id){
    show('extras');openTool(id);
    if(id==='practice')$('practice').querySelector('details').open=true;
  }
  all('[data-tool]').forEach(b=>b.onclick=()=>tool(b.dataset.tool));
  $('editFilters').onclick=()=>{show('workspace');$('matching').open=true;$('length').focus();$('length').scrollIntoView({block:'center'})};
  $('toAI').onclick=()=>tool('lab');
  $('showCoach').onclick=()=>tool('coach');
  $('showGrade').onclick=()=>tool('studio');
  $('fromDemo').onclick=()=>$('example').click();
  $('reviseHit').onclick=()=>{show('revise');$('newWords').scrollIntoView({block:'center'});};
  $('manu').onclick=()=>{$('manuscript').click();$('editFilters').click()};
  $('check').addEventListener('click',()=>log('Requested comparison'));
  function update(){
    $('currentPaper').textContent=name();
    $('reportBlank').hidden=!!report;
    $('report').classList.toggle('emptyReport',!report);
    $('reviseHit').disabled=!report?.spans.length||report.translatedToEnglish;
    $('reviseHit').title=report?.translatedToEnglish?'Switch to same-language comparison to edit original passages.':'';
    $('exportInfo').textContent=report?$('score').textContent+' · '+$('detail').textContent+' '+$('coverage').textContent+' · '+$('changes').textContent:'Run a comparison after your last edit to export results.';
    $('docCount').textContent=name()+' · '+paper.value.length.toLocaleString()+' characters';
    for(const k of ['save','print','reportPrint','reportData','htmlReport','evidence'])$(k).disabled=!report;
    for(const k of ['wordOut','txtOut','pdfOut','saveEdits'])$(k).disabled=!paper.value.trim();
  }
  window.deskUpdate=update;
  window.matchCue=(s,l,r)=>{
    const before=s.slice(Math.max(0,l-100),l),after=s.slice(r,r+100);
    const quote=/(?:^|\s)[“"«][^”"»]*$/u.test(before)||/^[\s.,!?]*[”"»]/u.test(after);
    const cite=/\[\d+(?:[ ,–-]+\d+)*\]|\([^()]{0,64}\b(?:19|20)\d\d[a-z]?[^()]{0,12}\)/i.test(before+' '+after);
    return quote?(cite?'Quoted with citation':'Check missing citation'):(cite?'Check quotation marks':'Check attribution');
  };
  paper.addEventListener('input',()=>{
    if(lastPaper!==paper.value){edits=[];previous=null;lastPaper=paper.value}
  });
  function excerpt(src,fragment,language){
    const words=tokens(fragment,language);
    if(!words.length)return src.slice(0,400);
    const hay=tokens(src,language),n=Math.min(words.length,6);
    const start=hay.findIndex((w,j)=>w.word===words[0].word&&words.slice(0,n).every((t,k)=>t.word===hay[j+k]?.word));
    if(start<0)return 'Open the full comparison text in Sources to inspect this match.';
    const a=hay[start].start,b=hay[Math.min(start+words.length-1,hay.length-1)].end;
    return (a>65?'…':'')+src.slice(Math.max(0,a-65),Math.min(a+500,b+95))+(b+95<src.length||b>a+500?'…':'');
  }
  function loadPassage(){
    const total=groups.length;
    index=total?(index+total)%total:0;
    if(total)jumpTo(groups[index].first,false);
    const {l,r}=total?groups[index]:{l:0,r:paper.value.length};
    range={l,r,base:paper.value,part:paper.value.slice(l,r)};
    $('revTitle').textContent=total?'Passage '+(index+1)+' of '+total:'Current draft';
    $('revPrev').disabled=$('revNext').disabled=total<2;
    $('undoEdit').disabled=!edits.length||lastPaper!==paper.value;
    $('original').textContent=range.part||'Add a paper to begin.';
    $('chooseOrigin').replaceChildren();
    if(total)for(const id of groups[index].ids)$('chooseOrigin').add(new Option(reviewState.entries[id].name,String(id)));
    $('chooseOrigin').disabled=!total;
    $('chooseOrigin').onchange=()=>{
      let sourcePart=range.part;
      if(total){
        const g=groups[index];
        for(let k=g.first;k<=g.last;k++)if(report.attribution[k].includes(+$('chooseOrigin').value)){
          sourcePart=paper.value.slice(...report.spans[k]);break;
        }
      }
      $('origin').textContent=total?excerpt(reviewState.entries[+$('chooseOrigin').value].text,sourcePart,report.language):'Run a same-language check to edit individual highlights.';
      $('cite').value='';
    };
    $('chooseOrigin').onchange();
    $('cue').textContent=total?window.matchCue(paper.value,l,r):'You can revise the entire draft here.';
    $('newWords').value=range.part;
    $('newWords').dispatchEvent(new Event('input'));
    $('editTip').textContent=total?'Restate the idea from your understanding, or quote it exactly. Check the surrounding sentence before applying.':'Use the editor to make a revision and compare again.';
    $('editStatus').textContent=previous?'Previous check '+previous+' · Current '+(report?$('score').textContent:'pending'):'';
    $('quoteSource').disabled=!total;
    $('logEdits').replaceChildren(...edits.map((e,i)=>node('p',(i+1)+' · '+e.time+' · '+e.before.length+' → '+e.after.length+' characters')));
    if(!edits.length)$('logEdits').textContent='Applied edits will appear here during this session.';
  }
  for(const [id,step] of [['revPrev',-1],['revNext',1]])$(id).onclick=()=>{
    if($('newWords').value!==range.part&&!confirm('Discard the wording you have not applied yet?'))return;
    index+=step;loadPassage();
  };
  $('simplify').onclick=()=>{
    const field=$('newWords'),old=field.value;
    if(/[“"«]$/.test(range.base.slice(0,range.l))||/[”"»]/.test(old)){
      $('editStatus').textContent='Preserve the original words of a quotation. Check its citation instead.';return;
    }
    const rules=[['in order to','to'],['due to the fact that','because'],['for the purpose of','for'],['a large number of','many'],['at the present time','now'],['in the event that','if'],['has the ability to','can'],['with regard to','about'],['is able to','can'],['make use of','use'],['on a daily basis','daily'],['conducted an analysis of','analysed'],['it is important to note that ',''],['in spite of the fact that','although'],['prior to','before'],['subsequent to','after']];
    const out=old.split(/(“[^”]*”|"[^"]*"|«[^»]*»)/g).map((chunk,i)=>{
      if(i%2)return chunk;
      for(const [from,to] of rules)chunk=chunk.replace(new RegExp('\\b'+from+'\\b','gi'),m=>m[0]===m[0].toUpperCase()?to.charAt(0).toUpperCase()+to.slice(1):to);
      return chunk.replace(/\b([A-Za-z]+) +\1\b/gi,'$1').replace(/ +([,.;!?])/g,'$1');
    }).join('');
    field.value=out;
    $('editStatus').textContent=old===out?'No matching English clarity rule. Explain the idea in your own words, then add a citation.':'English phrasing simplified. Check the meaning, names and citations before applying.';
  };
  function citation(quote){
    const tag=$('cite').value.trim();
    if(!tag){$('editStatus').textContent='Enter a verified citation first.';$('cite').focus();return}
    let text=quote?range.part:$('newWords').value.trim();
    if(quote&&/^[“"«]$/.test(range.base[range.l-1]||'')){
      $('editStatus').textContent='This text already starts inside quotation marks. Add the citation after the closing mark in My paper.';return;
    }
    if(quote)text='“'+text.replace(/^[“"]|[”"]$/g,'')+'”';
    const label=/^[[(]/.test(tag)?tag:'('+tag+')';
    $('newWords').value=text+' '+label;
    $('editStatus').textContent='Check punctuation, existing quotation marks and the full reference.';
  }
  $('quoteSource').onclick=()=>citation(true);
  $('attribute').onclick=()=>citation(false);
  async function replace(l,r,text){
    const old=paper.value,updated=old.slice(0,l)+text+old.slice(r);
    if(updated.length>1000000||!updated.trim()){ $('editStatus').textContent='Keep a non-empty draft up to one million characters.';return false}
    previous=report?$('score').textContent:null;
    $('snapshot').click();
    lastPaper=updated;paper.value=updated;
    paper.dispatchEvent(new InputEvent('input',{inputType:'format'}));
    $('snapshot').click();
    log('Updated draft');show('workspace');
    if(!$('r').value.trim()&&!references.length&&!$('autoScan').checked){
      show('downloads');return true;
    }
    await $('check').onclick();
    if(!report)$('status').scrollIntoView({block:'center'});
    else if(previous)$('detail').textContent+=' Previous view '+previous+'.';
    return true;
  }
  window.applyPaperReview=async(base,after)=>{
    if(base!==paper.value||activeView!=='revise'||range?.base!==base||$('newWords').value!==range.part)
      throw Error('Finish or discard any open passage edit and review the current paper again.');
    if(!after.trim()||base===after)throw Error('Select at least one change.');
    edits.push({time:now(),start:0,before:base,after});
    if(!await replace(0,base.length,after))edits.pop();
  };
  $('applyEdit').onclick=async()=>{
    if(range.base!==paper.value){loadPassage();$('editStatus').textContent='The paper changed. Review the current version.';return}
    const after=$('newWords').value;
    if(!after.trim()||range.part===after){$('editStatus').textContent='Enter a different, non-empty revision.';return}
    const edit={time:now(),start:range.l,before:range.part,after};
    edits.push(edit);
    if(!await replace(range.l,range.r,after))edits.pop();
  };
  $('undoEdit').onclick=async()=>{
    if(!edits.length||lastPaper!==paper.value)return;
    const e=edits.pop();
    if(!await replace(e.start,e.start+e.after.length,e.before))edits.push(e);
  };
  $('txtOut').onclick=()=>save(title()+'.txt',paper.value,'text/plain;charset=utf-8');
  $('saveEdits').onclick=()=>json(title()+'-revisions',{text:paper.value,edits});
  $('reportData').onclick=()=>$('save').click();
  $('reportPrint').onclick=()=>{show('report');window.print()};
  $('pdfOut').onclick=()=>{
    $('plainPrint').textContent=paper.value;
    document.body.classList.add('printText');
    try{window.print()}finally{document.body.classList.remove('printText');$('plainPrint').textContent=''}
  };
  $('evidence').onclick=()=>{
    if(!report)return;
    const rows=[['Start character (1-based)','End character','Passage','Sources','Review cue']];
    report.spans.forEach(([l,r],i)=>rows.push([l+1,r,report.submission.slice(l,r),report.attribution[i].map(id=>report.sources[id].name).join(' | '),window.matchCue(report.submission,l,r)]));
    const csv=rows.map(row=>row.map(x=>'"'+String(x).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"').join(',')).join('\r\n');
    save(title()+'-matches.csv','\ufeff'+csv,'text/csv;charset=utf-8');
  };
  // Small, uncompressed OOXML package. No imported links, scripts or original metadata.
  function docx(text){
    const xml=text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const p=xml.split(/\r?\n/).map(x=>'<w:p><w:r><w:t xml:space="preserve">'+x.replaceAll('\t','</w:t><w:tab/><w:t xml:space="preserve">')+'</w:t></w:r></w:p>').join('');
    const parts={
      '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+p+'</w:body></w:document>'
    };
    const enc=new TextEncoder(),u16=x=>[x&255,x>>>8&255],u32=x=>[...u16(x),...u16(x>>>16)];
    const files=[],dir=[];let offset=0;
    for(const [path,value] of Object.entries(parts)){
      const bytes=enc.encode(value),file=enc.encode(path);
      let crc=-1;
      for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
      const common=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(file.length),0,0];
      const header=new Uint8Array([80,75,3,4,...common,...file]);
      files.push(header,bytes);
      dir.push(80,75,1,2,20,0,...common,0,0,0,0,0,0,0,0,0,0,...u32(offset),...file);
      offset+=header.length+bytes.length;
    }
    return new Blob([...files,new Uint8Array(dir),new Uint8Array([80,75,5,6,0,0,0,0,3,0,3,0,...u32(dir.length),...u32(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }
  $('wordOut').onclick=()=>downloadFile(title()+'.docx',docx(paper.value));
  function classroom(){
    $('tasks').replaceChildren();
    for(const entry of records){
      const row=node('div','');row.className='row task';
      const receipt=node('button','Save practice receipt'),doc=node('button','Download paper');
      const {text,...metadata}=entry;
      receipt.onclick=()=>json('practice-'+entry.id,metadata);
      doc.onclick=()=>downloadFile('paper-'+entry.id+'.docx',docx(text));
      row.append(node('strong',entry.title+' · '+entry.stage+' · '+(entry.due||'No deadline')),receipt,doc);
      $('tasks').append(row);
    }
    $('rubricStats').textContent='Current grading workspace · '+($('grade').textContent||'No grade recorded');
    $('peerPaper').textContent=paper.value||'Start by adding a paper.';
    $('sessionStats').textContent=records.length+' saved papers · '+events.length+' activity entries · This tab only';
    $('events').replaceChildren(...events.slice(-25).reverse().map(e=>node('li',e.time+' · '+e.event)));
  }
  const roleButtons=all('[data-role]');
  function role(view){
    roleButtons.forEach(b=>{
      const active=b.dataset.role===view;b.setAttribute('aria-pressed',String(active));$(b.dataset.role).hidden=!active;
    });
    classroom();
  }
  roleButtons.forEach(b=>b.onclick=()=>role(b.dataset.role));role('student');
  $('archive').onclick=()=>{
    if(!paper.value.trim())return $('taskStatus').textContent='Open a paper first.';
    if(records.length>=30)return $('taskStatus').textContent='Save your files and clear practice records before adding more.';
    const entry={id:crypto.randomUUID(),title:$('taskName').value.trim()||name(),stage:$('stage').value,due:$('due').value,
      time:now(),scope:'Local practice copy only. No delivery to an institution.',text:paper.value,similarity:report?$('score').textContent:null};
    records.push(entry);log('Saved a practice copy');
    $('taskStatus').textContent='Saved in this tab. Download the receipt and paper separately.';classroom();
  };
  $('eraseTasks').onclick=()=>{
    if(confirm('Clear practice copies and activity records in this tab?')){
      records=[];events=[];$('taskStatus').textContent='';classroom();
    }
  };
  $('savePeer').onclick=()=>{
    if(!$('strength').value.trim()||!$('needs').value.trim())return $('peerStatus').textContent='Add both feedback notes first.';
    json('peer-feedback',{strength:$('strength').value,evidence:$('needs').value,clarity:$('rating').value});log('Downloaded peer feedback');
    $('peerStatus').textContent='Feedback file prepared. The draft is not included.';
  };
  $('auditOut').onclick=()=>json('session-activity',events);
  show(views.includes(location.hash.slice(1))?location.hash.slice(1):$('classroom')?'classes':'workspace',false);

  // Share only built-in examples. A link must never replace an existing draft.
  const demo=new URLSearchParams(location.search).get('demo');
  if(['campus','en','hi','te','es','pt','thousand'].includes(demo)&&!$('classroom')&&!location.hash){
    window.addEventListener('DOMContentLoaded',()=>{
      if(paper.value||$('r').value||references.length||$('title').value)return;
      const url=new URL(location.href);
      url.searchParams.delete('demo');
      history.replaceState(history.state,'',url.href);
      $('demoLang').value=demo;
      $('example').click();
    },{once:true});
  }
})();
