import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyCase} from '../tools/check-studio.mjs';
import '../studio/cases.js';
import '../studio/audition.js';
const audio=n=>TapeWav.read(readFileSync(new URL('../site/tapes/'+n+'.wav',import.meta.url)));
const clean=audio('inbox'),separate=TapeCases.make(clean,{preset:true,separated:true});
const {damaged,left,right}=TapeCases.make(clean,{preset:true});
const quiet=x=>x.map(v=>Math.round(v/2));
const lower=[quiet(left),quiet(right)];
const testRun=clips=>TapeJoin.run(damaged,clips);
const hint=(clips,result=testRun(clips))=>TapeAudition.suggest(damaged,clips,result);
test('two volume-changed clips give a bounded audition, never an edit',async()=>{
  for(const clips of [lower,lower.toReversed()]){
    const r=testRun(clips);
    const before=structuredClone(r);
    const candidate=hint(clips,r);
    assert.equal(candidate?.kind,'audition-only');
    assert.equal(candidate?.cut,56500);
    assert.ok(candidate.preview.every((v,j)=>Math.abs(v-clean[j+candidate.pre])<=2));
    assert.ok(candidate.preview.length<damaged.length);
    assert.ok(candidate.correlations.every(x=>x>.99));
    assert.deepEqual(r,before);
    assert.equal(r.recovered,0);
    assert.deepEqual(r.output,damaged);
    const receipt=await StitchProof.build(damaged,clips,{...r,hint:candidate});
    assert.equal(receipt.recovered,0);
    assert.equal(receipt.outputSHA256,await StitchProof.sha(TapeWav.write(damaged)));
    assert.doesNotMatch(JSON.stringify(receipt),/preview|hint|correlations|offered/);
    const zip=new Uint8Array(await StitchProof.zip(receipt,damaged,clips,r.output).arrayBuffer());
    assert.equal((await verifyCase(zip)).editedSamples,0);
  }
});
test('no approximate suggestions for inconsistent exact edges or unrelated donors',()=>{
  const oneBit=right.slice();oneBit[4500]^=1;
  const damagedShared=quiet(right);damagedShared.subarray(1800,5100).reverse();
  const dead=quiet(left);dead.fill(0,41000,47000);
  for(const clips of [[left,right],[left,oneBit],lower.slice(0,1),[lower[0],damagedShared],
    [dead,lower[1]],[lower[0],audio('party')],[lower[0],lower[1],left],
    [quiet(separate.left),quiet(separate.right)],[quiet(left).reverse(),quiet(right).reverse()]]){
    assert.equal(hint(clips),null);
  }
});
test('a hearing suggestion never substitutes for human review',()=>{
  const mismatch=testRun(lower);
  for(const state of ['review','partial','intact','complete']){
    assert.equal(hint(lower,{...mismatch,state}),null);
  }
  assert.equal(hint(lower,{...mismatch,recovered:1}),null);
  assert.equal(hint(lower,{...mismatch,gaps:[...mismatch.gaps,...mismatch.gaps]}),null);
});
