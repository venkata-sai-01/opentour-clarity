const {compare}=require('../checker');
const clean=v=>String(v||'').replace(/<[^>]*>/g,'').slice(0,500);
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const fail=(code,error)=>res.status(code).json({error});
  if(req.method==='GET'){
    const doi=String(req.query.doi||'').trim();
    if(doi.length>180||!/^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/i.test(doi))return fail(400,'Enter a DOI such as 10.1038/nature14539');
    try{
      const r=await fetch('https://api.crossref.org/works/'+encodeURIComponent(doi),{signal:AbortSignal.timeout(7500),redirect:'error',headers:{'User-Agent':'OpenTourClarity/2.0 (https://opentour-clarity.vercel.app)'}});
      if(r.status===404)return fail(404,'No Crossref record. Check the DOI or another registry.');
      if(!r.ok)throw Error();
      const {message:m}=await r.json();
      if(m.DOI.toLowerCase()!==doi.toLowerCase())throw Error();
      return res.status(200).json({doi:m.DOI,title:clean(m.title?.[0]),authors:(m.author||[]).slice(0,25).map(a=>clean(a.name||[a.given,a.family].filter(Boolean).join(' '))),year:m.published?.['date-parts']?.[0]?.[0],publication:clean(m['container-title']?.[0])});
    }catch{return fail(503,'Crossref unavailable. Retry later.')}
  }
  if(req.method!=='POST')return fail(405,'Use POST to compare or GET for DOI lookup.');
  if(!req.headers['content-type']?.startsWith('application/json'))return fail(415,'Use application/json');
  const {text,sources,language='en',minimum=5}=req.body||{};
  const valid=s=>typeof s==='string'&&s.length<=30000&&!!s.trim();
  if(!valid(text)||!Array.isArray(sources)||!sources.length||sources.length>10||!sources.every(valid)||sources.join('').length>100000||
    !Number.isInteger(minimum)||minimum<3||minimum>20||!['en','te','hi'].includes(language))return fail(400,'Supply text, 1–10 sources, minimum 3–20 and language en, hi or te.');
  const {total,matched,score,spans,attribution}=compare(text,sources,minimum,false,language);
  return res.status(200).json({version:2,total,matched,score,spans,attribution});
};
