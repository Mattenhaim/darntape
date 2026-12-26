// Windows in requests use the original time axis. Round-trip even
// a clipped final sample whose time is not a whole tenth of a second.
const timeValue=n=>n%(RATE/10)===0?mm(n):String(+(n/RATE).toFixed(6));
function parseGaps(value,n) {
  if(!value.trim())return undefined;
  const cuts=value.split(/[,，]/).map(t=>{
    const m=/^\s*(\d{1,3}(?:\.\d{1,6})?)\s*[-–]\s*(\d{1,3}(?:\.\d{1,6})?)\s*$/.exec(t);
    if(!m)throw Error('ranges');
    return {start:Math.round(+m[1]*RATE),end:Math.round(+m[2]*RATE)};
  }).sort((a,b)=>a.start-b.start);
  let boundary=0;
  for(const t of cuts){
    if(t.start<boundary||t.end<=t.start||t.end>n)throw Error('ranges');
    boundary=t.end;
  }
  if(cuts.length>12)throw Error('ranges');
  return cuts;
}
function fileError(e) {
  return ({
    size:L('Use files of 0.35–120 seconds, at most 12 MiB each and 48 MiB total.','请选择 0.35 至 120 秒的音频，每份上限 12 MiB，总计不超过 48 MiB。'),
    count:L('Use one to eight backups.','请选择 1–8 份备份。'),
    length:L('Use a clear recording between 4 and 120 seconds long.','请用一条长 4 至 120 秒的完整录音出题。'),
    ranges:L('Use separate intervals within the recording, such as 1.2-2.7, 4-5.','请输入录音内互不重叠的区间，例如 1.2-2.7, 4-5。'),
    wav:L('Use a valid mono or stereo uncompressed WAV under two minutes.','请使用不超过两分钟的有效单声道或双声道无压缩 WAV。'),
    codec:L('Your browser could not decode this file. Try a PCM WAV.','此浏览器无法解码这个文件，请试用 PCM WAV。'),
    long:L('More than 12 silent intervals. Mark the actual damage in seconds.','静音区间超过 12 处，请手动标出需要修复的秒数。')
  })[e.message]||L('Unable to read that recording. Try a different PCM WAV.','无法读取该文件。请换一份 PCM WAV。');
}
function showRecording(primary,clips,ranges,bytes){
  if(!ranges&&Darn.inspect(primary).length>12)throw Error('long');
  Darn.plan(primary,ranges);
  install({primary,clips,ranges,mode:'private',personal:true,bytes});
}
function extendRecording(decoded,bytes) {
  if(!isReal()||S.clips.length+decoded.length>8)throw Error('count');
  if(!Number.isSafeInteger(bytes)||bytes>48*1024*1024)throw Error('size');
  const initialCount=S.clips.length,prior=new Set(S.enabled);
  showRecording(S.primary,S.clips.concat(decoded),S.ranges,bytes);
  for(let i=initialCount;i<S.clips.length;i++)prior.add(i);
  S.enabled=prior;redraw();
}
const localInput=(id,label,multiple=false)=>'<label for="'+id+'">'+esc(label)+'</label>'+
  '<input id="'+id+'" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac" '+(multiple?'multiple ':'')+'required>';
