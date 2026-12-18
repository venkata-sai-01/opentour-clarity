// Identical transformation for offline training and interactive inference.
export async function features(key,model,tokenizer,text){
  const input=tokenizer(text,{truncation:true,max_length:256});
  if(input.input_ids.dims[1]>=256)throw Error('Use a shorter, plain English passage.');
  const out=await model(input);
  const tensor=out.last_hidden_state||out.logits;
  const width=tensor.dims.at(-1),count=tensor.data.length/width;
  const size=Math.min(768,width),vector=new Float64Array(size);
  for(let i=0;i<count;i++){
    for(let j=0;j<size;j++){
      // ModernBERT exposes token logits. Use a fixed vocabulary projection.
      vector[j]+=tensor.data[i*width+(width>size?(j*61)%width:j)]/count;
    }
  }
  const words=text.toLowerCase().match(/[a-z]+/g)||[];
  const rate=pattern=>(text.match(pattern)||[]).length;
  const stats=[words.length,new Set(words).size,words.filter(w=>w.length>7).length,
    rate(/[.,]/g),rate(/[:;()]/g),rate(/[0-9]/g),rate(/[A-Z]/g),rate(/['"]/g),
    rate(/\b(?:the|a|an)\b/gi),rate(/\b(?:and|or|but)\b/gi),rate(/\b(?:is|are|was|were)\b/gi),
    rate(/\b(?:it|this|that|these|those)\b/gi)];
  if(!vector.every(Number.isFinite))throw Error('Invalid encoder output for '+key);
  return [...vector,...stats];
}

export function predict(head,x){
  if(x.length!==head.weights.length)throw Error('Classifier dimensions changed. Reload this page.');
  const value=x.reduce((sum,v,i)=>sum+v*head.weights[i],head.bias);
  if(!Number.isFinite(value))throw Error('Invalid classifier score.');
  return 1/(1+Math.exp(-value));
}
