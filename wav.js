// The core uses a common 16 kHz mono PCM grid. Source offsets in receipts
// refer to this decoded grid. No gain change is applied to matching copies.
(function (root) {
  'use strict';
  const RATE = 16000;
  const MAX_SECONDS = 120;
  function clamp16(x) { return Math.max(-32768, Math.min(32767, Math.round(x))); }
  function duration(n, rate) {
    if (!Number.isInteger(n) || rate < 8000 || rate > 192000 || n < rate * .35 || n > rate * MAX_SECONDS)
      throw new Error('Use recordings from 0.35 to 120 seconds at 8–192 kHz.');
  }
  function pcm(n, rate, at) {
    duration(n,rate);
    const out = new Int16Array(Math.floor(n * RATE / rate));
    const step = rate / RATE;
    if (rate === RATE) {
      for (let i=0; i<n; i++) out[i] = clamp16(at(i));
    } else {
      // A short, band-limited interpolator for voice memos.
      const cutoff = .94 * Math.min(1, 1/step);
      const radius = Math.ceil(9 / cutoff);
      const cache = new Map();
      for (let i=0; i<out.length; i++) {
        const pos = i * step;
        const j = Math.floor(pos);
        const phase = Math.round((pos - j)*256);
        let taps = cache.get(phase);
        if (!taps) {
          taps = [];
          for (let k=1-radius; k<=radius; k++) {
            const d = k - phase/256;
            const w = Math.PI * cutoff * d;
            taps.push((w ? Math.sin(w)/w : 1) * (.5+.5*Math.cos(Math.PI*d/radius)));
          }
          cache.set(phase,taps);
        }
        let sum=0, weights=0;
        for (let k=0; k<taps.length; k++) {
          const index = j+k-radius+1;
          if (index>=0 && index<n) { sum += taps[k]*at(index); weights += taps[k]; }
        }
        out[i] = clamp16(sum/weights);
      }
    }
    return out;
  }
  function read(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const v = new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
    const tag = pos => String.fromCharCode(...u8.subarray(pos,pos+4));
    const u16 = i => v.getUint16(i,true), u32 = i => v.getUint32(i,true);
    if (u8.length<44 || tag(0)!=='RIFF' || tag(8)!=='WAVE') throw Error('Expected an uncompressed WAV file.');
    let fmt, data, size;
    for (let p=12; p+8<=u8.length;) {
      const id=tag(p), length=u32(p+4); p+=8;
      if (length > u8.length-p) throw Error('Truncated WAV chunk.');
      if (id==='fmt ' && length>=16) fmt=p;
      if (id==='data') { data=p; size=length; break; }
      p+=length+(length%2);
    }
    if (!fmt || !data) throw Error('Missing WAV header or samples.');
    const format=u16(fmt), channels=u16(fmt+2), rate=u32(fmt+4), stride=u16(fmt+12), depth=u16(fmt+14);
    if (![1,2].includes(channels) || stride!==channels*depth/8 ||
        !((format===1 && [8,16,24,32].includes(depth)) || (format===3 && depth===32)))
      throw Error('Use mono or stereo PCM WAV.');
    const sample = format===3 ? p=>v.getFloat32(p,true)*32768 :
      depth===8 ? p=>(u8[p]-128)*256 :
      depth===16 ? p=>v.getInt16(p,true) :
      depth===24 ? p=>v.getInt16(p+1,true)+u8[p]/256 :
      p=>v.getInt32(p,true)/65536;
    return pcm(size/stride,rate,i=>{
      const a=data+stride*i;
      const value=channels===1?sample(a):(sample(a)+sample(a+depth/8))/2;
      if (!Number.isFinite(value)) throw Error('Invalid PCM value.');
      return value;
    });
  }
  function write(samples) {
    const b=new Uint8Array(44+samples.length*2);
    const d=new DataView(b.buffer);
    const str=(i,s)=>[...s].forEach((x,k)=>b[i+k]=x.charCodeAt(0));
    const u16=(i,x)=>d.setUint16(i,x,true), u32=(i,x)=>d.setUint32(i,x,true);
    str(0,'RIFF'); u32(4,b.length-8); str(8,'WAVE'); str(12,'fmt ');
    u32(16,16); u16(20,1); u16(22,1); u32(24,RATE); u32(28,2*RATE); u16(32,2); u16(34,16);
    str(36,'data'); u32(40,samples.length*2);
    for (let i=0; i<samples.length; i++) d.setInt16(44+i*2,samples[i],true);
    return b;
  }
  root.TapeWav=Object.freeze({read,write,pcm,clamp16,RATE,MAX_SECONDS});
})(globalThis);
