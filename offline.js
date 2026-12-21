const version='clarity-quick-v4-1';
const paths=['review4.js','studio4.js','catalog4.json','studio3.js','exports3.js','imports.js','paper-review.js','fingerprints.js','evidence.js','vendor/pdf-lib.min.js','vendor/fflate.js','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','quick.html','quick.js','quick.css','checker.js','app.webmanifest','icon192.png','icon512.png'].map(p=>new URL(p,self.location).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(paths))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('clarity-quick-')&&k!==version).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&paths.includes(e.request.url)){
   e.respondWith(fetch(e.request).catch(()=>caches.open(version).then(c=>c.match(e.request))));
 }
});
