// Compare a newly computed result to the published demo, using filenames
// instead of indices. The Sprite orders inputs by cost. The UI orders by slot.
(function(root) {
  'use strict';
  const {RATE,write}=root.TapeWav;
  function compare(db,manifest,r) {
    if(!r.outputSHA256||r.inputs.some(f=>!f.sha256))return null;
    if(db.source!=='custom_api'||r.sampleRate!==RATE||r.inputs[0].name!=='mom.wav'||
       r.inputs.some(f=>manifest.sources[f.name]!==f.sha256))return {ok:false};
    const names=Object.keys(manifest.sources).slice(1);
    const used=r.inputs.slice(1).map(f=>f.name);
    if(new Set(used).size!==used.length||used.some(n=>!names.includes(n)))return {ok:false};
    const mask=used.reduce((m,n)=>m|(1<<names.indexOf(n)),0);
    const run=db.runs.find(x=>x.mask===mask);
    if(!run)return {ok:false,mask};
    const sources=r.gaps.map(g=>g.patch?used[g.patch.source]:null);
    const counts=r.recovered===run.recoveredSamples&&r.missing-r.recovered===run.openSamples;
    const choices=sources.length===run.decision.length&&sources.every((s,i)=>s===run.decision[i]);
    const bytes=r.outputSHA256===run.sha256;
    return {ok:counts&&choices&&bytes,mask,counts,choices,bytes,run};
  }
  async function sum(bytes) {
    const b=await root.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
  }
  // Evidence and the check run entirely on the five fixed example files.
  // Each result is recomputed by the matcher before consulting the matrix.
  async function sweep({primary,clips,manifest,db,receipts},progress) {
    if(!root.crypto?.subtle||clips.length!==4||db.runs.length!==16)throw Error('Verification unavailable.');
    const all=[primary,...clips];
    for(const x of all){
      if(await sum(write(x.samples))!==manifest.sources[x.name])throw Error('Sample mismatch.');
    }
    for(const mask of [11,15]){
      const r=receipts[mask],match=compare(db,manifest,r);
      if(!match?.ok||match.mask!==mask||r.via!=='custom_api')throw Error('Unexpected saved run.');
      const donors=r.inputs.slice(1).map(f=>clips.find(c=>c.name===f.name).samples);
      const wav=write(root.Darn.render(primary.samples,donors,r.gaps));
      if(await sum(wav)!==r.outputSHA256)throw Error('Saved edits did not reproduce.');
    }
    for(let mask=0;mask<16;mask++){
      const chosen=clips.filter((_,i)=>(mask&(1<<i))!==0);
      const r=root.Darn.run(primary.samples,chosen.map(c=>c.samples));
      const inputs=[primary,...chosen].map(({name,sha256})=>({name,sha256}));
      const outputSHA256=await sum(write(r.output));
      const match=compare(db,manifest,{...r,inputs,sampleRate:RATE,outputSHA256});
      if(!match?.ok||match.mask!==mask)throw Error('Different repair for selection '+mask);
      progress(mask+1);
      // The same verifier can be used in a tab if a browser blocks workers.
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return true;
  }
  root.TapeWitness=Object.freeze({compare,sweep});
})(globalThis);
