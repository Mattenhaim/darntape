// Supply a folder of healthy PCM WAVs you are allowed to test. No provider.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/cases.js';
const [folder,out]=process.argv.slice(2);
if(!folder)throw Error('Use node tools/compare-joins.mjs INPUT_WAV_FOLDER [OUTPUT.json]');
const names=(await readdir(folder)).filter(n=>n.endsWith('.wav')).sort();
if(names.length<2)throw Error('Use at least two different messages.');
const buffers=await Promise.all(names.map(async n=>TapeWav.read(await readFile(join(folder,n)))));
const dev=[199],holdout=[209748,38470952,7182204,347142788,7782398,63225012,45122038,30189017];
const empty=()=>({cases:0,singleCopyExact:0,unchanged:0,exact:0,complete:0,partial:0,wrongEdits:0,
  outsideEdits:0,negativeControls:0,unsafeChanges:0,ambiguousTests:0,conflicts:0});
function run(seeds) {
  const tally=empty(),rows=[],times=[];
  for(const [i,x] of buffers.entries())for(const seed of seeds) {
    const d=TapeCases.make(x,{seed});
    const {damaged,left,right,changed,range}=d;
    const solve=clips=>TapeJoin.run(damaged,clips,[range]);
    const clips=(seed+i)%2?[left,right]:[right,left];
    const baseline=Darn.run(damaged,clips,[range]);
    const start=performance.now();
    const primary=solve(clips);
    times.push(performance.now()-start);
    const delta=TapeCases.validateResult(x,damaged,primary.output,range);
    const single=TapeCases.validateResult(x,damaged,baseline.output,range).wrong===0;
    const touched=primary.output.some((v,k)=>v!==damaged[k]);
    const wrong=primary.output.some((v,k)=>v!==damaged[k]&&v!==x[k]);
    tally.cases++;
    tally.exact+=Number(!delta.wrong);
    tally.singleCopyExact+=Number(single);
    tally.complete+=Number(primary.state==='complete');
    tally.partial+=Number(primary.state==='partial');
    tally.unchanged+=Number(!touched);
    tally.outsideEdits+=Number(delta.changedOutside>0);
    tally.wrongEdits+=Number(wrong);
    const altered=right.slice();
    altered[Math.floor(d.overlap/2)]^=1;
    const alternatives=changed.some((v,j)=>v!==left[j]);
    const negative=[[left],[left,altered],[left,buffers[(i+1)%buffers.length]]];
    if(alternatives)negative.push([changed,right,left]);
    for(const [j,copies] of negative.entries()){
      const result=solve(copies);
      const mismatch=result.output.some((v,k)=>v!==damaged[k]);
      tally.negativeControls++;
      if(j===3){tally.ambiguousTests++;tally.conflicts+=Number(result.state==='review');}
      tally.unsafeChanges+=Number(mismatch);
    }
    const mode=primary.gaps[0].reason;
    rows.push({clip:i,seed,start:range.start,end:range.end,overlap:d.overlap,mode,
      exactPCM:!delta.wrong,kept:primary.kept,recovered:primary.recovered});
  }
  times.sort((a,b)=>a-b);
  return {tally,timingMs:{p50:+times[Math.floor(times.length*.5)].toFixed(2),
    p95:+times[Math.floor(times.length*.95)].toFixed(2)},rows};
}
const report={method:'Local marked gaps in intact, decoded PCM. Test copies are lossless crops. Multiple positions on each same message. No independent recordings of the speaker or separately compressed clips.',
  originals:buffers.length,rate:TapeWav.RATE,devSeeds:dev,otherSeeds:holdout,
  engineSHA256:createHash('sha256').update((await readFile(new URL('../studio/join.js',import.meta.url),'utf8')).replace(/\r\n/g,'\n')).digest('hex'),
  development:run(dev),newPositions:run(holdout)};
for(const row of [report.development,report.newPositions]){
  console.log(row.tally,row.timingMs);
  assert.equal(row.tally.unsafeChanges,0);assert.equal(row.tally.outsideEdits,0);
  assert.equal(row.tally.wrongEdits,0);
}
if(out)await writeFile(out,JSON.stringify(report,null,2)+'\n');
