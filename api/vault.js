module.exports=(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='GET')return res.status(405).end();
 const url=process.env.SUPABASE_URL?.trim().replace(/\/$/,'');
 const key=process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(key))
   return res.status(200).json({configured:false});
 return res.status(200).json({configured:true,url,key});
};
