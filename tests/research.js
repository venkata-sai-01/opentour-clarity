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
async function check(q,code,source){
  let output;
  await research({method:'GET',query:{q,source}},{setHeader(){},status(n){assert.equal(n,code);return this;},json(body){output=body;}});
  return output;
}
(async()=>{
  await check('https://example.org',400);
  const old=global.fetch,brave=process.env.BRAVE_SEARCH_API_KEY;
  delete process.env.BRAVE_SEARCH_API_KEY;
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
    const calls=[];
    global.fetch=async url=>{
      const u=new URL(url);calls.push(u.hostname);
      if(u.pathname.endsWith('/search'))return new Response('Offline',{status:503});
      if(u.pathname.endsWith('/esearch.fcgi'))return Response.json({esearchresult:{idlist:['1234']}});
      if(u.pathname.endsWith('/esummary.fcgi'))return Response.json({result:{uids:['1234'],'1234':{title:'Education in practice'}}});
      if(u.pathname.endsWith('/MED/1234/references'))return Response.json({referenceList:{reference:[
        {source:'MED',id:'1235',title:'An education paper'},{source:'MED',id:'1236',title:'An unrelated article'}]}});
      if(u.hostname==='api.mwmbl.org')return Response.json({results:[{title:'Education',url:'https://example.org/how',content:'A learning resource'},{title:'unsafe',url:'javascript:bad'}]});
      throw Error('Unexpected provider');
    };
    const refs=await check('education',200,'journal');
    assert.equal(refs.providers.length,2);
    assert.equal(refs.providers[0].direct,'HTTP 503');
    assert.equal(refs.providers[0].via,'references');
    assert.equal(refs.rows[0].url,'https://europepmc.org/article/MED/1235');
    assert.equal(refs.providers[0].count,1);
    assert(!calls.includes('api.mwmbl.org'));
    await new Promise(resolve=>setTimeout(resolve,1050));
    const web=await check('education',200,'general');
    assert.equal(web.providers[0].via,'Mwmbl');
    assert.equal(web.rows.length,1);
    assert.equal(web.rows[0].text,'A learning resource');
    console.log('Four-word windows, MinHash, LSH, unique coverage and research API fixtures passed');
  }finally{global.fetch=old;if(brave!==undefined)process.env.BRAVE_SEARCH_API_KEY=brave;}
})().catch(e=>{console.error(e);process.exitCode=1;});
