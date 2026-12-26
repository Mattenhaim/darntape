// Use against your own deployment. This makes 16 bounded, read-only scans.
// Each mask chooses a different subset of the four synthetic backups.
import {verify} from './verify.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const [,,address,folder]=process.argv;
if(!address)throw Error('node tools/check-deployment.mjs https://your-sprite.sprites.app/ [output-directory]');
const origin=new URL(address);
if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/')throw Error('Pass an origin.');
const meta=JSON.parse(await readFile(new URL('../site/tapes/digests.json',import.meta.url)));
const names=Object.keys(meta.sources);
async function get(path){
  const res=await fetch(new URL(path,origin),{redirect:'error',signal:AbortSignal.timeout(45000)});
  assert.equal(res.status,200,path+' returned '+res.status);
  return res.json();
}
const health=await get('/api/health');
assert.equal(health.service,'darntape');
assert.ok(['box','github','folder','custom_api'].includes(health.source));
const runs=[];
const examples=[];
for(const mask of [15,11,8,0,1,2,3,4,5,6,7,9,10,12,13,14]){
  const data=await get('/api/mend/'+mask);
  assert.equal(data.mask,mask);
  const r=data.receipt;
  assert.equal(r.via,health.source);
  assert.equal(r.errors,0);
  assert.equal(r.missing,112000);
  const expected=[35200,43200,33600,0].reduce((total,n,i)=>total+((mask&(1<<i))?n:0),0);
  const wanted=names.filter((_,i)=>!i||mask&(1<<(i-1))).sort();
  assert.deepEqual(r.inputs.map(x=>x.name).sort(),wanted);
  for(const input of r.inputs)assert.equal(input.sha256,meta.sources[input.name]);
  assert.equal(r.recovered,expected);
  if(r.via==='custom_api'){
    const replies=r.journal.filter(x=>x.via==='custom_api');
    assert.equal(replies.length,(mask&4)?1:0);
    if(mask&4)assert.equal(replies[0].note,'old-phone.wav');
  }
  assert.equal(r.referenceMatch,expected===112000?true:null);
  const check=await verify(r);
  assert.equal(check.demoReferenceMatch,expected===112000);
  assert.equal(r.next,expected===112000?'ready':'wait-for-copy');
  const decision=r.gaps.map(g=>g.patch?r.inputs[g.patch.source+1].name:null);
  assert.deepEqual(decision,names.slice(1,4).map((n,i)=>mask&(1<<i)?n:null));
  runs.push({mask,recoveredSamples:expected,openSamples:112000-expected,decision,sha256:check.sha256});
  if(mask===15||mask===11)examples.push([mask,r]);
  console.log(mask,r.via,expected+'/112000',r.next,check.replay);
}
if(folder){
  // Never fetch or persist connector IDs, headers, environment, or secrets.
  // Only the public receipts of the pinned example recordings are expected.
  const output={endpoint:origin.origin,source:health.source,checkedAt:new Date().toISOString(),runs};
  await writeFile(folder+'/matrix.json',JSON.stringify(output,null,2)+'\n');
  for(const [k,r] of examples)await writeFile(folder+'/run-'+k+'.json',JSON.stringify(r,null,2)+'\n');
}
console.log('Every backup combination verified from local source bytes.');
