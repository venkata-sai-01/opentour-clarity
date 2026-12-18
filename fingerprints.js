// Diagnostic signals only. Exact matching always checks every selected source.
function fingerprintScan(paper,refs,lang='en'){
  function mix(x){x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0;}
  const segment=typeof module==='undefined'?tokens:require('./checker.js').tokens;
  function signature(text){
    const words=segment(text,lang),grams=[],unique=new Set(),prints=new Set(),sample=[];
    for(let i=0;i+3<words.length;i++){
      const gram=words.slice(i,i+4).map(t=>t.word).join(' ');
      if(i<5)sample.push(gram);
      let h=2166136261;
      for(let j=0;j<gram.length;j++)h=Math.imul(h^gram.charCodeAt(j),16777619);
      grams.push(h>>>0);unique.add(h>>>0);
    }
    const width=Math.min(4,grams.length);
    for(let i=width-1;width&&i<grams.length;i++){
      let k=i;for(let j=i-1;j>i-width;j--)if(grams[j]<grams[k])k=j;
      prints.add(grams[k]);
    }
    const sig=new Uint32Array(64).fill(0xffffffff);
    for(const h of unique)for(let k=0;k<64;k++){
      const val=mix(h^Math.imul(k+1,0x9e3779b1));if(val<sig[k])sig[k]=val;
    }
    const bands=new Set();
    if(unique.size)for(let i=0;i<64;i+=4)bands.add(i+'-'+sig.slice(i,i+4).join('/'));
    return {sig,bands,prints,sample,size:grams.length};
  }
  const draft=signature(paper);
  return {sample:draft.sample,grams:draft.size,prints:draft.prints.size,rows:refs.map(({name,text},index)=>{
    const other=signature(text);
    const shared=[...other.prints].filter(h=>draft.prints.has(h)).length;
    const candidate=[...other.bands].some(k=>draft.bands.has(k));
    const estimate=draft.size&&other.size?draft.sig.filter((x,i)=>x===other.sig[i]).length/64:0;
    return {index,name,shared,candidate,estimate};
  }).sort((a,b)=>b.estimate-a.estimate||b.shared-a.shared)};
}
if(typeof module!=='undefined')module.exports=fingerprintScan;
else if(typeof document==='undefined'){
  importScripts('checker.js');
  onmessage=({data})=>postMessage(fingerprintScan(data.paper,data.refs,data.lang));
}
