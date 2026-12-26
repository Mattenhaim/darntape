import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demo} from '../agent/archivist.mjs';
import {verify} from '../tools/verify.mjs';

test('independent replay works on a complete or partial receipt',async()=>{
  const full=await verify((await demo()).receipt);
  assert.equal(full.demoReferenceMatch,true);
  assert.equal(full.recoveredSamples,112000);
  const partial=await verify((await demo({exclude:['inbox.wav']})).receipt);
  assert.equal(partial.openSamples,43200);
});
test('untrusted receipts cannot request other paths or alter samples unnoticed',async()=>{
  const {receipt:r}=await demo();
  for(const change of [
    c=>c.inputs[0].name='../hidden.wav',
    c=>c.gaps[0].patch.gain=.8,
    c=>c.gaps[0].patch.offset+=17,
    c=>c.inputs[1].sha256='0'.repeat(64),
    c=>c.recovered+=1,
    c=>c.gaps[1].start=1
  ]){
    const t=structuredClone(r);change(t);await assert.rejects(verify(t));
  }
});
