'use strict';
const Review4=(()=>{
 const tokenise=typeof require==='function'&&typeof module!=='undefined'?require('./checker').tokens:tokens;
 function terms(text,lang='en'){
  const stop=new Set('from that have this these were with into they your also been than their which there then using only study results paper show shows studies previous हमने लिए तथा और है में की को हैं यह पर का और एक ఈ కోసం మరియు ఒక నుంచి'.split(' '));
  return new Set(tokenise(text,lang).map(w=>w.word).filter(w=>w.length>1&&!stop.has(w)));
 }
 function rank(text,rows,lang){
  const q=terms(text.slice(0,12000),lang);
  return rows.map(([title,year,url])=>{
   const words=terms(title,lang),shared=[...words].filter(w=>q.has(w));
   return {title,year,url,shared,score:shared.length/Math.sqrt(Math.max(1,q.size*words.size))};
  }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,8);
 }
 function evidence(text,refs,lang){
  const lines=text.match(/[^.!?\n।]+[.!?।]?/gu)||[],pool=refs.map(r=>terms(r.text.slice(0,30000),lang));
  const out=[];
  for(const line of lines){
   if(out.length>=20)break;
   if(!/\b(?:outperform\w*|improv\w*|significant\w*|report\w*|previous studies|demonstrat\w*)\b|\d+(?:\.\d+)?%|\[\d+\]/iu.test(line))continue;
   const claim=terms(line,lang);
   const hits=pool.map((set,i)=>({source:i+1,count:[...claim].filter(w=>set.has(w)).length})).sort((a,b)=>b.count-a.count);
   const first=hits[0],candidate=first?.count>=2?first.source:null;
   const cited=/\[\d+[^]*?\]|\([^)]*(?:19|20)\d\d[^)]*\)/.test(line);
   out.push({claim:line.trim().slice(0,350),cited,candidate,action:!candidate?'No close wording in checked excerpts. Verify the claim.':!cited?'Check possible attribution to S'+candidate:'Inspect S'+candidate+' for supporting evidence.'});
  }
  return out;
 }
 function fusion(scores){
  const pairs=new Map();
  for(const {model,rows} of scores){
   const seen=new Set();
   for(const [i,r] of rows.entries()){
    const key=JSON.stringify([r.name,r.draft,r.source]);
    if(seen.has(key))continue;
    seen.add(key);
    const x=pairs.get(key)||{name:r.name,draft:r.draft,source:r.source,models:[],rank:0};
    x.models.push(model);x.rank+=1/(61+i);pairs.set(key,x);
   }
  }
  return [...pairs.values()].sort((a,b)=>b.rank-a.rank).slice(0,5);
 }
 function simplify(s,lang){
  const rules=lang==='te'?[['ఈ విషయం గురించి చెప్పాలంటే','ఈ విషయంపై'],['అనే విషయాన్ని గుర్తించడం జరిగింది','అని గుర్తించారు'],['నిర్వహించడం జరిగింది','నిర్వహించారు'],['ఈ పరిశోధన యొక్క ఉద్దేశ్యం','ఈ పరిశోధన ఉద్దేశ్యం'],['ప్రస్తుత సమయంలో','ప్రస్తుతం']]:[['इस शोध का मुख्य उद्देश्य','इस शोध का उद्देश्य'],['इस बात को ध्यान में रखते हुए','इसे ध्यान में रखते हुए'],['के संबंध में','पर'],['वर्तमान समय में','वर्तमान में'],['का उपयोग किया गया है','का इस्तेमाल किया गया है']];
  for(const [a,b] of rules)s=s.replaceAll(a,b);
  return s.replace(/ +([।,?!])/gu,'$1').replace(/([\p{L}\p{M}]+)\s+\1(?=\s|[।,.!?]|$)/gu,(m,w)=>['है','में','का','की','के','को','और','ఈ','మరియు','యొక్క'].includes(w)?w:m);
 }
 return {rank,evidence,fusion,simplify};
})();
if(typeof module!=='undefined')module.exports=Review4;
