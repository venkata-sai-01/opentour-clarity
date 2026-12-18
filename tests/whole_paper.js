const assert=require('node:assert/strict');
const review=require('../paper-review');
const models=require('../research-models.json');
const heads=require('../writing-heads.json');
const input='  We make use of a small dataset.\r\nWe make use of it [3].\n“We make use of it.”\nWe work in order to help.\nReferences\nWe make use of it.';
const {out}=review.passages(input);
assert.equal(out.length,2);
const edits=out.map(x=>({...x,after:review.simplify(x.before)}));
assert.equal(review.apply(input,edits),input.replace('make use of','use').replace('in order to','to'));
assert.equal(review.apply(input,[edits[1]]),input.replace('in order to','to'));
assert.throws(()=>review.apply('a'+input,edits));
assert.throws(()=>review.apply(input,[edits[0],edits[0]]));
assert.equal(review.safe('Our test reached 95%.','Our test reached 96%.'),false);
assert.equal(review.safe('It is not the same.','It is the same.'),false);
assert.equal(review.passages('Our work uses $x$ in order to compute.').out.length,0);
assert.equal(models.filter(x=>x.browser).length,22);
for(const id of [92,93,94,95]){
  const h=heads[id],m=models.find(x=>x.id===id);
  assert.deepEqual([h.repo,h.revision],m.browser);
  assert.equal(h.weights.length,id===92?15:780);
  assert.ok(h.weights.every(Number.isFinite)&&Number.isFinite(h.bias));
  assert.equal(h.validation.tn+h.validation.fp,60);
  assert.equal(h.validation.tp+h.validation.fn,60);
}
console.log('Whole-paper editing, protected content and classifier metadata passed');
