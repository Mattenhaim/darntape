import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as bytes} from 'node:fs';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/cases.js';
const get=n=>TapeWav.read(bytes(new URL('../site/tapes/'+n+'.wav',import.meta.url)));
const clean=get('inbox'),party=get('party');
const d=TapeCases.make(clean,{preset:true});
const {damaged,left,right,changed,range}=d;
const run=(clips)=>TapeJoin.run(damaged,clips);
const same=(a,b)=>assert.ok(Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength)));
test('two independent short clips repair a gap that neither can span',()=>{
  for(const clips of [[left,right],[right,left],[party,right,left],[left,right,party,left]]) {
    const before=clips.map(x=>x.slice()),original=damaged.slice();
    const q=run(clips),g=q.gaps[0];
    assert.equal(q.singleCopySamples,0);
    assert.equal(q.recovered,43200);
    assert.equal(q.state,'complete');
    assert.equal(g.patch.kind,'overlap');
    assert.deepEqual(g.patch.shared,{start:52800,end:60200});
    assert.equal(g.patch.parts[0].end,56500);
    same(clean,q.output);same(original,damaged);
    before.forEach((x,i)=>same(x,clips[i]));
    same(q.output,TapeJoin.render(damaged,clips,q.gaps));
  }
});
test('a partial witness asks for the other side and needs less audio',()=>{
  for(const clips of [[left],[right]]) {
    const q=run(clips),g=q.gaps[0],req=TapeJoin.request(g,clean.length,clips);
    assert.equal(q.state,'open');same(q.output,damaged);
    assert.ok(req.saved>0);
    const next=run([...clips,clean.slice(req.start,req.end)]);
    assert.equal(next.state,'complete');
    same(next.output,clean);
  }
});
test('without shared evidence preserve every original sample',()=>{
  for(const clips of [[],[left],[party],[left,party],[left,clean.slice(60100)],
                      [left,clean.slice(62000)],[right,clean.slice(0,54000)]]){
    const q=run(clips);assert.equal(q.recovered,0);same(q.output,damaged);
  }
  const wrong=right.slice();wrong[1240]^=1;
  same(run([left,wrong]).output,damaged);
});
test('multiple valid but contradictory paths require listening, in either order',()=>{
  for(const clips of [[right,changed,left],[left,changed,right],[changed,right,left],[clean,right,changed]]){
    const q=run(clips);
    assert.equal(q.gaps[0].reason,'conflict');assert.equal(q.state,'review');
    assert.equal(q.recovered,0);same(q.output,damaged);
  }
});
test('the patch proof is checked before rendering',()=>{
  for(const alter of [p=>p.parts[0].end++,p=>p.parts[1].offset++,p=>p.shared.start++,
                     p=>p.shared.end--,p=>p.parts[1].gain=.9,p=>p.kept.push({start:0,end:100})]){
    const g=run([left,right]).gaps;
    alter(g[0].patch);
    assert.throws(()=>TapeJoin.render(damaged,[left,right],g));
  }
});
test('silent or repeated overlap cannot prove a join',()=>{
  const shared=clean.slice(52800,60200);
  const aa=left.slice(),bb=right.slice();
  aa.fill(0,52800);bb.fill(0,0,7400);same(run([aa,bb]).output,damaged);
  const r=new Int16Array(right.length+shared.length);
  r.set(right);r.set(shared,right.length);
  const q=run([left,r]);
  assert.equal(q.state,'review');same(q.output,damaged);
});
test('a copied dropout stays unedited and does not count as restored',()=>{
  const a=left.slice();a.fill(0,40000,46000);
  const manual=damaged.slice();manual.fill(57,range.start,range.end);
  const q=TapeJoin.run(manual,[a,right],[range]);
  assert.equal(q.state,'partial');assert.equal(q.kept,6000);
  assert.equal(q.recovered,43200-6000);
  assert.ok(q.output.slice(40000,46000).every(v=>v===57));
  same(q.output.slice(0,40000),clean.slice(0,40000));
  same(q.output.slice(46000),clean.slice(46000));
});
test('all original 16 backup subsets retain the exact original decisions and bytes',()=>{
  const x=get('mom'),all=[get('laptop'),get('inbox'),get('old-phone'),party];
  for(let m=0;m<16;m++){
    const clips=all.filter((_,i)=>m&(1<<i));
    const old=Darn.run(x,clips),newer=TapeJoin.run(x,clips);
    assert.deepEqual(newer.gaps.map(g=>g.patch?.source),old.gaps.map(g=>g.patch?.source));
    assert.equal(newer.recovered,old.recovered);same(old.output,newer.output);
  }
});
test('a fresh random gap is not identifiable by source names or clip order',()=>{
  for(let seed=1;seed<=20;seed++){
    const x=new Int16Array(80000);
    let n=seed;
    for(let j=0;j<x.length;j++) {n=(Math.imul(n,1664525)+1013904223)>>>0;x[j]=(n>>>18)-8192;}
    const {left:a,right:b,damaged:y,changed:c,range:g}=TapeCases.make(x,{seed:seed*419});
    assert.ok([a,b,c,y].every(v=>v.byteLength===v.buffer.byteLength&&v.buffer!==x.buffer));
    const z=TapeJoin.run(y,seed%2?[a,b]:[b,a],[g]);
    assert.equal(z.state,'complete');same(z.output,x);
    same(TapeJoin.run(y,[c,b,a],[g]).output,y);
  }
});
