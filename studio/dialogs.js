function modal(title,html){
  stop();releaseCut();set('title',title);$('inside').innerHTML=html;
  if(!$('dialog').open)$('dialog').showModal();
  $('dialog').scrollTop=0;
}
const item=(key,val)=>'<div class="pair"><span>'+esc(key)+'</span><b>'+esc(val)+'</b></div>';
const p=s=>'<p>'+esc(s)+'</p>';
const h=s=>'<h3>'+esc(s)+'</h3>';
const btn=(id,label,solid=false)=>'<button type="button" class="'+(solid?'solid':'outline')+'" id="'+id+'">'+esc(label)+'</button>';
const buttons=(...args)=>'<div class="actions">'+args.join('')+'</div>';
const on=(id,fn)=>{if($(id))$(id).onclick=fn;};
function download(filename,data,type){
  const b=data instanceof Blob?data:new Blob([data],{type});
  const url=URL.createObjectURL(b),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function jsonFile(name,value){download(name,JSON.stringify(value,null,2)+'\n','application/json');}
function comparePreview(){
  const h=S?.r?.hint;
  if(!isReal()||!h||S.r.recovered)return;
  const seq=new Int16Array(h.preview.length*2);
  seq.set(S.primary.subarray(h.pre,h.post));seq.set(h.preview,h.preview.length);
  const score=h.correlations.map(x=>x>.9999?'> 0.9999':x.toFixed(4)).join('  /  ');
  modal(L('Listen to a possible match','试听近似拼接'),
    p(L('First you hear the damaged section. At '+seconds(h.preview.length,2)+' the proposed join plays. The two clips may have been re-encoded. This preview is excluded from the repair and export.',
      '先听受损版，在第 '+seconds(h.preview.length,2)+'开始播放近似拼接。片段可能经过转码。试听结果不会计入修复时长或导出的成品。'))+
    '<div id="preview"><audio controls controlslist="nodownload" preload="metadata"></audio></div>'+
    item(L('Clip order','片段顺序'),h.sources.map(i=>clipsLabel(S.r.ids[i])).join(' → '))+
    item(L('Aligned span','推算的重叠时长'),seconds(h.shared.end-h.shared.start,2))+
    item(L('Left / shared / right','左侧 / 重叠 / 右侧'),score)+
    p(L('The three numbers measure waveform correlation. A similar sound cannot tell you what someone actually said. Try an unmodified copy to confirm.',
      '三个数值表示波形相关程度，不能换算成内容真实的概率。请用未经修改的原始副本核对。'))+
    buttons(btn('unmodified',L('Add another copy','补充其他备份'),true),
      S.r.requests.some(Boolean)?btn('askAgain',L('See request','查看求助范围')):''));
  previewUrl=URL.createObjectURL(new Blob([write(seq)],{type:'audio/wav'}));
  $('preview').querySelector('audio').src=previewUrl;
  on('unmodified',()=>files('add'));
  on('askAgain',()=>showRequest(S.r.requests.find(Boolean)));
}
function showRequest(req) {
  const text=L('Do you have a copy of the same recording? Please send just '+timeValue(req.start)+' to '+timeValue(req.end)+' seconds on the original timeline. In DarnTape, choose My audio → Cut a reply, then preview it and save only the WAV excerpt. Thank you.',
    '你那里还留着同一次录音吗？只需原时间轴第 '+timeValue(req.start)+' 至 '+timeValue(req.end)+' 秒。可在 DarnTape 的「我的录音 → 截取回复」里试听，只把这段 WAV 发给我就好，谢谢！');
  modal(L('Ask for just '+seconds(req.end-req.start),'只需再找 '+seconds(req.end-req.start)),
    p(text)+p(L('The request contains timing only. Nothing is sent. The other copy needs the same starting point, or the sender can adjust the time range.',
    '求助文字只含时间信息，应用不会发送。若对方的录音起点不同，请相应调整截取时间。'))+
    buttons(btn('getRequest',L('Save request','保存求助文字'),true),isReal()?btn('replyFile',L('Add the reply','添加回复片段')):'',
      isReal()?btn('fromLong',L('Cut from a longer copy','从长录音截取')):''));
  on('getRequest',()=>download('DarnTape-request.txt',text,'text/plain;charset=utf-8'));
  on('replyFile',()=>files('add'));
  on('fromLong',()=>cutReply(req));
}
function method(){
  modal(L('What DarnTape can prove','能核对什么'),
    h(L('Two short copies','两份不完整的副本'))+p(L('One excerpt must match the left edge and the other must match the right. For a join, their shared region needs at least 240 ms of exactly matching samples, enough variation and one unambiguous placement. The cut falls in the middle of that region. Each sample is used once.',
      '一份片段要对上左端，另一份要对上右端。两份片段必须有至少 240 毫秒逐点相同、能唯一定位且有足够声音变化的重叠区。在重叠区中间交接，每个采样点只使用一次。'))+
    h(L('If the two copies stop short','两端不相接时'))+p(L('Try Shorten both. The agent measures the distance and looks for a short, distinctive sound at each end. It asks for just the middle plus those two checks. In the demo, you can simulate a reply cut from the held-out recording. Your own files are never sent.',
      '点「两段都剪短」试试。程序先量出两段之间的距离，再找前后两段能用来核对的短音，只请求中间和这两段。演示可从留存原音截取一段来模拟回复，私人文件不会发送。'))+
    h(L('A test you can change','自己出题'))+p(L('The local test cuts two overlapping backups from one complete recording. A separate worker receives only the damaged signal, selected copies and any marked gap. The page compares the result to the original after the run. The opening example comes from a synthetic inbox attachment.',
      '本机测试从一条完整录音中切出两份备份。独立后台程序只接收受损音频、选中的片段和手动标记的区间。页面在运行结束后才核对完整原音。开场示例来自一份合成语音附件。'))+
    h(L('Know when to stop','何时应该停下'))+p(L('A direct repair can compensate for a volume difference. Two-piece joins require the same decoded audio. Re-encoded, time-stretched or separately recorded speech may fail. A deleted section needs a different method. Matching edges alone cannot prove what someone said. Check the sources before relying on an edit.',
      '单份副本能补偿一定音量差。双片拼接要求解码后声音相同。分别转码、速度变化、重新录制都可能导致失败。直接删除一段造成时间轴缩短也不适用。两端匹配不能证明中间内容真实，请核对来源。'))+
    h(L('Two separate experiments','两次不同的实验'))+p(L('Split repair runs locally and has no cloud access. The Box tab replays a previous Fly Sprite run of the original matcher. Its logs are app records, without an independent signature from Box or Fly.',
      '残片拼接仅在本机运行。Box 页回放的是此前原算法在 Fly Sprite 上的真实运行结果。日志由应用记录，未经 Box 或 Fly 独立签章。')));
}
function logBox(){
  const b=pack.report;
  modal(L('Saved Box run','Box 实测详情'),
    p(L('A private Sprite started without WAVs and read all five recordings through the official Box connector. This page replays that run locally. It cannot contact the Box account.',
      '私有 Sprite 启动时没有 WAV，通过官方 Box 连接器读取五份样本。当前页面在本机重放实测结果，无法访问 Box 账号。'))+
    item(L('Date · UTC','时间 · UTC'),b.startedAt.slice(0,10))+
    item(L('Gateway responses','网关响应'),b.gatewayReads.filter(x=>x.status===200).length+' × HTTP 200')+
    item(L('Pass one','第一轮'),L('4 files · 4.9 s back','4 份录音 · 找回 4.9 秒'))+
    item(L('Pass two','第二轮'),L('1 extra file · 7.0 s total','补读 1 份 · 共找回 7.0 秒'))+
    h(L('The five Box reads','五次文件读取'))+
    b.reads.map(y=>item(y.name,amount(y.bytes)+' B')).join('')+
    h(L('Full WAV · SHA-256','完整 WAV · SHA-256'))+'<code>'+b.receipts[15].outputSHA256+'</code>'+
    p(L('The earlier Custom API deployment and this Box run produced the same 16 combinations. The two-piece test is a separate local upgrade.',
      '先前 Custom API 部署和这次 Box 实测的 16 种组合结果相同。双片拼接是单独的本机改进。'))+
    buttons(btn('saveBox',L('Save run JSON','保存实测 JSON'),true),btn('checkBox',L('Recompute all 16','重算 16 种组合'))));
  on('saveBox',()=>jsonFile('DarnTape-Box.json',b));
  on('checkBox',()=>{$('dialog').close();sweepBox();$('boxCheck').scrollIntoView({block:'nearest'});});
}
function explain(){
  if(isBox())return logBox();
  if(!S.r)return method();
  const r=S.r,conflict=isConflict();
  const ans=S.proof;
  let html=item(L('One-copy method','单份备份法'),seconds(r.singleCopySamples))+
    item(L('With overlap search','加入重叠搜索后'),seconds(r.recovered))+
    item(L('Unresolved samples','仍未解决的采样数'),amount(r.missing-r.recovered));
  if(S.delta)html+=item(L('Differences vs. hidden original','与留存原音不同的采样数'),amount(S.delta.wrong))+
    item(L('Changes outside the gap','缺口外的改动'),amount(S.delta.changedOutside));
  if(conflict){
    html+=h(L('Listen before choosing','先听冲突部分'))+p(L('The program made no change to the disputed range. A matching overlap does not guarantee the middle is genuine. Compare the available versions.',
      '程序没有改动存在争议的部分。重叠位置一致也不能保证中间内容真实。请比较各个版本。'));
    if(S.variant==='conflict'){
      html+=buttons(btn('listenA',L('Hear A','试听 A')),btn('listenWrong',L('Hear altered A','试听修改版 A')))+
        p(L('For this test the first copy was deliberately altered in a second version. Keep both unchecked in a real dispute until you have a trusted source.',
          '这里人为修改了 A 的第二个版本。实际遇到争议时，先找到可信来源，再勾选要采用的版本。'))+
        buttons(btn('resolve',L('Remove altered A & retry','移除修改版 A 并重试'),true));
    }
  }
  for(const [i,g] of r.gaps.entries()){
    html+=h(L('Gap ','缺口 ')+(i+1)+'  ·  '+mm(g.start)+' – '+seconds(g.end));
    const q=g.patch;
    if(q?.shared){
      for(const [j,zone] of [q.shared,q.second].filter(Boolean).entries()) {
        html+=item(L('Exact overlap','逐点一致的重叠')+(q.second?' '+(j+1):''),amount(zone.end-zone.start)+L(' samples',' 个采样点'))+
          item(L('Join on timeline','交接点'),seconds(q.parts[j].end,3));
      }
    }
    if(q){
      for(const part of ans.gaps[i].edits){
        html+=item(clipsLabel(r.ids[part.source])+'  ·  '+L('source','来源'),
          ((part.start+part.offset)/RATE).toFixed(3)+' – '+seconds(part.end+part.offset,3));
      }
      if(q.kept?.length)html+=p(L('Possible pauses longer than 150 ms were preserved and excluded from the count.','疑似停顿的长静音已保留，不计入恢复时长。'));
      html+=buttons(btn('compare'+i,L('Hear this edit','试听这一处'),true));
    }else if(r.requests[i])html+=buttons(btn('request'+i,L('Request '+seconds(r.requests[i].end-r.requests[i].start),'求助 '+seconds(r.requests[i].end-r.requests[i].start))));
    else html+=p(g.reason==='conflict'?L('Contradictory versions. Left untouched.','版本冲突，保留原样。'):
      g.reason==='ambiguous'?L('No unique alignment.','位置不唯一。'):L('Insufficient context on one or both sides.','缺口一侧或两侧没有足够上下文。'));
  }
  html+=h(L('Replayed WAV · SHA-256','修复 WAV · SHA-256'))+'<code>'+ans.outputSHA256+'</code>';
  if(ans.referenceSHA256)html+=h(L('Original · SHA-256','留存原音 · SHA-256'))+'<code>'+ans.referenceSHA256+'</code>';
  html+=p(L('The edit list was replayed independently at 16 kHz. You can verify each source sample. You still need to judge the authenticity of the words.','已按 16 kHz 时间轴独立重放编辑记录。可以核对采样来源，仍需自行判断内容真实性。'));
  modal(conflict?L('The copies disagree','副本存在争议'):L('Follow each edit','逐段核对'),html);
  for(const [i,g] of r.gaps.entries()){
    on('compare'+i,()=>{$('dialog').close();startCompare(g);});
    on('request'+i,()=>isDemo()&&!S.replied?($('dialog').close(),reply()):showRequest(r.requests[i]));
  }
  const compareClip=i=>async()=>{
    try{
      stop();await player.unlock();
      const a=S.clips[i];
      player.play([{audio:a,start:S.cut.start-S.starts[i],end:a.length,source:i}],'source');
      controls();
    }catch{audioError();}
  };
  on('listenA',compareClip(0));on('listenWrong',compareClip(2));
  on('resolve',()=>{$('dialog').close();chooseVariant('both');});
}
function saving() {
  if(!S.r||busy)return;
  const canKeep=S.r.recovered>0&&S.proof?.referenceMatch!==false;
  modal(L('Save a local copy','保存到本机'),
    p(L('The files are made here. No upload or account is needed. WAV is a 16 kHz mono preview.',
      '文件只在本机生成，无需上传或登录。WAV 为 16 kHz 单声道预览。'))+
    buttons(canKeep?btn('wav',L('Repaired WAV','修复 WAV'),true):'',btn('proofSave',L('Run record · JSON','记录 · JSON')))+
    (!isBox()?h(L('Replayable case','可复核的案例'))+p(L('The ZIP contains the damaged audio, selected copies, output and edit list. The files use generic names, but the audio itself is private. Keep it with people you trust.',
      'ZIP 包含受损录音、选中片段、结果以及编辑记录。文件名已替换，但录音内容仍保留，请仅与可信人员分享。'))+
      buttons(btn('pack',L('Save case ZIP','保存案例 ZIP'))):'')+
    (canKeep?h(L('A sweater that plays the message','会说话的毛衣'))+p(L('The knitted card includes the repaired audio. It plays offline.','毛衣贺卡内含修复后的录音，断网也能播放。'))+
      buttons(btn('card',L('Save audio card','保存有声贺卡'))):''));
  on('wav',()=>download('DarnTape-mended.wav',write(S.r.output),'audio/wav'));
  on('proofSave',()=>jsonFile('DarnTape-record.json',isBox()?pack.report:S.proof));
  on('pack',()=>download('DarnTape-case.zip',StitchProof.zip(S.proof,S.primary,active(),S.r.output)));
  on('card',()=>download('DarnTape-card.html',Sweater.card(write(S.r.output),Sweater.design(S.r.output,S.r.gaps),zh),'text/html;charset=utf-8'));
}
