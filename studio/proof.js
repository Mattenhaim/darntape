// Verifiable, local export. No file paths, uploaded audio or network calls.
(function(root) {
  'use strict';
  const {write,RATE,clamp16}=TapeWav;
  const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
  function edits(g) {
    const p=g.patch;
    if(!p)return [];
    const parts=p.parts||[{start:g.start,end:g.end,source:p.source,offset:p.offset,gain:p.gain}];
    const result=[];
    for(const piece of parts) {
      let start=piece.start;
      for(const hold of p.kept||[]) {
        if(hold.end<=start||hold.start>=piece.end)continue;
        if(start<hold.start)result.push({...piece,start,end:hold.start});
        start=Math.min(piece.end,hold.end);
      }
      if(start<piece.end)result.push({...piece,start});
    }
    return result;
  }
  async function build(primary,clips,run,answerHash=null) {
    const sourceFiles=await Promise.all([primary,...clips].map(async (samples,i)=>({
      file:i?'clip-'+i+'.wav':'damaged.wav',samples:samples.length,sha256:await sha(write(samples))
    })));
    const gaps=run.gaps.map(g=>({start:g.start,end:g.end,outcome:g.reason,
      shared:g.patch?.shared||null,second:g.patch?.second||null,edits:edits(g)}));
    const outputSHA256=await sha(write(run.output));
    const proof={format:'darntape/splice/1',sampleRate:RATE,sourceFiles,gaps,missing:run.missing,
      recovered:run.recovered,outputSHA256,referenceSHA256:answerHash,referenceMatch:answerHash?outputSHA256===answerHash:null};
    const checked=await replay(proof,[primary,...clips]);
    if(checked.some((v,i)=>v!==run.output[i]))throw Error('Edit replay disagreed.');
    return proof;
  }
  function check(value){if(!value)throw Error('This audio does not reproduce the receipt.');}
  async function replay(proof,files) {
    check(proof.format==='darntape/splice/1'&&proof.sampleRate===RATE&&
      files.length>0&&files.length<=9&&files.length===proof.sourceFiles.length&&proof.gaps.length<=12);
    for(let j=0;j<files.length;j++){
      const f=proof.sourceFiles[j];
      check(f.file===(j?'clip-'+j+'.wav':'damaged.wav'));
      check(files[j] instanceof Int16Array && f.samples===files[j].length && f.samples<=RATE*120);
      check(await sha(write(files[j]))===f.sha256);
    }
    const output=files[0].slice();
    let at=0,missing=0,recovered=0;
    for(const g of proof.gaps) {
      check(Number.isInteger(g.start)&&Number.isInteger(g.end)&&g.start>=at&&g.start<g.end&&g.end<=output.length);
      missing+=g.end-g.start;
      let last=g.start;
      for(const e of g.edits){
        check(Number.isInteger(e.source)&&e.source>=0&&e.source+1<files.length);
        const src=files[e.source+1];
        check([e.start,e.end,e.offset].every(Number.isInteger)&&e.start>=last&&e.start<e.end&&e.end<=g.end);
        check(e.start+e.offset>=0&&e.end+e.offset<=src.length&&Number.isFinite(e.gain)&&e.gain>=.25&&e.gain<=4);
        for(let i=e.start;i<e.end;i++)output[i]=clamp16(src[i+e.offset]*e.gain);
        recovered+=e.end-e.start;last=e.end;
      }
      at=g.end;
    }
    check(recovered===proof.recovered&&missing===proof.missing&&await sha(write(output))===proof.outputSHA256);
    check(proof.referenceMatch===(proof.referenceSHA256?proof.referenceSHA256===proof.outputSHA256:null));
    return output;
  }
  // A small store-only ZIP for the exact normalized PCM, easy to audit
  // without bundling a third-party library or leaking original filenames.
  const table=Uint32Array.from({length:256},(_,k)=>{
    let n=k;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;
  });
  function crc(b) {
    let n=0xffffffff;
    for(const v of b)n=(n>>>8)^table[(n^v)&255];
    return (n^0xffffffff)>>>0;
  }
  function zip(proof,primary,clips,output) {
    const enc=new TextEncoder();
    const files=[['receipt.json',enc.encode(JSON.stringify(proof,null,2)+'\n')],['result.wav',write(output)],
      ...[primary,...clips].map((x,i)=>[i?'clip-'+i+'.wav':'damaged.wav',write(x)])];
    const front=[],central=[];
    let offset=0,directory=0;
    for(const [filename,bytes] of files) {
      const name=enc.encode(filename);
      const buf=new Uint8Array(30),v=new DataView(buf.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,0x5d9a,true);
      v.setUint32(14,crc(bytes),true);
      for(const pos of [18,22])v.setUint32(pos,bytes.length,true);
      v.setUint16(26,name.length,true);
      front.push(buf,name,bytes);
      const idx=new Uint8Array(46),z=new DataView(idx.buffer);
      z.setUint32(0,0x02014b50,true);z.setUint16(4,20,true);idx.set(buf.subarray(4),6);
      z.setUint32(42,offset,true);
      central.push(idx,name);offset+=30+name.length+bytes.length;directory+=46+name.length;
    }
    const footer=new Uint8Array(22),v=new DataView(footer.buffer);
    v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);
    v.setUint32(12,directory,true);v.setUint32(16,offset,true);
    return new Blob([...front,...central,footer],{type:'application/zip'});
  }
  root.StitchProof=Object.freeze({build,replay,zip,sha});
})(globalThis);