const fileTabs=mode=>'<div class="chipset light options">'+[
  ['test',L('Try a clean file','完整录音出题')],['repair',L('Repair damage','修复录音')],['cut',L('Cut a reply','截取回复')]
].map(([m,t])=>'<button type="button" aria-pressed="'+(mode===m)+'" id="'+m+'File">'+t+'</button>').join('')+'</div>';
function bindTabs(){
  on('testFile',()=>files('test'));on('repairFile',()=>files('repair'));on('cutFile',()=>cutReply());
}
let previewUrl;
function releaseCut() {
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=null;
}
function cutReply(req=null) {
  const linked=req&&isReal();
  const start=req?timeValue(req.start):'',end=req?timeValue(req.end):'';
  const field=(id,label,value)=>'<div><label for="'+id+'">'+label+'</label><input type="text" inputmode="decimal" id="'+id+
    '" value="'+esc(value)+'" required maxlength="10" autocomplete="off"></div>';
  modal(L('Share only the requested part','只截取需要的那一段'),(linked?'':fileTabs('cut'))+
    p(L('Use a copy with the same time origin. Enter the two times from the request and listen before sharing. No file is sent.',
      '请选择起点相同的副本，按求助文字填写起止秒数，先试听再决定是否分享。程序不会发送文件。'))+
    '<form id="cutter">'+localInput('longCopy',L('Longer recording','较长的录音'))+
    '<div class="numbers">'+field('clipStart',L('From · seconds','起点（秒）'),start)+field('clipEnd',L('To · seconds','终点（秒）'),end)+'</div>'+
    '<p id="fail" role="alert"></p><div class="actions"><button class="solid" type="submit">'+L('Preview excerpt','生成试听片段')+
    '</button></div></form><div id="preview" aria-live="polite"></div>');
  bindTabs();
  const form=$('cutter'),submit=form.querySelector('button');
  let op=0;
  form.oninput=()=>{op++;submit.disabled=false;releaseCut();$('preview').replaceChildren();set('fail','');};
  form.onsubmit=async e=>{
    e.preventDefault();
    form.oninput();
    const stamp=op;
    submit.disabled=true;
    try {
      const audio=await TapeUI.decode($('longCopy').files[0]);
      if(stamp!==op||!form.isConnected||!$('dialog').open)return;
      const a=$('clipStart').value.trim(),b=$('clipEnd').value.trim();
      if(![a,b].every(t=>/^\d{1,3}(?:\.\d{1,6})?$/.test(t)))throw Error('ranges');
      const [q]=parseGaps(a+'-'+b,audio.length);
      if(q.end-q.start<.35*RATE)throw Error('size');
      const fragment=audio.slice(q.start,q.end),bytes=write(fragment);
      previewUrl=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
      $('preview').innerHTML=h(L('Check before sharing','分享前请先核对'))+
        item(L('Selected range','选取范围'),timeValue(q.start)+' – '+timeValue(q.end)+' s')+
        item(L('Exported WAV · 16 kHz mono','导出 WAV · 16 kHz 单声道'),seconds(fragment.length)+' / '+seconds(audio.length))+
        '<audio controls preload="metadata"></audio>'+
        buttons(btn('sliceSave',L('Save excerpt','保存短片段'),true),linked?btn('sliceUse',L('Use this reply','用这段回复修复')):'');
      $('preview').querySelector('audio').src=previewUrl;
      on('sliceSave',()=>download('DarnTape-reply.wav',bytes,'audio/wav'));
      on('sliceUse',()=>{
        try{extendRecording([fragment],S.bytes+bytes.byteLength);$('dialog').close();run(false);}
        catch(err){set('fail',fileError(err));}
      });
      $('preview').scrollIntoView({block:'nearest'});
    }catch(err){if(stamp===op&&form.isConnected)set('fail',fileError(err));}
    finally{if(stamp===op&&form.isConnected)submit.disabled=false;}
  };
}
const marker=()=>'<label for="marks">'+L('Gap times in seconds · optional','手动标记区间（秒，可留空）')+
  '</label><input type="text" id="marks" placeholder="1.2-2.7, 4-5" maxlength="240" autocomplete="off">'+
  p(L('Blank detects 150 ms or more of exact digital silence. Marked intervals replace detection.','留空自动检测至少 150 毫秒的数字静音。输入区间后仅处理标记的部分。'));
