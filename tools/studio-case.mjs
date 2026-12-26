// Build the shareable synthetic fixtures entirely from the checked-in
// inbox clip. No private material, outside accounts or original filenames.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {verifyCase} from './check-studio.mjs';
import '../studio/cases.js';
const dir=resolve(process.argv[2]||'dist/cases');
await mkdir(dir,{recursive:true});
const bytes=await readFile(new URL('../site/tapes/inbox.wav',import.meta.url));
const clean=TapeWav.read(bytes);
const reference=await StitchProof.sha(TapeWav.write(clean));
for(const separated of [false,true]){
  const c=TapeCases.make(clean,{preset:true,separated});
  const clips=[c.left,c.right];
  if(separated){
    const gap=TapeJoin.run(c.damaged,clips).gaps[0];
    const req=TapeJoin.request(gap,c.damaged.length,clips);
    assert.deepEqual(req,{start:49600,end:65600,side:'middle',gap:6400,saved:57600});
    clips.push(clean.slice(req.start,req.end));
  }
  const r=TapeJoin.run(c.damaged,clips);
  const proof=await StitchProof.build(c.damaged,clips,r,reference);
  assert.equal(proof.referenceMatch,true);
  assert.equal(proof.recovered,43200);
  const zip=new Uint8Array(await StitchProof.zip(proof,c.damaged,clips,r.output).arrayBuffer());
  const name=separated?'DarnTape-1s.zip':'DarnTape-2clips.zip';
  const checked=await verifyCase(zip,bytes);
  assert.equal(checked.independentReferenceMatch,true);
  await writeFile(join(dir,name),zip);
  console.log(name,zip.length,checked.outputSHA256);
  if(!separated)continue;
  const s=3168,e=c.range.end+800,n=e-s;
  const sequence=new Int16Array(n*2);
  sequence.set(c.damaged.subarray(s,e));
  sequence.set(r.output.subarray(s,e),n);
  await writeFile(join(dir,'DarnTape-AB.wav'),TapeWav.write(sequence));
}
