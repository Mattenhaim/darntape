'use strict';
if (!globalThis.Darn) importScripts('wav.js','mender.js');
self.onmessage=event=>{
  try {
    const {primary,clips,ranges}=event.data;
    const result=globalThis.Darn.run(primary,clips,ranges);
    self.postMessage(result,[result.output.buffer]);
  } catch(e) {self.postMessage({error:e.message});}
};
