// Exact two- and three-fragment joins supplement the original matcher. The agent only
// receives damaged PCM, candidate excerpts and (optionally) marked gaps.
// No timestamps, order hints, filenames or answer digest are used to align.
(function(root) {
  'use strict';
  const {RATE,clamp16}=root.TapeWav;
  const {WINDOW}=root.Darn;
  const MIN_SHARED=Math.round(RATE*.24);
  const MIN_SOLO=Math.round(RATE*.06);
  const MIN_ENERGY=90;
  const MAX_WORK=240_000_000;
  function requireOK(test) {
    if(!test)throw Error('Invalid or unverifiable splice.');
  }
  // Return -1 for no occurrence and -2 for repeated context. KMP keeps a
  // long flat section or a repeating sound from causing quadratic work.
  function locate(haystack,needle) {
    if(!needle.length||needle.length>haystack.length)return -1;
    const next=new Uint32Array(needle.length);
    for(let i=1,j=0;i<needle.length;i++) {
      while(j&&needle[i]!==needle[j])j=next[j-1];
      if(needle[i]===needle[j])j++;
      next[i]=j;
    }
    let answer=-1;
    for(let i=0,j=0;i<haystack.length;i++) {
      while(j&&haystack[i]!==needle[j])j=next[j-1];
      if(haystack[i]===needle[j])j++;
      if(j===needle.length) {
        if(answer!==-1)return -2;
        answer=i+1-j;j=next[j-1];
      }
    }
    return answer;
  }
  function equal(x,y) {
    if(x.length!==y.length)return false;
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
    return true;
  }
  function signal(x) {
    let power=0,change=0,active=0,clipped=0;
    // Require real variation. Pauses can exist inside a copy. Below we
    // exclude those spans from the edit and from the recovered count.
    for(let i=0;i<x.length;i++) {
      const v=x[i];power+=v*v;
      if(i&&Math.abs(v-x[i-1])>10)change++;
      if(Math.abs(v)>=32767)clipped++;
      if(Math.abs(v)>15)active++;
    }
    return power>=x.length*MIN_ENERGY**2 && change>=160 && active>=RATE*.075 && clipped<=.002*x.length;
  }
  function directPart(g) {
    const {start,end,patch:p}=g;
    return {start,end,source:p.source,offset:p.offset,gain:p.gain};
  }
  function samplesFor(clips,start,end,parts) {
    const out=new Int16Array(end-start);
    let cursor=start;
    for(const p of parts) {
      const y=clips[p.source];
      requireOK(y instanceof Int16Array && Number.isInteger(p.source) && p.source>=0);
      requireOK(Number.isInteger(p.offset)&&p.start===cursor&&Number.isInteger(p.end)&&p.end>cursor&&
        p.end<=end && p.start+p.offset>=0 && p.end+p.offset<=y.length &&
        Number.isFinite(p.gain) && p.gain>=.25 && p.gain<=4);
      if(p.gain===1)out.set(y.subarray(p.start+p.offset,p.end+p.offset),p.start-start);
      else for(let j=p.start;j<p.end;j++)out[j-start]=clamp16(y[j+p.offset]*p.gain);
      cursor=p.end;
    }
    requireOK(cursor===end);
    return out;
  }
  function propose(g,clips,parts,shared,second=null) {
    const insert=samplesFor(clips,g.start,g.end,parts);
    if(!signal(insert))return {reason:'damaged'};
    const kept=Darn.inspect(insert).map(s=>({start:g.start+s.start,end:g.start+s.end}));
    return {kind:'overlap',source:parts[0].source,parts,shared,second,kept,insert};
  }
  function candidate(g,clips,l,r) {
    const start=r.at,end=l.at;
    const a=clips[l.source],b=clips[r.source];
    if(l.source===r.source || end-start<MIN_SHARED)return null;
    const ax=a.subarray(start+l.offset,end+l.offset);
    const bx=b.subarray(start+r.offset,end+r.offset);
    if(!equal(ax,bx))return {reason:'disagree'};
    if(!signal(ax))return {reason:'weak'};
    if(locate(a,ax)!==start+l.offset||locate(b,ax)!==start+r.offset)return {reason:'repeated'};
    const cut=(start+end)>>>1;
    const parts=[
      {start:g.start,end:cut,source:l.source,offset:l.offset,gain:1},
      {start:cut,end:g.end,source:r.source,offset:r.offset,gain:1}
    ];
    return propose(g,clips,parts,{start,end});
  }
  // Grow each requested edge by tenths of a second until it both
  // contains varied signal and occurs only once in the surviving clip.
  function margin(g,clips,p,left) {
    const x=clips[p.source],step=RATE/10;
    const min=left?Math.floor((p.at-MIN_SHARED)/step)*step:Math.ceil((p.at+MIN_SHARED)/step)*step;
    const direction=left?-step:step;
    for(let n=0;n<=15;n++) {
      const at=min+direction*n;
      if(at<g.start+MIN_SOLO||at>g.end-MIN_SOLO)return;
      const i=left?at+p.offset:0;
      const piece=left?x.subarray(i):x.subarray(0,at+p.offset);
      if(signal(piece)&&locate(x,piece)===i)return at;
    }
  }
  // Missing middle. Both outside edges already place the two ends on
  // the primary timeline. Independently locate both in a third excerpt.
  // Never assume its file order, requested boundaries or actual length.
  function bridge(g,clips,l,r,k,u,v) {
    if(k===l.source||k===r.source||l.source===r.source||l.at>r.at)return;
    const a=clips[l.source],b=clips[r.source],c=clips[k];
    if(c.length<v-u)return;
    const left=locate(c,a.subarray(u+l.offset)),right=locate(c,b.subarray(0,v+r.offset));
    if(left===-2||right===-2)return {reason:'repeated'};
    if(left<0||right<0||left-u!==right-r.at)return;
    const offset=left-u,start=-offset,end=c.length-offset;
    if(start<g.start+MIN_SOLO||end>g.end-MIN_SOLO)return;
    const h=a.subarray(start+l.offset),t=b.subarray(0,end+r.offset);
    if(!equal(h,c.subarray(0,h.length))||!equal(t,c.subarray(r.at+offset)))return {reason:'disagree'};
    if(!signal(h)||!signal(t))return {reason:'weak'};
    const cut1=(start+l.at)>>>1,cut2=(r.at+end)>>>1;
    return propose(g,clips,[
      {start:g.start,end:cut1,source:l.source,offset:l.offset,gain:1},
      {start:cut1,end:cut2,source:k,offset,gain:1},
      {start:cut2,end:g.end,source:r.source,offset:r.offset,gain:1}
    ],{start,end:l.at},{start:r.at,end});
  }
  function examine(x,clips,g) {
    const {start,end,left,right}=g;
    if(left===undefined||right===undefined||end-start<MIN_SHARED+2*MIN_SOLO||
       ['conflict','ambiguous'].includes(g.reason))return g;
    const before=x.subarray(left,start),after=x.subarray(end,right+WINDOW);
    const heads=[],tails=[];
    let repeated=false;
    for(let source=0;source<clips.length;source++) {
      const tape=clips[source];
      const a=locate(tape,before),b=locate(tape,after);
      if(a===-2||b===-2)repeated=true;
      if(a>=0) {
        const offset=a-left, at=tape.length-offset;
        if(at>=start+MIN_SOLO+MIN_SHARED && at<=end-MIN_SOLO)
          heads.push({source,offset,at});
      }
      if(b>=0) {
        const offset=b-end,at=-offset;
        if(at<=end-MIN_SOLO-MIN_SHARED && at>=start+MIN_SOLO)
          tails.push({source,offset,at});
      }
    }
    const proof={heads,tails,paths:[],failures:[]};
    const answer=g.patch?samplesFor(clips,start,end,[directPart(g)]):null;
    let choice,disputed=false;
    function consider(c,h,t) {
      if(!c)return;
      if(c.reason) {
        proof.failures.push({left:h.source,right:t.source,reason:c.reason});
        return;
      }
      const {insert,...record}=c;
      proof.paths.push(record);
      if((answer && !equal(answer,insert)) || (choice && !equal(choice.insert,insert)))disputed=true;
      if(!choice || c.shared.end-c.shared.start>choice.shared.end-choice.shared.start)choice=c;
    }
    for(const h of heads)for(const t of tails) {
      if(h.at>t.at)consider(candidate(g,clips,h,t),h,t);
      else if(clips.length>=3) {
        const u=margin(g,clips,h,true),v=margin(g,clips,t,false);
        if(u===undefined||v===undefined)continue;
        for(let k=0;k<clips.length;k++)consider(bridge(g,clips,h,t,k,u,v),h,t);
      }
    }
    if(disputed)return {...g,reason:'conflict',patch:null,proof};
    if(!g.patch&&(repeated||proof.failures.some(f=>f.reason==='repeated')))
      return {...g,patch:null,reason:'ambiguous',proof};
    if(!choice&&!answer)return {...g,reason:'missing',proof};
    const proposed=answer||choice.insert;
    // A partial version with a matching outer anchor but different middle
    // is also grounds for review. This covers a damaged overlap itself.
    for(const h of heads) {
      const y=clips[h.source].subarray(start+h.offset,h.at+h.offset);
      if(!equal(proposed.subarray(0,h.at-start),y))disputed=true;
    }
    for(const t of tails) {
      const y=clips[t.source].subarray(t.at+t.offset,end+t.offset);
      if(!equal(proposed.subarray(t.at-start),y))disputed=true;
    }
    if(disputed)return {...g,reason:'conflict',patch:null,proof};
    if(g.patch)return {...g,proof};
    const {insert,...patch}=choice;
    return {...g,reason:patch.kept.length?'partial':'joined',patch,proof};
  }
  function render(primary,clips,gaps) {
    const out=primary.slice();
    let cursor=0;
    for(const g of gaps) {
      requireOK(Number.isInteger(g.start)&&Number.isInteger(g.end)&&g.start>=cursor&&g.end>g.start&&g.end<=primary.length);
      cursor=g.end;
      if(!g.patch)continue;
      const p=g.patch;
      const parts=p.kind==='overlap'?p.parts:[directPart(g)];
      if(p.kind==='overlap') {
        requireOK(parts?.length===(p.second?3:2)&&new Set(parts.map(v=>v.source)).size===parts.length&&parts.every(v=>v.gain===1));
        const l=parts[0],r=parts.at(-1),a=clips[l.source],b=clips[r.source];
        requireOK(a&&b&&Number.isInteger(g.left)&&Number.isInteger(g.right)&&g.left>=0&&g.left<g.start&&
          g.right>=g.end&&g.right+WINDOW<=primary.length);
        requireOK(locate(a,primary.subarray(g.left,g.start))===g.left+l.offset && g.left+l.offset>=0);
        requireOK(locate(b,primary.subarray(g.end,g.right+WINDOW))===g.end+r.offset && g.end+r.offset>=0);
        if(p.second)requireOK(p.shared.end<=p.second.start);
        for(let i=0;i<parts.length-1;i++) {
          const m=parts[i],n=parts[i+1],u=clips[m.source],v=clips[n.source];
          const s=-n.offset,e=u.length-m.offset,q=i?p.second:p.shared;
          requireOK(s===q.start&&e===q.end&&e-s>=MIN_SHARED&&
            s-g.start>=MIN_SOLO&&g.end-e>=MIN_SOLO&&m.end===((s+e)>>>1));
          const overlap=u.subarray(s+m.offset);
          requireOK(equal(overlap,v.subarray(0,e-s)) && signal(overlap) &&
            locate(u,overlap)===s+m.offset && locate(v,overlap)===0);
        }
      }
      const insert=samplesFor(clips,g.start,g.end,parts);
      if(p.kind==='overlap') {
        requireOK(signal(insert));
        const kept=Darn.inspect(insert);
        requireOK(kept.length===p.kept.length);
        for(const [i,s] of kept.entries()) {
          const from=g.start+s.start,to=g.start+s.end;
          requireOK(from===p.kept[i].start&&to===p.kept[i].end);
          insert.set(primary.subarray(from,to),s.start);
        }
      }
      out.set(insert,g.start);
    }
    return out;
  }
  function run(primary,clips,ranges) {
    if(!Array.isArray(clips)||clips.length>8)throw Error('Expected at most eight excerpts.');
    const plan=Darn.plan(primary,ranges);
    if(clips.reduce((n,c)=>n+c.length,0)*plan.length>MAX_WORK)throw Error('Shorten the excerpts.');
    const original=Darn.run(primary,clips,ranges);
    const gaps=original.gaps.map(g=>examine(primary,clips,g));
    const output=render(primary,clips,gaps);
    const kept=gaps.flatMap(g=>g.patch?.kept||[]).reduce((n,q)=>n+q.end-q.start,0);
    const recovered=gaps.reduce((n,g)=>n+(g.patch?g.end-g.start:0),0)-kept;
    const state=gaps.some(g=>g.reason==='conflict'||g.reason==='ambiguous')?'review':
      !original.missing?'intact':original.missing===recovered?'complete':recovered?'partial':'open';
    return {state,gaps,output,recovered,kept,missing:original.missing,singleCopySamples:original.recovered};
  }
  // When one partial is all that survived, ask for only the missing side,
  // enough shared speech to join, and the corresponding outer anchor.
  function request(g,length,clips) {
    const full=Darn.requestWindow(g,length);
    if(!full)return null;
    const {heads=[],tails=[]}=g.proof||{};
    const start=heads.length===1?margin(g,clips,heads[0],true):undefined;
    const end=tails.length===1?margin(g,clips,tails[0],false):undefined;
    if(start!==undefined&&end!==undefined&&heads[0].at<=tails[0].at&&heads[0].source!==tails[0].source)
      return {start,end,side:'middle',gap:tails[0].at-heads[0].at,saved:full.end-full.start-(end-start)};
    if(start!==undefined&&!tails.length)return {start,end:full.end,side:'right',saved:start-full.start};
    if(end!==undefined&&!heads.length)return {start:full.start,end,side:'left',saved:full.end-end};
    return {...full,side:'both',saved:0};
  }
  root.TapeJoin=Object.freeze({run,render,request,MIN_SHARED,MIN_SOLO});
})(globalThis);
