// No host access. The same logic is executed in a browser and in the tests.
(function (root) {
  'use strict';
  const {RATE,read,write}=root.TapeWav;
  function expect(b) {if(!b)throw Error('The saved run did not match the recordings.');}
  async function sha(bytes) {
    if(!root.crypto?.subtle)throw Error('No SHA-256 support in this browsing context.');
    const buf=await root.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
  }
  function checkRow(row,mask,edit,donors,hash) {
    expect(row?.mask===mask && row.sha256===hash);
    expect(row.recoveredSamples===edit.recovered && row.openSamples===edit.missing-edit.recovered);
    expect(row.decision.length===edit.gaps.length);
    edit.gaps.forEach((g,i)=>expect(row.decision[i]===(g.patch?donors[g.patch.source]:null)));
  }
  async function open(pack) {
    const {manifest,tapes,report,original}=pack;
    const [main,...copies]=Object.keys(manifest.sources);
    const audio=new Map();
    const frames={};
    const match=(mask,edit,names,hash)=>{
      for(const db of [original,report.runs])checkRow(db.find(r=>r.mask===mask),mask,edit,names,hash);
    };
    expect(report.format==='darntape/box-snapshot/1' && report.sampleRate===RATE && report.bundledWavs===0);
    expect(report.gatewayReads.length===6 && report.gatewayReads.every((x,i)=>
      x.status===200 && x.kind===(i===0?'list':'download')));
    expect(main==='mom.wav' && copies.length===4 && copies[2]==='old-phone.wav');
    expect(report.reads.length===5 && report.reads.at(-1).name===copies[2]);
    expect(report.reads.every((f,i)=>f.mask===(i===4?15:11)));
    expect(report.bytes===report.reads.reduce((sum,r)=>sum+r.bytes,0));
    expect(original.length===16 && report.runs.length===16);
    for(const name of [main,...copies]) {
      const raw=Uint8Array.from(atob(tapes[name]),s=>s.charCodeAt(0));
      expect(report.reads.find(r=>r.name===name)?.bytes===raw.length);
      expect(await sha(raw)===manifest.sources[name]);
      audio.set(name,read(raw));
    }
    const primary=audio.get(main);
    const broken=Darn.run(primary,[]);
    match(0,broken,[],manifest.sources[main]);
    frames[0]=broken;
    for(const mask of [11,15]) {
      const edit=report.receipts[mask];
      expect(edit.via==='box' && edit.errors===0 && edit.inputs[0]?.name===main && edit.sampleRate===RATE);
      const names=edit.inputs.slice(1).map(x=>x.name);
      expect(new Set(names).size===names.length && names.length===(mask===11?3:4));
      expect(names.reduce((m,n)=>m|(1<<copies.indexOf(n)),0)===mask);
      for(const x of edit.inputs)expect(x.sha256===manifest.sources[x.name] && x.samples===audio.get(x.name)?.length);
      const output=Darn.render(primary,names.map(n=>audio.get(n)),edit.gaps);
      const hash=await sha(write(output));
      expect(hash===edit.outputSHA256);
      if(mask===15)expect(hash===manifest.heldOut && edit.referenceMatch);
      match(mask,edit,names,hash);
      frames[mask]={output,gaps:edit.gaps,recovered:edit.recovered,missing:edit.missing};
    }
    const {start,end}=report.ask;
    const gap=frames[11].gaps.find(g=>!g.patch);
    const request=Darn.requestWindow(gap,primary.length);
    expect(request.start===start && request.end===end && end-start===audio.get(copies[2]).length);
    expect(frames[15].gaps.at(-1).patch.offset===-start);
    // Audition the complete lead-in. The narrower Box request is bounded by
    // signal matches and can start or end in the middle of a spoken word.
    const audition={start:frames[11].gaps[1].end,end:gap.end+RATE/10};
    const length=audition.end-audition.start;
    const comparison=new Int16Array(length*2);
    comparison.set(frames[11].output.subarray(audition.start,audition.end));
    comparison.set(frames[15].output.subarray(audition.start,audition.end),length);
    async function checkAll(progress=()=>{}) {
      for(let mask=0;mask<16;mask++) {
        const names=copies.filter((_,i)=>mask&(1<<i));
        const edit=Darn.run(primary,names.map(n=>audio.get(n)));
        match(mask,edit,names,await sha(write(edit.output)));
        progress(mask+1);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    return {frames,audio,comparison,audition,checkAll};
  }
  root.BoxReplay=Object.freeze({open});
})(globalThis);
