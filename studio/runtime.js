(function(root) {
  'use strict';
  const rate=TapeWav.RATE;
  // A run receives fresh, tight buffers. Slicing a clean reference without
  // copying could expose its entire backing store to a worker.
  function processCase(primary,clips,ranges,source,audition=false) {
    const copies=[primary,...clips].map(x=>x.slice());
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    let worker,timer;
    const end=()=>{clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);};
    return new Promise((resolve,reject)=>{
      const fail=()=>{end();reject(Error('worker'));};
      try {
        worker=new Worker(url);
        worker.onmessage=e=>{end();e.data.error?reject(Error(e.data.error)):resolve(e.data);};
        worker.onerror=fail;
        timer=setTimeout(fail,30000);
        worker.postMessage({primary:copies[0],clips:copies.slice(1),ranges,audition},copies.map(x=>x.buffer));
      } catch {fail();}
    });
  }
  // One Web Audio clock for source audition, continuous tape and A/B.
  function player(tick) {
    let ctx,live,frame,serial=0;
    const unlock=()=>{
      ctx??=new (window.AudioContext||window.webkitAudioContext)();
      return ctx.state==='running'?Promise.resolve():ctx.resume();
    };
    function stop() {
      serial++;
      cancelAnimationFrame(frame);
      if(live){
        live.node.onended=null;
        live.node.stop();
        live.node.disconnect();
        live=null;
      }
    }
    function play(chapters,type) {
      stop();
      const token=serial;
      const size=chapters.reduce((n,c)=>n+c.end-c.start,0);
      const buf=ctx.createBuffer(1,size,rate);
      let i=0;
      const f=buf.getChannelData(0);
      for(const c of chapters) {
        for(let j=c.start;j<c.end;j++)f[i++]=c.audio[j]/32768;
      }
      const node=ctx.createBufferSource();
      node.buffer=buf;node.connect(ctx.destination);
      const when=ctx.currentTime;
      const report=()=>{
        if(token!==serial)return;
        let pos=Math.min(size-1,Math.max(0,Math.round((ctx.currentTime-when)*rate)));
        for(const c of chapters){
          if(pos<c.end-c.start) {tick(c,c.start+pos,false);break;}
          pos-=c.end-c.start;
        }
        frame=requestAnimationFrame(report);
      };
      node.onended=()=>{
        if(token!==serial)return;
        node.disconnect();cancelAnimationFrame(frame);live=null;
        tick(chapters.at(-1),chapters.at(-1).end,true);
      };
      live={node,type};node.start(when);report();
    }
    return {unlock,stop,play,current:()=>live?.type};
  }
  async function decode(file) {
    if(!file||file.size>12*1024*1024||!file.size)throw Error('size');
    const bytes=await file.arrayBuffer();
    if(new DataView(bytes).byteLength>=12&&new DataView(bytes).getUint32(0)===0x52494646) {
      try{return TapeWav.read(bytes);}catch{throw Error('wav');}
    }
    // Avoid audio devices, microphone prompts, file uploads or remote decoders.
    const Decoder=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!Decoder)throw Error('codec');
    let decoded;
    try {decoded=await new Decoder(1,128,rate).decodeAudioData(bytes);}
    catch {throw Error('codec');}
    if(decoded.duration>120||decoded.duration<.35||decoded.numberOfChannels>2)throw Error('size');
    const a=decoded.getChannelData(0),b=decoded.numberOfChannels===1?a:decoded.getChannelData(1);
    return TapeWav.pcm(decoded.length,decoded.sampleRate,i=>(a[i]+b[i])*16384);
  }
  function graph(el,a,{from=0,total=a.length,muted=false,ink='#ffefce',gaps=[],intervals=[],shared=[],input=false}={}) {
    const g=el.getContext('2d'),w=el.clientWidth,h=el.clientHeight;
    if(!w||!h)return;
    const d=Math.min(2.5,devicePixelRatio||1);
    el.width=Math.ceil(d*w);el.height=Math.ceil(d*h);g.scale(d,d);
    const scale=w/total;
    g.lineWidth=1;
    g.strokeStyle=input?'#93ab9c66':'#d6e9de41';
    g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
    const fill=(q,shade)=>{g.fillStyle=shade;g.fillRect(scale*q.start,0,(q.end-q.start)*scale,h);};
    for(const q of gaps) {
      const x=scale*q.start,dx=(q.end-q.start)*scale;
      fill(q,'#fc896523');
      g.save();g.beginPath();g.rect(x,0,dx,h);g.clip();g.strokeStyle='#ff956356';
      g.beginPath();for(let k=x-h;k<x+dx;k+=9){g.moveTo(k,h);g.lineTo(k+h,0);}
      g.stroke();g.restore();
    }
    for(const q of intervals)fill(q,q.shade||'#8fe4bf1a');
    for(const q of shared)fill(q,input?'#ffe1999c':'#ffce7521');
    const bars=Math.max(10,Math.round(w/(input?2.9:3.6)));
    g.lineWidth=input?1.8:2.25;g.lineCap='round';
    for(let i=0;i<bars;i++) {
      const t=(i+.5)*total/bars;
      if(t<from||t>=from+a.length)continue;
      const lo=Math.max(0,Math.floor(i*total/bars)-from);
      const hi=Math.min(a.length,Math.ceil((i+1)*total/bars)-from);
      let peak=0;
      for(let j=lo;j<hi;j++)peak=Math.max(peak,Math.abs(a[j]));
      const missing=gaps.some(q=>t>=q.start&&t<q.end);
      const part=intervals.find(q=>t>=q.start&&t<q.end);
      const amp=missing ? .55 : Math.max(.5,Math.min(.47*h,h*.49*Math.pow(peak/32768,.45)));
      const x=(i+.5)*w/bars;
      g.strokeStyle=muted?'#98a296':missing?'#ff9779':part?.color||ink;
      g.beginPath();g.moveTo(x,h/2-amp);g.lineTo(x,h/2+amp);g.stroke();
    }
    for(const q of shared) {
      g.strokeStyle=input?'#ae7023':'#ffc96d';
      g.lineWidth=1;g.setLineDash([3,3]);
      for(const pos of [q.start,q.end]){g.beginPath();g.moveTo(scale*pos,0);g.lineTo(scale*pos,h);g.stroke();}
    }
    g.setLineDash([]);
  }
  root.TapeUI=Object.freeze({player,decode,processCase,graph});
})(globalThis);
