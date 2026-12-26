// Independent missing-middle trials. The candidate excerpt is cut only
// after the agent requests it. The solver never sees the intact input.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/cases.js';
const [folder,out]=process.argv.slice(2);
if(!folder)throw Error('Use node tools/compare-requests.mjs INPUT_WAV_FOLDER [OUTPUT.json]');
const names=(await readdir(folder)).filter(n=>n.endsWith('.wav')).sort();
if(names.length<2)throw Error('Use at least two different messages.');
const seeds=[910324,206849379,69127032,7744010,50237218,16412098,307279127,93280237];
const tally={messages:names.length,tests:0,beforeChanged:0,askedForMiddle:0,bothEdgesRequested:0,
  noRequest:0,identicalAfterMiddle:0,partialAfterMiddle:0,unresolvedAfterMiddle:0,wrongEdits:0,
  outsideEdits:0,controlCases:0,controlChanges:0,fullRequestSamples:0,shortRequestSamples:0};
const rows=[];
for(const [i,name] of names.entries()){
  const original=TapeWav.read(await readFile(join(folder,name)));
  for(const seed of seeds){
    const d=TapeCases.make(original,{seed,separated:true});
    const {left,right,damaged,range}=d;
    const attempt=clips=>TapeJoin.run(damaged,clips,[range]);
    const initial=attempt([left,right]),gap=initial.gaps[0];
    const req=TapeJoin.request(gap,original.length,[left,right]);
    const generic=Darn.requestWindow(gap,original.length);
    tally.tests++;
    if(initial.output.some((x,k)=>x!==damaged[k]))tally.beforeChanged++;
    if(req?.side!=='middle') {
      if(req)tally.bothEdgesRequested++;else tally.noRequest++;
      rows.push({clip:i,seed,outcome:req?.side||'no-request'});
      continue;
    }
    tally.askedForMiddle++;
    const reply=original.slice(req.start,req.end);
    const next=attempt((seed+i)%2?[right,reply,left]:[reply,left,right]);
    const delta=TapeCases.validateResult(original,damaged,next.output,range);
    if(!delta.wrong)tally.identicalAfterMiddle++;
    if(next.state==='partial')tally.partialAfterMiddle++;
    if(!next.recovered)tally.unresolvedAfterMiddle++;
    if(next.output.some((x,k)=>x!==original[k]&&x!==damaged[k]))tally.wrongEdits++;
    if(delta.changedOutside)tally.outsideEdits++;
    tally.fullRequestSamples+=generic.end-generic.start;
    tally.shortRequestSamples+=reply.length;
    rows.push({clip:i,seed,start:range.start,end:range.end,request:req,exact:!delta.wrong,
      outcome:next.state,kept:next.kept,recovered:next.recovered});
    const other=reply.slice(),pos=(left.length+d.starts[0]+d.starts[1]>>1)-req.start;
    other[pos]=other[pos]===0?1000:-other[pos];
    const badStart=reply.slice(),badEnd=reply.slice();
    badStart[17]^=1;badEnd[badEnd.length-51]^=1;
    for(const added of [[badStart],[badEnd],[reply,other]]) {
      const bad=attempt([left,right,...added]);
      tally.controlCases++;
      if(bad.output.some((x,k)=>x!==damaged[k]))tally.controlChanges++;
    }
  }
}
const report={method:'Separate marked, lossless, non-overlapping excerpts. The owner of a same-timeline full recording provides only the requested middle. Timing coverage excludes cases with no eligible short request. One unsupported middle cannot be authenticated by matching boundaries.',
  rate:TapeWav.RATE,seeds,tally,rows,
  engineSHA256:createHash('sha256').update((await readFile(new URL('../studio/join.js',import.meta.url),'utf8')).replace(/\r\n/g,'\n')).digest('hex')};
console.log(tally);
for(const k of ['beforeChanged','wrongEdits','outsideEdits','controlChanges'])assert.equal(tally[k],0);
if(out)await writeFile(out,JSON.stringify(report,null,2)+'\n');
