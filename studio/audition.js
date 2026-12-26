// An optional audition for two separately encoded excerpts. It is isolated
// from TapeJoin, cannot change a patch, and is never part of the edit list.
(function(root){
  'use strict';
  const {RATE,clamp16}=TapeWav;
  const {WINDOW}=Darn;
  const EDGE=Math.round(.06*RATE),SHARE=Math.round(.24*RATE);
  function compare(x,y,a,b,n){
    let xx=0,xy=0,yy=0;
    for(let i=0;i<n;i++){
      const p=x[i+a],q=y[i+b];
      xx+=p*p;xy+=p*q;yy+=q*q;
    }
    const corr=xx&&yy?Math.min(1,xy/Math.sqrt(xx*yy)):0;
    return {xx,xy,yy,corr,gain:yy?xy/yy:0};
  }
  // Locate one side only. Reject repeated positions, not just low scores.
  function align(x,y,g,left) {
    const lo=left?Math.max(-g.left,y.length-g.end+EDGE):-(g.end-EDGE-SHARE);
    const hi=left?y.length-g.start-EDGE-SHARE:Math.min(-g.start-EDGE,y.length-g.right-WINDOW);
    if(hi<lo)return null;
    const a=left?g.left:g.end,b=left?g.start:g.right+WINDOW;
    const base=left?g.left:g.right;
    const index=[],values=[];
    let power=0;
    for(let j=0;j<56;j++){
      const p=base+Math.floor(WINDOW*(j+.05+((j*13)%29)/34)/56);
      index.push(p);values.push(x[p]);power+=x[p]*x[p];
    }
    if(!power)return null;
    let best,count=0;
    for(let d=lo;d<=hi;d++){
      let dot=0,total=0;
      for(let k=0;k<56;k++){
        const q=y[index[k]+d];dot+=values[k]*q;total+=q*q;
      }
      if(dot<=0||dot*dot<.73*power*total)continue;
      if(++count>384)return {uncertain:true};
      const p=compare(x,y,a,a+d,b-a);
      if(p.corr<.955||p.gain<.25||p.gain>4)continue;
      if(best&&Math.abs(d-best.offset)>3)return {uncertain:true};
      if(!best||p.corr>best.corr)best={...p,offset:d,edge:left?y.length-d:-d};
    }
    return best?.corr>=.985?best:null;
  }
  function audible(samples) {
    let dead=0,power=0,clipped=0,changes=0;
    for(let i=0;i<samples.length;i++){
      const s=samples[i];
      power+=s*s;
      if(Math.abs(s)>32760)clipped++;
      if(i&&Math.abs(s-samples[i-1])>12)changes++;
      dead=Math.abs(s)<=2?dead+1:0;
      if(dead>=.15*RATE)return false;
    }
    return power>=samples.length*90**2&&changes>=180&&clipped<samples.length*.002;
  }
  function suggest(primary,clips,result) {
    if(clips.length!==2||result.state!=='open'||result.recovered||result.gaps.length!==1)return null;
    const g=result.gaps[0];
    if(g.reason!=='missing'||g.left===undefined||g.right===undefined||
       g.end-g.start>RATE*15||g.end-g.start<SHARE+EDGE*2)return null;
    const locate=side=>clips.map((y,source)=>{
      const found=align(primary,y,g,side);
      return found?{...found,source}:null;
    }).filter(Boolean);
    const starts=locate(true),ends=locate(false);
    if(starts.length!==1||ends.length!==1)return null;
    const l=starts[0],r=ends[0];
    if(l.uncertain||r.uncertain||l.source===r.source||l.edge-r.edge<SHARE)return null;
    // When exact anchors give incompatible interiors, do not downgrade
    // to a permissive approximate match. Ask for a different source.
    if([l,r].every(c=>c.xx===c.xy&&c.yy===c.xy))return null;
    const u=clips[l.source],v=clips[r.source],start=r.edge,end=l.edge;
    const guard=Math.floor(.008*RATE),n=end-start-2*guard;
    const i=start+l.offset+guard,j=start+r.offset+guard;
    const p=compare(u,v,i,j,n);
    if(p.corr<.985||Math.min(p.xx*l.gain**2,p.yy*r.gain**2)<n*90**2)return null;
    let energetic=0;
    for(let k=0;k<n;k+=640){
      const width=Math.min(640,n-k);
      const q=compare(u,v,i+k,j+k,width);
      const aa=q.xx*l.gain**2,bb=q.yy*r.gain**2;
      if(Math.max(aa,bb)<width*90**2)continue;
      const residual=aa+bb-2*q.xy*l.gain*r.gain;
      if(q.corr<.93||residual>.14*Math.max(aa,bb))return null;
      energetic+=width;
    }
    if(energetic<.12*RATE)return null;
    const cut=(start+end)>>>1,pre=Math.max(0,g.start-12000),post=Math.min(primary.length,g.end+12000);
    const preview=primary.slice(pre,post);
    for(let k=g.start;k<g.end;k++){
      const a=k<cut?l:r;
      preview[k-pre]=clamp16(clips[a.source][k+a.offset]*a.gain);
    }
    if(!audible(preview.subarray(g.start-pre,g.end-pre)))return null;
    return {preview,pre,post,cut,shared:{start,end},sources:[l.source,r.source],
      correlations:[l.corr,p.corr,r.corr],kind:'audition-only'};
  }
  root.TapeAudition=Object.freeze({suggest});
})(globalThis);
