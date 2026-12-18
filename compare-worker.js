importScripts('checker.js');
onmessage=({data})=>{
  try{postMessage({result:compare(...data)});}
  catch(e){postMessage({error:e.message});}
};
