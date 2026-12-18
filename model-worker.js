// The worker loads one quantized model at a time. Only model resources are fetched.
import {env,AutoTokenizer,AutoModel,AutoModelForSequenceClassification} from './vendor/transformers.min.js';
env.allowLocalModels=false;
env.backends.onnx.wasm.numThreads=1;
const specs={
  mini:['Xenova/all-MiniLM-L6-v2','751bff37182d3f1213fa05d7196b954e230abad9'],
  mpnet:['Xenova/all-mpnet-base-v2','e086c5e0b3a57b0ce46dd6d9c0662948860b35f3'],
  e5:['Xenova/multilingual-e5-large','00fc3aeb3dbb95842de2ac1961d33c6319acf57b'],
  bge:['Xenova/bge-m3','4de13258303883538bd53b696b452bf8099f0858'],
  rank:['perlets/bge-reranker-v2-m3','d720a392440420c43d7049cc40ff458f5374b43d'],
  ai:['onnx-community/roberta-base-openai-detector-ONNX','54895bd11f34b47a01369d25b2255224717409b8']
};
let loaded,network,tokenizer;
const status=progress=>postMessage({progress});
async function load(name){
  if(loaded===name)return;
  if(network){await network.dispose();loaded=network=tokenizer=null;}
  const [repo,revision]=specs[name];
  status('Opening '+repo+'…');
  const progress_callback=e=>{
    if(e.status==='progress'&&e.file?.endsWith('.onnx'))status('Loading '+repo+' · '+Math.round(e.progress)+'%');
  };
  tokenizer=await AutoTokenizer.from_pretrained(repo,{revision,progress_callback});
  const type=name==='rank'||name==='ai'?AutoModelForSequenceClassification:AutoModel;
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
async function analyze({text}){
  if(text.trim().length<400||text.length>12000)throw Error('Use 400–12,000 characters of English prose for this model.');
  await load('ai');
  const index=Object.entries(network.config.id2label||{}).find(([,v])=>v==='Fake')?.[0];
  if(index==null)throw Error('Unexpected model labels.');
  const steps=Math.ceil(Math.max(text.length-800,0)/400);
  const sums=new Float32Array(text.length),counts=new Uint16Array(text.length);
  for(let i=0;i<=steps;i++){
    const start=steps?Math.floor(i*(text.length-800)/steps):0;
    const part=text.slice(start,start+800),encoded=tokenizer(part);
    if(encoded.input_ids.dims[1]>512)continue;
    const {logits}=await network(encoded);
    const p=1/(1+Math.exp(logits.data[1-index]-logits.data[index]));
    for(let k=start;k<start+part.length;k++){sums[k]+=p;counts[k]++;}
  }
  let assessed=0,flagged=0;
  for(let i=0;i<counts.length;i++)if(counts[i]){
    sums[i]/=counts[i];assessed++;if(sums[i]>=.5)flagged++;
  }
  if(!assessed)throw Error('No suitable text windows. Try a shorter English sample.');
  const sentences=[];
  for(const m of text.matchAll(/[^.!?\n]+[.!?]*/gu)){
    if(!m[0].trim())continue;
    let sum=0,n=0;
    for(let i=m.index;i<m.index+m[0].length;i++)if(counts[i]){sum+=sums[i];n++;}
    sentences.push({score:n?sum/n:null,text:m[0].trim()});
  }
  return {label:'Historical English GPT-2 baseline',sentences,assessed,total:text.length,flagged:flagged/assessed,validation:null};
}
self.onmessage=async({data})=>{
  try{postMessage({result:await(data.model==='ai'?analyze(data):search(data))});}
  catch(e){postMessage({error:String(e.message).slice(0,230)});}
};
