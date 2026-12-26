// A single folder snapshot. The fifth file must earn a read.
// All account and file IDs stay inside the Box provider.
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archive, demoNames, manifest} from './archivist.mjs';
import {box, discover, privateFolder, transport} from './providers.mjs';

const [target,...copies]=demoNames;
const phone='old-phone.wav';
const full=(1<<copies.length)-1;
const waiting=full&~(1<<copies.indexOf(phone));
const pin=manifest.sources;
const summary=(r,mask)=>({
  mask, recoveredSamples:r.recovered, openSamples:r.missing-r.recovered,
  decision:r.gaps.map(g=>g.patch?r.inputs[1+g.patch.source].name:null),
  sha256:r.outputSHA256
});

// The public entry point always discovers the actual Sprites Box connector.
export async function recoverFromBox(folder) {
  if(!privateFolder.test(folder))throw Error('Expected the numeric ID of a private Box subfolder.');
  const gateway=await discover('box');
  const log=[];
  const net=transport('box',gateway,async (url,options)=>{
    const path=new URL(url).pathname;
    const kind=path.endsWith('/items')?'list':path.endsWith('/content')?'download':null;
    if(!kind || options.method!=='GET' || options.redirect!=='manual' || log.length>=12)
      throw Error('Unexpected Box request or exhausted request budget.');
    const response=await fetch(url,options);
    log.push({kind,status:response.status});
    return response;
  });
  const recovery=await scanBoxSnapshot(box(folder,net));
  assert.equal(log.filter(x=>x.kind==='list'&&x.status===200).length,1);
  assert.equal(log.filter(x=>x.kind==='download'&&x.status===200).length,5);
  return {...recovery,gatewayReads:log};
}

export async function scanBoxSnapshot(source) {
  assert.equal(source.kind,'box');
  const entries=await source.list();
  // A dedicated synthetic folder only. Do not expose unfamiliar names.
  if(entries.length!==demoNames.length ||
     demoNames.some(n=>entries.filter(e=>e.name===n).length!==1))
    throw Error('Expected only the five DarnTape WAVs in this folder.');
  const snapshot={kind:'box',list:async()=>entries};
  const scratch=await mkdtemp(join(tmpdir(),'darntape-scan-'));
  const reads=[];
  const runs=[];
  async function run(mask) {
    const {receipt:r}=await archive({
      source:snapshot,target,pins:pin,cacheDir:scratch,
      exclude:copies.filter((n,i)=>!(mask&(1<<i))),reserve:[phone]
    });
    assert.equal(r.errors,0);
    assert.equal(r.inputs.length,1+copies.filter((_,i)=>mask&(1<<i)).length);
    const fetched=r.journal.filter(e=>e.action==='read');
    for(const row of fetched)reads.push({mask,name:row.note,bytes:row.bytes});
    runs.push(summary(r,mask));
    return r;
  }
  try {
    // Start by withholding the last-resort recording. Ask for the shortest
    // section covering both usable anchors, not the entire voicemail.
    const before=await run(waiting);
    assert.equal(before.next,'wait-for-copy');
    assert.equal(reads.length,4);
    assert.ok(!reads.some(x=>x.name===phone));
    const requests=before.gaps.map(g=>Darn.requestWindow(g,before.inputs[0].samples)).filter(Boolean);
    assert.equal(requests.length,1);
    const ask=requests[0];
    const candidate=entries.find(x=>x.name===phone);
    if(candidate.size!==44+2*(ask.end-ask.start))throw Error('The reserve copy has an unexpected length.');
    const after=await run(full);
    assert.equal(after.next,'ready');
    assert.equal(after.referenceMatch,true);
    assert.equal(reads.length,5);
    assert.equal(reads.at(-1).name,phone);
    assert.equal(after.bytesReserved,candidate.size);
    assert.equal(after.journal.filter(e=>e.action==='cache').length,4);
    const last=after.gaps.find(g=>g.patch&&after.inputs[g.patch.source+1].name===phone);
    assert.equal(last?.patch.offset,-ask.start);
    // The sweep reuses verified bytes in the private, per-run cache.
    for(let mask=0;mask<=full;mask++) {
      if(mask===waiting||mask===full)continue;
      assert.equal((await run(mask)).bytesReserved,0);
    }
    assert.equal(reads.length,5);
    return {
      format:'darntape/box-snapshot/1',sampleRate:after.sampleRate,
      ask,reads,bytes:reads.reduce((n,f)=>n+f.bytes,0),
      runs:runs.sort((a,b)=>a.mask-b.mask),
      receipts:{[waiting]:before,[full]:after}
    };
  } finally {
    await rm(scratch,{recursive:true,force:true});
  }
}
