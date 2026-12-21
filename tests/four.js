const assert=require('node:assert/strict');
const review=require('../review4'),api=require('../api/v4');
const a={name:'one',draft:'example',source:'source one'};
const b={name:'two',draft:'example',source:'source two'};
const c={...a,draft:'a different passage'};
const scores=review.fusion([{model:'A',rows:[a,b]},{model:'B',rows:[c,b]}]);
assert.equal(scores[0].name,'two');
assert.equal(scores[0].models.length,2);
assert.equal(scores.length,3);
assert.ok(review.rank('plagiarism detection',require('../catalog4.json')).length);
assert.equal(review.simplify('ఈ పరిశోధన యొక్క ఉద్దేశ్యం','te'),'ఈ పరిశోధన ఉద్దేశ్యం');
assert.equal(review.simplify('वर्तमान समय में','hi'),'वर्तमान में');
const body={text:'Previous studies report improving sleep efficiency by 15%',sources:['Studies report improving sleep efficiency by 15%']};
function call(x){
 const res={setHeader(){},status(n){this.code=n;return this},json(r){this.data=r}};
 api({method:'POST',body:x,headers:{'content-type':'application/json'}},res);
 return res;
}
const r=call(body);
assert.equal(r.code,200);
assert.equal(r.data.evidence[0].candidate,1);
assert.ok(r.data.exact.score>0);
assert.equal(call({...body,sources:[]}).code,400);
assert.equal(call({...body,minimum:1}).code,400);
console.log('Rank fusion, title retrieval, multilingual edits and public API passed');
