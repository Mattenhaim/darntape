import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {transport,verifyGateway} from '../agent/providers.mjs';
import {tapeDir,archive,manifest} from '../agent/archivist.mjs';
import {fetchReply,replySource,previewReply,replyHash,replyName,replySize} from '../agent/reply.mjs';

const original=await readFile(join(tapeDir,replyName));
const rev='b'.repeat(40);
const payload={format:'darntape/reply/1',name:replyName,sha256:replyHash,wav:original.toString('base64')};
const mock=(p=payload)=>({files:{'DarnTape-reply.json':{content:JSON.stringify(p)}}});
const gateway='http://sprite.internal/v1/gateway/custom_api/conn_demo';

test('Custom API contract pulls one fixed 3.9s clip only for the open gap',async()=>{
  let calls=0;
  const net=transport('custom_api',gateway,async (url,options)=>{
    calls++;
    assert.equal(url,gateway+'/'+rev);
    assert.equal(options.method,'GET');
    assert.deepEqual(options.headers,{accept:'application/json'});
    return Response.json(mock());
  });
  const opts={source:replySource(tapeDir,rev,net),target:'mom.wav',reserve:[replyName],pins:manifest.sources};
  const past=await archive({...opts,exclude:[replyName]});
  assert.equal(past.receipt.next,'wait-for-copy');
  assert.equal(calls,0);
  const complete=await archive(opts);
  assert.equal(calls,1);
  assert.equal(complete.receipt.referenceMatch,true);
  assert.equal(complete.receipt.inputs.at(-1).bytes,replySize);
  assert.equal(complete.receipt.journal.filter(x=>x.via==='custom_api').length,1);
  assert.equal(complete.receipt.journal.filter(x=>x.via==='folder').length,4);
  assert.equal(complete.receipt.gaps[2].patch.offset,-200000);
  const text=JSON.stringify(complete.receipt);
  assert.ok(!text.includes(rev)&&!text.includes(gateway)&&!text.includes('gist'));
});
test('refuse redirects, unexpected revisions, annotations and changed public WAVs',async()=>{
  assert.throws(()=>verifyGateway('custom_api',gateway.replace('sprite.internal','example.com')));
  await assert.rejects(()=>fetchReply('main',{json:()=>mock()}),/pinned revision/);
  const changed=Buffer.from(original);changed[80000]^=1;
  for(const response of [{},{files:{'DarnTape-reply.json':{content:'???'}}},
    mock({...payload,name:'../bad'}),mock({...payload,wav:changed.toString('base64')}),
    mock({...payload,wav:'AAAA'}),{files:{'DarnTape-reply.json':{truncated:true,content:JSON.stringify(payload)}}}]){
    await assert.rejects(()=>fetchReply(rev,{json:()=>response}),/Unverified/);
  }
  await assert.rejects(()=>fetchReply(rev,transport('custom_api',gateway,async()=>new Response(null,{status:302}))),/302/);
});
test('the cold source rejects bad cached samples, shares in-flight previews and persists validated bytes',async t=>{
  const path=await mkdtemp(join(tmpdir(),'tape-cache-'));
  t.after(()=>rm(path,{recursive:true,force:true}));
  await writeFile(join(path,'custom_api-'+replyHash+'.wav'),Buffer.from('corrupt'));
  let calls=0;
  const net={async json(){calls++;return mock();}};
  const preview=previewReply(rev,path,net);
  const [a,b]=await Promise.all([preview(),preview()]);
  assert.equal(calls,1);
  assert.deepEqual(a,original);assert.deepEqual(b,original);
  const later=previewReply(rev,path,net);
  assert.deepEqual(await later(),original);assert.equal(calls,1);
});
