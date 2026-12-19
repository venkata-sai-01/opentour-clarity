/* Imports stay in this browser. Only the PDF.js runtime is fetched on demand. */
const Documents=(()=>{
  const MAX=50*1024*1024, TEXT=1000000, XML=24*1024*1024;
  let busy=false,abort;
  const ensure=(value,message)=>{if(!value)throw Error(message);};
  const view=async(file,start,n)=>new DataView(await file.slice(start,start+n).arrayBuffer());
  const utf=new TextDecoder();
  async function member(file,path){
    const names=[];
    // Look up one XML entry. Never expand embedded media, macros or linked resources.
    const length=Math.min(file.size,65557),tail=await view(file,file.size-length,length);
    let pos=length-22;
    while(pos>=0&&tail.getUint32(pos,true)!==0x06054b50)pos--;
    ensure(pos>=0,'This is not a readable Word or OpenDocument file. Save it again without a password.');
    const count=tail.getUint16(pos+10,true),size=tail.getUint32(pos+12,true),start=tail.getUint32(pos+16,true);
    ensure(count<=10000&&size<=4000000&&start+size<=file.size,'The document archive is too complex.');
    const dir=await view(file,start,size);
    for(let i=0,at=0;i<count;i++){
      ensure(at+46<=dir.byteLength&&dir.getUint32(at,true)===0x02014b50,'Damaged document directory.');
      const u16=k=>dir.getUint16(at+k,true),u32=k=>dir.getUint32(at+k,true);
      const name=utf.decode(new Uint8Array(dir.buffer,at+46,u16(28)));
      if(path===null)names.push(name);
      if(name===path){
        const codec=u16(10),packed=u32(20),expanded=u32(24),offset=u32(42);
        ensure(!(u16(8)&1)&&[0,8].includes(codec),'Remove the password and save again.');
        ensure(expanded<=XML&&packed<=MAX,'Document XML exceeds 24 MiB. Split the document.');
        const head=await view(file,offset,30);
        ensure(head.getUint32(0,true)===0x04034b50,'Invalid document header.');
        const begin=offset+30+head.getUint16(26,true)+head.getUint16(28,true);
        ensure(begin+packed<=file.size,'Incomplete document.');
        let stream=file.slice(begin,begin+packed).stream();
        if(codec===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
        const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
        let bytes=0,xml='';
        try{
          for(;;){
            const {value,done}=await reader.read();
            if(done)break;
            bytes+=value.length;
            ensure(bytes<=expanded,'Invalid expanded size.');
            xml+=decoder.decode(value,{stream:true});
          }
        }finally{await reader.cancel();}
        ensure(bytes===expanded,'Incomplete XML entry.');
        return xml+decoder.decode();
      }
      at+=46+u16(28)+u16(30)+u16(32);
    }
    if(path===null)return names;
    throw Error('The document body is missing. Save the file as DOCX or plain text.');
  }
  async function slidesOrCells(file,ext,signal){
    const files=await member(file,null),sheet=ext==='xlsx';
    const targets=files.filter(p=>sheet?/^xl\/worksheets\/sheet\d+\.xml$/.test(p):/^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
    ensure(targets.length&&targets.length<=500,'Use a presentation or workbook with 1–500 parts.');
    let size=0,length=0;
    async function parse(path){
      signal.throwIfAborted();
      const xml=await member(file,path);
      size+=xml.length;
      ensure(size<=48*1024*1024&&!/<!DOCTYPE|<!ENTITY/i.test(xml),'Invalid or excessive Office XML.');
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      ensure(!doc.querySelector('parsererror'),'Invalid Office XML.');
      return doc;
    }
    const all=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
    const text=node=>all(node,'t').map(n=>n.textContent).join('');
    const strings=files.includes('xl/sharedStrings.xml')?all(await parse('xl/sharedStrings.xml'),'si').map(text):[];
    const lines=[];
    for(const path of targets){
      const doc=await parse(path);
      for(const group of all(doc,sheet?'row':'p')){
        const line=sheet?all(group,'c').map(cell=>{
          const v=all(cell,'v')[0]?.textContent||'';
          const type=cell.getAttribute('t');
          const value=type==='s'?(strings[Number(v)]||''):type==='inlineStr'?text(cell):v;
          length+=value.length+1;
          ensure(length<=TEXT,'Too much spreadsheet text.');
          return value;
        }).join('\t'):text(group);
        if(!sheet)length+=line.length+1;
        ensure(length<=TEXT,'Too much slide text.');
        if(line.trim())lines.push(line);
      }
    }
    return {text:lines.join('\n'),flags:[sheet?'All worksheet XML, including possible hidden cells. Formulas are not executed.':'Slide text in file order. Notes and images skipped.']};
  }

  async function office(file,odt){
    const xml=await member(file,odt?'content.xml':'word/document.xml');
    ensure(!/<!DOCTYPE|<!ENTITY/i.test(xml),'Unsupported XML declarations.');
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    ensure(!doc.getElementsByTagName('parsererror').length,'Could not read the document XML.');
    const lines=[],flags=[],locked=[];
    let length=0;
    const elements=name=>doc.getElementsByTagNameNS('*',name);
    if(!odt){
      if(elements('vanish').length)flags.push('Possible hidden Word text');
      if(Array.from(elements('color')).some(n=>/^ffffff$/i.test(n.getAttribute('w:val')||'')))flags.push('Possible white Word text');
      if(elements('drawing').length)flags.push('Images or drawings were skipped');
    }
    const body=elements(odt?'text':'body')[0];
    ensure(body,'Document has no main text.');
    const paragraphs=odt?Array.from(body.getElementsByTagNameNS('*','*')).filter(el=>['p','h'].includes(el.localName)):body.getElementsByTagNameNS('*','p');
    for(const p of paragraphs){
      let line='';
      if(odt)line=p.textContent;
      else for(const n of p.getElementsByTagNameNS('*','*')){
        if(n.localName==='t')line+=n.textContent;
        else if(n.localName==='tab')line+='\t';
        else if(n.localName==='br'||n.localName==='cr')line+='\n';
      }
      length+=line.length+1;
      ensure(length<=TEXT+1,'Extracted text exceeds one million characters. Split the document.');
      if(p.closest('tbl')||p.getElementsByTagNameNS('*','drawing').length||p.getElementsByTagNameNS('*','oMath').length||p.getElementsByTagNameNS('*','fldChar').length)locked.push(lines.length);
      lines.push(line);
    }
    return {text:lines.join('\n'),flags,locked};
  }
  async function pdf(file,progress,cancel){
    let lib;
    try{
      lib=await import('./vendor/pdf.min.mjs');
      lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',document.baseURI).href;
    }catch{throw Error('The PDF reader is unavailable. Open the hosted site or build the PDF reader first.');}
    const scan=$('ocr')?.checked;
    let reader,scanned=0;
    const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,
      disableFontFace:true,useSystemFonts:true,stopAtErrors:false,maxImageSize:scan?20000000:0});
    const pages=[],blank=[],layout=[];
    let length=0;
    cancel.addEventListener('abort',()=>task.destroy(),{once:true});
    try{
      const doc=await task.promise;
      ensure(doc.numPages<=500,'This PDF has over 500 pages. Please split it.');
      for(let i=1;i<=doc.numPages;i++){
        cancel.throwIfAborted();
        progress('Reading PDF page '+i+' of '+doc.numPages);
        const page=await doc.getPage(i);
        try{
          const {items}=await page.getTextContent();
          let line='',prev;const runs=[];
          for(const item of items){
            if(typeof item.str!=='string')continue;
            if(prev&&!/\s$/.test(line)&&!/^\s/.test(item.str)){
              const gap=item.transform[4]-prev.transform[4]-prev.width;
              if(Math.abs(item.transform[5]-prev.transform[5])>Math.max(2,item.height*.7))line+='\n';
              else if(gap>Math.max(1,item.height*.16))line+=' ';
            }
            if(item.str.trim())runs.push({start:line.length,text:item.str,t:item.transform,w:item.width,h:item.height});
            line+=item.str+(item.hasEOL?'\n':'');
            prev=item;
          }
          if(!line.trim()&&scan&&scanned<15){
            progress('Recognizing English text on page '+i+' of '+doc.numPages+'…');
            if(!reader){
              const base=new URL('./vendor/',document.baseURI).href;
              if(!window.Tesseract)await new Promise((resolve,reject)=>{
                const script=document.createElement('script');
                script.src=base+'tesseract.min.js';script.onload=resolve;
                script.onerror=()=>reject(Error('OCR files unavailable. Use the hosted workspace.'));
                document.head.append(script);
              });
              reader=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base.slice(0,-1),workerBlobURL:false});
            }
            cancel.throwIfAborted();
            const size=page.getViewport({scale:1});
            const viewport=page.getViewport({scale:Math.min(3,2400/Math.max(size.width,size.height))});
            const canvas=document.createElement('canvas');
            canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
            await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
            line=(await reader.recognize(canvas)).data.text;
            canvas.width=canvas.height=0;scanned++;
          }
          if(!line.trim())blank.push(i);
          length+=line.length+2;
          ensure(length<=TEXT,'Extracted text exceeds one million characters. Split the PDF.');
          const base=length-line.length-2-(line.length-line.trimStart().length);
          layout.push(runs.map(r=>({...r,start:r.start+base})));
          length-=line.length-line.trim().length;
          pages.push(line.trim());
        }finally{page.cleanup();}
      }
      return {text:pages.join('\n\n'),layout,flags:[...(scanned?['OCR applied to '+scanned+' pages. Verify the text.']:[]),...(blank.length?[blank.length+' unread pages. Check for scans, blank pages or the OCR limit.']:[])]};
    }catch(e){
      if(e.name==='PasswordException')throw Error('Use a PDF without a password.');
      throw e;
    }finally{await reader?.terminate();await task.destroy();}
  }
  async function read(file,progress,signal){
    ensure(file.size>0&&file.size<=MAX,'Choose a nonempty file up to 50 MiB.');
    const ext=file.name.split('.').pop().toLowerCase();
    let data;
    if(ext==='pdf')data=await pdf(file,progress,signal);
    else if(['xlsx','pptx'].includes(ext))data=await slidesOrCells(file,ext,signal);
    else if(['docx','odt'].includes(ext))data=await office(file,ext==='odt');
    else if(['txt','md','csv','tex'].includes(ext)){
      ensure(file.size<=4*TEXT,'This text file is too long. Split it before importing.');
      data={text:await file.text(),flags:[]};
    }else throw Error('Choose PDF, DOCX, XLSX, PPTX, ODT, TXT, Markdown, CSV or TeX. Save older .doc files as .docx first.');
    signal.throwIfAborted();
    ensure(data.text.trim(),'No readable text. For scans, enable English OCR before importing or use a searchable PDF.');
    ensure(data.text.length<=TEXT,'Extracted text exceeds one million characters.');
    return data;
  }
  async function load(id,files){
    if(busy||!files.length)return;
    const draft=id==='sf',status=$(draft?'draftStatus':'refStatus');
    if(draft&&files.length!==1){status.textContent='Choose one draft.';return;}
    if(draft&&$('s').value&&!confirm('Replace the current draft with this document?'))return;
    busy=true;abort=new AbortController();
    const progress=msg=>status.textContent=msg;
    for(const k of ['sf','rf','check','example','removeRefs','attach'])$(k).disabled=true;
    $('s').readOnly=true;$('cancelImport').hidden=false;
    try{
      ensure(draft||references.length+files.length<=20,'Use up to 20 attached sources.');
      const items=[];
      let count=0;
      for(const file of files){
        progress('Reading '+file.name+'…');
        const data=await read(file,progress,abort.signal);
        count+=data.text.length;
        ensure(draft||count+references.reduce((a,b)=>a+b.text.length,0)<=2000000,'Use up to two million reference characters total.');
        items.push({name:file.name,...data});
      }
      reset();
      if(draft){
        $('clearHistory').click();
        $('s').value=items[0].text;
        $('title').value=items[0].name.replace(/\.[^.]+$/,'');
        $('s').dispatchEvent(new Event('input'));
        Workspace.imported(items[0].flags,{});
      }else{
        references.push(...items);
        $('r').dispatchEvent(new Event('input'));
        $('fileList').textContent=references.map(r=>r.name).join(' · ');
      }
      progress([draft?items[0].name:items.length+' added',count.toLocaleString()+' characters',...items.flatMap(i=>i.flags)].join(' · '));
    }catch(e){progress(abort.signal.aborted?'Import cancelled.':e.message||'Could not read this document.');}
    finally{
      busy=false;$(id).value='';
      for(const k of ['sf','rf','check','example','removeRefs','attach'])$(k).disabled=false;
      $('cancelImport').hidden=true;$('s').readOnly=false;
    }
  }
  if(!$('sf'))return {read};
  for(const id of ['sf','rf']){
    $(id).onchange=()=>load(id,Array.from($(id).files));
    const area=$(id==='sf'?'draftDrop':'sourceDrop');
    area.ondragover=e=>{e.preventDefault();area.classList.add('over');};
    area.ondragleave=()=>area.classList.remove('over');
    area.ondrop=e=>{e.preventDefault();area.ondragleave();load(id,Array.from(e.dataTransfer.files));};
  }
  $('cancelImport').onclick=()=>abort?.abort();
  return {read};
})();
