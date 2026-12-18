// Small, bounded passage comparisons. Each result has its own units.
const Evidence=(()=>{
  function frequencies(words){
    const map=new Map();
    for(const w of words)map.set(w,(map.get(w)||0)+1);
    return map;
  }

  function bm25(query,docs){
    const means=docs.reduce((s,d)=>s+d.length,0)/docs.length||1;
    const terms=new Set(query),freqs=docs.map(frequencies);
    const scores=docs.map(()=>0);
    for(const t of terms){
      const count=freqs.filter(f=>f.has(t)).length;
      const idf=Math.log1p((docs.length-count+.5)/(count+.5));
      freqs.forEach((f,i)=>{
        const tf=f.get(t)||0;
        scores[i]+=idf*tf*2.2/(tf+1.2*(.25+.75*docs[i].length/means));
      });
    }
    return scores;
  }

  // Smith–Waterman and Needleman–Wunsch share a recurrence, with distinct
  // start/end rules. Space is linear in source length.
  function align(a,b,local){
    let prev=Int32Array.from({length:b.length+1},(_,j)=>local?0:-j),best=0;
    for(let i=1;i<=a.length;i++){
      const curr=new Int32Array(b.length+1);
      curr[0]=local?0:-i;
      for(let j=1;j<=b.length;j++){
        const score=prev[j-1]+(a[i-1]===b[j-1]?2:-1);
        curr[j]=Math.max(score,prev[j]-1,curr[j-1]-1,local?0:-Infinity);
        best=Math.max(best,curr[j]);
      }
      prev=curr;
    }
    return local?best:prev[b.length];
  }

  // Count overlapping draft phrases of several lengths in one source pass.
  function aho(words,source){
    const root={edges:new Map(),hits:0};
    root.fail=root;
    for(let i=0;i<words.length;i++){
      let node=root;
      for(const word of words.slice(i,i+5)){
        if(!node.edges.has(word))node.edges.set(word,{edges:new Map(),hits:0});
        node=node.edges.get(word);
      }
      // Mark each distinct 3–5 gram once below.
    }
    const queue=[root];
    root.depth=0;
    for(const node of queue)for(const [w,child] of node.edges){
      let f=node.fail;
      while(f!==root&&!f.edges.has(w))f=f.fail;
      child.fail=node===root?root:f.edges.get(w)||root;
      child.depth=node.depth+1;
      child.hits=Number(child.depth>=3)+child.fail.hits;
      queue.push(child);
    }
    let node=root,total=0;
    for(const w of source){
      while(node!==root&&!node.edges.has(w))node=node.fail;
      node=node.edges.get(w)||root;
      total+=node.hits;
    }
    return total;
  }

  function style(words,text){
    const sentences=text.split(/[.!?。！？।\n]+/u).filter(s=>/\p{L}|\p{N}/u.test(s)).length||1;
    return [words.length/sentences,new Set(words).size/words.length,
      words.reduce((s,w)=>s+[...w].length,0)/words.length];
  }

  // Exact balanced transport over normalized term counts. Integer capacities
  // avoid rounding supply. Reverse edges permit reassigning earlier matches.
  function wmd(a,b,vectors){
    if(!a.length||!b.length||Math.max(a.length,b.length)>32)throw Error('Use 1–32 words on each side for Word Mover’s Distance.');
    const x=[...frequencies(a)],y=[...frequencies(b)],end=x.length+y.length+1;
    const graph=Array.from({length:end+1},()=>[]);
    function add(i,j,capacity,cost){
      const f={j,capacity,cost},r={j:i,capacity:0,cost:-cost};
      f.back=r;r.back=f;graph[i].push(f);graph[j].push(r);
    }
    let remaining=a.length*b.length,total=0;
    x.forEach(([w,n],i)=>{
      add(0,i+1,n*b.length,0);
      y.forEach(([u],j)=>{
        const v=vectors.get(w),z=vectors.get(u);
        const dist=Math.sqrt(v.reduce((s,t,k)=>s+(t-z[k])**2,0));
        add(i+1,1+x.length+j,remaining,dist);
      });
    });
    y.forEach(([,n],j)=>add(1+x.length+j,end,n*a.length,0));
    while(remaining){
      const d=graph.map(()=>Infinity),path=[];
      d[0]=0;
      for(let round=0;round<end;round++){
        let changed=false;
        graph.forEach((edges,i)=>{
          for(const edge of edges)if(edge.capacity&&d[i]+edge.cost<d[edge.j]-1e-10){
            d[edge.j]=d[i]+edge.cost;path[edge.j]=edge;changed=true;
          }
        });
        if(!changed)break;
      }
      if(!Number.isFinite(d[end]))throw Error('Invalid word vectors.');
      let flow=remaining;
      for(let i=end;i;i=path[i].back.j)flow=Math.min(flow,path[i].capacity);
      for(let i=end;i;i=path[i].back.j){
        path[i].capacity-=flow;path[i].back.capacity+=flow;
      }
      total+=flow*d[end];remaining-=flow;
    }
    return total/(a.length*b.length);
  }
  return {align,bm25,aho,style,wmd};
})();
if(typeof module!=='undefined')module.exports=Evidence;
