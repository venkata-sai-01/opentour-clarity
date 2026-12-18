// Run from repository root. Pass the path of wiki_csai.jsonl and one model ID.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {AutoTokenizer,AutoModel,env} from '@huggingface/transformers';
import {features} from '../writing-features.mjs';
const [file,key,destination]=process.argv.slice(2);
if(existsSync(destination))throw Error('Choose a fresh output path');
const [repo,revision]=JSON.parse(readFileSync('writing-encoders.json'))[key];
if(process.env.ENCODER_DIR){
  env.allowRemoteModels=false;
  env.localModelPath=process.env.ENCODER_DIR;
}
const digest=s=>createHash('sha256').update(s).digest('hex');
const rows=[],seen=new Set(),input=readFileSync(file,'utf8');
for(const line of input.trim().split('\n')){
  const row=JSON.parse(line),group=digest(row.question.trim().toLowerCase());
  const pair=[row.human_answers[0],row.chatgpt_answers[0]].map(t=>(t||'').trim().slice(0,400));
  const ids=pair.map(t=>digest(t.toLowerCase().replace(/\s+/g,' ')));
  if(pair.some(t=>t.length!==400||!t.match(/[a-z]/i))||seen.has(group)||ids.some(x=>seen.has(x))||ids[0]===ids[1])continue;
  for(const id of [...ids,group])seen.add(id);
  rows.push({group,pair});
}
rows.sort((a,b)=>a.group.localeCompare(b.group));
if(rows.length<300)throw Error('Need 300 independent question pairs');
const tokenizer=await AutoTokenizer.from_pretrained(repo,{revision});
const model=await AutoModel.from_pretrained(repo,{revision,dtype:'q8',session_options:{intraOpNumThreads:3,interOpNumThreads:1}});
const matrix=[];
for(const [i,{pair}] of rows.slice(0,300).entries()){
  for(const text of pair)matrix.push(await features(key,model,tokenizer,text));
  if(i%50===0)console.log(key,i,matrix.at(-1).length);
}
await model.dispose();
writeFileSync(destination,JSON.stringify({key,repo,revision,source:digest(input),matrix}));
