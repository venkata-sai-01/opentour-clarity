function tokens(text, language='en') {
  const norm = word => word.normalize('NFKC').toLocaleLowerCase(language);
  const result = [];
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(language, {granularity:'word'});
    // Bound segmentation cost without shifting offsets or splitting normal words.
    for(let offset=0;offset<text.length;){
      let end=Math.min(offset+8192,text.length);
      while(end<text.length&&!/\s/u.test(text[end]))end++;
      for(const {segment,index,isWordLike} of segmenter.segment(text.slice(offset,end))){
        if(isWordLike)result.push({word:norm(segment),start:offset+index,end:offset+index+segment.length});
      }
      offset=end;
    }
    return result;
  }
  return Array.from(text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu), m => ({
    word: norm(m[0]),
    start: m.index, end: m.index + m[0].length
  }));
}

function phrases(list, n) {
  const set = new Set();
  for (let i = 0; i+n <= list.length; i++) {
    const chunk = list.slice(i, i+n);
    if (!chunk.some(t => t.skip)) set.add(chunk.map(t => t.word).join(' '));
  }
  return set;
}

function overlap(a,b) {
  let common = 0;
  for (const key of a) if (b.has(key)) common++;
  return 100 * common / (a.size + b.size - common || 1);
}

function compare(text, refs, n=5, excludeQuotes=false, language='en', bibliography=false, filters={}) {
  if (!Number.isInteger(n) || n < 1) throw RangeError('Invalid phrase length');
  const list = tokens(text,language), covered = new Set(), spans = [], attribution = [], spanWords = [];
  if (excludeQuotes) {
    let i = 0;
    for (const m of text.matchAll(/"[^"]*"|“[^”]*”|«[^»]*»|「[^」]*」|『[^』]*』/gu)) {
      while (i < list.length && list[i].start < m.index+m[0].length) {
        list[i].skip = list[i].start >= m.index;
        i++;
      }
    }
  }
  if (bibliography) {
    const start = text.search(/^[ \t]*(?:#{1,6}\s*)?(references|bibliography|works cited|sources cited|సూచనలు|గ్రంథసూచి|संदर्भ सूची|referencias|bibliographie|参考文献|संदर्भ|المراجع)\s*[:：]?[ \t]*\r?$/imu);
    if (start>=0) for (const t of list) if(t.start>=start) t.skip=true;
  }
  if(filters.abstract){
    const m=/^[ \t]*(?:#{1,6}\s*)?abstract\b.*?(?=\r?\n[ \t]*\r?\n|^[ \t]*(?:#{1,6}\s*)?introduction\b|(?![\s\S]))/ims.exec(text);
    if(m)for(const t of list)if(t.start>=m.index&&t.start<m.index+m[0].length)t.skip=true;
  }
  const prompt=filters.template?.trim();
  if(prompt){
    let pos=0;
    for(let at=text.indexOf(prompt);at>=0;at=text.indexOf(prompt,at+prompt.length)){
      while(pos<list.length&&list[pos].start<at+prompt.length){
        if(list[pos].start>=at&&list[pos].end<=at+prompt.length)list[pos].skip=true;
        pos++;
      }
    }
  }
  if(list.length>180000)throw Error("Use up to 180,000 draft words. Split your document by chapter.");
  const origin=list.map(()=>[]);
  const total = list.filter(t => !t.skip).length;
  const vocab = phrases(list,1), pairs = phrases(list,2);
  let ignored=0;
  const minimum=filters.small?Math.max(n,Math.ceil(total/100)):n;
  const sources = refs.map((ref,id) => {
    const words = tokens(ref,language), keys = phrases(words,n), hits = new Set();
    for (let i=0; i+n<=list.length; i++) {
      const part = list.slice(i,i+n);
      if (part.some(t=>t.skip) || !keys.has(part.map(t=>t.word).join(' '))) continue;
      for (let j=i; j<i+n; j++) { hits.add(j); }
    }
    let kept=0;
    for(let a=0;a<list.length;){
      if(!hits.has(a)){a++;continue;}
      let b=a+1;
      while(hits.has(b))b++;
      if(b-a>=minimum){
        for(let j=a;j<b;j++){origin[j].push(id);covered.add(j);}
        kept+=b-a;
      }else ignored++;
      a=b;
    }
    return {matched:kept,exact:100*kept/(total||1), vocabulary:overlap(vocab,phrases(words,1)),
      bigram:overlap(pairs,phrases(words,2))};
  });
  for (let i=0; i<list.length; i++) {
    if (!covered.has(i)) continue;
    const start = list[i].start, first=i;
    while (covered.has(i+1) && origin[i].join()===origin[i+1].join()) i++;
    attribution.push(origin[i]);
    spanWords.push(i-first+1);
    spans.push([start,list[i].end]);
  }
  return {score:100*covered.size/(total||1), total, minimum, ignored, matched:covered.size,
    excluded:list.length-total, spans, spanWords, attribution, bibliography, sources, language, n, excludeQuotes};
}
// The original spans partition all matching words by their source set.
// Keep the original offsets stable for undo, navigation and JSON exports.
function reviewMatches(base, offSources=new Set(), offSpans=new Set()) {
  const sources=base.sources.map((source,id)=>({
    ...source, included:!offSources.has(id), matched:0, exact:0
  }));
  const spans=[], attribution=[], spanWords=[], originalIds=[];
  let matched=0, shared=0;
  for(let i=0;i<base.spans.length;i++){
    if(offSpans.has(i))continue;
    const ids=base.attribution[i].filter(id=>sources[id].included);
    if(!ids.length)continue;
    const count=base.spanWords[i];
    matched+=count;
    if(ids.length>1)shared+=count;
    for(const id of ids)sources[id].matched+=count;
    spans.push(base.spans[i]);
    originalIds.push(i);
    attribution.push(ids);
    spanWords.push(count);
  }
  for(const source of sources)source.exact=100*source.matched/(base.total||1);
  return {...base, sources, spans, attribution, spanWords, originalIds, shared, matched,
    score:100*matched/(base.total||1), initialScore:base.score,
    excludedHighlights:[...offSpans].map(i=>base.spans[i])};
}

function scoreBand(score){
  if(score===0)return 'blue';
  if(score<25)return 'green';
  if(score<50)return 'yellow';
  if(score<75)return 'orange';
  return 'red';
}
if (typeof module !== 'undefined') module.exports = { compare, tokens, scoreBand, reviewMatches };

// Find the first complete token sequence even with different case or punctuation.
// A joined highlight may combine separate matches, so a full occurrence is optional.
function locateSequence(source, passage, language){
  const need=tokens(passage,language).map(t=>t.word);
  if(!need.length)return null;
  const back=new Uint32Array(need.length);
  for(let i=1,j=0;i<need.length;i++){
    while(j&&need[i]!==need[j])j=back[j-1];
    if(need[i]===need[j])j++;
    back[i]=j;
  }
  const words=tokens(source,language);
  for(let i=0,j=0;i<words.length;i++){
    while(j&&words[i].word!==need[j])j=back[j-1];
    if(words[i].word===need[j])j++;
    if(j===need.length)return [words[i+1-j].start,words[i].end];
  }
  return null;
}
if(typeof module!=='undefined')module.exports.locateSequence=locateSequence;
