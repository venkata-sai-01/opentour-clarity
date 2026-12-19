import {openModel,embed} from '../encoder3.js';
import {compare} from '../checker.js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const input=process.argv[2]?readFileSync(process.argv[2]):Buffer.from(await (await fetch('https://sbert.net/datasets/stsbenchmark.tsv.gz')).arrayBuffer());
if(createHash('sha256').update(input).digest('hex')!=='aa3ae9b0060fdab8a7239df4bed7668086b4181e7cf6e921d086a70f9e42c17e')throw Error('Verify dataset version before use.');
const model=await openModel();
function ranks(list){
 const order=list.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v),r=[];
 for(let i=0;i<order.length;){
  let j=i+1;while(j<order.length&&order[j].v===order[i].v)j++;
  for(let k=i;k<j;k++)r[order[k].i]=(i+j-order.length)/2;
  i=j;
 }
 return r;
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function rho(x,y){const a=ranks(x),b=ranks(y);return +(dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b))).toFixed(4)}
const sets={};
for(const line of gunzipSync(input).toString().trimEnd().split(/\r?\n/).slice(1)){
 const [split,,,,,gold,x,y]=line.split('\t');
 if(!x||!y)throw Error('Incomplete input');
 const a=await embed(model,x),b=await embed(model,y);
 const cosine=dot(a,b),jaccard=compare(x,[y],3).sources[0].vocabulary/100;
 (sets[split]??=[]).push([Number(gold),jaccard,cosine,.8*cosine+.2*jaccard]);
}
for(const [split,rows] of Object.entries(sets)){
 const col=i=>rows.map(r=>r[i]);
 console.log(split,rows.length,'Jaccard, MiniLM, 80/20 blend',...[1,2,3].map(i=>rho(col(0),col(i))));
}
