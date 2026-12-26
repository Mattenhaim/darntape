// This worker is built from the codec, signal processing and this listener.
// There is no pack, answer, case generator, other clip, or network request.
'use strict';
self.onmessage=e=>{
  try {
    const {primary,clips,ranges}=e.data;
    const result=TapeJoin.run(primary,clips,ranges);
    result.requests=result.gaps.map(g=>TapeJoin.request(g,primary.length,clips));
    if(e.data.audition===true)result.hint=TapeAudition.suggest(primary,clips,result);
    self.postMessage(result,result.hint?[result.output.buffer,result.hint.preview.buffer]:[result.output.buffer]);
  } catch(e) {self.postMessage({error:e.message});}
};
