const assert=require('node:assert/strict');
const {compare,reviewMatches}=require('../checker.js'),fingerprint=require('../fingerprints.js');
const sentence='Artificial intelligence is transforming the future of education.';
const data=fingerprint(sentence,[{name:'Same',text:sentence},{name:'Short',text:'one two'}]);
assert.deepEqual(data.sample,['artificial intelligence is transforming','intelligence is transforming the','is transforming the future','transforming the future of','the future of education']);
assert.equal(data.rows[0].estimate,1);
assert.equal(data.rows[0].candidate,true);
assert.equal(data.rows[1].candidate,false);
const draft=Array.from({length:1000},(_,i)=>'term'+i);
const make=(a,b)=>draft.slice(a,b).join(' ');
const report=compare(make(0,1000),[make(0,120),make(200,280),make(400,450),make(240,270)],4);
assert.equal(report.matched,250);assert.equal(reviewMatches(report).shared,30);assert.equal(report.score,25);
const research=require('../api/research.js');
async function check(q,code){
  let output;
  await research({method:'GET',query:{q}},{setHeader(){},status(n){assert.equal(n,code);return this;},json(body){output=body;}});
  return output;
}
(async()=>{
  await check('https://example.org',400);
  const old=global.fetch;
  try{
    global.fetch=async url=>{
      const host=new URL(url).hostname;
      if(host==='api.openalex.org')return Response.json({results:[
        {title:'Permitted title',id:'https://openalex.org/W1',primary_location:{is_oa:true,license:'cc-by'},abstract_inverted_index:{hello:[0,2],there:[1]}},
        {title:'Metadata',id:'https://openalex.org/W2',abstract_inverted_index:{restricted:[0]}}]});
      if(host==='export.arxiv.org')return new Response('<feed><entry><title>Paper</title><id>http://arxiv.org/abs/2020.1000</id></entry></feed>');
      return new Response('Unavailable',{status:503});
    };
    const d=await check('public education',200);
    assert.deepEqual(d.rows.map(x=>x.text),['hello there hello','Metadata','Paper']);
    assert.equal(d.providers.find(x=>x.provider==='Europe PMC').status,'HTTP 503');
    console.log('Four-word windows, MinHash, LSH, unique coverage and research API fixtures passed');
  }finally{global.fetch=old;}
})().catch(e=>{console.error(e);process.exitCode=1;});
