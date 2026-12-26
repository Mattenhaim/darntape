import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {verifyCase} from '../tools/check-studio.mjs';
import '../studio/cases.js';
const original=read(new URL('../site/tapes/inbox.wav',import.meta.url));
const clean=TapeWav.read(original),hash=await StitchProof.sha(original);
const d=TapeCases.make(clean,{preset:true,separated:true});
const {damaged,left,right}=d;
const main=[left,right],run=clips=>TapeJoin.run(damaged,clips);
const req=TapeJoin.request(run(main).gaps[0],clean.length,main);
const middle=clean.slice(req.start,req.end),all=[left,right,middle];
const complete=run(all);
const equal=(a,b)=>assert.ok(a.length===b.length&&a.every((x,i)=>x===b[i]));
const asZip=async (r,c,p=awaitProof())=>{
  const proof=await p;
  return new Uint8Array(await StitchProof.zip(proof,damaged,c,r.output).arrayBuffer());
};
function awaitProof(){return StitchProof.build(damaged,all,complete,hash);}
test('the agent requests only the missing middle plus two 300 ms checks',()=>{
  assert.deepEqual(req,{start:49600,end:65600,side:'middle',gap:6400,saved:57600});
  const before=run(main);
  equal(before.output,damaged);assert.equal(before.recovered,0);
  assert.equal(complete.recovered,43200);
  assert.deepEqual(complete.gaps[0].patch.parts.map(p=>[p.start,p.end]),[[36763,52000],[52000,63200],[63200,79963]]);
  equal(complete.output,clean);
  for(const clips of [[right,middle,left],[middle,right,left],[left,clean.slice(49000,66300),right]]){
    equal(run(clips).output,clean);
  }
});
test('conflicting or repeated center copies preserve the gap, including a tiny disagreement',()=>{
  const variant=middle.slice();variant[8000]^=1;
  const repeat=new Int16Array(2*middle.length);repeat.set(middle);repeat.set(middle,middle.length);
  for(const clips of [[left,right,middle,variant],[left,right,variant,middle],[left,right,repeat]]){
    const r=run(clips);
    assert.equal(r.state,'review');equal(r.output,damaged);
  }
  const damagedEdge=middle.slice();damagedEdge[221]^=1;
  equal(run([left,right,damagedEdge]).output,damaged);
});
test('an exact partial disagreement also challenges a full edit',()=>{
  const pair=TapeCases.make(clean,{preset:true});
  const r=run([clean,pair.changed]);
  assert.equal(r.state,'review');equal(r.output,damaged);
});
test('a single counterfeit interior is unknowable from the edges alone',async()=>{
  const changed=middle.slice();changed[8000]^=123;
  const clips=[left,changed,right];
  const result=run(clips);
  const p=await StitchProof.build(damaged,clips,result);
  assert.equal(p.referenceMatch,null);
  const review=await StitchProof.build(damaged,clips,result,hash);
  assert.equal(review.referenceMatch,false);
  // A receiver can check a claimed reference only when supplied separately.
  await assert.rejects(verifyCase(await asZip(result,clips,p),original),/reference differs/);
});
test('three-way edit metadata cannot misstate a source boundary',()=>{
  for(const mutate of [p=>p.second.start++,p=>p.second.end--,p=>p.parts[2].offset++,
    p=>p.parts[1].source=0,p=>p.parts[1].gain=.99,p=>p.parts[0].start--,p=>p.second=null]){
    const rows=structuredClone(complete.gaps);
    mutate(rows[0].patch);
    assert.throws(()=>TapeJoin.render(damaged,all,rows));
  }
});
test('case ZIP has generic names, replayed WAV, independently repeatable search and no reference audio',async()=>{
  const zipped=await asZip(complete,all);
  const entry=await TapeArchive.open(zipped);
  assert.deepEqual(entry.receipt.sourceFiles.map(f=>f.file),['damaged.wav','clip-1.wav','clip-2.wav','clip-3.wav']);
  equal(entry.output,clean);
  const checked=await verifyCase(zipped,original);
  assert.equal(checked.independentReferenceMatch,true);
  assert.equal((await verifyCase(zipped)).independentReferenceMatch,null);
  assert.equal(checked.outputSHA256,hash);
  assert.ok(!Buffer.from(zipped).includes(Buffer.from('inbox.wav')));
  assert.equal(entry.clips[2].length,16000);
  const receipt=await TapeArchive.confirm(entry,complete);
  assert.equal(receipt.referenceMatch,null);
});
test('archive rejects bad checksums, directory edits, trailing data and false overlap metadata',async()=>{
  const zipped=await asZip(complete,all);
  for(const i of [0,8,18,30,203,zipped.length-9,zipped.length-51,45000,590358]){
    const bad=zipped.slice();bad[i]^=1;
    await assert.rejects(verifyCase(bad));
  }
  await assert.rejects(verifyCase(zipped.subarray(1)));
  const r=await awaitProof();
  r.gaps[0].shared.start++;
  await assert.rejects(verifyCase(await asZip(complete,all,r)));
});
test('long possible pauses stay outside the edit list',async()=>{
  const a=left.slice();
  a.fill(0,41200,47040);
  const clips=[a,right,middle];
  const result=run(clips);
  const p=await StitchProof.build(damaged,clips,result);
  assert.equal(result.kept,5840);
  assert.ok(p.gaps[0].edits.every(e=>e.end<=41200||e.start>=47040));
  const checked=await verifyCase(await asZip(result,clips,p));
  assert.equal(checked.editedSamples,43200-5840);
});
test('the packaged worker processes only tight PCM arrays and ranges, on a separate thread',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'darntape-package-'));
  try{
    const file=join(folder,'local.html');
    execFileSync(process.execPath,[fileURLToPath(new URL('../tools/studio.mjs',import.meta.url)),file]);
    const page=read(file,'utf8');
    assert.match(page,/connect-src 'none'/);
    assert.doesNotMatch(page,/(?:src|href)=["']https?:|fetch\(|XMLHttpRequest|localStorage/);
    const scripts=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
    assert.equal(scripts.length,3);
    for(const script of scripts)new Function(script);
    const payload=JSON.parse(scripts[1].slice('const build='.length,-1));
    assert.doesNotMatch(payload.worker,/TapeCases|BoxReplay|StitchProof|\.wav\b|referenceSHA256|inbox\.wav|atob\(/);
    assert.ok(!payload.worker.includes(hash));
    const worker=new Worker(`
      const {parentPort}=require('node:worker_threads');
      global.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
      ${payload.worker}
      parentPort.on('message',data=>{
        if(![data.primary,...data.clips].every(x=>x.buffer.byteLength===x.byteLength))throw Error('not tight');
        self.onmessage({data});
      });
    `,{eval:true});
    try{
      for(const clips of [main,all]){
        const incoming=once(worker,'message');
        const arrays=[damaged,...clips].map(v=>v.slice());
        worker.postMessage({primary:arrays[0],clips:arrays.slice(1),ranges:undefined},arrays.map(v=>v.buffer));
        const [r]=await incoming;
        if(clips===main){assert.deepEqual(r.requests[0],req);equal(r.output,damaged);}
        else{assert.equal(r.recovered,43200);equal(r.output,clean);}
      }
    }finally{await worker.terminate();}
  }finally{rmSync(folder,{recursive:true,force:true});}
});
