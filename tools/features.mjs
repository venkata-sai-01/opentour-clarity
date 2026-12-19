import {readFileSync,writeFileSync} from 'node:fs';

const rows=JSON.parse(readFileSync('features.json','utf8'));
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const labels=['Area','Feature','OpenTour availability','How it works or what is missing','Public documentation'];
const options=column=>[...new Set(rows.map(r=>r[column]))].map(t=>'<option>'+escape(t)+'</option>').join('');
const csv=[labels,...rows].map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n');
writeFileSync('dist/public/features.csv','\uFEFF'+csv+'\r\n');
const states={'Browser':'ready','Partial':'some','Private setup':'private','Unavailable':'missing'};
const items=rows.map(row=>{
  if(row.length!==5||!Object.hasOwn(states,row[2])||!/^https:\/\/[a-z.]+\.(turnitin|gradescope|ithenticate)\.com\//.test(row[4]))throw Error('Invalid feature entry '+row[1]);
  const [area,name,status,description,url]=row.map(escape);
  return `<article data-area="${area}" data-status="${status}">
    <div><small>${area}</small><h2>${name}</h2><span class="${states[status]}">${status}</span></div>
    <div><p>${description}</p><a href="${url}" target="_blank" rel="noopener noreferrer">Public documentation ↗</a></div>
  </article>`;
}).join('\n');
writeFileSync('dist/public/features.html',`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Feature guide | OpenTour Clarity</title>
<link rel="canonical" href="https://opentour-clarity.vercel.app/features.html">
<meta name="description" content="Explore OpenTour Clarity’s similarity, writing and grading tools. Find which features work in the browser and which need a private classroom.">
<style>
*{box-sizing:border-box}body{margin:0;background:#f7faf8;color:#143b35;font:17px/1.55 system-ui,sans-serif}
main,header{max-width:1060px;margin:auto;padding:20px 28px}header,.actions,.summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}header{border-bottom:1px solid #c6dbd3}
header a:first-child{font-size:21px;text-decoration:none;font-weight:740}a{color:#046952;text-underline-offset:3px}
h1{font:normal clamp(38px,6vw,60px)/1.1 Georgia,serif;letter-spacing:-1px;margin:17px 0}
.intro{max-width:75ch}form{display:grid;grid-template-columns:2fr 1fr 1fr auto;align-items:end;gap:14px;padding:20px;border:1px solid #c9e0d7;border-radius:14px;background:#eaf5ef;margin-top:30px}
label{font-weight:650;font-size:14px}select,input,button{display:block;font:16px/1.3 system-ui;width:100%;min-width:0;border:1px solid #9abbb0;background:white;color:#173f38;padding:10px;border-radius:8px;margin-top:6px;min-height:45px}
button{cursor:pointer;background:#0b6252;color:white;font-weight:600;padding:10px 18px}
.summary{font-size:15px;margin:20px 0}.summary a{font-weight:600}
article{display:grid;grid-template-columns:minmax(220px,1fr) 2fr;gap:24px;padding:23px 2px;border-top:1px solid #c9ded6;overflow-wrap:anywhere}
[hidden]{display:none!important}article p{margin:0 0 10px}article a,header a{font-size:15px}
small{font-size:12px;font-weight:700;color:#527067;text-transform:uppercase;letter-spacing:1.1px}
h2{font-size:20px;margin:3px 0 10px;line-height:1.3}span{display:inline-block;border-radius:6px;font-size:13px;padding:3px 9px;font-weight:650}
.ready{background:#c8eedd;color:#134f39}.some{background:#fff0c7;color:#714b0f}.missing{background:#ebece9;color:#4d5450}.private{background:#deebfa;color:#18486f}
footer{padding:22px 0;border-top:1px solid #c9ded6;font-size:15px}p{color:#33544e}
@media(max-width:760px){main,header{padding:18px}form{grid-template-columns:1fr 1fr;padding:14px;gap:10px}label{min-width:0}label:first-child,button{grid-column:1/-1}article{grid-template-columns:1fr;gap:12px}article span{margin:0}}
@media(max-width:380px){form{grid-template-columns:1fr}}
@media print{form,header,.summary a{display:none}article{break-inside:avoid}}
</style></head><body>
<header><a href="./">OpenTour Clarity</a><a href="./?demo=campus">Try a sample report →</a></header>
<main>
<h1>What can I do here?</h1>
<p class="intro">Find the tools you can use in OpenTour Clarity. The guide compares our work with publicly documented Turnitin and related product features. OpenTour is independent. It has no access to Turnitin’s private submissions or licensed databases.</p>
<p class="intro">Browser tools run on your device. Some require a model download. Private setup needs a separate service. Partial means that only part of the workflow is supported.</p>
<form id="filters"><label>Find a feature<input type="search" id="query" placeholder="Try citations or rubric"></label>
<label>Area<select id="area"><option value="">All areas</option>${options(0)}</select></label>
<label>Availability<select id="state"><option value="">All statuses</option>${options(2)}</select></label>
<button type="reset">Clear filters</button></form>
<div class="summary"><strong role="status" id="count">${rows.length} features</strong><a href="features.csv" download="features.csv">Download full list (CSV) ↓</a></div>
<div id="entries">${items}</div>
<footer>Public documentation reviewed 19 December 2026. Coverage varies by product and license. This guide covers selected public workflows. <a href="https://github.com/venkata-sai-01/opentour-clarity">View the source code ↗</a></footer>
</main>
<script>
const form=document.getElementById('filters');
const cards=[...document.querySelectorAll('article')];
function filter(){
 const q=form.elements.query.value.trim().toLowerCase();
 const area=form.elements.area.value,state=form.elements.state.value;
 let visible=0;
 for(const card of cards){
  card.hidden=Boolean((area&&area!==card.dataset.area)||(state&&state!==card.dataset.status)||!card.textContent.toLowerCase().includes(q));
  if(!card.hidden)visible++;
 }
 document.getElementById('count').textContent=visible?visible+' of '+cards.length+' features':'No matching features. Clear filters to see all.';
}
form.oninput=form.onchange=filter;
form.onsubmit=e=>e.preventDefault();
form.onreset=()=>requestAnimationFrame(filter);
filter();
</script></body></html>`);
