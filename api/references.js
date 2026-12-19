// Only a confirmed DOI is sent. Fixed hosts, no user-selected URLs.
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').slice(0,400);
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const doi=String(req.query.doi||'').trim().toLowerCase();
 if(req.method!=='GET'||doi.length>180||!/^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/i.test(doi))return res.status(400).json({error:'Invalid DOI'});
 const encoded=encodeURIComponent(doi);
 const lookups=[
 ['Crossref','https://api.crossref.org/works/'+encoded,d=>{
  const m=d.message;return [m.DOI,m.title?.[0],m.published?.['date-parts']?.[0]?.[0],m.author?.[0]?.family];
 }],
 ['OpenAlex','https://api.openalex.org/works/https://doi.org/'+doi+(process.env.OPENALEX_API_KEY?'?api_key='+encodeURIComponent(process.env.OPENALEX_API_KEY):''),d=>[d.doi,d.title,d.publication_year,d.authorships?.[0]?.author?.display_name]],
 ['Semantic Scholar','https://api.semanticscholar.org/graph/v1/paper/DOI:'+doi+'?fields=title,year,authors,externalIds',d=>[d.externalIds?.DOI,d.title,d.year,d.authors?.[0]?.name],process.env.SEMANTIC_SCHOLAR_API_KEY?{'x-api-key':process.env.SEMANTIC_SCHOLAR_API_KEY}:{}]
 ];
 const checks=await Promise.all(lookups.map(async([provider,url,parse,headers])=>{
  try{
   const r=await fetch(url,{headers:{'User-Agent':'OpenTourClarity/3 (https://opentour-clarity.vercel.app)',...headers},redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!r.ok)return {provider,status:r.status===404?'no record':'HTTP '+r.status};
   const [id,title,year,author]=parse(await r.json());
   if(!id||String(id).toLowerCase().replace(/^https?:\/\/doi\.org\//,'')!==doi)return {provider,status:'unconfirmed'};
   return {provider,status:'resolved',title:clean(title),year:Number(year)||null,author:clean(author)};
  }catch{return {provider,status:'unavailable'}}
 }));
 const hits=checks.filter(x=>x.status==='resolved');
 return res.status(200).json({id:doi,checks,found:hits.length,years:[...new Set(hits.map(x=>x.year).filter(Boolean))]});
};