function markDialog(){
  modal(L('Mark the damage','标出缺口'),p(L('The tape is '+seconds(S.primary.length)+' long.','录音总长 '+seconds(S.primary.length)+'。'))+
    marker()+'<p id="fail" role="alert"></p>'+buttons(btn('apply',L('Use these ranges','应用标记'),true)));
  on('apply',()=>{
    try {
      const ranges=parseGaps($('marks').value,S.primary.length);
      const selected=new Set(S.enabled);
      showRecording(S.primary,S.clips,ranges,S.bytes);
      S.enabled=selected;redraw();$('dialog').close();
    }catch(e){set('fail',fileError(e));}
  });
}
function files(kind='repair') {
  const test=kind==='test',add=kind==='add';
  const input=localInput,tabs=fileTabs(kind);
  modal(add?L('Bring another copy','补充一份备份'):L('Your audio stays here','你的录音仅在本机处理'),
    (add?'':tabs)+p(test?L('Choose one healthy recording. This page makes a damaged copy and two excerpts. The solver never receives the intact recording. Your file is untouched.',
      '选择一条 4–120 秒的完整录音。页面会做出一份受损副本和两个短片，完整原音不会交给修复程序。原文件不变。'):
      add?L('Choose a reply or more copies from the same take. Your current selection is kept.','选择收到的短回复或同一次录音的其他副本。已有选择会保留。'):
        L('Choose a damaged recording and up to eight copies of the same take. The gap needs to keep its original duration.',
          '选一条受损录音和同一次录音的 1–8 份备份。受损位置需要仍保留原来的时长。'))+
    '<form id="localForm">'+
    (add?'':input('target',test?L('Intact recording','完整录音'):L('Damaged recording','受损录音')))+
    (test?'':input('backups',L('Backup excerpts','备份片段'),true))+(test||add?'':marker())+
    p(L('PCM WAV works best. MP3, M4A, Ogg and FLAC depend on your browser. Separate lossy encodes may break an exact join. Limit 120 seconds and 12 MiB per file, 48 MiB total.',
      '优先使用 PCM WAV。MP3、M4A、Ogg 和 FLAC 取决于浏览器解码能力。分别有损转码可能无法精确拼接。每份最多 120 秒、12 MiB，合计 48 MiB。'))+
    '<p id="fail" role="alert"></p><div class="actions"><button class="solid" type="submit">'+
      (test?L('Make my test','开始出题'):add?L('Add & search again','添加并重新搜索'):L('Open recording','打开录音'))+'</button>'+
      (add?'':btn('verifyCase',L('Verify a case ZIP','核验案例 ZIP')))+'</div></form>');
  bindTabs();
  on('verifyCase',openCase);
  $('localForm').onsubmit=async e=>{
    e.preventDefault();
    const form=e.currentTarget,submit=form.querySelector('button');
    submit.disabled=true;set('fail','');
    try{
      const sources=[...(add?[]:[$('target').files[0]]),...(test?[]:$('backups').files)];
      const count=(add?S.clips.length:0)+sources.length-(add?0:1);
      if(!test&&(count<1||count>8))throw Error('count');
      const bytes=(add?S.bytes:0)+sources.reduce((n,f)=>n+f.size,0);
      if(bytes>48*1024*1024)throw Error('size');
      const decoded=[];
      for(const f of sources){
        decoded.push(await TapeUI.decode(f));
        if(!form.isConnected||!$('dialog').open)return;
      }
      if(test) {
        if(decoded[0].length<4*RATE)throw Error('length');
        initial(decoded[0],random(),undefined,'both',true);
      }else if(add){
        extendRecording(decoded,bytes);
      }else {
        const [primary,...clips]=decoded;
        showRecording(primary,clips,parseGaps($('marks').value,primary.length),bytes);
      }
      $('dialog').close();
      if(add)run(false);
    }catch(e){if(form.isConnected){set('fail',fileError(e));submit.disabled=false;}}
  };
}
function openCase(){
  modal(L('Replay a case ZIP','重放核验案例'),p(L(
    'Choose a ZIP exported by DarnTape Studio. This device rebuilds every edit from its sources, then searches the clips again. A match verifies the repair process. It cannot certify the recording’s origin.',
    '选择 DarnTape Studio 导出的原始 ZIP。先按来源逐处重放，再重新搜索一次。结果相符可以核对修复过程，不能证明录音内容真实。'))+
    '<form id="verify"><label for="caseZip">'+L('DarnTape case ZIP','案例 ZIP')+'</label>'+
    '<input type="file" id="caseZip" accept=".zip,application/zip" required><p id="fail" role="alert"></p>'+
    '<div class="actions"><button type="submit" class="solid">'+L('Verify & open','核验并打开')+'</button></div></form>');
  const form=$('verify'),picker=$('caseZip'),submit=form.querySelector('button');
  const alive=()=>form.isConnected&&$('dialog').open;
  form.onsubmit=async e=>{
    e.preventDefault();
    picker.disabled=submit.disabled=true;
    set('fail','');
    submit.textContent=L('Replaying…','正在重放…');
    try{
      const file=picker.files[0];
      if(!file?.size||file.size>=TapeArchive.limit)throw Error('case');
      const entry=await TapeArchive.open(new Uint8Array(await file.arrayBuffer()));
      if(!alive())return;
      const {primary,clips,ranges}=entry;
      const r=await TapeUI.processCase(primary,clips,ranges,worker);
      const proof=await TapeArchive.confirm(entry,r);
      if(!alive())return;
      install({primary,clips,ranges,mode:'private',personal:true,verifiedCase:true,
        bytes:entry.receipt.sourceFiles.reduce((n,s)=>n+s.samples*2+44,0),proof,
        r:{...r,ids:clips.map((_,i)=>i)}});
      $('dialog').close();
    }catch{
      if(!alive())return;
      set('fail',L('This ZIP did not pass both checks. Use an original Studio export. Your current session is unchanged.',
        '未通过两项核验。请使用 Studio 直接导出的 ZIP，当前录音没有变化。'));
      picker.disabled=submit.disabled=false;
      submit.textContent=L('Verify & open','核验并打开');
    }
  };
}
