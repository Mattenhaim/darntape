// Lossy copies are a separate stress test. The fixture and primary
// remain PCM. Only backups change. This optional tool requires FFmpeg.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/cases.js';
import '../studio/audition.js';
const x=TapeWav.read(await readFile(new URL('../site/tapes/inbox.wav',import.meta.url)));
const d=TapeCases.make(x,{preset:true});
const tmp=await mkdtemp(join(tmpdir(),'darntape-formats-'));
const wav=join(tmp,'start.wav'),other=join(tmp,'other.wav'),mp3=join(tmp,'coded.mp3');
const ff=(...args)=>{
  const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{windowsHide:true});
  if(r.status!==0)throw Error('FFmpeg failed. Check your local WAV and MP3 codecs.');
};
async function convert(data,mode){
  if(mode==='PCM16')return data;
  if(mode==='half-volume')return data.map(v=>Math.round(v/2));
  if(mode==='second-read')return data.slice().reverse();
  await writeFile(wav,TapeWav.write(data));
  if(mode==='MP3-64k') {
    ff('-i',wav,'-c:a','libmp3lame','-b:a','64k',mp3);
    ff('-i',mp3,'-ar','16000','-c:a','pcm_s16le',other);
  }else ff('-i',wav,'-ar',mode,'-c:a','pcm_s16le',other);
  return TapeWav.read(await readFile(other));
}
const rows=[];
try{
  for(const mode of ['PCM16','half-volume','44100','48000','MP3-64k','second-read']){
    for(const [kind,raw] of [['full',[x]],['split',[d.left,d.right]]]){
      const clips=[];
      for(const a of raw)clips.push(await convert(a,mode));
      const r=TapeJoin.run(d.damaged,clips);
      const z=TapeCases.validateResult(x,d.damaged,r.output,d.range);
      const outcome=!r.recovered?'abstain':!z.wrong?'exact':'approximate';
      assert.equal(z.changedOutside,0);
      const n=d.range.end-d.range.start;
      let power=0,noise=0;
      for(let i=d.range.start;i<d.range.end;i++){
        power+=x[i]**2;noise+=(x[i]-r.output[i])**2;
      }
      const preview=TapeAudition.suggest(d.damaged,clips,r);
      let previewSnr=null;
      if(preview) {
        let sq=0;
        for(let k=d.range.start;k<d.range.end;k++)sq+=(x[k]-preview.preview[k-preview.pre])**2;
        previewSnr=+(10*Math.log10(power/sq)).toFixed(2);
      }
      rows.push({mode:mode==='second-read'?'reversed':mode,kind,outcome,changedOutside:z.changedOutside,previewSnr,
        mismatchSamples:z.wrong,markedLength:n,snrDb:r.recovered&&noise?+(10*Math.log10(power/noise)).toFixed(2):null});
    }
  }
}finally{await rm(tmp,{recursive:true,force:true});}
console.table(rows.map(({mode,kind,outcome,snrDb,previewSnr})=>({mode,kind,outcome,snrDb,previewSnr})));
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify({
  method:'One synthetic PCM source. Same 2.7 s mute. Independent backup transformations. Full is a complete copy, split is two excerpts. FFmpeg MP3 decode can differ from browser results. An approximate direct match is not sample-identical.',
  ffmpeg:spawnSync('ffmpeg',['-version'],{windowsHide:true,encoding:'utf8'}).stdout.split(' ')[2],
  rows},null,2)+'\n');
