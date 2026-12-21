const {compare}=require('../checker');
const review=require('../review4'),catalog=require('../catalog4.json');
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const fail=(n,error)=>res.status(n).json({error});
 if(req.method!=='POST')return fail(405,'POST only');
 if(!req.headers['content-type']?.startsWith('application/json'))return fail(415,'Send application/json');
 const {text,sources,language='en',minimum=5}=req.body||{};
 const valid=s=>typeof s==='string'&&s.length<=30000&&s.trim();
 if(!valid(text)||!Array.isArray(sources)||!sources.length||sources.length>10||!sources.every(valid)||sources.join('').length>100000||!['en','hi','te'].includes(language)||!Number.isInteger(minimum)||minimum<3||minimum>12)return fail(400,'Check input bounds in the API guide.');
 const {score,matched,total,spans,attribution}=compare(text,sources,minimum,false,language);
 return res.status(200).json({version:4,exact:{score,matched,total,spans,attribution},evidence:review.evidence(text,sources.map(text=>({text})),language),relatedTitles:review.rank(text,catalog,language),notice:'Review candidates only. Source numbers in evidence start at 1. Attribution indices start at 0.'});
};
