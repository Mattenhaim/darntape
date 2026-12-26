(function () {
  'use strict';
  const $=id=>document.getElementById(id);
  const {RATE,write}=TapeWav;
  let start,end,segment;
  const chinese={
    saved:'Box 实测回放',head1:'找回',head2:'最后一句。',
    intro:'我给妈妈织了件圣诞毛衣，爸爸看了笑个不停。Box 里的四份录音找回了妈妈的笑声，旧手机里还藏着她没说完的那句话。',
    art:'平安夜 · 妈妈',track:'MOM.WAV  /  20 秒  /  单声道',title:'妈妈的语音留言',
    before:'破损原件',four:'四份录音',five:'加上旧手机',original:'原声',repaired:'已修复',missing:'缺失',save:'保存 WAV',
    inside:'BOX 实测 · 2026 年 12 月 26 日（UTC）',evidence:'最后一句是怎么找回来的？',checking:'正在核验录音…',
    start:'一台没有录音的 Sprite',startDetail:'运行包没有音频。DarnTape 列出一个私密 Box 文件夹的内容，先读取四个 WAV 文件。',
    ask:'只再找 3.9 秒',askDetail:'两处修复找回了 4.9 秒。为核对最后一个缺口两侧的声音，智能体只需要原录音第 12.5 至 16.4 秒。',
    done:'找齐 7.0 秒',doneDetail:'再从 Box 读取 124,844 字节，补上最后一句。完整修复版的 SHA-256 与预留原音的校验值一致。',
    inspect:'试听五个来源，查看实测记录',log:'官方 Box 连接器共完成六次请求，一次列目录，五次下载。第二轮复用已校验的四份录音。',
    hashLabel:'完整修复版 WAV · SHA-256',auditNote:'本页用五个合成样本重放当时的修复步骤，可核对每段声音的来源和结果。网络请求由智能体记录，Box 未对日志作独立认证。',
    getLog:'下载 Box 实测记录（JSON）',sweepTitle:'每种选择的结果都一致吗？',
    sweepHelp:'在本机重算全部 16 种备份组合，分别与 Box 和原版 Custom API 的记录比对。',
    disclosure:'虚构留言 · 合成语音 · 修复过程不生成语音',privacy:'离线回放 · 无需账号或网络'
  };
  const i18n=[...document.querySelectorAll('[data-i]')].map(el=>[el,el.textContent]);
  const modes=[...document.querySelectorAll('[data-mode]')];
  const roles={
    'mom.wav':['Damaged message','破损的留言'],
    'laptop.wav':['Sweater · 2.2 s','圣诞毛衣 · 2.2 秒'],
    'inbox.wav':['Spilled coffee & laugh · 2.7 s','咖啡和笑声 · 2.7 秒'],
    'party.wav':['Unrelated take · rejected','无关录音 · 未采用'],
    'old-phone.wav':['Last line · 2.1 s','最后一句 · 2.1 秒']
  };
  const captions=[
    [1.93,'Hey, honey. It’s Mom.','亲爱的，是妈妈。'],
    [2.8,'I wore that…','我穿上了那件……'],
    [5,'ridiculous sweater you knitted me','你给我织的那件搞怪毛衣'],
    [6.4,'to the Christmas party.','去参加了圣诞派对。'],
    [8.5,'Your dad laughed so hard…','你爸笑得太厉害了……'],
    [10.33,'he spilled his coffee.','把咖啡都洒了。'],
    [11.2,'[Mom laughs]','［妈妈笑了］'],
    [14,'Well, he just called me from work.','嗯，他刚刚从公司打来电话。'],
    [16.1,'He wants one too.','他也想要一件。'],
    [16.2,'…','…'],
    [18.15,'With the little lights.','还要带小灯泡的那种。'],
    [20,'Love you.','爱你。']
  ];
  let zh=location.hash==='#zh'||(location.hash!=='#en'&&/^zh\b/i.test(navigator.language));
  const t=(en,cn)=>zh?cn:en;
  const show=(id,string)=>{if($(id).textContent!==string)$(id).textContent=string;};
  const format=n=>n.toFixed(1).padStart(4,'0');
  let replay,mode=11,at=0,ctx,playing,raf,request=0,failure=0,steps=0,checking=false;
  const duration=()=>replay.frames[0].output.length/RATE;
  const rows=[];
  function makeRows() {
    for(const {name,bytes} of pack.report.reads) {
      const el=document.createElement('div');
      el.className='row';
      const [file,meaning,count,button]=['code','strong','small','button'].map(k=>document.createElement(k));
      file.textContent=name;
      count.textContent=bytes.toLocaleString('en-US')+' B';
      button.type='button';
      button.addEventListener('click',()=>playing?.source===name?stop():startPlayback('source',name));
      el.append(file,meaning,count,button);
      $('rows').append(el);
      rows.push({name,meaning,button});
    }
  }
  function buttons() {
    const testing=playing?.type==='compare';
    show('compareLabel',testing?t('Stop comparison','停止对比'):t('Hear both versions','对比试听'));
    $('compare').setAttribute('aria-pressed',String(!!testing));
    const active=playing && !playing.source;
    // SVG elements do not implement HTMLElement.hidden in every browser.
    $('go').toggleAttribute('hidden',!!active);
    $('pause').toggleAttribute('hidden',!active);
    $('play').setAttribute('aria-label',active?t('Pause','暂停'):t('Play','播放'));
    for(const el of modes)el.setAttribute('aria-pressed',String(+el.dataset.mode===mode));
    for(const {name,meaning,button} of rows) {
      meaning.textContent=t(...roles[name]);
      const listening=playing?.source===name;
      const label=listening?t('Stop','停止'):t('Listen','试听');
      button.textContent=label;
      button.setAttribute('aria-label',label+' '+name);
      button.setAttribute('aria-pressed',String(listening));
    }
    const error=$('error');
    error.hidden=!failure;
    if(failure===1)error.textContent=t('The recording check failed. Open a fresh copy in a current browser with SHA-256 support.','录音校验失败。请使用支持 SHA-256 的新版浏览器打开完整文件。');
    if(failure===2)error.textContent=t('This browser could not start audio. You can still save the WAV.','浏览器未能开始播放。仍可保存 WAV。');
    if(failure===3)error.textContent=t('A backup selection gave a different result. Download the JSON to inspect the saved run.','发现备份组合的结果不一致。可下载 JSON 查看实测记录。');
    if(replay) {
      show('badge',t('2 of 2 edits verified','两轮修复已核验'));
      $('badge').dataset.ok='true';
      const n=(replay.frames[mode].recovered/RATE).toFixed(1);
      show('restored',t(n+' s restored','已找回 '+n+' 秒'));
    }else if(failure===1) {
      show('badge',t('Check failed','校验失败'));
      $('badge').dataset.ok='false';
    }
  }
  function sweepStatus() {
    show('check',checking?t('Checking…','正在核验…'):steps===16?t('Run again','再次核验'):t('Check all 16','核验全部 16 种'));
    if(failure===3)show('summary',t('Mismatch on selection ','结果有差异，组合编号 ')+steps);
    else if(steps===16)show('summary',t('16/16 match both runs. Same source for each gap, same sample counts, identical WAV hashes.','16/16 均与两次云端记录一致。每个缺口的来源、采样数和 WAV 校验值全部吻合。'));
    else if(checking)show('summary',t('Checked ','已核验 ')+steps+' / 16');
  }
  function localize() {
    document.documentElement.lang=zh?'zh-CN':'en';
    document.title=t('DarnTape · The missing line','DarnTape · 找回最后一句');
    for(const [el,en] of i18n)el.textContent=zh?chinese[el.dataset.i]:en;
    show('lang',t('中文','EN'));
    $('lang').setAttribute('aria-label',t('切换至中文','Switch to English'));
    $('seek').setAttribute('aria-label',t('Seek','调整播放位置'));
    $('choices').setAttribute('aria-label',t('Recording','选择版本'));
    buttons();sweepStatus();
    if(replay){waveform();position();}
  }
  function waveform() {
    if(!replay)return;
    const canvas=$('signal'),g=canvas.getContext('2d');
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<1||h<1)return;
    const resolution=Math.min(3,window.devicePixelRatio||1);
    canvas.width=Math.ceil(w*resolution);canvas.height=Math.ceil(h*resolution);
    g.scale(resolution,resolution);
    const {output,gaps}=replay.frames[mode];
    const n=output.length;
    for(const gap of gaps) {
      const x=gap.start*w/n,width=(gap.end-gap.start)*w/n;
      g.fillStyle=gap.patch?'#a4fcd212':'#ff946e1b';
      g.fillRect(x,0,width,h);
      if(!gap.patch) {
        g.save();g.beginPath();g.rect(x,0,width,h);g.clip();
        g.strokeStyle='#ff946e44';g.beginPath();
        for(let i=x-h;i<x+width;i+=9){g.moveTo(i,h);g.lineTo(i+h,0);}
        g.stroke();g.restore();
      }
    }
    const bars=Math.max(10,Math.floor(w/3.45));
    g.lineWidth=Math.min(2.1,w/bars*.61);g.lineCap='round';
    for(let b=0;b<bars;b++) {
      const lo=Math.floor(b*n/bars),hi=Math.floor((b+1)*n/bars);
      const gap=gaps.find(k=>k.start<=(lo+hi)/2 && k.end>(lo+hi)/2);
      let peak=0;
      for(let j=lo;j<hi;j++)peak=Math.max(peak,Math.abs(output[j]));
      const half=gap && !gap.patch ? .65 : Math.max(.45,Math.min(h*.48,Math.sqrt(peak/32768)*h*.51));
      g.strokeStyle=!gap?'#fff4d7':gap.patch?'#8ce2bf':'#ff9276';
      const x=(b+.5)*w/bars;
      g.beginPath();g.moveTo(x,h/2-half);g.lineTo(x,h/2+half);g.stroke();
    }
  }
  function position() {
    const gap=replay.frames[mode].gaps.find(g=>!g.patch && at*RATE>=g.start && at*RATE<g.end);
    const cap=captions.find(x=>at<x[0])??captions.at(-1);
    let words=gap?t('[Missing audio]','［录音缺失］'):cap[zh?2:1];
    if(playing?.type==='compare')words=(mode===11?'1 / 2  ·  ':'2 / 2  ·  ')+words;
    if(playing?.source)words=t('Source · ','来源 · ')+playing.source;
    show('words',words);
    show('time',format(at)+' / '+duration().toFixed(1));
    $('seek').value=String(at);
    $('seek').setAttribute('aria-valuetext',at.toFixed(1)+t(' seconds',' 秒'));
    $('head').style.left=100*at/duration()+'%';
  }
  function select(mask) {
    mode=mask;buttons();waveform();position();
  }
  function updateTime() {
    if(!playing||playing.source)return;
    const elapsed=Math.max(0,ctx.currentTime-playing.since);
    if(playing.type==='compare') {
      const last=elapsed>=segment;
      at=start/RATE+Math.min(segment,last?elapsed-segment:elapsed);
      if(mode!==(last?15:11))select(last?15:11);
    }else at=Math.min(duration(),playing.offset+elapsed);
    position();
  }
  function tick() {updateTime();if(playing&&!playing.source)raf=requestAnimationFrame(tick);}
  function stop() {
    request++;
    cancelAnimationFrame(raf);
    if(playing) {
      updateTime();
      playing.node.onended=null;
      playing.node.stop();
      playing.node.disconnect();
      playing=null;
    }
    buttons();
    if(replay)position();
  }
  async function startPlayback(type,source) {
    stop();
    const ticket=request;
    if(failure===2)failure=0;
    try {
      ctx??=new (window.AudioContext||window.webkitAudioContext)();
      if(ctx.state!=='running')await ctx.resume();
      if(ticket!==request)return;
      if(type==='compare'){at=start/RATE;select(11);}
      if(type==='tape'&&at>=duration()-.005)at=0;
      const samples=source?replay.audio.get(source):type==='compare'?replay.comparison:replay.frames[mode].output;
      const offset=type==='tape'?at:0;
      const buf=ctx.createBuffer(1,samples.length,RATE);
      const floats=buf.getChannelData(0);
      for(let i=0;i<samples.length;i++)floats[i]=samples[i]/32768;
      const node=ctx.createBufferSource();
      node.buffer=buf;
      node.connect(ctx.destination);
      node.onended=()=>{
        if(ticket!==request)return;
        cancelAnimationFrame(raf);
        node.disconnect();playing=null;
        if(type==='compare'){at=end/RATE;select(15);}
        if(type==='tape')at=duration();
        buttons();position();
      };
      const since=ctx.currentTime;
      node.start(since,offset);
      playing={type,node,source,since,offset};
      buttons();position();tick();
    } catch {
      failure=2;playing=null;buttons();
    }
  }
  async function sweep() {
    if(checking)return;
    checking=true;steps=0;
    if(failure===3)failure=0;
    $('check').disabled=true;
    $('sweepResult').hidden=false;
    const cells=Array.from({length:16},()=>document.createElement('span'));
    $('grid').replaceChildren(...cells);
    buttons();sweepStatus();
    try {
      await replay.checkAll(n=>{steps=n;cells[n-1].className='passed';sweepStatus();});
    } catch {failure=3;}
    finally {checking=false;$('check').disabled=false;buttons();sweepStatus();}
  }
  function save(name,bytes,type) {
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('lang').onclick=()=>{zh=!zh;localize();};
  $('compare').onclick=()=>playing?.type==='compare'?stop():startPlayback('compare');
  $('play').onclick=()=>playing&&!playing.source?stop():startPlayback('tape');
  $('check').onclick=sweep;
  $('saveReport').onclick=()=>save('DarnTape-Box.json',JSON.stringify(pack.report,null,2)+'\n','application/json');
  $('saveWav').onclick=()=>save('DarnTape-'+({0:'broken',11:'four',15:'restored'})[mode]+'.wav',write(replay.frames[mode].output),'audio/wav');
  for(const el of modes)el.onclick=()=>{
    const resume=playing?.type==='tape';
    stop();select(+el.dataset.mode);
    if(resume)startPlayback('tape');
  };
  $('seek').oninput=e=>{
    const value=Number(e.target.value),resume=playing?.type==='tape';
    stop();at=value;position();
    if(resume&&at<duration())startPlayback('tape');
  };
  localize();
  BoxReplay.open(pack).then(r=>{
    replay=r;
    ({start,end}=r.audition);
    segment=(end-start)/RATE;
    makeRows();
    show('digest',pack.report.receipts[15].outputSHA256);
    for(const item of document.querySelectorAll('button,input'))item.disabled=false;
    $('seek').max=duration();
    localize();
    window.addEventListener('resize',waveform);
    if(window.ResizeObserver)new ResizeObserver(waveform).observe($('signal'));
  }).catch(()=>{failure=1;buttons();});
})();
