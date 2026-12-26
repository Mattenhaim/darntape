import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {recover} from '../agent/studio.mjs';
import {local,box,transport} from '../agent/providers.mjs';
import {tapeDir,manifest} from '../agent/archivist.mjs';
import {verifyCase} from '../tools/check-studio.mjs';
import '../studio/cases.js';
const original=await readFile(new URL('../site/tapes/inbox.wav',import.meta.url));
const clean=TapeWav.read(original);
const pair=TapeCases.make(clean,{preset:true});
const d=TapeCases.make(clean,{preset:true,separated:true});
const reply=clean.slice(49600,65600);
const scan=source=>({source,target:'t.wav',working:['a.wav','b.wav']});
// In-memory Box responses for development. No requests leave this process.
function memory({first=d.left,second=d.right,extra=d.changed,older=reply,denied=false}={}){
  const calls=[];
  const audio=[d.damaged,first,second,extra,clean].map(TapeWav.write);
  const files=['t.wav','a.wav','b.wav','c.wav','unrelated.wav'].map((name,i)=>({
    name,id:String(11+i),size:audio[i].length,type:'file',file_version:{id:String(71+i)}
  }));
  const net=transport('box','http://sprite.internal/v1/gateway/box/fixture',async(url,opts)=>{
    assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
    const u=new URL(url),p=u.pathname.split('/2.0/').pop();
    calls.push(p+(u.search.startsWith('?version=')?u.search:''));
    if(p==='folders/20/items')return Response.json({entries:files,total_count:files.length});
    if(p==='files/11/versions')return denied?new Response(null,{status:403}):Response.json({entries:[
      {id:'51',size:7,trashed_at:'2026-12-15'},{id:'50',size:TapeWav.write(older).length},
      {id:'49',size:original.length}
    ]});
    if(u.search==='?version=50')return new Response(TapeWav.write(older));
    const item=files.findIndex(f=>'files/'+f.id+'/content'===p);
    assert.ok(item>=0&&item<4);
    return new Response(audio[item]);
  });
  return {source:box('20',net,true),calls};
}
test('the updated local agent still replays the exact original 7 s recovery',async()=>{
  const result=await recover({source:local(tapeDir),target:'mom.wav',
    working:['laptop.wav','inbox.wav','party.wav'],reserve:['old-phone.wav']});
  assert.equal(result.state,'complete');
  assert.equal(result.receipt.outputSHA256,manifest.heldOut);
  assert.deepEqual(result.events.filter(r=>r.event==='search').map(r=>r.restored),[0,78400,112000]);
  assert.equal(result.spent,1444550);
  const verified=await verifyCase(result.archive);
  assert.equal(verified.matcherReplay,true);
  assert.equal(verified.independentReferenceMatch,null);
});
test('Box provider fixture only reads selected files and asks for the one-second middle',async()=>{
  const f=memory(),result=await recover(scan(f.source));
  assert.deepEqual(f.calls,['folders/20/items','files/11/content','files/12/content','files/13/content']);
  assert.equal(result.state,'open');assert.equal(result.requests[0].side,'middle');
  assert.equal(result.requests[0].end-result.requests[0].start,16000);
});
test('explicit single-file version lookup can supply the missing third piece',async()=>{
  const f=memory(),result=await recover({...scan(f.source),previous:'t.wav'});
  assert.deepEqual(f.calls.slice(4),['files/11/versions','files/11/content?version=50']);
  assert.equal(result.state,'complete');assert.equal(result.receipt.recovered,43200);
  assert.ok((await verifyCase(result.archive,original)).independentReferenceMatch);
  assert.doesNotMatch(JSON.stringify(result.events),/\.wav|version=|files\/|folders\/|http:/);
});
test('an earned reserve read avoids a Box version lookup',async()=>{
  const f=memory({extra:reply});
  const result=await recover({...scan(f.source),reserve:['c.wav'],previous:'t.wav'});
  assert.equal(result.state,'complete');
  assert.deepEqual(f.calls.slice(4),['files/14/content']);
});
test('no reserve or version lookup after a successful fit or a dispute',async()=>{
  const a=memory({first:pair.left,second:pair.right});
  const q=await recover({...scan(a.source),reserve:['c.wav'],previous:'t.wav'});
  assert.equal(a.calls.length,4);assert.equal(q.state,'complete');
  const b=memory({first:pair.left,second:pair.right,extra:pair.changed});
  const v=await recover({...scan(b.source),working:['a.wav','b.wav','c.wav'],previous:'t.wav'});
  assert.equal(v.state,'review');assert.equal(v.receipt.recovered,0);
  assert.equal(b.calls.length,5);assert.ok(b.calls.every(p=>!p.includes('version')));
});
test('no fallback on budget exhaustion, invalid scope, or declined version access',async()=>{
  const f=memory({denied:true});
  await assert.rejects(recover({...scan(f.source),previous:'unrelated.wav'}),/selected/);
  assert.equal(f.calls.length,0);
  await assert.rejects(recover({...scan(f.source),budget:100}),/limit/);
  assert.equal(f.calls.length,1);
  await assert.rejects(recover({...scan(f.source),previous:'t.wav'}),/403/);
  assert.equal(f.calls.at(-1),'files/11/versions');
});
