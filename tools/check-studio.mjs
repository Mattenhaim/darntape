// Usage: node tools/check-studio.mjs case.zip [intact-reference.wav]
import {stat,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/proof.js';
import '../studio/archive.js';
export async function verifyCase(data,reference) {
  const entry=await TapeArchive.open(data);
  const result=TapeJoin.run(entry.primary,entry.clips,entry.ranges);
  await TapeArchive.confirm(entry,result);
  const matches=reference?await StitchProof.sha(TapeWav.write(TapeWav.read(reference)))===entry.receipt.outputSHA256:null;
  if(matches===false)throw Error('The separately supplied reference differs.');
  return {inputCount:1+entry.clips.length,gaps:entry.ranges.length,editedSamples:result.recovered,
    unchangedOutside:true,editReplay:true,matcherReplay:true,independentReferenceMatch:matches,
    outputSHA256:entry.receipt.outputSHA256};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [file,original]=process.argv.slice(2);
  try{
    if(!file||(await stat(file)).size>=TapeArchive.limit)throw Error('size');
    if(original&&(await stat(original)).size>12*1024*1024)throw Error('reference size');
    console.log(JSON.stringify(await verifyCase(await readFile(file),original?await readFile(original):undefined),null,2));
  }catch(e){
    console.error('The case could not be verified. Use the original DarnTape Studio ZIP and an optional intact WAV.');
    process.exitCode=1;
  }
}
