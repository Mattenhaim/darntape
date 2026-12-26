import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {MAX_BYTES,provider} from './providers.mjs';
import {replySource} from './reply.mjs';
import '../site/wav.js';
import '../site/mender.js';

const {RATE,read,write}=globalThis.TapeWav;
export const tapeDir=fileURLToPath(new URL('../site/tapes/',import.meta.url));
export const manifest=JSON.parse(await readFile(join(tapeDir,'digests.json'),'utf8'));
export const demoNames=Object.keys(manifest.sources);
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytesLimit=48*1024*1024;
const describe=entry=>({name:entry.name,sha256:entry.hash,bytes:entry.size,samples:entry.samples.length});
const trace=(action,note,details={})=>({action,note,...details});
const validSize=size=>Number.isSafeInteger(size)&&size>=44&&size<=MAX_BYTES;

// For the public demo, reject all unpinned bytes before decoding, caching,
// reporting metadata or returning a result. Stored demo data is self-checking.
async function load(entry,ctx) {
  const {pins,cacheDir,source,journal}=ctx;
  const expected=pins?.[entry.name];
  if(pins && !expected) throw Error('Unexpected demo file.');
  const path=expected && cacheDir?join(cacheDir,source.kind+'-'+expected+'.wav'):null;
  let bytes,origin='read';
  if(path) {
    try {
      const existing=await readFile(path);
      if(sha(existing)===expected) {bytes=existing;origin='cache';}
    } catch(e) {if(e.code!=='ENOENT') throw e;}
  }
  if(!bytes) {
    if(!validSize(entry.size) || entry.size>ctx.budget-ctx.spent) throw Error('Tape too large for this run.');
    // Reserve before I/O. A failed attempt consumes its allowance.
    ctx.spent+=entry.size;
    bytes=await entry.read(entry.size);
    if(bytes.length!==entry.size || bytes.length>MAX_BYTES) throw Error('Tape changed during the scan. Try again.');
  }
  const hash=sha(bytes);
  if(expected && hash!==expected) throw Error('Demo audio did not match its published checksum.');
  const samples=read(bytes);
  if(path && origin!=='cache') {
    await mkdir(cacheDir,{recursive:true,mode:0o700});
    await writeFile(path,bytes,{mode:0o600});
  }
  journal.push(trace(origin,entry.name,{bytes:bytes.length,via:entry.via??source.kind}));
  return {name:entry.name,size:bytes.length,hash,samples};
}
export async function archive({source,target,pins=null,cacheDir=null,budget=bytesLimit,reserve=[],exclude=[],ranges}) {
  if(!Number.isSafeInteger(budget)||budget<44||budget>bytesLimit) throw Error('Use a download budget up to 48 MiB.');
  const journal=[];
  const ctx={source,pins,cacheDir,budget,spent:0,journal};
  const entries=(await source.list()).filter(e=>(!pins || Object.hasOwn(pins,e.name)) && !exclude.includes(e.name));
  journal.push(trace('list',source.kind,{count:entries.length}));
  const base=entries.find(e=>e.name===target);
  if(!base || entries.filter(e=>e.name===target).length!==1) throw Error('Choose one unambiguous target WAV.');
  const primary=await load(base,ctx);
  const x=primary.samples;
  const donors=[];
  const queue=entries.filter(e=>e!==base && !reserve.includes(e.name));
  const cold=entries.filter(e=>e!==base && reserve.includes(e.name));
  let state=Darn.run(x,[],ranges);
  const unresolved=()=>state.gaps.filter(g=>g.reason==='missing'||g.reason==='ambiguous');
  journal.push(trace('inspect',target,{gaps:state.gaps.length,samples:state.missing}));
  let errors=0;
  async function scan(candidates,stage) {
    journal.push(trace('search',stage,{open:unresolved().length}));
    // Try the lowest cost sources first. Check other in-budget sources in
    // this tier too, to catch apparently valid but conflicting edits.
    candidates.sort((a,b)=>a.size-b.size||a.name.localeCompare(b.name,'en'));
    for(const item of candidates) {
      if(donors.length>=Darn.MAX_BACKUPS || !validSize(item.size) || item.size>budget-ctx.spent) {
        journal.push(trace('skip',item.name,{reason:'limits'}));continue;
      }
      let clip;
      try {clip=await load(item,ctx);}
      catch(e) {
        if (pins) throw e;
        errors++;
        journal.push(trace('skip',item.name,{reason:e.status?'provider-'+e.status:'unreadable'}));
        continue;
      }
      if(clip.hash===primary.hash || donors.some(d=>d.hash===clip.hash)) {
        journal.push(trace('skip',item.name,{reason:'duplicate'}));continue;
      }
      donors.push(clip);
    }
    state=Darn.run(x,donors.map(d=>d.samples),ranges);
    journal.push(trace('compare',stage,{mended:state.gaps.filter(g=>g.patch).length,
      open:unresolved().length,conflicts:state.gaps.filter(g=>g.reason==='conflict').length}));
  }
  if(unresolved().length) await scan(queue,'working copies');
  if(unresolved().length && cold.length) await scan(cold,'cold archive');
  if(unresolved().length && base.versions && donors.length<Darn.MAX_BACKUPS && ctx.spent<budget) {
    // Only the owner-enabled private Box workflow can enter here.
    let versions=[];
    try {versions=await base.versions();}
    catch {errors++;journal.push(trace('skip','version history',{reason:'unavailable'}));}
    if(versions.length) await scan(versions,'prior versions');
  }
  const resultBytes=write(state.output);
  const digest=sha(resultBytes);
  // Replay the edit list from source buffers before publishing a receipt.
  const replay=Darn.render(x,donors.map(d=>d.samples),state.gaps);
  if(sha(write(replay))!==digest) throw Error('Replay verification failed.');
  const referenceMatch=pins && state.missing>0 && state.missing===state.recovered?digest===manifest.heldOut:null;
  if(referenceMatch===false) throw Error('Reference check failed.');
  journal.push(trace('verify','replayed',{samples:state.recovered}));
  const incomplete=journal.some(row=>row.action==='skip'&&row.reason!=='duplicate');
  const next=!state.gaps.length?'no-digital-gaps':state.gaps.some(g=>g.reason==='conflict')?'review-conflict':
    state.recovered!==state.missing?'wait-for-copy':incomplete?'review-skipped':'ready';
  journal.push(trace('decide',next));
  const receipt={
    format:'darntape/1',sampleRate:RATE,layout:'mono PCM16, [start,end)',via:source.kind,
    inputs:[primary,...donors].map(describe),gaps:state.gaps,
    missing:state.missing,recovered:state.recovered,outputSHA256:digest,referenceMatch,
    next,bytesReserved:ctx.spent,errors,journal
  };
  return {receipt,bytes:resultBytes};
}
export async function demo({via='folder',folder,repo,revision=process.env.DARN_REVISION,cacheDir,exclude=[]}={}) {
  const source=via==='custom_api'?replySource(tapeDir,revision):
    await provider({via,repo,folder:via==='folder'?tapeDir:via==='github'?'site/tapes':folder});
  return archive({source,target:demoNames[0],reserve:['old-phone.wav'],exclude,cacheDir,pins:manifest.sources});
}
