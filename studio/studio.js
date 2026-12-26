'use strict';
const $=id=>document.getElementById(id);
const list=q=>[...document.querySelectorAll(q)];
const {RATE,write}=TapeWav;
const {pack,worker}=build;
const words={
  split:'残片修复',box:'Box 回放',mine:'我的录音',knit:'毛衣模式',before:'破损版',after:'修复版',
  save:'保存',both:'两份都在',short:'拿走 B',bridge:'两段都剪短',conflict:'加入冲突片段',
  add:'补充备份',placement:'移动缺口',test:'用自己的声音出题',details:'修复原理与限制',reset:'重置'
};
const originals=list('[data-key]').map(el=>[el,el.textContent]);
const icons={
  needle:'<path d="M3 21 16 4c3-5 8-1 5 2L3 21ZM17 7l2-2M3 7c5 10 18 1 16 10-1 4-5 4-8 1"/>',
  shuffle:'<path d="M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-1 4-3M14 9c1-2 2-3 4-3h3m-3-3 3 3-3 3"/>',
  knit:'<path d="m8 3-3 1-4 8 3 2 3-4v11h10V10l3 4 3-2-4-8-3-1a4 4 0 0 1-8 0ZM8 16h8"/>',
  play:'<path fill="currentColor" stroke="none" d="M6 4q0-2 2-1l13 8q1.5 1 0 2L8 21q-2 1-2-1Z"/>',
  pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  arrow:'<path d="m9 5 7 7-7 7"/>',
  save:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  plus:'<path d="M4 12h16M12 4v16"/>',
  folder:'<path d="M2 19V5a1 1 0 0 1 1-1h6l3 3h9a1 1 0 0 1 1 1v11q0 1-1 1H3q-1 0-1-1Zm0-9h20"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.1"/>',
  reset:'<path d="M4 9a8 8 0 1 1 1 8M4 3v6h6"/>',close:'<path d="m5 5 14 14M19 5 5 19"/>',
  ok:'<circle cx="12" cy="12" r="10"/><path d="m7 12 3.5 3.5L17 9"/>',
  listening:'<path d="M3 10v4m5-8v12m4-15v18m4-15v12m5-8v4"/>',
  warn:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v7m0 4v.15"/>'
};
const svg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>';
const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
const down=(id,on)=>$(id).setAttribute('aria-pressed',String(!!on));
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let zh=location.hash==='#zh'||(location.hash!=='#en'&&/^zh/i.test(navigator.language));
const L=(en,cn)=>zh?cn:en;
const seconds=(n,digits=1)=>(n/RATE).toFixed(digits)+L(' s',' 秒');
const mm=n=>(Math.max(0,n)/RATE).toFixed(1);
const amount=n=>n.toLocaleString('en-US');
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const player=TapeUI.player(tick);
const clipInk=['#196c57','#9f560b','#ad3534','#53618b','#8a405c','#346a89','#7e5d20','#615086'];
const clipWash=['#def0e6','#ffedd1','#fbe0d9','#e5e7fa','#f7e2ed','#ddf1f7','#faf0ce','#ebe5fa'];
const waveInk=['#91e2c0','#ffcc79','#ff987d','#bad4ff','#ffa4da','#9de3f4','#fbe3a9','#d9baff'];
let boxReplay,known,S,epoch=0,busy=false,isKnitted=false,pos=0,bVersion=false,stage=0,source=-1;
let sweepCount=-1,checking=false,uiAction;
const mode=()=>S?.mode;
const isBox=()=>mode()==='box';
const isReal=()=>mode()==='private';
const isTest=()=>mode()==='test';
const isMother=()=>mode()==='family';
const isDemo=()=>isTest()||isMother();
const active=()=>S?.clips.filter((_,i)=>S.enabled.has(i));
const editable=()=>!!S&&!busy;
const track=()=>bVersion&&S?.r?S.r.output:S.primary;
const firstGap=()=>S.r?.gaps.find(g=>g.patch)||S.r?.gaps[0]||S.gaps[0];
const isConflict=()=>S?.r?.state==='review';
const stamp=(k,v)=>{if($(k).getAttribute('aria-label')!==v)$(k).setAttribute('aria-label',v);};
function warn(reason) {
  const e=$('error');
  e.hidden=!reason;
  if(reason)e.textContent=reason;
}
function stop() {
  player.stop();source=-1;stage=0;
  if(S){controls();timeline();}
}
function install(data) {
  stop();epoch++;busy=false;
  S=data;
  S.enabled??=new Set(S.clips.map((_,i)=>i));
  S.gaps=Darn.plan(S.primary,S.ranges);
  S.missing=S.gaps.reduce((n,g)=>n+g.end-g.start,0);
  bVersion=!!S.r?.recovered;
  pos=0;isKnitted=false;
  warn();redraw();
}
function initial(clean=known,seed=null,center,variant='both',personal=false) {
  const preset=seed===null;
  const c=TapeCases.make(clean,{preset,seed,center,separated:variant==='bridge'});
  const clips=[c.left,c.right];
  if(variant==='conflict')clips.push(c.changed);
  const enabled=new Set(variant==='short'?[0]:clips.map((_,i)=>i));
  install({mode:preset?'family':'test',clean,seed,center,variant,personal,
    primary:c.damaged,clips,enabled,starts:c.starts,ranges:preset?undefined:[c.range],cut:c.range,overlap:c.overlap});
}
function boxData(mask) {
  const files=pack.report.receipts[mask].inputs.slice(1).map(t=>t.name);
  const data=boxReplay.frames[mask];
  const r={...data,state:mask===11?'partial':'complete',requests:[],kept:0};
  return {mode:'box',mask,primary:boxReplay.frames[0].output,clips:files.map(n=>boxReplay.audio.get(n)),names:files,r};
}
function displayBox(mask=11) {
  install(boxData(mask));
}
function clipsLabel(i) {
  if(isBox())return S.names[i];
  if(isReal())return L('Backup ','备份 ')+(i+1);
  if(S.replied&&i===S.clips.length-1)return L('Reply','补回的片段');
  return [L('Clip A','片段 A'),L('Clip B','片段 B'),L('Altered A','修改版 A'),L('Reply','补回的片段')][i];
}
function twoEdges(){return S?.r?.gaps.find(g=>g.patch?.second)?.patch.second;}
function currentProof(){
  const r=S?.r;
  if(!r)return null;
  return r.gaps.find(g=>g.patch?.kind==='overlap')?.patch.shared;
}
function copy() {
  const split=isMother(),user=isReal();
  const topic=isBox()?L('FLY SPRITES  /  BOX  ·  SAVED RUN','FLY SPRITES  /  BOX  ·  实测回放'):
    split?L('CHRISTMAS EVE  /  SYNTHETIC DEMO','平安夜  /  合成留言'):
    S.verifiedCase?L('CASE ZIP  /  TWO CHECKS PASSED','案例 ZIP  /  重放和重新搜索均通过'):
      user?L('PRIVATE  /  ON THIS DEVICE','我的录音  /  仅本机处理'):L('BLIND TEST  /  ON THIS DEVICE','随机盲测  /  仅本机处理');
  set('eyebrow',topic);
  set('lead',split?L('Find Mom’s','找回妈妈的'):isBox()?L('One last','找回最后'):user?L('Mend your','修复你的'):L('A different','换一个'));
  set('accent',split?L('laugh.','笑声。'):isBox()?L('line.','一句。'):user?L('recording.','录音。'):L('gap.','缺口。'));
  set('intro',split?L('Two backups each hold part of a missing line. Can you put it back without inventing a sound?',
    '两份备份各留住了半句话。能不能只用原来的声音，把妈妈的笑声拼回来？'):
    isBox()?L('A Fly Sprite opened a private Box folder. Four files brought back the laugh. A 3.9-second clip held the punchline.',
    'Fly Sprite 从 Box 读取四份录音，找回了笑声。旧手机里一段 3.9 秒的录音还藏着最后一句。'):
    S.verifiedCase?L('The edit list and a fresh search both reproduced the saved WAV. Uncheck a backup below to see how the decision changes.',
      '编辑记录重放和重新搜索都得到了与存档一致的 WAV。试试取消勾选一份备份，看看判断会怎样变化。'):
    user?L('Only the checked copies are searched. Listen to each repair before keeping the result. Your files stay on this device.',
    '只搜索已勾选的副本。原文件不会改变，保存前请试听每一处修复。全部处理都在本机完成。'):
    L('Move the gap or draw another one. The solver gets the damaged audio, the marked range and the selected fragments.',
    '拖动下方滑块或重新出题。修复程序只能看到受损录音、缺口位置和勾选的片段。'));
  set('trackTitle',isBox()?L('Mom’s Christmas message','妈妈的圣诞留言'):
    split?L('The coffee story','洒了的那杯咖啡'):user?L('Private recording','我的录音'):S.personal?L('Your test recording','你的测试录音'):L('A fresh cut','现场制作的缺口'));
  if(split&&S.r&&!busy) {
    const req=S.r.requests.find(Boolean);
    if(isConflict())set('intro',L('Two copies line up but disagree in the middle. The agent kept the gap open. Listen and decide which copy you trust.',
      '两份录音的位置吻合，中间的内容却不同。争议处保留原样，请试听后决定信任哪一份。'));
    else if(req&&!S.replied)set('intro',L('The agent asks for just '+seconds(req.end-req.start)+'. Try a simulated reply cut from the original. Only that excerpt is added to the search.',
      '程序只请求 '+seconds(req.end-req.start)+'。可以从留存原音截取这一小段来模拟回复，只有这段新声音会交给修复程序。'));
    else if(S.proof.referenceMatch&&S.replied)set('intro',L('The reply fits. Every sample matches the original. Try adding a conflicting copy and see when the agent stops.',
      '回复片段接上了，修复后的录音与原音逐点一致。试试下方的「加入冲突片段」，看看程序什么时候会停手。'));
    else if(S.proof.referenceMatch)set('intro',L('All '+amount(S.r.recovered)+' missing samples are back. Now try “Shorten both” below. What would the agent ask for?',
      '缺失的 '+amount(S.r.recovered)+' 个采样点全部找回了。试试下方的「两段都剪短」，看看程序还需要多少声音。'));
  }
  set('sourceTitle',isBox()?L('From Box','Box 中的来源'):user?L('Your backups','你的备份'):L('What survived','幸存的录音片段'));
  set('sourceNote',isBox()?L('26 Dec 2026 UTC · Synthetic files · Offline replay','2026 年 12 月 26 日 UTC · 合成样本 · 离线回放'):
    S.personal?L('Private audio · 16 kHz mono preview','私人录音 · 16 kHz 单声道预览'):L('Synthetic voice · No speech generated during repair','合成语音 · 修复时不生成语音'));
  set('local',L('On this device · No uploads','仅在本机处理 · 不上传录音'));
  set('shuffleText',isBox()?L('Run details','实测详情'):user?L('Choose files','更换文件'):L('New gap','换个缺口'));
  set('before',isBox()?L('Four files','四份录音'):L('Broken','破损版'));
  set('after',isBox()?L('+ Old phone','加上旧手机'):L('Mended','修复版'));
  stamp('play',L('Play','播放'));
  stamp('seek',L('Seek through the recording','调整播放位置'));
  stamp('close',L('Close','关闭'));
  stamp('nav',L('Workspace','选择功能'));
  stamp('knit',L('Sweater mode','毛衣模式'));
  for(const [k,on] of [['split',isMother()||isTest()],['box',isBox()],['files',user],
    ['both',S.variant==='both'],['short',S.variant==='short'],['bridge',S.variant==='bridge'],['conflict',S.variant==='conflict']])down(k,on);
  $('cases').hidden=!isDemo();
  $('add').hidden=!user;
  $('choice').hidden=!isTest();
  if(isTest()){
    set('placementAt',mm(S.cut.start)+' – '+seconds(S.cut.end));
    $('placement').value=String(Math.round(100*(S.cut.start+S.cut.end)/2/S.primary.length));
  }
  set('proof',isBox()?L('Run log','实测记录'):S.r?L('View edits','修复依据'):L('How it works','修复原理'));
}
function controls() {
  const p=player.current(),play=!!p&&source===-1;
  const segmented=p==='ab';
  $('play').innerHTML='<i>'+svg(play?'pause':'play')+'</i>';
  stamp('play',play?L('Pause','暂停'):L('Play','播放'));
  $('solve').disabled=busy||!S?.gaps.length||!S.enabled.size;
  $('play').disabled=$('seek').disabled=!S;
  $('shuffle').disabled=$('see').disabled=$('add').disabled=busy;
  $('save').disabled=!S?.r||busy;
  $('before').disabled=busy;
  $('after').disabled=busy||!S.r?.recovered;
  down('before',isBox()?S.mask===11:!bVersion);
  down('after',isBox()?S.mask===15:bVersion);
  down('knit',isKnitted);
  const ask=isDemo()&&S.r&&!S.r.recovered&&!S.replied&&!isConflict()&&S.r.requests?.find(Boolean);
  set('action',busy?L('Matching…','正在比对…'):segmented?L('Stop comparison','停止对比'):
    isBox()?L('Hear the last line','对比最后一句'):isConflict()?L('Review copies','对比冲突片段'):
    ask?L('Try a '+Number(mm(ask.end-ask.start))+'-second reply','补回 '+Number(mm(ask.end-ask.start))+' 秒再听'):
    S.r?.hint?L('Compare preview','试听近似版本'):
    S.r&&!S.r.recovered?L('See what’s missing','查看缺少的部分'):S.r?L('Hear both versions','对比试听'):L('Mend & listen','修复并试听'));
  $('solve').querySelector('i').innerHTML=svg(segmented?'pause':S.r?'listening':'needle');
  for(const e of list('[data-preview]')) {
    const selected=source===Number(e.dataset.preview)&&!!p;
    e.setAttribute('aria-pressed',selected);
    e.querySelector('i').innerHTML=svg(selected?'pause':'play');
  }
  for(const e of list('#cases button,[data-include],#tryAction'))e.disabled=busy||e.id==='tryAction'&&checking;
}
const captions=[
  [1.93,'Hey, honey. It’s Mom.','亲爱的，是妈妈。'],[2.8,'I wore that…','我穿上了那件……'],
  [5,'ridiculous sweater you knitted me','你给我织的那件搞怪毛衣'],[6.4,'to the Christmas party.','去参加了圣诞派对。'],
  [8.5,'Your dad laughed so hard…','你爸笑得太厉害了……'],[10.33,'he spilled his coffee.','把咖啡都洒了。'],
  [11.2,'[Mom laughs]','［妈妈笑了］'],[11.60,'…','…'],[14,'Well, he just called me from work.','嗯，他刚从公司打来电话。'],
  [16.1,'He wants one too.','他也想要一件。'],[16.2,'…','…'],[18.15,'With the little lights.','还要带小灯泡的那种。'],[20,'Love you.','爱你。']
];
function timeline() {
  const len=S.primary.length;
  set('time',mm(pos)+' / '+mm(len));
  $('seek').value=String(pos/RATE);
  $('seek').setAttribute('aria-valuetext',seconds(pos));
  $('cursor').style.left=100*pos/len+'%';
  const span=S.gaps.findIndex(g=>g.start<=pos&&pos<g.end);
  const gap=span!==-1&&(!bVersion||!S.r?.gaps[span]?.patch);
  let text;
  if(source>=0)text=L('Source · ','来源 · ')+clipsLabel(source);
  else if(gap)text=L('[Missing audio]','［录音缺失］');
  else if(isMother()||isBox()){
    const t=isMother()?Math.max(6.4,(pos+99237)/RATE):pos/RATE;
    const row=captions.find(c=>t<c[0])||captions.at(-1);
    text=row[zh?2:1];
  }else text=bVersion?L('Repair preview','修复预览'):L('Original audio','原始录音');
  if(stage)text=stage+' / 2  ·  '+text;
  set('caption',text);
}
function drawWave() {
  const trackData=track(),intervals=[],gaps=[],shared=[];
  const current=bVersion&&S.r?S.r.gaps:S.gaps;
  for(const g of current) {
    if(!g.patch){gaps.push(g);continue;}
    const p=g.patch;
    if(p.shared)shared.push(p.shared);
    if(p.second)shared.push(p.second);
    for(const t of p.parts||[{start:g.start,end:g.end,source:p.source}])
      intervals.push({...t,color:waveInk[S.r.ids?.[t.source]??t.source]});
    for(const skip of p.kept||[])gaps.push(skip);
  }
  TapeUI.graph($('wave'),trackData,{gaps,intervals,shared});
  $('seek').max=String(trackData.length/RATE);
  const n=$('wave').clientWidth<360?4:6;
  $('ruler').innerHTML=Array.from({length:n+1},(_,i)=>'<span>'+mm(trackData.length*i/n)+(i===n?' s':'')+'</span>').join('');
  $('tape').hidden=isKnitted;$('sweater').hidden=!isKnitted;
  if(isKnitted)Sweater.knit($('sweater'),Sweater.design(trackData,current));
}
function tick(c,sample,ended) {
  if(isBox()&&c.mask&&c.mask!==S.mask) {
    Object.assign(S,boxData(c.mask));
    S.enabled=new Set(S.clips.map((_,i)=>i));
    bVersion=true;redraw();
  }
  const modeChanged=c.side!==undefined&&bVersion!==c.side;
  if(c.side!==undefined)bVersion=c.side;
  if(c.source===undefined)pos=sample;
  source=ended?-1:c.source??-1;
  stage=ended?0:c.stage||0;
  if(modeChanged){drawWave();controls();}
  if(ended)controls();
  timeline();
}
function sourceRows(){
  const r=S.r;
  $('lanes').innerHTML=S.clips.map((x,i)=>{
    const enabled=S.enabled.has(i);
    const name=clipsLabel(i);
    const used=r?.gaps.some(g=>g.patch?.parts?.some(p=>r.ids[p.source]===i)||
      (g.patch&&g.patch.kind!=='overlap'&&(r.ids?.[g.patch.source]??g.patch.source)===i));
    const text=!enabled?L('Out','未参与'):isBox()&&!used?L('Rejected','未采用'):
      isConflict()?L('Review','待核对'):used?L('Used','已采用'):seconds(x.length,2);
    return '<div class="lane '+(enabled?'':'excluded')+'" style="--color:'+clipInk[i]+';--pale:'+clipWash[i]+'">'+
      '<button type="button" data-preview="'+i+'" aria-label="'+L('Listen to ','试听 ')+esc(name)+'"><i class="srcIcon">'+svg('play')+'</i><strong>'+esc(name)+'</strong></button>'+
      '<canvas aria-hidden="true"></canvas><b>'+(isReal()?'<label><input type="checkbox" data-include="'+i+'" '+(enabled?'checked':'')+
        ' aria-label="'+L('Include ','使用 ')+esc(name)+'">'+text+'</label>':text)+'</b></div>';
  }).join('');
  drawRows();
}
function drawRows(){
  const shared=currentProof(),second=twoEdges();
  list('.lane canvas').forEach((el,i)=>{
    const start=S.starts?.[i]??0;
    const align=isDemo();
    const regions=[shared,second].filter(q=>q&&q.start>=start&&q.end<=start+S.clips[i].length);
    TapeUI.graph(el,S.clips[i],{from:start,total:align?S.primary.length:S.clips[i].length,
      input:true,muted:!S.enabled.has(i),ink:clipInk[i],shared:align?regions:[]});
  });
}
