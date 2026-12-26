import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {verifyBox} from '../tools/verify-box.mjs';
import {packRun,buildPlayer} from '../tools/box-player.mjs';
import '../box/replay.js';

const pack=await packRun();

test('the offline Box player verifies edits, the A/B clip and all 16 outputs',async()=>{
  const {audio,frames,comparison,checkAll,audition}=await BoxReplay.open(pack);
  const primary=audio.get('mom.wav');
  assert.equal(primary.length,320000);
  assert.equal(frames[11].recovered,78400);
  assert.equal(frames[15].recovered,112000);
  assert.equal(comparison.length,160000);
  const {start,end}=audition;
  const len=end-start;
  assert.deepEqual(comparison.subarray(0,len),frames[11].output.subarray(start,end));
  assert.deepEqual(comparison.subarray(len),frames[15].output.subarray(start,end));
  const phone=pack.report.ask;
  assert.deepEqual(frames[15].output.subarray(phone.start,phone.end),audio.get('old-phone.wav'));
  assert.ok(comparison.subarray(224000-start,257600-start).every(v=>v===0));
  assert.ok(comparison.subarray(len+224000-start,len+257600-start).some(v=>v>0));
  const observed=[];
  await checkAll(n=>observed.push(n));
  assert.deepEqual(observed,Array.from({length:16},(_,i)=>i+1));
});
test('proof checks reject inconsistent network events, source choices and altered recordings',async()=>{
  for(const change of [
    r=>r.gatewayReads[3].status=302,
    r=>r.reads[2].bytes++,
    r=>r.receipts[11].via='folder',
    r=>r.receipts[15].gaps[2].patch.offset++,
    r=>r.receipts[15].inputs[0].sha256='0'.repeat(64),
    r=>r.ask.end++,
    r=>r.bundledWavs=1
  ]){
    const report=structuredClone(pack.report);
    change(report);
    await assert.rejects(verifyBox({report}));
    await assert.rejects(BoxReplay.open({...pack,report}));
  }
  const original=structuredClone(pack.original);
  original.find(r=>r.mask===2).decision[0]='old-phone.wav';
  const {checkAll}=await BoxReplay.open({...pack,original});
  await assert.rejects(checkAll());
  const tapes={...pack.tapes};
  tapes['old-phone.wav']=tapes['laptop.wav'];
  await assert.rejects(BoxReplay.open({...pack,tapes}));
});
test('single offline document has working script syntax, bundled media and no network dependencies',async()=>{
  const html=await buildPlayer();
  assert.equal((html.match(/data:font\/woff2/g)||[]).length,4);
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes('SIL OPEN FONT LICENSE'));
  assert.doesNotMatch(html,/%%[A-Z]+%%|\/\*(?:BEHAVIOUR|STYLE|ENGINE|DATA)\*\/|(?:src|href)=["'](?!data:)|\bfetch\s*\(|\.sprites\.app|sprite\.internal|api\.box\.com|privateFolder/);
  const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
  assert.equal(scripts.length,3);
  for(const js of scripts)new Script(js);
  assert.deepEqual(JSON.parse(scripts[1].slice('const pack='.length,-1)),pack);
  for(const [,id] of html.matchAll(/data-i="([a-zA-Z]+)"/g))
    assert.match(scripts.at(-1),new RegExp('\\b'+id+":'"));
});
