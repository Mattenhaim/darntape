import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../site/wav.js';
import '../site/mender.js';
import '../site/witness.js';

const file=s=>readFile(new URL('../'+s,import.meta.url));
const json=async s=>JSON.parse(await file(s));
const manifest=await json('site/tapes/digests.json');
const db=await json('docs/evidence/matrix.json');
const receipts={11:await json('docs/evidence/run-11.json'),15:await json('docs/evidence/run-15.json')};
const [primary,...clips]=await Promise.all(Object.entries(manifest.sources).map(async ([name,sha256])=>
  ({name,sha256,samples:TapeWav.read(await file('site/tapes/'+name))})));
const fixture={primary,clips,db,manifest,receipts};
test('recompute 16 backup choices and replay two genuine edit lists offline',async()=>{
  const progress=[];
  assert.equal(await TapeWitness.sweep(fixture,n=>progress.push(n)),true);
  assert.deepEqual(progress,Array.from({length:16},(_,i)=>i+1));
});
test('compare current sources as well as bytes and counts',()=>{
  for(const id of [11,15]){
    const r=structuredClone(receipts[id]);
    const check=()=>TapeWitness.compare(db,manifest,r);
    assert.equal(check().mask,id);
    assert.equal(check().ok,true);
    r.recovered--;assert.equal(check().ok,false);r.recovered++;
    const gap=r.gaps.find(g=>g.patch);
    gap.patch.source=(gap.patch.source+1)%(r.inputs.length-1);
    assert.equal(check().ok,false);
    assert.equal(check().choices,false);
    r.inputs[1].sha256=null;assert.equal(check(),null);
  }
});
test('a changed saved edit, a changed matrix or changed input never passes the sweep',async()=>{
  let data=structuredClone(fixture);
  data.receipts[15].gaps[0].patch.gain*=.975;
  await assert.rejects(TapeWitness.sweep(data,()=>{}));
  data=structuredClone(fixture);
  data.db.runs.find(x=>x.mask===1).sha256='0'.repeat(64);
  await assert.rejects(TapeWitness.sweep(data,()=>{}));
  data=structuredClone(fixture);
  data.clips[1].samples[300]++;
  await assert.rejects(TapeWitness.sweep(data,()=>{}));
});
