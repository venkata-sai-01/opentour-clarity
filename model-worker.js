// The worker loads one quantized model at a time. Only model resources are fetched.
import {env,AutoTokenizer,AutoModel,AutoModelForSeq2SeqLM,AutoModelForSequenceClassification} from './vendor/transformers.min.js';
env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
env.backends.onnx.wasm.wasmPaths=new URL('./vendor/',import.meta.url).href;
const specs={
  mini:['Xenova/all-MiniLM-L6-v2','751bff37182d3f1213fa05d7196b954e230abad9'],
  mpnet:['Xenova/all-mpnet-base-v2','e086c5e0b3a57b0ce46dd6d9c0662948860b35f3'],
  e5:['Xenova/multilingual-e5-large','00fc3aeb3dbb95842de2ac1961d33c6319acf57b'],
  bge:['Xenova/bge-m3','4de13258303883538bd53b696b452bf8099f0858'],
  rank:['perlets/bge-reranker-v2-m3','d720a392440420c43d7049cc40ff458f5374b43d'],
  ai:['onnx-community/tmr-ai-text-detector-ONNX','b9aa251e5bcda7e429fcc936767d921435945b60']
};
const hub=env.remoteHost;
let loaded,network,tokenizer;
const status=progress=>postMessage({progress});
async function load(name){
  if(loaded===name)return;
  if(network){await network.dispose();loaded=network=tokenizer=null;}
  if(!Object.hasOwn(specs,name)){
    const registry=await fetch('./research-models.json').then(r=>r.json());
    const spec=registry.find(x=>String(x.id)===name&&x.browser);
    if(!spec)throw Error('Unknown browser model.');
    specs[name]=spec.browser;
  }
  const [repo,revision]=specs[name];
  status('Opening '+repo+'…');
  env.remoteHost=hub;
  if(name==='ai'){
    const info=await fetch(new URL('./models/version.json',import.meta.url)).then(r=>r.ok?r.json():null).catch(()=>null);
    if(info?.rev===revision&&info.repo===repo)env.remoteHost=new URL('./models/',import.meta.url).href;
  }
  const progress_callback=e=>{
    if(e.status==='progress'&&e.file?.endsWith('.onnx'))status('Loading '+(name==='ai'?'TMR RoBERTa':repo)+' · '+(Number.isFinite(e.progress)?Math.round(e.progress)+'%':Math.round(e.loaded/1000000)+' MB'));
  };
  tokenizer=await AutoTokenizer.from_pretrained(repo,{revision,progress_callback});
  const type=['54','230'].includes(name)?AutoModelForSeq2SeqLM:name==='rank'||name==='ai'?AutoModelForSequenceClassification:AutoModel;
  network=await type.from_pretrained(repo,{revision,progress_callback,device:'wasm',dtype:'q8'});
  loaded=name;
}
async function vector(text,query){
  const prefix=loaded==='e5'?(query?'query: ':'passage: '):'';
  const inputs=tokenizer(prefix+text,{truncation:true,max_length:256});
  const out=await network(inputs);
  const tensor=out.last_hidden_state||out.sentence_embedding;
  const [batch,n,size]=tensor.dims;
  const v=new Float32Array(size||n);
  const count=loaded==='bge'||!size?1:n;
  for(let i=0;i<count;i++)for(let j=0;j<v.length;j++)v[j]+=tensor.data[i*v.length+j];
  const norm=Math.hypot(...v)||1;
  return v.map(x=>x/norm);
}
const parts=text=>(text.match(/[^.!?。！？।\n]{1,400}[.!?。！？।]*/gu)||[]).map(t=>t.trim()).filter(t=>t.length>=8);
async function search({model,text,refs,rerank}){
  let queries=parts(text),docs=refs.flatMap(ref=>parts(ref.text).map(source=>({name:ref.name,url:ref.url,source})));
  if(!queries.length||!docs.length)throw Error('Add a paper and a reference with at least eight characters each.');
  const sampled=queries.length>24||docs.length>80;
  const spread=(a,n)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/(n-1))]);
  queries=spread(queries,24);docs=spread(docs,80);
  await load(model);
  const vectors=[];
  for(const q of queries)vectors.push(await vector(q,true));
  for(const [i,d] of docs.entries()){
    status('Comparing reference '+(i+1)+' of '+docs.length);
    const v=await vector(d.source,false);
    d.cosine=-Infinity;
    vectors.forEach((q,j)=>{
      const sim=q.reduce((sum,x,k)=>sum+x*v[k],0);
      if(sim>d.cosine){d.cosine=sim;d.draft=queries[j];}
    });
  }
  const rows=docs.sort((a,b)=>b.cosine-a.cosine).slice(0,20);
  if(rerank){
    await load('rank');
    for(const [i,row] of rows.entries()){
      status('Reranking pair '+(i+1)+' of '+rows.length);
      const pair=tokenizer(row.draft,{text_pair:row.source,truncation:true,max_length:512});
      const output=await network(pair);
      row.relevance=1/(1+Math.exp(-output.logits.data[0]));
    }
    rows.sort((a,b)=>b.relevance-a.relevance);
  }
  return {queries:queries.length,passages:docs.length,model:specs[model][0]+(sampled?" · sampled passages":""),rows:rows.slice(0,10)};
}
// Keep only the most recent draft's windows in worker memory. No text is sent
// to the model host. Each live edit reuses unchanged window scores.
let previous=new Map();
async function analyze({text}){
  if(text.trim().length<400)throw Error('Use at least 400 characters of English prose.');
  if(text.length>1000000)throw Error('Split drafts over 1 million characters.');
  await load('ai');
  const labels=network.config.id2label;
  if(labels?.[0]!=='human'||labels?.[1]!=='ai')throw Error('Unrecognized model labels.');
  const count=Math.min(29,Math.ceil(Math.max(0,text.length-800)/400)+1);
  const next=new Map(),spans=[];
  const sums=new Float32Array(text.length),counts=new Uint8Array(text.length);
  for(let i=0;i<count;i++){
    const start=count===1?0:Math.floor(i*(text.length-800)/(count-1));
    const part=text.slice(start,start+800);
    if(!part.trim())continue;
    let score=previous.get(part)??next.get(part);
    if(score===undefined){
      status('Analyzing passage '+(i+1)+' of '+count+' on this device…');
      const encoded=tokenizer(part);
      if(encoded.input_ids.dims[1]>512)continue;
      const {logits}=await network(encoded);
      score=1/(1+Math.exp(logits.data[0]-logits.data[1]));
      if(!Number.isFinite(score))throw Error('Invalid model output.');
    }
    next.set(part,score);
    spans.push({start,end:start+part.length,score,text:part});
    for(let k=start;k<start+part.length;k++){sums[k]+=score;counts[k]++;}
  }
  previous=next;
  let assessed=0,flagged=0,totalScore=0;
  for(let i=0;i<counts.length;i++)if(counts[i]){
    const mean=sums[i]/counts[i];
    totalScore+=mean;assessed++;
    if(mean>=.5)flagged++;
  }
  if(!assessed)throw Error('No suitable passages. Use English prose with fewer symbols.');
  return {label:'TMR RoBERTa',sentences:spans,assessed,total:text.length,flagged:flagged/assessed,
    mean:totalScore/assessed,validation:null};
}
async function words({vocab}){
  await load('mini');
  const entries=[];
  for(const word of vocab){
    status('Embedding word '+(entries.length+1)+' of '+vocab.length);
    entries.push([word,await vector(word,false)]);
  }
  return entries;
}
async function edit({model,text}){
  if(!['54','230'].includes(model))throw Error('Select a browser editor.');
  await load(model);
  const inputs=tokenizer((model==='230'?'grammar: ':'Correct the grammar of this sentence: ')+text);
  if(inputs.input_ids.dims[1]>256)throw Error('Use a shorter passage.');
  const result=await network.generate({...inputs,max_new_tokens:320,do_sample:false});
  if(result.dims[1]>=321)throw Error('Output reached the limit. Use a shorter passage.');
  return {text:tokenizer.batch_decode(result,{skip_special_tokens:true})[0].trim()};
}
self.onmessage=async({data})=>{
  try{postMessage({result:await(data.vocab?words(data):data.edit?edit(data):data.model==='ai'?analyze(data):search(data))});}
  catch(e){postMessage({error:String(e.message).slice(0,230)});}
};
