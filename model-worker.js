// The worker loads one quantized model at a time. Only model resources are fetched.
import {env,PreTrainedModel,AutoTokenizer,AutoModel,AutoModelForSeq2SeqLM,AutoModelForSequenceClassification} from './vendor/transformers.min.js';
import {features,predict} from './writing-features.mjs';
env.allowLocalModels=false;
let heads;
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
  // ERNIE is a standalone masked LM graph. mT5 retrieval needs only the encoder.
  let type=AutoModel;
  const options={revision,progress_callback,device:'wasm',dtype:'q8'};
  if(['53','54','55','68','72','73','230','232'].includes(name))type=AutoModelForSeq2SeqLM;
  if(['rank','ai','218'].includes(name))type=AutoModelForSequenceClassification;
  if(['48','67'].includes(name))type=PreTrainedModel;
  if(name==='67')options.model_file_name='encoder_model';
  network=await type.from_pretrained(repo,options);
  loaded=name;
}
async function vector(text,query){
  let prefix=loaded==='e5'?(query?'query: ':'passage: '):'';
  if(loaded==='22'&&query)prefix='Instruct: Retrieve passages discussing the same claim.\nQuery: ';
  if(['27','28'].includes(loaded))prefix=query?'search_query: ':'search_document: ';
  if(loaded==='33'&&query)prefix='Represent this sentence for searching relevant passages: ';
  const inputs=tokenizer(prefix+text,{truncation:true,max_length:256});
  const out=await network(inputs);
  const tensor=out.last_hidden_state||out.sentence_embedding;
  if(!tensor)throw Error('This checkpoint does not expose text embeddings.');
  const [batch,n,size]=tensor.dims;
  const v=new Float32Array(size||n);
  const count=['bge','33','22'].includes(loaded)||!size?1:n;
  const offset=loaded==='22'&&size?n-1:0;
  for(let i=0;i<count;i++)for(let j=0;j<v.length;j++)v[j]+=tensor.data[(i+offset)*v.length+j];
  if(loaded==='28'){
    const mean=v.reduce((s,x)=>s+x,0)/v.length;
    for(let i=0;i<v.length;i++)v[i]-=mean;
  }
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
async function analyze({text,model}){
  if(text.trim().length<400)throw Error('Use at least 400 characters of English prose.');
  if(text.length>1000000)throw Error('Split drafts over 1 million characters.');
  const experiment=model!=='ai';
  let head;
  if(experiment){
    heads??=await fetch('./writing-heads.json').then(r=>r.json());
    head=heads[model];
    if(!head)throw Error('Select a trained model.');
  }
  await load(model);
  if(experiment){
    if(specs[model][0]!==head.repo||specs[model][1]!==head.revision)throw Error('Model and classifier versions differ.');
  }else{
    const labels=network.config.id2label;
    if(labels?.[0]!=='human'||labels?.[1]!=='ai')throw Error('Unrecognized model labels.');
  }
  const width=experiment?400:800;
  const count=Math.min(experiment?10:29,Math.ceil(Math.max(0,text.length-width)/400)+1);
  const next=new Map(),spans=[];
  const sums=new Float32Array(text.length),counts=new Uint8Array(text.length);
  for(let i=0;i<count;i++){
    const start=count===1?0:Math.floor(i*(text.length-width)/(count-1));
    const part=text.slice(start,start+width);
    if(!part.trim())continue;
    const cacheKey=model+'|'+part;
    let score=previous.get(cacheKey)??next.get(cacheKey);
    if(score===undefined){
      status('Analyzing passage '+(i+1)+' of '+count+' on this device…');
      if(experiment){
        score=predict(head,await features(model,network,tokenizer,part));
      }else{
        const encoded=tokenizer(part);
        if(encoded.input_ids.dims[1]>512)continue;
        const {logits}=await network(encoded);
        score=1/(1+Math.exp(logits.data[0]-logits.data[1]));
      }
      if(!Number.isFinite(score))throw Error('Invalid model output.');
    }
    next.set(cacheKey,score);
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
  const label=experiment?'HC3 pilot · '+({92:'DeBERTa',93:'ELECTRA',94:'ModernBERT',95:'XLM-R'})[model]:'TMR RoBERTa';
  return {label,sentences:spans,assessed,total:text.length,flagged:flagged/assessed,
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
  if(!['53','54','230','232'].includes(model))throw Error('Select a browser editor.');
  await load(model);
  const inputs=tokenizer(({53:'summarize: ',54:'Correct the grammar of this sentence: ',230:'grammar: ',232:'Make this text more fluent: '})[model]+text);
  if(inputs.input_ids.dims[1]>256)throw Error('Use a shorter passage.');
  const result=await network.generate({...inputs,max_new_tokens:320,do_sample:false});
  if(result.dims[1]>=321)throw Error('Output reached the limit. Use a shorter passage.');
  return {text:tokenizer.batch_decode(result,{skip_special_tokens:true})[0].trim()};
}
async function experiment({model,text,source}){
  if(!['55','68','72','73','218'].includes(model))throw Error('Unknown experiment.');
  await load(model);
  const target={'68':'en_XX','72':'eng_Latn','73':'en'}[model];
  const options={src_lang:source,tgt_lang:target};
  const inputs=target?tokenizer._build_translation_inputs(text,{},options):tokenizer(text);
  if(inputs.input_ids.dims[1]>256)throw Error('Use a shorter passage.');
  if(model==='218'){
    const scores=Array.from((await network(inputs)).logits.data);
    if(scores.length!==3||!scores.every(Number.isFinite))throw Error('Invalid sentiment output.');
    const label=network.config.id2label[scores.indexOf(Math.max(...scores))];
    return {text:'Financial sentiment · '+label};
  }
  const settings=target?{forced_bos_token_id:options.forced_bos_token_id}:{min_length:0};
  const result=await network.generate({...inputs,...settings,max_new_tokens:160,num_beams:1,do_sample:false});
  if(result.dims[1]>=161)throw Error('Output limit reached. Shorten the input.');
  const decoded=tokenizer.batch_decode(result,{skip_special_tokens:true})[0].trim();
  if(!decoded)throw Error('No output. Check the source language and input.');
  return {text:decoded};
}
async function complete({model,text}){
  await load(model);
  const inputs=tokenizer(text);
  if(inputs.input_ids.dims[1]>96)throw Error('Shorten the sentence to 96 tokens.');
  const index=Array.from(inputs.input_ids.data,Number).indexOf(tokenizer.mask_token_id);
  if(index<0)throw Error('Include [MASK] once.');
  const {logits}=await network(inputs);
  const width=logits.dims.at(-1);
  const scores=logits.data.subarray(index*width,(index+1)*width);
  const best=[];
  scores.forEach((x,i)=>{
    if(best.length<5||scores[best[4]]<x){
      best.push(i);best.sort((a,b)=>scores[b]-scores[a]);best.length=Math.min(5,best.length);
    }
  });
  return {suggestions:best.map(i=>tokenizer.decode([i],{skip_special_tokens:true}).trim())};
}
self.onmessage=async({data})=>{
  try{postMessage({result:await(data.experiment?experiment(data):data.mask?complete(data):data.vocab?words(data):data.edit?edit(data):data.model==='ai'||data.classify?analyze(data):search(data))});}
  catch(e){postMessage({error:String(e.message).slice(0,230)});}
};
