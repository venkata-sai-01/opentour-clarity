// Udacity mirror of the Clough & Stevenson simulated plagiarism corpus.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
import {compare} from '../checker.js';
const url='https://s3.amazonaws.com/video.udacity-data.com/topher/2019/January/5c4147f9_data/data.zip';
const input=process.argv[2]?readFileSync(process.argv[2]):Buffer.from(await (await fetch(url)).arrayBuffer());
if(createHash('sha256').update(input).digest('hex')!=='28a7b734b5b2d85a27c85c5da0885250831bfc6975902bc2b9c270cd21fb9ad3')throw Error('Unexpected dataset');
const zip=unzipSync(input),read=f=>new TextDecoder('windows-1252').decode(zip['data/'+f]);
const cases=read('file_information.csv').trim().split(/\r?\n/).slice(1).map(s=>s.split(',')).filter(r=>r[2]!=='orig');
if(cases.length!==95)throw Error('Incomplete corpus');
for(const threshold of [5,10,20]){
 const results={threshold,tp:0,fp:0,tn:0,fn:0,categories:{}};
 for(const [f,task,label] of cases){
  const {score}=compare(read(f),[read('orig_task'+task+'.txt')],5,false,'en',false);
  const flag=score>=threshold,positive=label!=='non';
  results[positive?flag?'tp':'fn':flag?'fp':'tn']++;
  const group=results.categories[label]??={total:0,flagged:0};
  group.total++;group.flagged+=Number(flag);
 }
 console.log(JSON.stringify(results));
}
