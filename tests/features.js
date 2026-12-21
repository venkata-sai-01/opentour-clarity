const assert=require('node:assert/strict');
const {compare,tokens}=require('../checker');
global.tokens=tokens;
const {advice,contrast}=require('../coach');
const example='A B C D E F\nReferences\nG H I J K';
let result=compare(example,['A B C D','C D E F','G H I J K'],3,false,'en',true);
assert.equal(result.total,6);
assert.equal(result.matched,6);
assert.deepEqual(result.attribution,[[0],[0,1],[1]]);
assert.equal(compare(example,['A B C D'],5).matched,0);
assert.equal(compare('“a b c” d e f',['a b c d e f'],3,true).matched,3);
assert.equal(compare('We discuss references in the paper',['in the paper'],3,false,'en',true).matched,3);
assert.ok(advice('“Here is a longer quotation”').some(x=>x.includes('attribution')));
assert.ok(advice('My citation [12]').some(x=>x.includes('reference list')));
assert.match(contrast('a b c. '.repeat(20),'a b c d e f. '.repeat(10),'en',{author:'A'},{author:'B'}),/author changed/);
console.log('Source attribution, filters, coaching and style checks passed');
const manuscript='Abstract\none two three\n\nIntroduction\nrepeat this prompt\nnew content here\nReferences\nbook title';
const cut=compare(manuscript,[manuscript],3,false,'en',true,{abstract:true,template:'repeat this prompt'});
assert.equal(cut.total,4);
assert.equal(cut.matched,3);
assert.equal(compare('one two X Y three four',['one two three four'],3,false,'en',false,{template:'X Y'}).matched,0);

const {similarPassages}=require('../discovery');
const related=similarPassages('Trees cool nearby streets with shade.',[
  {name:'a',text:'The street was busy.'},{name:'b',text:'Shade from nearby trees can cool streets.'}
]);
assert.equal(related.rows.length,1);
assert.equal(related.rows[0].name,'b');
assert.ok(related.rows[0].cosine>0&&related.rows[0].cosine<=1);
assert.throws(()=>similarPassages('nothing here',[]));

// Sharing words in a new order is a discovery result, not a verbatim match.
const passage='Copper bells greet hikers beyond pine ridges.';
const reordered={name:'reordered',text:'Beyond pine ridges, hikers greet copper bells.'};
const partial={name:'partial',text:'Copper bells echoed across the orchard.'};
const irrelevant={name:'unrelated',text:'Velvet ribbons decorate ceramic lanterns indoors.'};
const orderedSources=[partial,irrelevant,reordered];
for(const sources of [orderedSources,[...orderedSources].reverse()]){
  const rows=similarPassages(passage,sources).rows;
  assert.deepEqual(rows.map(row=>row.name),['reordered','partial']);
  assert.equal(rows[0].source,reordered.text);
  assert.ok(rows[0].cosine>rows[1].cosine);
}
const exactSource='Copper bells greet hikers.';
const compareExact=refs=>{
  const {matched,total,score,spans,attribution}=compare(passage,refs,4);
  return {matched,total,score,spans,attribution};
};
assert.equal(compareExact([reordered.text,irrelevant.text]).matched,0);
const exactBaseline=compareExact([exactSource]);
assert.equal(exactBaseline.matched,4);
assert.deepEqual(compareExact([exactSource,...orderedSources.map(source=>source.text)]),exactBaseline);
console.log('Browser passage retrieval passed');
const {scoreBand}=require('../checker');
assert.deepEqual([0,0.1,24.99,25,49.99,50,74.99,75,100].map(scoreBand),
 ['blue','green','green','yellow','yellow','orange','orange','red','red']);
const six='one two three four five six';
assert.equal(compare(six+' word'.repeat(594),[six],5,false,'en',false,{small:true}).matched,6);
assert.equal(compare(six+' word'.repeat(595),[six],5,false,'en',false,{small:true}).matched,0);
console.log('Color thresholds and exact 1% boundary passed');

const {reviewMatches}=require('../checker');
const original=compare('one two three four five six seven',
  ['one two three four', 'three four five six'],3);
assert.deepEqual(original.spanWords,[2,2,2]);
const both=reviewMatches(original);
assert.equal(both.matched,6);
assert.equal(both.shared,2);
const secondOnly=reviewMatches(original,new Set([0]));
assert.equal(secondOnly.matched,4);
assert.equal(secondOnly.shared,0);
assert.deepEqual(secondOnly.originalIds,[1,2]);
assert.deepEqual(secondOnly.sources.map(x=>x.matched),[0,4]);
const split=reviewMatches(original,new Set(),new Set([1]));
assert.deepEqual(split.excludedHighlights,[original.spans[1]]);
assert.deepEqual(split.sources.map(x=>x.matched),[2,2]);
assert.equal(split.matched,4);
assert.deepEqual(reviewMatches(original),both);
console.log('Reversible exclusions and overlapping source counts passed');
require('./research.js');
require("./evidence.js");
require('./whole_paper.js');

const {locateSequence}=require('../checker');
assert.deepEqual(locateSequence('a a a b','A A B','en'),[2,7]);
assert.deepEqual(locateSequence('...A, b. C!','a b c','en'),[3,10]);
assert.equal(locateSequence('first half extra second half','first half second half','en'),null);
assert.equal(locateSequence('word','...','en'),null);
const telugu='నమూనా పాఠ్యం';
assert.deepEqual(locateSequence(telugu,telugu,'te'),[0,telugu.length]);

const apiV2=require('../api/v2');
{
  const response={setHeader(){},status(code){this.code=code;return this},json(body){this.data=body}};
  const request=body=>apiV2({headers:{'content-type':'application/json'},method:'POST',body},response);
  request({text:'one two three four five six',sources:['two three four five six']});
  assert.equal(response.code,200);
  assert.equal(response.data.matched,5);
  assert.equal(response.data.text,undefined);
  request({text:'test',sources:['one'],minimum:-4});
  assert.equal(response.code,400);
  assert.equal(require('../paper-review').simplify('These results shows the the evidence.'),'These results show the evidence.');
}
