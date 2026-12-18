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
let arxivAt=0;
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
    return ['https://www.ebi.ac.uk/europepmc/webservices/rest/search',{query:'('+q+') AND OPEN_ACCESS:Y',format:'json',resultType:'core',pageSize:8},
      d=>d.resultList.result.map(x=>row(x.title,x.doi?doi(x.doi):'https://europepmc.org/article/'+encodeURIComponent(x.source)+'/'+encodeURIComponent(x.id),
        cc(x.license)?x.abstractText:'',cc(x.license)&&x.abstractText?'Abstract · '+x.license+' · '+(x.authorString||'see article').slice(0,150):'Title only'))];
  },
  async PubMed(q){
    const base='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
    const first=await fetch(base+'esearch.fcgi?'+new URLSearchParams({db:'pubmed',retmode:'json',retmax:6,term:q+' AND free full text[sb]'}),
      {signal:AbortSignal.timeout(3200),headers:{'User-Agent':agent},redirect:'error'});
    if(!first.ok)throw Error('unavailable');
    const ids=(await first.json()).esearchresult.idlist;
    if(!ids.length)throw Error('empty');
    return [base+'esummary.fcgi',{db:'pubmed',retmode:'json',id:ids.join(',')},
      d=>d.result.uids.map(id=>row(d.result[id].title,'https://pubmed.ncbi.nlm.nih.gov/'+id+'/'))];
  },
  Wikipedia(q){
    return ['https://en.wikipedia.org/w/api.php',{action:'query',format:'json',generator:'search',gsrlimit:6,gsrsearch:q,prop:'extracts',exlimit:6,explaintext:1,exintro:1},
      d=>{if(d.error)throw Error('invalid response');return Object.values(d.query?.pages||{}).map(x=>row(x.title,'https://en.wikipedia.org/?curid='+x.pageid,x.extract,'Introduction · Wikipedia contributors · CC BY-SA 4.0'));}];
  },
  Web(q){
    if(!process.env.BRAVE_SEARCH_API_KEY)throw Error('key needed');
    return ['https://api.search.brave.com/res/v1/web/search',{q,count:6,safesearch:'strict'},
      d=>(d.web?.results||[]).map(x=>row(x.title,x.url,x.description,'Search snippet · Brave')),{'X-Subscription-Token':process.env.BRAVE_SEARCH_API_KEY}];
  }
};
async function search(q,provider){
  try{
    const [url,params,parse,headers]=await providers[provider](q);
    const opts={signal:AbortSignal.timeout(provider==='PubMed'?4800:8500),redirect:'error',headers:{'User-Agent':agent,...headers}};
    let r=await fetch(url+'?'+new URLSearchParams(params),opts);
    if(provider==='Europe PMC'&&r.status===503){
      await r.body?.cancel();
      r=await fetch(url+'?'+new URLSearchParams({...params,resultType:'lite'}),opts);
    }
    if(!r.ok)return {provider,status:'HTTP '+r.status,rows:[]};
    let size=0;const pieces=[];
    for await(const b of r.body){
      size+=b.length;if(size>2000000)throw Error('response too large');pieces.push(b);
    }
    const raw=Buffer.concat(pieces).toString('utf8');
    const rows=parse(provider==='arXiv'?raw:JSON.parse(raw)).filter(x=>x.name&&x.text&&/^https:\/\/\S+$/i.test(x.url)&&x.url.length<1500)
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
  const groups=await Promise.all(Object.keys(providers).map(name=>search(q,name)));
  const seen=new Set(),rows=[];
  for(const {rows:items} of groups)for(const item of items){
    const key=item.url.toLowerCase();
    if(!seen.has(key)){rows.push(item);seen.add(key);}
    else if(item.rights!=='Title only'){
      const i=rows.findIndex(x=>x.url.toLowerCase()===key);
      if(rows[i].rights==='Title only')rows[i]=item;
    }
  }
  return res.status(200).json({providers:groups.map(({provider,status,rows})=>({provider,status,count:rows.length})),rows});
};
