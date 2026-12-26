import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,rm,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {archive,demo,manifest,tapeDir,demoNames} from '../agent/archivist.mjs';
import {local,transport,github,box,verifyGateway} from '../agent/providers.mjs';
import {application} from '../agent/server.mjs';

const wav=name=>readFile(join(tapeDir,name));
const netBase=kind=>'http://sprite.internal/v1/gateway/'+kind+'/conn_demo';
const entries=async()=>Promise.all(demoNames.map(async (name,i)=>({name,type:'file',size:(await wav(name)).length,
  id:String(i+10),sha:'b'.repeat(40),file_version:{id:String(42+i)}})));
test('private mode stages a cold search, deduplicates, and refuses to overspend',async()=>{
  const opts={source:local(tapeDir),target:'mom.wav',reserve:['old-phone.wav']};
  const r=await archive(opts);
  assert.equal(r.receipt.outputSHA256,manifest.heldOut);
  assert.deepEqual(r.receipt.journal.filter(x=>x.action==='compare').map(x=>x.open),[1,0]);
  const low=await archive({...opts,budget:650000});
  assert.equal(low.receipt.next,'wait-for-copy');
  assert.equal(low.receipt.bytesReserved,640044);
  await assert.rejects(()=>archive({...opts,budget:400}));
  const list=await opts.source.list();
  const copy={...list.find(f=>f.name==='laptop.wav'),name:'same.wav'};
  const dupe=await archive({...opts,source:{kind:'folder',list:async()=>[...list,copy]}});
  assert.equal(dupe.receipt.inputs.length,5);
});
test('a public archive fails closed on even one unpinned change',async()=>{
  const list=await local(tapeDir).list();
  list.find(e=>e.name==='party.wav').read=async()=>{const b=await wav('party.wav');b[60]^=2;return b;};
  const opts={source:{kind:'box',list:async()=>list},target:'mom.wav',pins:manifest.sources};
  await assert.rejects(()=>archive(opts),/checksum/);
});
test('gateway transport only accepts the Sprites 2 host, does not forward redirects, and bounds payloads',async()=>{
  for (const bad of ['https://api.github.com/','http://sprite.internal.bad/v1/gateway/github/id','http://user@sprite.internal/v1/gateway/github/id',
    'http://sprite.internal/v1/gateway/box/other','http://sprite.internal/v1/gateway/github/secret?bad=1']) assert.throws(()=>verifyGateway('github',bad));
  const net=transport('github',netBase('github'),async (url,options)=>{
    assert.equal(options.redirect,'manual');
    assert.equal(options.method,'GET');
    assert.equal(options.headers.authorization,undefined);
    return new Response(null,{status:302,headers:{location:'https://example.invalid/'}});
  });
  await assert.rejects(()=>net.audio('/x'),/302/);
  await assert.rejects(()=>net.audio('/../outside'));
  const huge=transport('box',netBase('box'),async()=>new Response('12345'));
  await assert.rejects(()=>huge.audio('/x',3),/size limit/);
});
test('GitHub connector contract + durable verified cache, simulated gateway',async t=>{
  const rows=await entries(),seen=[];
  const dir=await mkdtemp(join(tmpdir(),'darn-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const net=transport('github',netBase('github'),async (url,{headers})=>{
    seen.push(url);
    assert.ok(url.startsWith(netBase('github')+'/repos/someone/demo/contents/site/tapes'));
    if(url.endsWith('/tapes'))return Response.json([...rows,{name:'secret.wav',type:'file',sha:'f'.repeat(40),size:30}]);
    assert.equal(headers.accept,'application/vnd.github.raw+json');
    return new Response(await wav(url.split('/').pop()));
  });
  const opts={source:github('someone/demo','site/tapes',net),target:'mom.wav',cacheDir:dir,pins:manifest.sources};
  assert.ok((await archive(opts)).receipt.referenceMatch);
  assert.equal(seen.length,6);
  assert.equal((await archive(opts)).receipt.bytesReserved,0);
  assert.equal(seen.length,7);
  assert.throws(()=>github('a/../b','path',net));
});
test('Box requests older versions only if needed, simulated gateway',async()=>{
  const rows=await entries(),calls=[];
  const data=new Map(rows.map(x=>['/2.0/files/'+x.id+'/content',x.name]));
  data.set('/2.0/files/10/content?version=222','old-phone.wav');
  const net=transport('box',netBase('box'),async url=>{
    const path=url.slice(netBase('box').length);
    calls.push(path);
    if(path.startsWith('/2.0/folders/222/items?')) return Response.json({entries:rows.filter(x=>x.id!=='13')});
    if(path.startsWith('/2.0/files/10/versions?'))return Response.json({entries:[{id:'222',size:rows[3].size}]});
    if(data.has(path))return new Response(await wav(data.get(path)));
    throw Error('Unexpected route');
  });
  assert.throws(()=>box('0',net));
  const without=await archive({source:box('222',net),target:'mom.wav'});
  assert.equal(without.receipt.next,'wait-for-copy');
  assert.ok(calls.every(p=>!p.includes('version=')));
  const withVersions=await archive({source:box('222',net,true),target:'mom.wav'});
  assert.equal(withVersions.receipt.outputSHA256,manifest.heldOut);
  assert.equal(calls.at(-1),'/2.0/files/10/content?version=222');
});
test('public HTTP surface is read-only, fixed and coalesces scans',async t=>{
  let count=0;
  const app=application({execute:async opts=>{count++;return demo(opts);}});
  await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const request=(url,options)=>fetch('http://127.0.0.1:'+app.address().port+url,options);
  const responses=await Promise.all([1,2,3].map(()=>request('/api/mend/15').then(r=>r.json())));
  assert.equal(count,1);
  assert.ok(responses.every(r=>r.receipt.referenceMatch));
  assert.equal((await (await request('/api/mend/11')).json()).receipt.recovered,4.9*16000);
  for (const path of ['/api/mend/16','/api/mend/1?folder=44','/.env','/agent/cli.mjs','/tapes/other.wav','/archive/receipt.json','/..%2F.git/config'])
    assert.equal((await request(path)).status,404);
  assert.equal((await request('/api/mend/1',{method:'POST'})).status,405);
  assert.equal((await request('/api/health')).headers.get('x-frame-options'),'DENY');
});
