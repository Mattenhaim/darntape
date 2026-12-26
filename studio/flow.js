function listenTo(i) {
  if(!editable())return;
  if(source===i)return stop();
  stop();
  const ticket=epoch;
  player.unlock().then(()=>{
    if(ticket!==epoch||!S.clips[i])return;
    const audio=S.clips[i];
    player.play([{source:i,audio,start:0,end:audio.length}],'source');
    controls();
  }).catch(audioError);
}
function audioError(){stop();warn(L('Audio could not play. You can still save the WAV.','浏览器无法播放，仍可保存 WAV。'));}
function playTape() {
  if(!S)return;
  if(player.current()&&source<0)return stop();
  stop();
  const ticket=epoch;
  player.unlock().then(()=>{
    if(ticket!==epoch)return;
    const audio=track();
    if(pos>=audio.length-64)pos=0;
    player.play([{audio,start:pos,end:audio.length,side:bVersion}],'tape');
    controls();
  }).catch(audioError);
}
function changeSide(next){
  const resume=player.current()==='tape',at=pos;
  stop();
  if(isBox()){
    displayBox(next?15:11);pos=at;
  }else bVersion=next;
  controls();drawWave();timeline();
  if(resume)playTape();
}
function compareNow(g=firstGap()) {
  if(!g&&!isBox())return;
  stop();
  const start=isBox()?boxReplay.audition.start:isMother()?Math.round(.198*RATE):
    Math.max(0,g.start-Math.round(RATE*.72));
  const end=isBox()?boxReplay.audition.end:isMother()?g.end+800:
    Math.min(g.end+Math.round(RATE*.65),S.primary.length);
  const parts=isBox()?[11,15].map((mask,i)=>({mask,side:true,audio:boxReplay.frames[mask].output,start,end,stage:i+1})):
    [S.primary,S.r.output].map((audio,i)=>({side:!!i,audio,start,end,stage:i+1}));
  player.play(parts,'ab');controls();
}
async function startCompare(g) {
  if(player.current()==='ab')return stop();
  const ticket=epoch;
  try{await player.unlock();if(ticket===epoch)compareNow(g);}
  catch{audioError();}
}
async function run(autoplay=false) {
  if(!editable()||!S.enabled.size||!S.gaps.length||isBox())return;
  stop();
  const ticket=++epoch;
  busy=true;redraw();
  const ready=autoplay?player.unlock().then(()=>true,()=>false):false;
  try {
    const clips=active();
    const ids=S.clips.map((_,i)=>i).filter(i=>S.enabled.has(i));
    const answer=S.clean?await StitchProof.sha(write(S.clean)):null;
    if(ticket!==epoch)return;
    const r=await TapeUI.processCase(S.primary,clips,S.ranges,worker,isReal());
    if(ticket!==epoch)return;
    const proof=await StitchProof.build(S.primary,clips,r,answer);
    if(ticket!==epoch)return;
    S.proof=proof;S.r={...r,ids};
    if(S.clean)S.delta=TapeCases.validateResult(S.clean,S.primary,r.output,S.cut);
    busy=false;bVersion=!!r.recovered;redraw();
    if(autoplay&&await ready&&ticket===epoch&&r.recovered&&!isConflict())compareNow();
    else if(autoplay&&isConflict())explain();
  } catch(e) {
    if(ticket!==epoch)return;
    busy=false;S.r=null;S.proof=null;bVersion=false;redraw();
    warn(e.message==='worker'?L('Your browser blocked the isolated worker. Open the file in a recent desktop browser.','浏览器拦截了后台处理。请在新版桌面浏览器中打开。'):
      L('This run stopped before verification. Try a shorter clip or mark one gap.','这次修复未通过核验。请试用短一些的录音，或只标记一处缺口。'));
  }
}
function chooseVariant(variant){
  if(!isDemo()||!editable())return;
  initial(S.clean,S.seed,S.center,variant,!!S.personal);run(false);
}
function newGap(center) {
  if(!editable()||!isDemo())return;
  const index=center===undefined?random():S.seed??random();
  initial(S.clean,index,center,'both',!!S.personal);
}
function reply() {
  if(!S.r)return;
  const req=S.r.requests.find(Boolean);
  if(!req)return;
  // In the test, the UI acts as a friend cutting the requested excerpt.
  // As in a real repair, the solver receives the short clip only.
  if(isDemo()&&!S.replied) {
    const fragment=S.clean.slice(req.start,req.end);
    const clips=active();
    const starts=S.clips.map((_,i)=>S.starts[i]).filter((_,i)=>S.enabled.has(i));
    install({...S,clips:[...clips,fragment],starts:[...starts,req.start],
      enabled:new Set([...clips,fragment].map((_,i)=>i)),r:null,proof:null,delta:null,replied:req});
    run(true);
  }else showRequest(req);
}
function extraAction(label,fn) {
  $('tryAction').hidden=!label;
  set('tryAction',label||'');
  uiAction=fn;
}
function outcome() {
  const r=S.r,req=r?.requests?.find(Boolean),overlap=currentProof(),second=twoEdges();
  let title='',detail='',status='',style='',icon='listening';
  extraAction('',null);
  if(isBox()) {
    const full=S.mask===15;
    title=full?L('One extra download. Three gaps closed.','再读一份，补齐三处缺口。'):L('The last 2.1 seconds are still missing.','最后一句还缺 2.1 秒。');
    detail=full?L('The saved Box run reused four files and fetched 124,844 more bytes. Its restored WAV matches the original checksum.',
      '实测中，Box 复用四份缓存，仅多读取 124,844 字节。完整 WAV 与预留原音校验值相同。'):
      L('The agent requested 12.5–16.4 s for the last gap and both surrounding edges. Listen to the reply above.',
      '为核对缺口两端的声音，程序请求了第 12.5 至 16.4 秒的短片段。点击上方按钮试听结果。');
    status=full?L('7.0 s back · 112,000 samples verified','已找回 7.0 秒 · 112,000 个采样点已核验'):L('4.9 s back · Waiting for an old phone clip','已找回 4.9 秒 · 还缺旧手机片段');
    style=full?'ok':'review';icon=full?'ok':'info';
    extraAction(checking?L('Checking…','正在核验…'):L('Check all 16','核验 16 种组合'),sweepBox);
  } else if(busy) {
    title=L('Looking for the same sound in both clips','正在寻找两份片段中的相同声音');
    detail=L('Checking both outside edges and the shared audio.','比对两端的原声及相互重叠的部分。');
    status=L('Matching fragments locally…','正在本机比对片段…');
  } else if(!r) {
    if(isDemo()){
      title=L('Neither clip reaches the other side.','没有一份片段能跨过整个缺口。');
      detail=L('Play A and B separately. Then mend the recording to hear the gap twice, before and after.',
        '可以先分别试听 A 和 B，再点「修复并试听」，比较修复前后的同一段录音。');
      extraAction(L('Try a conflict','试试冲突'),()=>chooseVariant('conflict'));
    }else {
      title=L('Listen before saving.','保存前先试听。');
      detail=L('Choose only copies from the same take. A repeated reading cannot recover the original sound.','请选择同一次录音的副本。重新朗读的声音无法还原原句。');
      if(!S.gaps.length)extraAction(L('Mark a gap','标记缺口'),markDialog);
    }
    status=!S.gaps.length?L('No digital dropout found. Mark a gap below.','未找到数字静音，可在下方标记缺口。'):!S.enabled.size?
      L('Select a backup to search.','请勾选一份备份。'):
      L(seconds(S.missing)+' missing · '+(S.gaps.length===1?'1 gap':S.gaps.length+' gaps'),
        '缺失 '+seconds(S.missing)+' · '+S.gaps.length+' 处缺口');
  }else if(isConflict()){
    const conflict=r.gaps.some(g=>g.reason==='conflict');
    title=conflict?L('The copies disagree.','两份副本说法不同。'):L('More than one alignment fits.','有多处声音都能对齐。');
    detail=conflict?L('The surrounding sound matches, but the middle is different. Listen to both candidates. The disputed part stays untouched.',
      '两端都吻合，中间的声音却不同。请试听两个候选版本。争议处已保留原样。'):
      L('There is no unique position for this sound. Supply a longer clip or a clearer copy.','无法唯一确定这处声音的位置。可以补充更长或更清晰的副本。');
    status=L('Review needed · Disputed audio left untouched','需要核对 · 争议部分未改动');
    style='review';icon='warn';extraAction(L('Listen & inspect','试听核对'),explain);
  }else if(r.hint){
    title=L('These copies sound similar.','这两份录音听起来相似。');
    detail=L('Both edges and the overlap line up, but the samples differ. Compare a listening preview. No suggested audio goes into the saved result.',
      '前后两端和重叠区域都能对齐，但采样点有差异。可试听近似拼接，保存的结果不会采用这段声音。');
    status=L('Listening preview only · 0 s repaired','仅可试听 · 已修复 0 秒');
    icon='info';style='review';
    extraAction(L('Listen to both','对比两段声音'),comparePreview);
  }else if(!r.recovered){
    title=req?.side==='middle'?L('The two ends are '+seconds(req.gap)+' apart.','两端都已定位，中间相差 '+seconds(req.gap)+'。'):
      req?.side==='right'?L('The first part is accounted for.','已经定位到前半段。'):
      req?.side==='left'?L('The ending is accounted for.','已经定位到后半段。'):L('No reliable join yet.','还找不到可靠的接点。');
    detail=req?L('Ask for '+mm(req.start)+'–'+seconds(req.end)+' of the same recording. '+
      (req.saved?'Using what survived saves '+seconds(req.saved)+' of sharing.':'This includes enough sound on both sides to check it.'),
      '只需再找同一条原录音第 '+mm(req.start)+' 至 '+seconds(req.end)+'。'+
      (req.saved?'利用已有片段，能少分享 '+seconds(req.saved)+' 的声音。':'这一范围包含核对两端所需的声音。')):
      L('Try a copy with more sound before and after the gap.','试试包含更多缺口前后声音的备份。');
    status=req?L('Gap preserved · Request '+seconds(req.end-req.start),'缺口保留 · 需要补充 '+seconds(req.end-req.start)):
      L('No match · No change','没有匹配 · 未修改');
    icon='info';style='review';
    if(req)extraAction(isDemo()&&!S.replied?L('Try the short reply','试用短回复'):L('See request','查看求助范围'),reply);
  }else{
    const exact=S.proof.referenceMatch;
    if(second) {
      const third=second.end-overlap.start;
      title=L('A '+mm(third)+' s reply connects both ends.','用 '+seconds(third)+'的回复，接上了两头。');
      detail=L('Only '+seconds(second.start-overlap.end)+' was missing between the clips. '+(isDemo()?'The gold bands show where the reply matches each end.':'The extra audio checks both joins.'),
        '两段之间只差 '+seconds(second.start-overlap.end)+'。'+(isDemo()?'金色标记表示回复与前后片段逐点吻合。':'多出的部分用于核对前后两个接点。'));
      extraAction(L('Hear both joins','试听两处接点'),auditionJoin);
    }else if(overlap) {
      title=L('Joined on '+seconds(overlap.end-overlap.start,2)+' of identical sound.',
        '两份录音有 '+seconds(overlap.end-overlap.start,2)+'的声音逐点相同。');
      detail=L('A single-copy search recovered '+seconds(r.singleCopySamples)+'. '+
        (r.kept?seconds(r.kept)+' of possible pauses were left untouched.':
          S.replied?'The reply supplied only the requested '+seconds(S.replied.end-S.replied.start)+'.':
          'The gold band marks the shared samples. Only one copy plays at the join.'),
        '单份备份法找回 '+seconds(r.singleCopySamples)+'。'+
        (r.kept?'已保留 '+seconds(r.kept)+'的可能停顿。':S.replied?'补充的短回复只有 '+seconds(S.replied.end-S.replied.start)+'。':
          '金色区域是两份都保留下来的声音。重叠部分只播放一次。'));
      extraAction(L('Hear the overlap','试听重叠处'),auditionJoin);
    } else {
      title=L('Each edit points to its source.','每处修改都能追溯到来源。');
      detail=L('The app rebuilt your audio from the edit list and checked the result. Listen before you keep it.','应用已用编辑记录重新合成音频并核对结果，保存前请试听。');
      extraAction(req&&!isDemo()?L('See request','查看求助范围'):L('Inspect','逐段核对'),req&&!isDemo()?reply:explain);
    }
    status=L(seconds(r.recovered)+' repaired · ','找回 '+seconds(r.recovered)+' · ')+
      (exact===true?L('Matches the hidden original','与留存原音一致'):exact===false?L('Does not match the original','与留存原音有差异'):
        r.missing===r.recovered?L('Edits replayed','已回放核验'):L(seconds(r.missing-r.recovered)+' still open','还缺 '+seconds(r.missing-r.recovered)));
    style=exact===false?'review':'ok';icon=style==='ok'?'ok':'warn';
  }
  set('hint',title);set('explain',detail);set('result',status);
  $('stateIcon').innerHTML=svg(icon);
  $('verdict').dataset.state=style;
  $('boxCheck').hidden=!isBox()||sweepCount===-1;
  if(isBox())set('boxCheck',sweepCount===16?L('16/16 match both saved runs · Source choices, durations and WAV hashes','16/16 均与两次云端记录相符 · 逐段来源、时长、WAV 校验值一致'):
    sweepCount===-2?L('The comparison failed.','核验未通过。'):sweepCount+' / 16');
}
async function auditionJoin(){
  const s=currentProof();if(!s)return;
  stop();
  const ticket=epoch;
  try{
    await player.unlock();if(ticket!==epoch)return;
    player.play([{audio:S.r.output,side:true,start:s.start,end:twoEdges()?.end??s.end}],'overlap');controls();
  }catch{audioError();}
}
async function sweepBox(){
  if(checking)return;
  checking=true;sweepCount=0;outcome();controls();
  try{await boxReplay.checkAll(n=>{sweepCount=n;if(isBox())outcome();});}
  catch{sweepCount=-2;}
  finally{checking=false;if(isBox()){outcome();controls();}}
}
function redraw() {
  copy();outcome();sourceRows();controls();drawWave();timeline();
}
function translate() {
  document.documentElement.lang=L('en','zh-CN');
  document.title=L('DarnTape · Find Mom’s laugh','DarnTape · 找回妈妈的笑声');
  for(const [el,en] of originals)el.textContent=zh?words[el.dataset.key]:en;
  set('lang',L('中文','EN'));stamp('lang',L('切换至中文','Switch to English'));
  if(S)redraw();
}
