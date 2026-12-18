// Public search proxy. Requests can only target these fixed APIs. No document uploads.
const agent='OpenTourClarity/1.0 (https://github.com/venkata-sai-01/opentour-clarity)';
const clean=s=>String(s||'').replace(/<[^>]{1,300}>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/gu,' ').trim();
const doi=d=>'https://doi.org/'+String(d).replace(/^https?:\/\/doi.org\//i,'');
const row=(name,url,text='',rights='Title only')=>({name:clean(name).slice(0,400),url,text:clean(text||name).slice(0,5000),rights});
const cc=s=>/^(?:cc[ -]?by(?: [1-4]\.0)?|cc0)$/i.test(s||'');
function openAlexWork(x){
  const where=x.primary_location,license=where?.license,words=[];
  if(where?.is_oa&&cc(license)){
    for(const [word,positions] of Object.entries(x.abstract_inverted_index||{}))
      for(const i of positions)if(Number.isInteger(i)&&i>=0&&i<800)words[i]=word;
  }
  const credit=(x.authorships||[]).map(a=>a.author?.display_name).filter(Boolean).join(', ').slice(0,160);
  return row(x.title,x.doi?doi(x.doi):x.id,words.join(' '),words.length?'Abstract · '+license+' · '+(credit||'see original'):'Title only');
}
let arxivAt=0,webAt=0;
const pmc='https://www.ebi.ac.uk/europepmc/webservices/rest/';
const safeLink=url=>{
  try{
    const u=new URL(url);
    return u.protocol==='https:'&&!u.username&&!u.password&&url.length<1500;
  }catch{return false;}
};
async function readBounded(r){
  let size=0;const pieces=[];
  for await(const b of r.body){
    size+=b.length;if(size>2000000)throw Error('response too large');pieces.push(b);
  }
  return Buffer.concat(pieces).toString('utf8');
}
// Europe PMC has separate search and reference-list services. Use only real
// MED identifiers from the parallel PubMed request, never user-provided URLs.
async function referenceFallback(q,primary,pubmed){
  const seeds=pubmed.rows.map(x=>x.url.match(/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)\/$/)?.[1]).filter(Boolean).slice(0,3);
  const terms=[...new Set(q.toLowerCase().split(' ').filter(t=>t.length>2))];
  const matches=new Map();
  const calls=await Promise.allSettled(seeds.map(async id=>{
    const r=await fetch(pmc+'MED/'+id+'/references?format=json&pageSize=60',{
      headers:{'User-Agent':agent},signal:AbortSignal.timeout(3300),redirect:'error'});
    if(!r.ok)throw Error('unavailable');
    const data=JSON.parse(await readBounded(r));
    if(!data.referenceList&&data.hitCount!==0)throw Error('invalid response');
    return data.referenceList?.reference||[];
  }));
  for(const call of calls)if(call.status==='fulfilled')for(const ref of call.value){
    const title=clean(ref.title);
    if(!title||ref.source!=='MED'||!/^\d+$/.test(ref.id))continue;
    const hits=terms.filter(t=>title.toLowerCase().includes(t)).length;
    if(terms.length&&!hits)continue;
    const item=row(title,'https://europepmc.org/article/MED/'+ref.id);
    matches.set(item.url,{hits,item:{...item,provider:'Europe PMC',via:'Reference list'}});
  }
  const rows=[...matches.values()].sort((a,b)=>b.hits-a.hits).slice(0,8).map(x=>x.item);
  if(!rows.length)return primary;
  return {provider:'Europe PMC',status:'ok',via:'references',direct:primary.status,rows};
}
const providers={
  OpenAlex(q){
    return ['https://api.openalex.org/works',{search:q,filter:'is_oa:true','per-page':8,select:'id,title,doi,primary_location,abstract_inverted_index,authorships',...(process.env.OPENALEX_API_KEY?{api_key:process.env.OPENALEX_API_KEY}:{})},
      d=>d.results.map(openAlexWork)];
  },
  Crossref(q){
    return ['https://api.crossref.org/works',{'query.bibliographic':q,rows:8,select:'DOI,title',filter:'license.url:https://creativecommons.org/licenses/by/4.0/'},
      d=>d.message.items.map(x=>row(x.title?.[0],doi(x.DOI)))];
  },
  arXiv(q){
    if(Date.now()-arxivAt<3100)throw Error('cooldown');
    arxivAt=Date.now();
    return ['https://export.arxiv.org/api/query',{search_query:q.split(' ').map(t=>'all:"'+t+'"').join(' AND '),max_results:6},
      xml=>{
        if(!/<feed\b/.test(xml)||/<title>Error<\/title>/.test(xml))throw Error('invalid response');
        return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([,v])=>{
          const url=v.match(/<id>\s*(https?:\/\/arxiv.org\/abs\/[^\s<]+)/)?.[1];
          return row(v.match(/<title>([\s\S]*?)<\/title>/)?.[1],url?.replace('http:','https:'));
        });
      }];
  },
  'Europe PMC'(q){
    return [pmc+'search',{query:'('+q+') AND OPEN_ACCESS:Y',format:'json',resultType:'core',pageSize:8},
      d=>d.resultList.result.map(x=>row(x.title,x.doi?doi(x.doi):'https://europepmc.org/article/'+encodeURIComponent(x.source)+'/'+encodeURIComponent(x.id),
        cc(x.license)?x.abstractText:'',cc(x.license)&&x.abstractText?'Abstract · '+x.license+' · '+(x.authorString||'see article').slice(0,150):'Title only'))];
  },
  async PubMed(q){
    const base='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
    const first=await fetch(base+'esearch.fcgi?'+new URLSearchParams({db:'pubmed',retmode:'json',retmax:6,term:q+' AND free full text[sb]'}),
      {signal:AbortSignal.timeout(3200),headers:{'User-Agent':agent},redirect:'error'});
    if(!first.ok)throw Error('unavailable');
    const ids=JSON.parse(await readBounded(first)).esearchresult.idlist;
    if(!ids.length)throw Error('empty');
    return [base+'esummary.fcgi',{db:'pubmed',retmode:'json',id:ids.join(',')},
      d=>d.result.uids.map(id=>row(d.result[id].title,'https://pubmed.ncbi.nlm.nih.gov/'+id+'/'))];
  },
  Wikipedia(q){
    return ['https://en.wikipedia.org/w/api.php',{action:'query',format:'json',generator:'search',gsrlimit:6,gsrsearch:q,prop:'extracts',exlimit:6,explaintext:1,exintro:1},
      d=>{if(d.error)throw Error('invalid response');return Object.values(d.query?.pages||{}).map(x=>row(x.title,'https://en.wikipedia.org/?curid='+x.pageid,x.extract,'Introduction · Wikipedia contributors · CC BY-SA 4.0'));}];
  },
  Web(q){
    if(!process.env.BRAVE_SEARCH_API_KEY){
      if(Date.now()-webAt<1000)throw Error('cooldown');
      webAt=Date.now();
      return ['https://api.mwmbl.org/api/v2/search/',{q},
        d=>d.results.filter(x=>safeLink(x.url)).slice(0,6).map(x=>
          row(x.title,x.url,x.content,x.content?'Search snippet · Mwmbl':'Title only'))];
    }
    return ['https://api.search.brave.com/res/v1/web/search',{q,count:6,safesearch:'strict'},
      d=>(d.web?.results||[]).map(x=>row(x.title,x.url,x.description,'Search snippet · Brave')),{'X-Subscription-Token':process.env.BRAVE_SEARCH_API_KEY}];
  }
};
async function search(q,provider){
  try{
    const [url,params,parse,headers]=await providers[provider](q);
    const opts={signal:AbortSignal.timeout(provider==='PubMed'||provider==='Europe PMC'?4400:8000),redirect:'error',headers:{'User-Agent':agent,...headers}};
    const r=await fetch(url+'?'+new URLSearchParams(params),opts);
    if(!r.ok)return {provider,status:'HTTP '+r.status,rows:[]};
    const raw=await readBounded(r);
    const rows=parse(provider==='arXiv'?raw:JSON.parse(raw)).filter(x=>x.name&&x.text&&safeLink(x.url))
      .slice(0,8).map(x=>({...x,provider}));
    return {provider,status:'ok',rows};
  }catch(e){
    if(e.message==='empty')return {provider,status:'ok',rows:[]};
    return {provider,status:['cooldown','key needed','response too large'].includes(e.message)?e.message:e.name==='TimeoutError'?'timeout':'unavailable',rows:[]};
  }
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const q=String(req.query?.q||'').trim().replace(/\s+/gu,' ');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  if(!/^[\p{L}\p{M}\p{N} .-]{3,120}$/u.test(q)||!/\p{L}/u.test(q)||q.split(' ').length>12)
    return res.status(400).json({error:'Enter 3–120 characters, up to 12 keywords. Use letters, numbers, spaces, hyphens or periods.'});
  const selected=req.query.source==='journal'?['Europe PMC','PubMed']:req.query.source==='general'?['Web']:Object.keys(providers);
  const jobs=Object.fromEntries(selected.map(name=>[name,search(q,name)]));
  if(jobs['Europe PMC'])jobs['Europe PMC']=Promise.all([jobs['Europe PMC'],jobs.PubMed]).then(([primary,med])=>
    primary.status==='ok'?primary:referenceFallback(q,primary,med).catch(()=>primary));
  const groups=await Promise.all(Object.values(jobs));
  if(jobs.Web)groups.find(g=>g.provider==='Web').via=process.env.BRAVE_SEARCH_API_KEY?'Brave':'Mwmbl';
  const seen=new Set(),rows=[];
  for(const {rows:items} of groups)for(const item of items){
    const key=item.url.toLowerCase();
    if(!seen.has(key)){rows.push(item);seen.add(key);}
    else if(item.rights!=='Title only'){
      const i=rows.findIndex(x=>x.url.toLowerCase()===key);
      if(rows[i].rights==='Title only')rows[i]=item;
    }
  }
  return res.status(200).json({providers:groups.map(({provider,status,rows,via,direct})=>({provider,status,count:rows.length,via,direct})),rows});
};
