import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tapeDir,demoNames} from '../agent/archivist.mjs';
import {box,transport} from '../agent/providers.mjs';
import {recoverFromBox,scanBoxSnapshot} from '../agent/box-recovery.mjs';
import {verify} from '../tools/verify.mjs';

const wavs=await Promise.all(demoNames.map(n=>readFile(join(tapeDir,n))));
const matrix=JSON.parse(await readFile(new URL('../docs/evidence/matrix.json',import.meta.url)));
function fixture({badHash,foreign,deny,redirect,truncate,duplicate}={}){
  const paths=[];
  const entries=wavs.map((b,i)=>({name:demoNames[i],type:'file',size:b.length,id:String(500+i)}));
  if(foreign)entries.push({name:'unrelated.wav',type:'file',id:'891',size:126});
  if(duplicate)entries[1].name=entries[2].name;
  const gateway='http://sprite.internal/v1/gateway/box/unit_test';
  const net=transport('box',gateway,async(url,options)=>{
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers.authorization,undefined);
    assert.equal(options.body,undefined);
    assert.ok(url.startsWith(gateway+'/2.0/'));
    const path=url.slice(gateway.length).split('?')[0]; paths.push(path);
    if(deny)return new Response(null,{status:403});
    if(redirect)return new Response(null,{status:302});
    if(path==='/2.0/folders/431/items')return Response.json({entries,total_count:entries.length});
    const k=entries.findIndex(x=>path==='/2.0/files/'+x.id+'/content');
    assert.ok(k>=0&&k<wavs.length);
    const bytes=Buffer.from(wavs[k]);
    if(badHash&&k===3)bytes[86]^=1;
    return new Response(truncate?bytes.subarray(4):bytes);
  });
  return {source:box('431',net),paths};
}
test('one Box snapshot, a 3.9 second request and a single extra read',async()=>{
  const {source,paths}=fixture();
  const r=await scanBoxSnapshot(source);
  assert.equal(r.bytes,1444550);
  assert.deepEqual(r.ask,{start:200000,end:262400});
  assert.equal(paths[0],'/2.0/folders/431/items');
  assert.equal(paths.length,6);
  assert.equal(new Set(paths).size,6);
  assert.equal(paths.at(-1),'/2.0/files/503/content');
  assert.deepEqual(r.runs,matrix.runs.toSorted((a,b)=>a.mask-b.mask));
  for(const id of [11,15]) {
    const result=await verify(r.receipts[id]);
    assert.equal(result.sha256,r.runs[id].sha256);
    assert.equal(r.receipts[id].via,'box');
  }
});
test('the root and unrelated or duplicate names are rejected before download',async()=>{
  await assert.rejects(recoverFromBox('0'),/subfolder/);
  for(const opts of [{foreign:true},{duplicate:true}]){
    const {source,paths}=fixture(opts);
    await assert.rejects(scanBoxSnapshot(source),/five DarnTape/);
    assert.equal(paths.length,1);
  }
});
test('no provider fallback on refusal, redirect, damaged bytes or changed length',async()=>{
  for(const [opts,reason] of [[{badHash:true},/checksum/],[{deny:true},/403/],[{redirect:true},/302/],[{truncate:true},/changed/]]) {
    const {source}=fixture(opts);
    await assert.rejects(scanBoxSnapshot(source),reason);
  }
});
