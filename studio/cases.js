// This test harness is kept out of the worker that solves the task.
(function(root) {
  'use strict';
  const {RATE}=TapeWav;
  const sec=x=>Math.round(x*RATE);
  function rng(seed) {
    let s=seed>>>0;
    return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  }
  function spec(n,seed,center) {
    if(n<sec(4)||n>sec(120))throw Error('length');
    const rnd=rng(seed);
    const width=sec(Math.min(n/RATE*.40,1.4+rnd()*1.7));
    const border=Math.min(sec(1.85),Math.floor((n-width)*.37));
    const drawn=.15+rnd()*.7;
    const target=center??drawn;
    const start=Math.round(Math.max(border,Math.min(n-width-border,n*target-width/2)));
    const end=start+width;
    const shared=sec(.32+.32*rnd());
    const split=start+Math.floor(width*(.40+.20*rnd()));
    const second=split-Math.floor(shared/2),first=second+shared;
    const from=Math.max(0,start-sec(1.75+.67*rnd()));
    const until=Math.min(n,end+sec(1.75+.67*rnd()));
    return {start,end,first,second,from,until};
  }
  function make(clean,options={}) {
    const preset=options.preset===true;
    let {start,end,first,second,from,until}=preset?
      {start:36763,end:79963,first:60200,second:52800,from:0,until:clean.length}:
      spec(clean.length,options.seed??1,options.center);
    if(options.separated) {
      first=preset?54400:Math.floor(start+.425*(end-start));
      second=preset?60800:Math.ceil(start+.575*(end-start));
    }
    if(!(clean instanceof Int16Array)||from<0||!(from<start&&start<Math.min(first,second)&&Math.max(first,second)<end&&end<until&&until<=clean.length))
      throw Error('range');
    const damaged=clean.slice();
    damaged.fill(0,start,end);
    const left=clean.slice(from,first),right=clean.slice(second,until);
    const changed=left.slice();
    // Alter an interior only. Both the copy's known edge and its shared
    // interval with the other fragment are still genuine.
    const limit=Math.min(first,second);
    const pad=Math.max(1,Math.floor((limit-start)*.08));
    changed.subarray(start-from+pad,limit-from-pad).reverse();
    return {damaged,left,right,changed,range:{start,end},starts:[from,second,from],overlap:first-second};
  }
  function validateResult(original,damaged,output,range) {
    let wrong=0,changedOutside=0;
    for(let i=0;i<original.length;i++) {
      if(original[i]!==output[i])wrong++;
      if((i<range.start||i>=range.end)&&damaged[i]!==output[i])changedOutside++;
    }
    return {wrong,changedOutside};
  }
  root.TapeCases=Object.freeze({make,validateResult});
})(globalThis);
