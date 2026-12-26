// Read only DarnTape's fixed, uncompressed exports, in memory. No file
// name in an imported document is ever used as a filesystem path.
(function(root) {
  'use strict';
  const limit=42*1024*1024;
  function check(v){if(!v)throw Error('archive');}
  function same(a,b) {
    return a.length===b.length&&a.every((v,i)=>v===b[i]);
  }
  const {read,write}=TapeWav;
  async function open(bytes) {
    check(bytes instanceof Uint8Array&&bytes.length<limit&&bytes.length>180);
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),end=bytes.length-22;
    const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
    check(u32(end)===0x06054b50&&u16(end+20)===0);
    const count=u16(end+10),index=u32(end+16);
    check(count>=4&&count<=11&&index+u32(end+12)===end);
    let offset=0;
    const entries=[];
    const names=['receipt.json','result.wav','damaged.wav',...Array.from({length:8},(_,i)=>'clip-'+(i+1)+'.wav')];
    const dec=new TextDecoder('utf-8',{fatal:true});
    for(let i=0;i<count;i++) {
      const file=names[i];
      check(offset+30<index&&u32(offset)===0x04034b50&&u16(offset+6)===0&&u16(offset+8)===0);
      const size=u32(offset+18),n=u16(offset+26),next=offset+30+n;
      check(size===u32(offset+22)&&size<=(i?44+2*16000*120:256*1024)&&n===file.length&&u16(offset+28)===0);
      check(next+size<=index&&dec.decode(bytes.subarray(offset+30,next))===file);
      entries.push(bytes.subarray(next,next+size));
      offset=next+size;
    }
    check(offset===index);
    const receipt=JSON.parse(dec.decode(entries[0]));
    check(Array.isArray(receipt.sourceFiles)&&receipt.sourceFiles.length===count-2);
    check(Array.isArray(receipt.gaps)&&receipt.gaps.length<=12);
    for(const gap of receipt.gaps)check(Array.isArray(gap.edits)&&gap.edits.length<=900);
    check(receipt.referenceSHA256===null||typeof receipt.referenceSHA256==='string'&&/^[a-f0-9]{64}$/.test(receipt.referenceSHA256));
    const [expected,primary,...clips]=entries.slice(1).map(b=>{
      const audio=read(b);
      check(same(write(audio),b));
      return audio;
    });
    const output=await StitchProof.replay(receipt,[primary,...clips]);
    check(same(expected,output));
    // This also checks the central directory, CRCs, lengths and metadata.
    const rebuilt=StitchProof.zip(receipt,primary,clips,output);
    check(rebuilt.size===bytes.length&&same(bytes,new Uint8Array(await rebuilt.arrayBuffer())));
    return {receipt,primary,clips,output,ranges:receipt.gaps.map(({start,end})=>({start,end}))};
  }
  async function confirm(entry,run) {
    check(same(entry.output,run.output));
    const reference=entry.receipt.referenceSHA256;
    const checkReceipt=await StitchProof.build(entry.primary,entry.clips,run,reference);
    const canonical={...entry.receipt,gaps:entry.receipt.gaps.map(g=>({
      start:g.start,end:g.end,outcome:g.outcome,shared:g.shared,second:g.second??null,edits:g.edits
    }))};
    check(JSON.stringify(canonical)===JSON.stringify(checkReceipt));
    // Do not present the archive author's reference as an independent original.
    return Object.assign({},checkReceipt,{referenceSHA256:null,referenceMatch:null});
  }
  root.TapeArchive=Object.freeze({open,confirm,limit});
})(globalThis);
