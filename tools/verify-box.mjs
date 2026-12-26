// Replay the published Box run offline, independently of the cloud account.
// This proves the edits and input/output checksums. It cannot attest the host.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {verify} from './verify.mjs';
import {archive,demoNames,manifest,sha,tapeDir} from '../agent/archivist.mjs';
import {local} from '../agent/providers.mjs';
const read=async f=>JSON.parse(await readFile(new URL('../'+f,import.meta.url),'utf8'));
const raw=async f=>readFile(new URL('../'+f,import.meta.url));
// Check the exact small USTAR upload without extracting any untrusted paths.
export function inspectUpload(blob,bundle) {
  assert.equal(sha(blob),bundle.archiveSHA256);
  const tar=gunzipSync(blob,{maxOutputLength:128*1024});
  let at=0;
  for(const f of bundle.files) {
    const header=tar.subarray(at,at+512);
    assert.equal(header.length,512);
    assert.equal(header.toString('ascii',257,263),'ustar\0');
    assert.equal(header.toString('utf8',0,100).replace(/\0+$/,''),f.path);
    assert.equal(header[156],48); // Regular files only.
    assert.ok(header.subarray(345,500).every(byte=>byte===0)); // No path prefix.
    const len=parseInt(header.toString('ascii',124,136),8);
    assert.equal(len,f.bytes);
    at+=512;
    assert.equal(sha(tar.subarray(at,at+len)),f.sha256);
    const next=at+Math.ceil(len/512)*512;
    assert.ok(tar.subarray(at+len,next).every(b=>b===0));
    at=next;
  }
  assert.ok(tar.length>=at+1024 && tar.subarray(at).every(b=>b===0));
}
export async function verifyBox(options={}) {
  const r=options.report??await read('docs/box/snapshot.json');
  const bundle=await read('docs/box/bundle.json');
  const session=await read('docs/box/session.json');
  const legacy=await read('docs/evidence/matrix.json');
  assert.equal(legacy.source,'custom_api');
  assert.equal(session.format,'darntape/box-session/1');
  assert.equal(session.bundleSHA256,bundle.archiveSHA256);
  assert.equal(session.snapshotSHA256,sha((await raw('docs/box/snapshot.json')).toString('utf8').replace(/\r\n/g,'\n')));
  assert.equal(session.before.allowedEndpoints,6);
  assert.equal(session.before.allowAll,false);
  assert.ok(session.before.onlyTemporary && session.before.private && session.before.unchangedCustom);
  assert.equal(session.revoked.count,0);
  assert.ok(session.revoked.originalCustomUnchanged);
  const clean=session.removed;
  assert.ok(clean.testRemoved && clean.originalOnly && clean.boxRestored &&
    clean.customUnchanged && clean.originalSleeping && clean.originalUntouched);
  const stamps=[session.before.at,r.startedAt,r.finishedAt,session.revoked.at,clean.at].map(Date.parse);
  assert.ok(stamps.every((s,i)=>Number.isFinite(s) && (!i||s>=stamps[i-1])));
  assert.equal(bundle.bundledWavs,0);
  const allowedPackage=['agent/archivist.mjs','agent/box-recovery.mjs','agent/providers.mjs','agent/reply.mjs','package.json','site/mender.js','site/tapes/digests.json','site/wav.js','tools/box-run.mjs'];
  assert.deepEqual(bundle.files.map(x=>x.path),allowedPackage);
  inspectUpload(await raw('docs/box/box-run.tar.gz'),bundle);
  for(const f of bundle.files) {
    const code=(await readFile(new URL('../'+f.path,import.meta.url),'utf8')).replace(/\r\n/g,'\n');
    assert.equal(Buffer.byteLength(code),f.bytes);
    assert.equal(sha(code),f.sha256);
  }
  assert.equal(r.format,'darntape/box-snapshot/1');
  assert.equal(r.bundledWavs,0);
  assert.equal(r.sampleRate,16000);
  assert.ok(new Date(r.finishedAt)>=new Date(r.startedAt));
  assert.equal(r.bytes,1444550);
  assert.deepEqual(r.gatewayReads.map(x=>[x.kind,x.status]),['list',...Array(5).fill('download')].map(kind=>[kind,200]));
  assert.equal(r.reads.length,5);
  assert.deepEqual(r.reads.map(x=>x.name).sort(),[...demoNames].sort());
  assert.equal(r.reads.reduce((n,x)=>n+x.bytes,0),r.bytes);
  const a=r.receipts[11],b=r.receipts[15];
  for(const mask of [11,15]) {
    const job=r.receipts[mask];
    assert.equal(job.via,'box');
    assert.equal(job.errors,0);
    assert.equal(job.inputs[0].name,'mom.wav');
    for(const input of job.inputs)assert.equal(input.sha256,manifest.sources[input.name]);
    const replay=await verify(job);
    assert.equal(replay.sha256,r.runs[mask].sha256);
    assert.equal(job.bytesReserved,r.reads.filter(f=>f.mask===mask).reduce((n,f)=>n+f.bytes,0));
    const reads=job.journal.filter(x=>x.action==='read');
    assert.ok(reads.every(x=>x.via==='box'));
    assert.deepEqual(reads.map(x=>({mask,name:x.note,bytes:x.bytes})),r.reads.filter(f=>f.mask===mask));
  }
  assert.equal(a.next,'wait-for-copy');
  assert.equal(a.recovered,78400);
  assert.equal(b.next,'ready');
  assert.equal(b.recovered,112000);
  assert.equal(b.outputSHA256,manifest.heldOut);
  assert.equal(b.referenceMatch,true);
  assert.equal(b.journal.filter(x=>x.action==='cache').length,4);
  assert.deepEqual(r.reads.at(-1),{mask:15,name:'old-phone.wav',bytes:124844});
  assert.deepEqual(a.gaps.map(g=>Darn.requestWindow(g,a.inputs[0].samples)).filter(Boolean),[r.ask]);
  assert.equal(r.ask.end-r.ask.start,62400);
  assert.equal(b.gaps.at(-1).patch.offset,-r.ask.start);
  assert.equal(b.bytesReserved,124844);
  // Replay every subset from the pinned inputs in this checkout. The older
  // Custom API matrix is an independent, pre-existing comparison target.
  const rows=[];
  for(let mask=0;mask<16;mask++){
    const {receipt:q}=await archive({source:local(tapeDir),target:demoNames[0],pins:manifest.sources,
      exclude:demoNames.slice(1).filter((_,i)=>!(mask&(1<<i))),reserve:['old-phone.wav']});
    rows.push({mask,recoveredSamples:q.recovered,openSamples:q.missing-q.recovered,
      decision:q.gaps.map(g=>g.patch?q.inputs[1+g.patch.source].name:null),sha256:q.outputSHA256});
  }
  assert.deepEqual(rows,r.runs);
  assert.deepEqual(rows,legacy.runs.toSorted((x,y)=>x.mask-y.mask));
  return {report:r,summary:{replays:'2/2',subsets:'16/16',bundledWavs:r.bundledWavs,boxReads:r.gatewayReads.length,
    transferBytes:r.bytes,firstSeconds:a.recovered/r.sampleRate,finalSeconds:b.recovered/r.sampleRate,
    restoredSHA256:b.outputSHA256}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {summary}=await verifyBox();
  console.log(JSON.stringify(summary,null,2));
}
