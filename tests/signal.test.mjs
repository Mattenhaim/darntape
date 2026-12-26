import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import '../site/wav.js';
import '../site/mender.js';

const {read,write,RATE}=TapeWav;
const folder=new URL('../site/tapes/',import.meta.url);
const get=name=>readFileSync(new URL(name,folder));
const manifest=JSON.parse(get('digests.json'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const [mom,lap,msg,phone,party]=Object.keys(manifest.sources).map(name=>read(get(name)));

test('demo tapes reproduce the withheld reference byte for byte, in any order',()=>{
  const save=mom.slice();
  for(const [name,sha] of Object.entries(manifest.sources)) assert.equal(hash(get(name)),sha);
  const a=Darn.run(mom,[party,phone,lap,msg]);
  assert.deepEqual(a.gaps.map(g=>g.patch.source),[2,3,1]);
  assert.equal(a.recovered,7*RATE);
  assert.equal(a.missing,a.recovered);
  assert.equal(hash(write(a.output)),manifest.heldOut);
  assert.deepEqual(mom,save);
});
test('ablation, unrelated material and late arrival',()=>{
  const a=Darn.run(mom,[lap,msg,party]);
  assert.equal(a.recovered,4.9*RATE);
  assert.equal(a.gaps.at(-1).reason,'missing');
  assert.equal(Darn.inspect(a.output).length,1);
  assert.equal(Darn.run(mom,[party]).recovered,0);
  const b=Darn.run(a.output,[phone]);
  assert.equal(b.recovered,2.1*RATE);
  assert.equal(hash(write(b.output)),manifest.heldOut);
});
test('a gain change and a non-frame-aligned crop are accepted',()=>{
  const quieter=lap.slice(19).map(v=>Math.trunc(v/2));
  const r=Darn.run(mom,[quieter]);
  const p=r.gaps[0].patch;
  assert.equal(p.offset,-9776);
  assert.ok(Math.abs(p.gain-2)<.01);
  assert.ok(p.score>.999);
  assert.equal(r.recovered,2.2*RATE);
});
test('a short request for the same take includes both anchors and can close just that gap',()=>{
  const clean=Darn.run(mom,[lap,msg,phone]).output;
  for(let i=0;i<3;i++){
    const clips=[lap,msg,phone].filter((_,j)=>j!==i);
    const state=Darn.run(mom,clips);
    const {start,end}=Darn.requestWindow(state.gaps[i],mom.length);
    assert.ok(start<=state.gaps[i].left&&end>=state.gaps[i].right+Darn.WINDOW);
    assert.ok(end-start<5*RATE);
    assert.deepEqual(Darn.run(mom,[...clips,clean.slice(start,end)]).output,clean);
    assert.equal(Darn.requestWindow(state.gaps[(i+1)%3],mom.length),null);
  }
});
test('two matching sides with contradictory inserts produce a conflict',()=>{
  const alternative=lap.slice();
  alternative.reverse(); const wrong=lap.slice();
  wrong.set(alternative.subarray(50000,67400),40000);
  const result=Darn.run(mom,[lap,wrong]);
  assert.equal(result.gaps[0].reason,'conflict');
  assert.deepEqual(result.output,mom);
});
test('matching only one side, or a copy that is also damaged, cannot close the gap',()=>{
  const one=lap.slice();one.fill(0,69000);
  const both=lap.slice();both.fill(0,42000,52400);
  const empty=lap.slice();empty.fill(0,44801-9757,80001-9757);
  assert.deepEqual(Darn.run(mom,[one,both,empty]).gaps[0].tests.map(t=>t.reason),
    ['mismatch','damaged','silent']);
  assert.equal(Darn.run(mom,[one,both,empty]).recovered,0);
});
test('no donors, edge silence and malformed ranges cannot fabricate a patch',()=>{
  assert.equal(Darn.run(mom,[]).recovered,0);
  const x=lap.slice();x.fill(0,0,4000);x.fill(0,100001);
  assert.deepEqual(Darn.run(x,[lap]).gaps.map(g=>g.reason),['no-context','no-context']);
  assert.throws(()=>Darn.run(mom,[],[{start:166,end:1}]));
  assert.throws(()=>Darn.run(mom,Array(10).fill(msg)));
  assert.equal(Darn.run(lap,[mom]).missing,0);
});
test('a manually marked non-silent dropout is reversible without touching other PCM',()=>{
  const input=lap.slice();input.fill(71,46001,63000);
  assert.equal(Darn.inspect(input).length,0);
  assert.deepEqual(Darn.run(input,[lap],[{start:46001,end:63000}]).output,lap);
});
test('WAV round-trip and corrupt input',()=>{
  assert.deepEqual(read(write(lap)),lap);
  assert.throws(()=>read(Buffer.alloc(200)));
  assert.throws(()=>read(get('mom.wav').subarray(0,200)));
  const b=write(msg);b[22]=9;assert.throws(()=>read(b));
  assert.equal(TapeWav.pcm(8000,8000,()=>123).length,16000);
});
test('mono agreement alone cannot disambiguate two versions of one backup',()=>{
  const other=lap.slice();other.reverse();other.set(lap.subarray(0,36000),0);other.set(lap.subarray(70000),70000);
  const b=new Int16Array(lap.length*2);b.set(lap);b.set(other,lap.length);
  assert.equal(Darn.run(mom,[b]).gaps[0].reason,'ambiguous');
  for(const clips of [[b,lap],[lap,b]]){
    const r=Darn.run(mom,clips);
    assert.equal(r.gaps[0].reason,'ambiguous');
    assert.equal(r.recovered,0);
    assert.deepEqual(r.output,mom);
  }
});
