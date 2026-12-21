'use strict';
(()=>{
 const status=el('exportState');
 function script(file,name){
  if(window[name])return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   tag.src='vendor/'+file;tag.onload=resolve;tag.onerror=()=>reject(Error('Export library unavailable. Reconnect and retry.'));document.head.append(tag);
  });
 }
 function save(name,content,type){
  const link=node('a','');link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }
 function escapeXML(s){
  return s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 }
 function lines(s){return s.replace(/\r/g,'').split('\n')}
 const heading=s=>/^\s*(?:[IVX0-9.]+\s+)?(?:abstract|index terms|introduction|related work|background|methods?|methodology|results?|discussion|conclusions?|references|bibliography|acknowledg(?:e)?ments?)\s*[:.]?\s*$/i.test(s);
 function title(s){return s.length<160&&!/[.?!]\s*$/.test(s)&&!heading(s)&&s.trim()}
 function sheet(format){
  return ({springer:[595,842,112],elsevier:[595,842,72],acm:[612,792,54]})[format]||[612,792,48];
 }
 function word(text,two,format){
  const [w,h,m]=sheet(format);
  const rows=lines(text);
  const sect=(cols,continuous)=>'<w:sectPr>'+(continuous?'<w:type w:val="continuous"/>':'')+'<w:pgSz w:w="'+w*20+'" w:h="'+h*20+'"/><w:pgMar w:top="'+m*20+'" w:right="'+m*20+'" w:bottom="'+m*20+'" w:left="'+m*20+'"/><w:cols w:num="'+cols+'" w:space="360"/></w:sectPr>';
  const p=rows.map((s,i)=>{
   const first=i===0&&title(s),h=heading(s);
   return '<w:p><w:pPr><w:spacing w:after="60"/><w:jc w:val="'+(first||h?'center':'both')+'"/>'+(first&&two?sect(1,false):'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>'+(h||first?'<w:b/>':'')+'<w:sz w:val="'+(first?36:two?20:22)+'"/></w:rPr><w:t xml:space="preserve">'+escapeXML(s).replaceAll('\t','</w:t><w:tab/><w:t xml:space="preserve">')+'</w:t></w:r></w:p>';
  }).join('');
  const bytes=fflate.strToU8;
  return fflate.zipSync({
   '[Content_Types].xml':bytes('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
   '_rels/.rels':bytes('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
   'word/document.xml':bytes('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+p+sect(two?2:1,!!(two&&title(rows[0])))+'</w:body></w:document>')
  });
 }
 function latex(text,format){
  const cls={springer:'{llncs}',elsevier:'[preprint]{elsarticle}',acm:'[sigconf]{acmart}',single:'{article}',ieee:'[conference]{IEEEtran}'}[format];

  const escape=s=>s.replace(/[\\{}%$&#_^~]/g,c=>({'\\':'\\textbackslash{}','~':'\\textasciitilde{}','^':'\\textasciicircum{}'}[c]||'\\'+c));
  const rows=lines(text);
  const name=title(rows[0])?rows.shift():'Manuscript';
  return ['\\documentclass'+cls,'\\usepackage[utf8]{inputenc}','\\title{'+escape(name)+'}','\\author{Anonymous}',...(format==='springer'?['\\institute{Affiliation}']:[]),'\\begin{document}',...(format==='elsevier'?['\\begin{frontmatter}','\\end{frontmatter}']:['\\maketitle']),...rows.map(x=>heading(x)?'\\section*{'+escape(x)+'}':escape(x)+'\n'),'\\end{document}'].join('\n');
 }
 async function flow(text,two,format){
  const {PDFDocument,StandardFonts}=PDFLib;
  const doc=await PDFDocument.create(),normal=await doc.embedFont(StandardFonts.TimesRoman),bold=await doc.embedFont(StandardFonts.TimesRomanBold);
  const [width,height,margin]=sheet(format),gap=18,colWidth=two?(width-2*margin-gap)/2:width-2*margin;
  let page=doc.addPage([width,height]),col=0,y=height-margin,top=y;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const [i,raw] of lines(text).entries()){
   const s=raw.replace(/\t/g,'    ').replace(/[\u0000-\u001f]/g,'');
   const first=!i&&title(s),h=heading(s),size=first?18:h?11:two?10:11,font=first||h?bold:normal;
   const usable=first?width-2*margin:colWidth;
   const face=(font===bold?'bold ':'')+size+'px serif';ctx.font=face;
   let raster=false;
   try{font.encodeText(s)}catch{raster=true}
   const measure=t=>raster?ctx.measureText(t).width:font.widthOfTextAtSize(t,size);
   const wrapped=[];let current='';
   for(const token of s.match(/\S+|\s+/gu)||[]){
    if(current&&measure(current+token)>usable){wrapped.push(current.trimEnd());current=''}
    if(measure(token)>usable){
     for(const c of token){if(measure(current+c)>usable){wrapped.push(current);current=''}current+=c}
    }else current+=token;
   }
   wrapped.push(current.trimEnd());
   for(const line of wrapped){
    if(y-size*1.3<margin){
     if(two&&!col&&!first){col=1;y=top}
     else{page=doc.addPage([width,height]);col=0;y=top=height-margin}
    }
    y-=size*1.3;
    const len=measure(line),x=margin+col*(colWidth+gap)+(first||h?(usable-len)/2:0);
    if(!line)continue;
    if(!raster)page.drawText(line,{x,y,size,font});
    else{
     canvas.width=Math.ceil(len*3+6);canvas.height=Math.ceil(size*5);
     ctx.scale(3,3);ctx.font=face;ctx.fillText(line,0,size*1.18);
     const image=await doc.embedPng(canvas.toDataURL());
     page.drawImage(image,{x,y:y-size*.48,width:canvas.width/3,height:canvas.height/3});
    }
   }
   y-=first?12:3;if(first)top=y;
  }
  return doc.save();
 }
 async function layout({original,chosen}){
  const {PDFDocument,StandardFonts}=PDFLib;
  const file=await original.file.arrayBuffer();
  const pdfjs=await import('./vendor/pdf.min.mjs');
  const task=pdfjs.getDocument({data:new Uint8Array(file.slice(0)),isEvalSupported:false,useSystemFonts:true,maxImageSize:20000000});
  try{
   const source=await task.promise,output=await PDFDocument.create(),raw=await PDFDocument.load(file);
   const font=await output.embedFont(StandardFonts.TimesRoman),changes=new Map();
   // Merge only contiguous runs on a single baseline. Never bridge a column gap.
   const joined=original.layout.map(runs=>{
    const rows=[];
    for(const r of runs){
     const p=rows.at(-1),gap=p?r.t[4]-p.t[4]-p.w:0;
     if(p&&!p.t[1]&&!p.t[2]&&!r.t[1]&&!r.t[2]&&Math.abs(r.t[5]-p.t[5])<.2&&Math.abs(p.h-r.h)<.25&&gap>=-.25&&gap<r.h*.65&&r.start>=p.start+p.text.length&&r.start-p.start-p.text.length<=2&&!original.text.slice(p.start+p.text.length,r.start).trim()&&!original.text.slice(p.start+p.text.length,r.start).includes('\n')){
      p.w+=gap+r.w;p.text=original.text.slice(p.start,r.start+r.text.length);
     }else rows.push({...r});
    }
    return rows;
   });
   for(const edit of chosen){
    let found=false;
    for(const [i,runs] of original.layout.entries()){
     const run=joined[i].find(r=>r.start<=edit.start&&r.start+r.text.length>=edit.start+edit.before.length);
     if(!run)continue;
     const start=edit.start-run.start;
     if(run.text.slice(start,start+edit.before.length)!==edit.before||run.t[1]||run.t[2]||run.t[0]<=0||run.t[3]<=0||run.h<4||run.w<5)break;
     if(!changes.has(i))changes.set(i,new Map());
     const group=changes.get(i);
     if(!group.has(run))group.set(run,[]);
     group.get(run).push({...edit,start});found=true;break;
    }
    if(!found)throw Error('An edit crosses text blocks or uses OCR. Use Download revised PDF for a reflowed copy.');
   }
   for(let i=0;i<source.numPages;i++){
    status.textContent='Preparing page '+(i+1)+' of '+source.numPages;
    if(!changes.has(i)){const [copy]=await output.copyPages(raw,[i]);output.addPage(copy);continue}
    const page=await source.getPage(i+1),scale=2,view=page.getViewport({scale});
    if(view.rotation||view.width*view.height>12000000||page.userUnit!==1)throw Error('Unsupported page size or rotation. Choose the reflowed PDF.');
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
    const ctx=canvas.getContext('2d');
    await page.render({canvasContext:ctx,viewport:view}).promise;
    const overlays=[];
    for(const [run,edits] of changes.get(i)){
     const [x,y]=view.convertToViewportPoint(run.t[4],run.t[5]);
     const replacement=PaperReview.apply(run.text,edits);
     const size=Math.min(run.h,run.w/font.widthOfTextAtSize(replacement,1));
     if(size<run.h*.8)throw Error('An edit does not fit its original space. Use the reflowed PDF.');
     const box=[Math.floor(x)-1,Math.floor(y-run.h*scale*.85),Math.ceil(run.w*scale)+2,Math.ceil(run.h*scale*1.12)];
     const [left,up,w,h]=box;
     if(left<0||up<0||left+w>canvas.width||up+h>canvas.height)throw Error('Text outside the page. Use the reflowed PDF.');
     if(original.layout[i].some(other=>{if(other.start>=run.start&&other.start<run.start+run.text.length)return false;
      const [a,b]=view.convertToViewportPoint(other.t[4],other.t[5]);
      return a<left+w&&a+other.w*scale>left&&b>up&&b-other.h*scale*.8<up+h;
     }))throw Error('Overlapping column or table detected. Use a reflowed PDF.');
     const pixels=ctx.getImageData(...box).data;
     let white=0;
     for(let j=0;j<pixels.length;j+=4)if(Math.min(pixels[j],pixels[j+1],pixels[j+2])>245)white++;
     if(white/(w*h)<.55)throw Error('Background too complex. Use the reflowed PDF.');
     ctx.fillStyle='white';ctx.fillRect(...box);
     overlays.push({replacement,x:x/scale,y:(view.height-y)/scale,size});
    }
    const image=await output.embedPng(canvas.toDataURL()),width=view.width/scale,height=view.height/scale;
    const out=output.addPage([width,height]);out.drawImage(image,{x:0,y:0,width,height});
    for(const {replacement,...options} of overlays)out.drawText(replacement,{...options,font});
    canvas.width=canvas.height=0;page.cleanup();
   }
   return output.save();
  }finally{await task.destroy()}
 }
 const ids=['getPDF','getWord','getTex','getReport','layoutPDF'];
 for(const id of ids)el(id).onclick=async()=>{
  const snapshot=Studio.current();if(!snapshot)return;
  const {text,chosen,base,comparison}=snapshot,format=el('format').value,two=['ieee','acm'].includes(format);
  const prefix=(chosen.length?'revised':'reviewed')+(format!=='single'&&id!=='layoutPDF'?'-'+format:'');
  for(const k of ids)el(k).disabled=true;
  status.textContent='Preparing download…';
  try{
   let data,ext,type='application/octet-stream';
   if(id==='getWord'){
    await script('fflate.js','fflate');data=word(text,two,format);ext='docx';type='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
   }else if(id==='getReport'){
    ext='json';type='application/json';data=JSON.stringify({original:base,revised:{text,comparison},edits:chosen},null,2);
   }else if(id==='getTex'){ext='tex';data=latex(text,format);type='text/plain;charset=utf-8'}
   else{await script('pdf-lib.min.js','PDFLib');ext='pdf';type='application/pdf';data=id==='layoutPDF'?await layout(snapshot):await flow(text,two,format)}
   if(snapshot!==Studio.current())return;
   const filename=prefix+(id==='layoutPDF'?'-layout':'')+'.'+ext;
   save(filename,data,type);status.textContent='Download requested · '+filename;
  }catch(e){status.textContent='Could not export. '+e.message}
  finally{for(const k of ids)el(k).disabled=false}
 };
})();
