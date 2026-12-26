// Shared by the Sprite, the offline player and the local-only file worker.
// End offsets are exclusive. All positions are sample indexes in decoded PCM.
(function(root) {
  'use strict';
  const {RATE,clamp16}=root.TapeWav;
  const WINDOW=2560;                  // 160 ms of context
  const REACH=24000;                  // look at most 1.5 s each way
  const THRESHOLD=.93;
  const MAX_GAPS=12;
  const MAX_BACKUPS=8;
  const minSilence=Math.round(.15*RATE);
  function inspect(x) {
    const gaps=[];
    for(let i=0; i<x.length;) {
      if (x[i]!==0) {i++; continue;}
      const start=i;
      while(i<x.length && x[i]===0) i++;
      if(i-start>=minSilence) gaps.push({start,end:i});
    }
    return gaps;
  }
  function validate(x,gaps) {
    if (!(x instanceof Int16Array) || !x.length || x.length>RATE*120) throw Error('Expected up to two minutes of PCM.');
    if (gaps.length>MAX_GAPS) throw Error('More than 12 gaps. Split the note into shorter sections.');
    let last=0;
    for (const {start,end} of gaps) {
      if (!Number.isInteger(start)||!Number.isInteger(end)||start<last||end<=start||end>x.length)
        throw Error('Mark separate ranges inside the recording.');
      last=end;
    }
  }
  // Use the nearest energetic material, avoiding extended pauses and other gaps.
  function anchor(x,edge,side,limit) {
    let best,peak=0;
    for(let distance=0; distance+WINDOW<=REACH; distance+=320) {
      const p=side<0?edge-WINDOW-distance:edge+distance;
      if(side<0?p<limit:p+WINDOW>limit) break;
      let power=0;
      for(let j=p; j<p+WINDOW; j+=4) power+=x[j]*x[j];
      const rms=Math.sqrt(power*4/WINDOW);
      const score=rms/(1+distance/(RATE*.36));
      if(rms>=100 && score>peak) {best=p;peak=score;}
    }
    return best;
  }
  function plan(x,ranges=inspect(x)) {
    validate(x,ranges);
    return ranges.map(({start,end},k)=>({
      start,end,
      left:anchor(x,start,-1,ranges[k-1]?.end??0),
      right:anchor(x,end,1,ranges[k+1]?.start??x.length)
    }));
  }
  // Cosine agreement on signed samples. Reject polarity changes.
  function measure(a,b,i,j,n) {
    let dot=0, aa=0, bb=0;
    for(let k=0;k<n;k++) {
      const x=a[i+k],y=b[j+k]; dot+=x*y; aa+=x*x; bb+=y*y;
    }
    return {r:aa&&bb?Math.min(1,dot/Math.sqrt(aa*bb)):0, aa,bb,dot};
  }
  function probe(x,b,g) {
    const {start,end,left,right}=g;
    if (left===undefined || right===undefined) return {reason:'no-context'};
    if (b.length<right+WINDOW-left) return {reason:'short'};
    // A sparse, reproducible shape check proposes offsets. Both sides must
    // match at the SAME offset. Only the full windows may approve a patch.
    const indexes=[],vals=[];
    let norm=0;
    for(const base of [left,right]) {
      for(let j=0;j<24;j++) {
        const pos=base+Math.floor(WINDOW*(j+.12+((j*17)%23)/30)/24);
        indexes.push(pos); vals.push(x[pos]); norm+=x[pos]*x[pos];
      }
    }
    if (!norm) return {reason:'no-context'};
    let best,attempts=0;
    const bound=b.length-right-WINDOW;
    for(let d= -left; d<=bound; d++) {
      let dot=0, power=0;
      for(let k=0;k<48;k++) {
        const f=b[indexes[k]+d];
        dot+=vals[k]*f;power+=f*f;
      }
      if(dot<=0 || dot*dot < .55*power*norm) continue;
      if(++attempts>4096) return {reason:'ambiguous'};
      const l=measure(x,b,left,left+d,start-left);
      if(l.r<THRESHOLD) continue;
      const r=measure(x,b,end,end+d,right+WINDOW-end);
      if(r.r<THRESHOLD) continue;
      const factor=(l.dot+r.dot)/(l.bb+r.bb);
      if(factor<.25||factor>4 || Math.abs(Math.log((l.dot/l.bb)/(r.dot/r.bb)))>.15) continue;
      const score=Math.min(l.r,r.r);
      const m={offset:d,gain:factor,before:l.r,after:r.r,score};
      if (best && Math.abs(best.offset-d)>16) {
        // Repeated contexts only count as support if their contents agree.
        if(measure(b,b,start+d,start+best.offset,end-start).r<.96) return {reason:'ambiguous'};
      }
      if(!best || score>best.score) best=m;
    }
    if (!best) return {reason:'mismatch'};
    let energy=0, clipped=0,dead=0,maxDead=0;
    for(let i=start+best.offset;i<end+best.offset;i++) {
      const value=b[i]*best.gain;
      energy+=value*value;
      if(Math.abs(value)>=32767 || Math.abs(b[i])>=32767) clipped++;
      dead=b[i]===0?dead+1:0;
      if(dead>maxDead) maxDead=dead;
    }
    if (Math.sqrt(energy/(end-start))<90) return {reason:'silent'};
    if (clipped>(end-start)*.002) return {reason:'clipped'};
    if (maxDead>=minSilence) return {reason:'damaged'};
    return {reason:'match',...best};
  }
  function decide(x,g,clips) {
    const tests=clips.map((clip,i)=>({source:i,...probe(x,clip,g)}));
    const good=tests.filter(t=>t.reason==='match').sort((a,b)=>b.score-a.score ||
      Math.abs(a.gain-1)-Math.abs(b.gain-1) || a.source-b.source);
    const ambiguous=tests.some(t=>t.reason==='ambiguous');
    const best=good[0];
    let reason=g.left===undefined||g.right===undefined?'no-context':ambiguous?'ambiguous':'missing';
    // A second copy with multiple plausible and conflicting interiors
    // still needs human review even if another file has just one alignment.
    if (best && !ambiguous) {
      reason='mended';
      for(const other of good.slice(1)) {
        const a=clips[best.source], b=clips[other.source];
        // Short, local disagreements matter, even if the rest is identical.
        for(let k=g.start;k<g.end;k+=1280) {
          const n=Math.min(g.end-k,1280);
          const p=measure(a,b,k+best.offset,k+other.offset,n);
          const energyA=p.aa*best.gain**2, energyB=p.bb*other.gain**2;
          const loud=Math.max(energyA,energyB)>n*90*90;
          const residual=energyA+energyB-2*p.dot*best.gain*other.gain;
          if(loud && (p.r<.94 || residual>.15*Math.max(energyA,energyB))) {
            reason='conflict';break;
          }
        }
      }
    }
    return {...g,tests,reason,patch:reason==='mended'?best:null};
  }
  function render(x,clips,decisions) {
    validate(x,decisions);
    const output=x.slice();
    for(const {start,end,patch} of decisions) {
      if(!patch) continue;
      const {source,gain,offset}=patch,b=clips[source];
      if(!b || start+offset<0 || end+offset>b.length || !Number.isInteger(offset) ||
          !Number.isFinite(gain) || gain<.25 || gain>4) throw Error('Invalid patch.');
      for(let j=start;j<end;j++) output[j]=clamp16(b[j+offset]*gain);
    }
    return output;
  }
  function run(x,clips,ranges) {
    if(!Array.isArray(clips)||clips.length>MAX_BACKUPS) throw Error('Use up to eight backups.');
    for(const b of clips) validate(b,[]);
    const gaps=plan(x,ranges).map(g=>decide(x,g,clips));
    const output=render(x,clips,gaps);
    const missing=gaps.reduce((n,g)=>n+g.end-g.start,0);
    const recovered=gaps.reduce((n,g)=>n+(g.patch?g.end-g.start:0),0);
    return {gaps,output,missing,recovered};
  }
  function timeline(length,gaps) {
    const spans=[]; let at=0;
    for(const g of gaps) {
      if(at<g.start) spans.push({start:at,end:g.start,track:0});
      spans.push({start:g.start,end:g.end,track:g.patch?g.patch.source+1:-1});
      at=g.end;
    }
    if(at<length) spans.push({start:at,end:length,track:0});
    return spans;
  }
  // A person can send just this piece of the SAME take. Include both anchors
  // and round outwards to a tenth of a second. No audio leaves the device.
  function requestWindow(g,length) {
    if(g.patch||g.left===undefined||g.right===undefined||g.reason!=='missing')return null;
    const step=RATE/10;
    const start=Math.max(0,Math.floor(g.left/step)*step);
    const end=Math.min(length,Math.ceil((g.right+WINDOW)/step)*step);
    return {start,end};
  }
  root.Darn=Object.freeze({inspect,plan,probe,decide,render,run,timeline,requestWindow,WINDOW,THRESHOLD,MAX_BACKUPS,MAX_GAPS});
})(globalThis);
