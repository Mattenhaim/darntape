// Offline witness for a browser or CLI receipt. It does not import the
// matcher. It rebuilds the WAV from the declared intervals and source files.
import {readFile,readdir,stat} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import '../site/wav.js';

const base=fileURLToPath(new URL('../site/tapes/',import.meta.url));
const digest=b=>createHash('sha256').update(b).digest('hex');
const {read,write,RATE}=globalThis.TapeWav;
export async function verify(receipt,folder=base,wavPath) {
  const r=receipt;
  assert.equal(r.format,'darntape/1');
  assert.equal(r.sampleRate,RATE);
  assert.ok(r.inputs.length>=1&&r.inputs.length<=9&&r.gaps.length<=12);
  const available=(await readdir(folder,{withFileTypes:true})).filter(f=>f.isFile()&&/\.wav$/i.test(f.name));
  const audio=[];
  // Select by digest from a directory the verifier chose. Never follow
  // paths supplied in an untrusted receipt, even for private recordings.
  let budget=48*1024*1024;
  for(const tape of r.inputs){
    const entry=available.find(e=>e.name===tape.name);
    assert.ok(entry,'A named source is missing.');
    const path=join(folder,entry.name);
    const length=(await stat(path)).size;
    assert.ok(length<=12*1024*1024 && length<=budget);
    budget-=length;
    const bytes=await readFile(path);
    assert.equal(tape.bytes,bytes.length);
    assert.equal(digest(bytes),tape.sha256,'Source checksum mismatch.');
    const samples=read(bytes);
    assert.equal(samples.length,tape.samples);
    audio.push(samples);
  }
  const [primary,...donors]=audio;
  const out=primary.slice();
  let position=0,recovered=0,missing=0;
  for(const g of r.gaps){
    assert.ok(Number.isInteger(g.start)&&Number.isInteger(g.end)&&g.start>=position&&g.start<g.end&&g.end<=out.length);
    missing+=g.end-g.start;
    position=g.end;
    if(g.patch===null){assert.notEqual(g.reason,'mended');continue;}
    assert.equal(g.reason,'mended');
    const {source,offset,gain}=g.patch;
    assert.ok(Number.isInteger(source)&&source>=0&&source<donors.length);
    const d=donors[source];
    assert.ok(Number.isInteger(offset)&&offset+g.start>=0&&offset+g.end<=d.length);
    assert.ok(Number.isFinite(gain)&&gain>=.25&&gain<=4);
    for(let k=g.start;k<g.end;k++){
      out[k]=Math.max(-32768,Math.min(32767,Math.round(d[k+offset]*gain)));
      recovered++;
    }
  }
  assert.equal(recovered,r.recovered);assert.equal(missing,r.missing);
  const rendered=write(out);
  const computed=digest(rendered);
  assert.equal(computed,r.outputSHA256,'Edited output differs from the receipt.');
  if(wavPath)assert.ok((await readFile(wavPath)).equals(Buffer.from(rendered)),'Saved WAV differs from replay.');
  const golden=JSON.parse(await readFile(join(base,'digests.json'),'utf8'));
  const isDemo=r.inputs.every(x=>golden.sources[x.name]===x.sha256)&&r.inputs[0].name==='mom.wav';
  if(isDemo&&recovered===missing)assert.equal(computed,golden.heldOut);
  return {replay:'OK',sourceFiles:audio.length,recoveredSamples:recovered,openSamples:missing-recovered,
    demoReferenceMatch:isDemo&&computed===golden.heldOut,sha256:computed};
}
if (import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [, ,receiptPath,dir,wav]=process.argv;
  if(!receiptPath)throw Error('Run node tools/verify.mjs receipt.json [source-folder] [mended.wav]');
  if((await stat(receiptPath)).size>512*1024) throw Error('Receipt too large.');
  console.log(JSON.stringify(await verify(JSON.parse(await readFile(receiptPath,'utf8')),dir,wav),null,2));
}
