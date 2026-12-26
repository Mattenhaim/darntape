(function(){
  'use strict';
  const $=sel=>document.querySelector(sel),all=sel=>Array.from(document.querySelectorAll(sel));
  const {RATE,write,read}=TapeWav;
  const embedded=globalThis.DARN_PACK;
  const replay=!!embedded?.db;
  const published=replay&&embedded.web&&/^https?:$/.test(location.protocol);
  let cachedPage=false,auditing=false,auditCount=0,auditOutcome='';
  const icons={
    play:'<path fill="currentColor" stroke="none" d="M6 4a1.5 1.5 0 0 1 2.3-1.2L21 10.7a1.6 1.6 0 0 1 0 2.6L8.3 21A1.5 1.5 0 0 1 6 19.8Z"/>',
    pause:'<path fill="currentColor" stroke="none" d="M5 4h5v16H5zM14 4h5v16h-5z"/>',
    back:'<path d="M5 4v16m14-15v14L8 12z"/>',
    save:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    cc:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10a3 3 0 1 0 0 4m8-4a3 3 0 1 0 0 4"/>',
    needle:'<path d="M3 21 16 4c4-5 8 0 4 3L3 21ZM8 3c-6 4 1 11 8 10 7-1 5 7 1 7M17 7l1-1"/>',
    refresh:'<path d="M3 11a9 9 0 1 1 2.2 7M3 4v7h7"/>',
    jumper:'<path d="M8 3 2 9l3 4 2-2v10h10V11l2 2 3-4-6-6a4 4 0 0 1-8 0zm0 14h8m-6-7 4 4m0-4-4 4"/>',
    folder:'<path d="M2 7V5a1.5 1.5 0 0 1 1.5-1.5H9l2.5 3H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zm0 3h20"/>',
    receipt:'<path d="M5 21V3h14v18l-3-2-4 2-4-2-3 2Zm4-13h6m-6 4h5"/>',
    chev:'<path d="m9 6 6 6-6 6"/>',
    check:'<path d="m5 12 4.5 5L19 7" stroke-width="2.6"/>',
    x:'<path d="m5 5 14 14M5 19 19 5"/>',
    laptop:'<rect x="4" y="4" height="12" width="16" rx="2"/><path d="M1 19h22"/>',
    phone:'<rect x="5.5" y="2" height="20" width="13" rx="3"/><path d="M11 18h2"/>',
    mail:'<rect x="2" y="5" height="14" width="20" rx="3"/><path d="m3 7 9 6 9-6"/>',
    tape:'<rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="11" r="2.25"/><circle cx="16" cy="11" r="2.25"/><path d="M7 20l1-4h8l1 4"/>',
    chip:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3M9 9h6v6H9z"/>',
    gap:'<path d="M2 12h3m14 0h3M9 5H7v14h2m6-14h2v14h-2"/>',
    warn:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.1"/>',
    good:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    inspect:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>'
  };
  const svg=key=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[key]+'</svg>';
  const ico=key=>'<i data-icon="'+key+'">'+svg(key)+'</i>';
  const esc=s=>String(s).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const colors=['#c84d30','#95610c','#2c718f','#6e5b94','#943d59','#497059','#814536','#286376'];
  const lights=['#ffe2d4','#ffefc1','#dceff2','#ece4f7','#f8e1e8','#d5ecce','#f7e3cb','#daeaed'];
  let zh=location.hash==='#zh',winter=false,cc=false,live=null,webFailed=false,op=0,busy=false;
  let master,session,result,view=0,selected=new Set(),ranges,playingClip=-1,previewEnd=null,prevT=0,toastTimer,frame,worker;
  const L=(en,cn)=>zh?cn:en;
  const time=(t,tenths=false)=>{
    t=Math.max(0,Number(t)||0);t=tenths?Math.floor(t*10+1e-5)/10:Math.floor(t);
    return Math.floor(t/60)+':'+(t%60).toFixed(tenths?1:0).padStart(tenths?4:2,'0');
  };
  const sec=n=>(n/RATE).toFixed(1)+L('s',' 秒');
  const count=(n,en,cn)=>zh?n+' '+cn:n+' '+en+(n===1?'':'s');
  const hash=async bytes=>globalThis.crypto?.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join(''):null;
  const msg=(label)=>{clearTimeout(toastTimer);$('#toast').textContent=label;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,4500);};
  const selectedClips=()=>session.clips.filter((_,i)=>selected.has(i));
  const ready=()=>!!(session&&result&&!busy);
  const playable=()=>view&&result?result.output:session.primary.samples;
  const remaining=()=>result?result.missing-result.recovered:session.missing;
  const currentGaps=()=>view&&result?result.gaps:session.gaps;
  const title=()=>session.isDemo?L('Mom’s Christmas message','妈妈的圣诞留言'):session.primary.name;
  async function load(path){
    if(embedded)return Uint8Array.from(atob(embedded[path]),x=>x.charCodeAt(0));
    const r=await fetch(path,{cache:'no-cache'});if(!r.ok)throw Error('Cannot load '+path);return new Uint8Array(await r.arrayBuffer());
  }
  async function fixture(){
    const digests=JSON.parse(new TextDecoder().decode(await load('tapes/digests.json')));
    const [primary,...clips]=await Promise.all(Object.keys(digests.sources).map(async name=>{
      const bytes=await load('tapes/'+name),digest=await hash(bytes);
      if(digest && digest!==digests.sources[name])throw Error('A demo tape was changed.');
      return {name,samples:read(bytes),sha256:digest,bytes:bytes.length};
    }));
    return {primary,clips,digests,isDemo:true};
  }
  const captions=[
    [0,1.93,"Hey, honey. It’s Mom.","亲爱的，是妈妈。"],
    [1.93,2.8,"I wore that…","我穿上了那件……"],
    [2.8,5,"ridiculous sweater you knitted me","你给我织的那件搞怪毛衣",0],
    [5,6.4,"to the Christmas party.","去参加了圣诞派对。"],
    [6.4,8.5,"Your dad laughed so hard…","你爸笑得太厉害了……"],
    [8.5,10.33,"he spilled his coffee.","把咖啡都洒了。",1],
    [10.33,11.2,"[Mom laughs]","［妈妈笑了］",1],
    [11.2,14,"Well, he just called me from work.","嗯，他刚刚从公司打来电话。"],
    [14,16.1,"He wants one too.","他也想要一件。",2],
    [16.1,18.15,"With the little lights.","还要带小灯泡的那种。"],
    [18.15,20,"Love you.","爱你。"]
  ];
  // A single local audio element drives the cursor and all A/B playback.
  const player=new Audio();player.preload='auto';
  let objectURL='',loadedMode=-2;
  const clearAudio=()=>{player.pause();if(objectURL)URL.revokeObjectURL(objectURL);objectURL='';loadedMode=-2;};
  function audioSource(samples,mode,start=0,end=null) {
    clearAudio();previewEnd=end;loadedMode=mode;
    objectURL=URL.createObjectURL(new Blob([write(samples)],{type:'audio/wav'}));player.src=objectURL;
    player.currentTime=start;
  }
  function playAudio() {
    player.play().catch(err=>{if(err.name!=='AbortError')msg(L('Press play to start listening.','请按播放键试听。'));});
  }
  function playMain(t=prevT,play=true,end=null){
    if(!session)return;
    playingClip=-1;prevT=Math.min(t,playable().length/RATE);
    if(loadedMode!==view)audioSource(playable(),view,prevT,end);
    else{player.currentTime=prevT;previewEnd=end;}
    if(play)playAudio();else player.pause();
    updatePlayback();
  }
  function selectView(next,at,play,end=null){
    if(next&&!result)return;
    const wasPlaying=!player.paused&&playingClip===-1;
    view=next;
    playMain(at??prevT,play??wasPlaying,end);
    renderDeck();paint();
  }
  function toggleMain(){
    if(!session)return;
    if(!player.paused&&playingClip===-1){player.pause();return;}
    playMain(prevT>=playable().length/RATE-.04?0:prevT,true,previewEnd);
  }
  function preview(i,t=0,end=null) {
    if(!player.paused&&playingClip===i){player.pause();playingClip=-1;updatePlayback();return;}
    if(playingClip===-1)prevT=player.currentTime||prevT;
    playingClip=i;audioSource(session.clips[i].samples,2+i,t,end);playAudio();updatePlayback();
  }
  function label(el,label){el.title=label;el.setAttribute('aria-label',label);}
  function updatePlayback(){
    const running=!player.paused&&!player.ended,main=running&&playingClip===-1;
    $('#play').innerHTML=ico(main?'pause':'play');
    label($('#play'),main?L('Pause','暂停'):L('Play tape','播放录音'));
    all('[data-preview]').forEach(b=>{const i=+b.dataset.preview;const active=running&&i===playingClip;
      b.innerHTML=ico(active?'pause':'play')+time(session.clips[i].samples.length/RATE,true);
      label(b,(active?L('Pause ','暂停 '):L('Listen to ','试听 '))+session.clips[i].name);});
    cancelAnimationFrame(frame);tick();
  }
  let lastKnit=-1;
  function tick(){
    if(!session)return;
    if(previewEnd!==null&&player.currentTime>=previewEnd){player.pause();previewEnd=null;}
    if(playingClip===-1&&loadedMode>=0&&loadedMode<=1)prevT=player.currentTime;
    const pos=Math.min(1,prevT*RATE/session.primary.samples.length);
    $('#time').textContent=time(prevT,true);
    $('#cursor').style.left=(pos*100)+'%';
    $('#scrub').setAttribute('aria-valuenow',prevT.toFixed(1));
    if(winter&&Math.round(pos*58)!==lastKnit)paintKnit(pos);
    if(cc&&session.isDemo){
      const row=captions.find(r=>r[0]<=prevT&&prevT<r[1])||captions.at(-1);
      const phrase=row[4]!==undefined&&!currentGaps()[row[4]]?.patch?L('[ missing audio ]','［这段录音缺失］'):row[zh?3:2];
      if($('#captions').textContent!==phrase)$('#captions').textContent=phrase;
    }
    if(!player.paused&&!player.ended)frame=requestAnimationFrame(tick);
  }
  player.onplay=player.onpause=player.onended=updatePlayback;
  function paintKnit(pos) {
    lastKnit=Math.round(pos*58);
    if(winter&&session)Sweater.knit($('#knit'),Sweater.design(playable(),currentGaps()),pos);
  }
  function draw(canvas,samples,baseColor,main=false) {
    const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    canvas.width=w*scale;canvas.height=h*scale;
    const g=canvas.getContext('2d');g.scale(scale,scale);
    const step=main?(w>680?4.8:3.2):3.1;
    const n=Math.floor(w/step);
    const bars=[];
    let peak=0;
    for(let i=0;i<n;i++){
      const a=Math.floor(samples.length*i/n),b=Math.floor(samples.length*(i+1)/n);
      let sum=0,max=0;
      for(let k=a;k<b;k++){sum+=samples[k]*samples[k];max=Math.max(max,Math.abs(samples[k]));}
      const v=.22*max+.78*Math.sqrt(sum/Math.max(1,b-a));bars.push(v);peak=Math.max(peak,v);
    }
    g.lineWidth=main?step*.64:1.9;g.lineCap='round';
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=w*t;
      const gap=main&&currentGaps().find(a=>a.start<=t*samples.length&&a.end>t*samples.length);
      if(gap&&!gap.patch)continue;
      const size=Math.max(.3,Math.pow(bars[i]/(peak||1),.46)*h*.43);
      g.strokeStyle=gap?colors[result.ids[gap.patch.source]]:baseColor;
      g.beginPath();g.moveTo(x,h/2-size);g.lineTo(x,h/2+size);g.stroke();
    }
  }
  function paint(){
    if(!session)return;
    const x=playable();
    draw($('#wave'),x,'#23644f',true);
    const segments=$('#segments');segments.replaceChildren();
    currentGaps().forEach((g,j)=>{
      const part=document.createElement('div');
      part.style.left=(100*g.start/x.length)+'%';part.style.width=(100*(g.end-g.start)/x.length)+'%';
      const width=$('#scrub').clientWidth*(g.end-g.start)/x.length;
      part.className='gap'+(g.patch?' fixed':'')+(width<22?' tiny':'');
      if(g.patch)part.style.setProperty('--color',colors[result.ids[g.patch.source]]);
      part.innerHTML='<span>'+(g.patch?'✓ ':ico('gap'))+(width<45?j+1:sec(g.end-g.start))+'</span>';
      part.dataset.gap=j;part.title=L('Listen around gap ','试听缺口附近 ')+(j+1);
      segments.append(part);
    });
    const total=x.length/RATE,ticks=$('#scrub').clientWidth>600&&total>=10?10:4;
    $('#ticks').innerHTML=Array.from({length:ticks+1},(_,i)=>'<span>'+time(total*i/ticks,total<4)+'</span>').join('');
    $('#total').textContent=time(total);
    $('#scrub').setAttribute('aria-valuemax',total);
    all('.source canvas').forEach((c,i)=>draw(c,session.clips[i].samples,colors[i]));
    paintKnit(prevT/total);
  }

  function runtime(){
    if(!session?.isDemo)return L('Private · on this device','隐私模式 · 本机处理');
    if(published)return cachedPage?L('Browser · offline ready','浏览器运行 · 可离线重开'):L('Running in your browser','浏览器本机运行');
    if(webFailed)return L('Offline fallback · sample tapes','已切换为离线示例');
    const via=result?.receipt?.via??live?.source;
    if(via==='custom_api')return 'Fly Sprite · Custom API';
    return via==='box'?'Fly Sprite · Box':via==='github'?'Fly Sprite · GitHub':via==='folder'?L('Local server · demo tapes','本地服务 · 示例录音'):L('Offline demo · runs on this device','离线演示 · 本机运行');
  }
  function verdict(g){
    return ({
      'no-context':L('Need sound on both sides','缺口两边没有足够的声音'),
      'conflict':L('Copies disagree','备份不一致'),
      'ambiguous':L('Multiple possible alignments','有多个可能的对齐位置'),
      'missing':L('No matching copy','没找到匹配片段'),
      'mended':L('Mended','已修复')
    })[g.reason]||L('Waiting for a match','等待匹配');
  }
  function renderDeck() {
    if(!session)return;
    const demo=session.isDemo;
    const service=result?.receipt?.via??live?.source;
    const connected=['box','github','custom_api'].includes(service)&&!webFailed;
    $('#sample').textContent=demo?(connected?runtime():replay?L('Browser demo','本机演示'):L('Demo tape','示例录音')):L('Local tape','本机录音');
    $('#tour').hidden=!demo||!!embedded&&!published;
    $('#witness').hidden=!demo||!replay;
    $('#watchNow').hidden=!published;
    $('#portable').hidden=!published;
    $('#film').hidden=published;
    if(replay&&demo){
      const checked=result?.comparison;
      $('#spriteLog span').textContent=checked?.ok?L('Matches saved Fly run','与 Fly 记录一致'):
        checked?L('Review Fly difference','查看与 Fly 的差异'):L('Fly Sprite run log','Fly 云端实测');
      $('#spriteLog').classList.toggle('verified',!!checked?.ok);
      $('#spriteLog').disabled=busy;
    }
    $('#format').textContent=demo?L('Synthetic voice','合成语音'):L('Private · offline','仅限本机');
    $('.light').classList.toggle('ok',!!result&&!remaining());
    $('#trackname').textContent=title();
    const mend=$('#mend');
    mend.classList.toggle('done',!!result);
    const n=session.gaps.length;
    mend.innerHTML=busy?ico('inspect')+L('Matching copies…','正在比对…'):result?
      ico('play')+(result.recovered?L('Hear the repair','试听修复片段'):L('Listen again','再听一遍')):
      ico('needle')+(n?L('Mend '+count(n,'gap','处缺口'),'修补 '+n+' 处缺口'):L('No gaps detected','未发现缺口'));
    mend.disabled=busy||!n||!selected.size;
    $('#play').disabled=false;
    $('#before').setAttribute('aria-pressed',view===0);
    $('#after').setAttribute('aria-pressed',view===1);
    $('#after').disabled=!ready()||!result?.recovered;
    $('#save').disabled=!ready();
    $('#cc').hidden=!demo;
    $('#cc').setAttribute('aria-pressed',cc);
    $('#captions').hidden=!demo||!cc;
    const summary=$('#summary');
    let text;
    if(busy)text=L('Checking the sound on both sides of each gap…','正在匹配每处缺口前后的声音…');
    else if(!n)text=L('No long runs of digital silence. Mark a range in My files.','没有检测到连续的数字静音。可在“我的录音”中标记。');
    else if(!selected.size)text=L('Select at least one backup below.','请至少选择一份备份。');
    else if(!result)text=L(count(n,'gap')+' detected · '+sec(session.missing)+' missing','发现 '+n+' 处缺口 · 缺失 '+sec(session.missing));
    else if(result.gaps.some(g=>g.reason==='conflict'))text=L('Conflicting copies. Review the seams.','备份内容冲突，请检查下方记录。');
    else text=!remaining()?L(sec(result.recovered)+' restored · every patch traced', '已找回 '+sec(result.recovered)+' · 所有片段均可溯源'):
      L(sec(result.recovered)+' restored · '+sec(remaining())+' left open','找回 '+sec(result.recovered)+' · 还缺 '+sec(remaining()));
    const success=!!result&&!remaining();
    summary.classList.toggle('ok',success);
    summary.innerHTML=ico(success?'good':busy?'inspect':'gap')+esc(text);
    $('#hint').textContent=demo?L('Toggle a copy to see what it contributes.','勾选或取消一份备份，看看它贡献了哪一段。'):L('Only checked copies are used.','只使用已勾选的备份。');
    $('#mode').textContent=runtime();
    $('#privacy').textContent=demo?L('Personal files stay in your browser.','个人文件只在浏览器内处理。'):L('Local session · no files uploaded.','本机处理 · 没有上传任何文件。');
    $('#keepsake').hidden=!(winter&&result?.recovered);
    $('#reset span').textContent=demo?L('Reset demo','重置演示'):L('Back to demo','回到演示');
    label($('#cc'),L('Captions','字幕'));label($('#save'),L('Save a copy','保存副本'));
    label($('#replay'),L('Restart tape','从头播放'));label($('#festive'),L('Ugly sweater mode','丑毛衣模式'));
    label($('#close'),L('Close','关闭'));label($('#scrub'),L('Seek in tape','定位到录音时间'));
    const buttons=all('#sources button');buttons.forEach(b=>b.disabled=busy);
  }
  function renderSources(){
    if(!session)return;
    const names=[L('Laptop','电脑'),L('Inbox','邮箱'),L('Old phone','旧手机'),L('Party mix','派对录音')];
    $('#sources').innerHTML=session.clips.map((c,i)=>{
      const on=selected.has(i),id=result?.ids.indexOf(i);
      const t=result?.gaps.filter(g=>g.patch?.source===id);
      const n=t?.reduce((sum,g)=>sum+g.end-g.start,0);
      const hasMatch=result?.gaps.some(g=>g.tests[id]?.reason==='match');
      const label=busy?L('Checking','比对中'):!on?L('Excluded','未选'):!result?L('Ready','待比对'):
        n?'+'+sec(n):hasMatch?L('Review','待核对'):L('No match','不匹配');
      const name=esc(session.isDemo?names[i]:c.name);
      return '<article class="source '+(on?'':'off')+'" style="--color:'+colors[i]+';--light:'+lights[i]+'">'+
        '<div class="sourcetop"><span class="cover">'+ico(session.isDemo?['laptop','mail','phone','tape'][i]:'tape')+'</span>'+
        '<strong title="'+esc(c.name)+'">'+name+'</strong><button class="check" aria-label="'+L('Include ','加入备份 ')+name+'" aria-pressed="'+on+'" data-select="'+i+'">'+ico('check')+'</button></div>'+
        '<canvas aria-hidden="true"></canvas><div class="sourcebottom"><button data-preview="'+i+'"></button>'+
        '<span class="'+(n?'tag':'')+'">'+label+'</span></div></article>';
    }).join('');
    renderDeck();paint();updatePlayback();
  }
  function renderSeams(){
    $('#patches').hidden=!result;
    $('#seams').innerHTML=result?result.gaps.map((g,j)=>{
      const id=g.patch?result.ids[g.patch.source]:-1;
      return '<div class="seam" style="--color:'+(colors[id]||'#9c4b2f')+'"><span class="number">'+(j+1)+'</span>'+
        '<strong>'+esc(g.patch?session.clips[id].name:verdict(g))+'</strong><span class="meta">'+time(g.start/RATE,true)+' – '+time(g.end/RATE,true)+' · '+sec(g.end-g.start)+'</span>'+
        '<button class="link" data-evidence="'+j+'">'+ico(g.patch?'play':'inspect')+L('Inspect','查看依据')+'</button></div>';
    }).join(''):'';
  }
  function language(){
    document.documentElement.lang=zh?'zh-CN':'en';
    document.title=L('DarnTape · Mend a voice note','DarnTape · 找回缺失的原声');
    all('[data-en]').forEach(x=>x.textContent=zh?x.dataset.zh:x.dataset.en);
    $('#language').textContent=L('中文','EN');
    $('#language').lang=zh?'en':'zh-CN';
    const onFly=location.hostname==='darntape-camim.sprites.app';
    const backup='https://mattenhaim.github.io/darntape/';
    $('#film').href=backup+'watch/'+(zh?'#zh':'');
    $('#watchNow').href=$('#film').href;
    $('#alternate').href=(onFly?backup:'https://darntape-camim.sprites.app/')+(zh?'#zh':'');
    if(onFly)$('#alternate').textContent=L('Local replay ↗','本机回放 ↗');
    if(published)$('#alternate').textContent=L('Trial Sprite ↗','试用期云端 ↗');
    if(session){renderSources();renderSeams();}
  }
  function cancel(){
    op++;busy=false;result=null;view=0;playingClip=-1;prevT=0;previewEnd=null;
    if(worker){worker.terminate();worker=null;}
    clearAudio();cancelAnimationFrame(frame);
  }
  function openSession(data,manual){
    const gaps=Darn.plan(data.primary.samples,manual);
    cancel();ranges=manual;
    session={...data,gaps,missing:gaps.reduce((n,g)=>n+g.end-g.start,0)};
    selected=new Set(data.clips.map((_,i)=>i));
    cc=false;webFailed=false;
    renderSources();renderSeams();
  }
  function around(j,version=view) {
    const g=session.gaps[j];
    selectView(version,Math.max(0,g.start/RATE-.65),true,Math.min(session.primary.samples.length/RATE,g.end/RATE+.7));
  }
  async function localRun(primary,clips,ranges,canRunInline) {
    return new Promise((resolve,reject)=>{
      let src='worker.js';
      let job;
      const end=()=>{job?.terminate();if(src.startsWith('blob:'))URL.revokeObjectURL(src);if(worker===job)worker=null;};
      const fallback=()=>{
        end();
        if(!canRunInline)return reject(Error(L('This browser blocks background processing. Try a shorter excerpt or a different browser.','当前浏览器禁用了后台计算。请截取短片段或更换浏览器。')));
        try {resolve(Darn.run(primary,clips,ranges));} catch(e){reject(e);}
      };
      try{
        if(embedded)src=URL.createObjectURL(new Blob([embedded.worker],{type:'text/javascript'}));
        job=new Worker(src);
      }catch{return fallback();}
      worker=job;
      job.onmessage=e=>{end();e.data.error?reject(Error(e.data.error)):resolve(e.data);};
      job.onerror=e=>{e.preventDefault();fallback();};
      job.postMessage({primary,clips,ranges});
    });
  }
  async function compute(){
    const clips=selectedClips(),main=session.primary;
    const ids=clips.map(c=>session.clips.indexOf(c));
    const match=ids.reduce((m,i)=>m|1<<i,0);
    if(session.isDemo&&live&&!embedded) {
      try{
        const response=await fetch('api/mend/'+match,{signal:AbortSignal.timeout(24000)});
        if(!response.ok)throw Error('Archive unavailable');
        const {receipt:r,mask,scannedAt}=await response.json();
        if(mask!==match||r.format!=='darntape/1'||r.inputs[0].sha256!==main.sha256)throw Error('Unexpected receipt.');
        const order=r.inputs.slice(1).map(f=>clips.find(c=>c.name===f.name&&c.sha256===f.sha256));
        if(order.some(c=>!c))throw Error('Source not selected.');
        const output=Darn.render(main.samples,order.map(c=>c.samples),r.gaps);
        if(await hash(write(output))!==r.outputSHA256)throw Error('Playback check failed.');
        webFailed=false;
        return {output,ids:order.map(c=>session.clips.indexOf(c)),receipt:r,gaps:r.gaps,missing:r.missing,recovered:r.recovered,scannedAt};
      } catch {webFailed=true;}
    }
    // If workers are disabled, keep synchronous work to short voice notes.
    const small=main.samples.length<=RATE*30&&clips.reduce((n,c)=>n+c.samples.length,0)<=RATE*120;
    const r=await localRun(main.samples,clips.map(c=>c.samples),ranges,session.isDemo||small);
    const digest=await hash(write(r.output));
    const referenceMatch=session.isDemo&&digest&&r.missing===r.recovered?session.digests.heldOut===digest:null;
    if(referenceMatch===false)throw Error('The held-out hash did not match.');
    const inputs=[main,...clips].map(({name,sha256,bytes,samples})=>({name,sha256,bytes,samples:samples.length}));
    const receipt={format:'darntape/1',via:'browser',sampleRate:RATE,layout:'mono PCM16, [start,end)',inputs,
      gaps:r.gaps,missing:r.missing,recovered:r.recovered,outputSHA256:digest,referenceMatch};
    const comparison=replay&&session.isDemo&&main===master?.primary?TapeWitness.compare(embedded.db,master.digests,receipt):null;
    return {...r,receipt,ids,comparison};
  }
  async function mend(play=false){
    if(busy||!session?.gaps.length||!selected.size)return;
    if(result){
      const k=result.gaps.findIndex(g=>g.patch);
      if(k<0)playMain(0,true);else selectView(1,Math.max(0,result.gaps[k].start/RATE-.85),true);
      return;
    }
    const id=++op;busy=true;
    const wasPlaying=!player.paused&&playingClip===-1;
    if(playingClip>=0){player.pause();playingClip=-1;}
    renderSources();
    try{
      const [out]=await Promise.all([compute(),new Promise(resolve=>setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches?0:420))]);
      if(id!==op)return;
      result=out;busy=false;
      const first=out.gaps.find(g=>g.patch);
      selectView(out.recovered?1:0,wasPlaying?prevT:play&&first?Math.max(first.start/RATE-1.1,0):prevT,wasPlaying||play&&!!first);
      renderSources();renderSeams();
      if(webFailed)msg(L('The archive is offline. Repaired from local demo files.','云端暂不可用，已用本机示例修复。'));
    }catch(e){
      if(id!==op)return;
      busy=false;renderSources();msg(e.message);
    }
  }
  function toggleSource(i) {
    if(busy)return;
    const rerun=!!result;
    cancel();
    selected.has(i)?selected.delete(i):selected.add(i);
    renderSources();renderSeams();
    if(rerun&&selected.size)mend(false);
  }


  function sheet(title,html) {
    $('#sheetTitle').textContent=title;
    $('#detail').innerHTML=html;
    if(!$('#sheet').open)$('#sheet').showModal();
    $('#sheet').scrollTop=0;
  }
  function auditLabel(){
    const button=$('#runChecks');
    if(!button)return;
    button.disabled=auditing;
    button.textContent=auditing?L('Checking ','核对中 ')+auditCount+' / 16':
      auditOutcome==='ok'?L('16 / 16 matched · Run again','16 / 16 一致 · 再次核对'):
      L('Check all 16 combinations','核对全部 16 种组合');
    $('#auditStatus').textContent=auditing?L('Recomputing each WAV on this device…','正在本机重新生成每一份 WAV…'):
      auditOutcome==='ok'?L('Both edit lists replayed. All 16 repairs match the saved Fly results.','已重放两份编辑记录。全部 16 种组合都与 Fly 实测结果一致。'):
      auditOutcome==='error'?L('Verification incomplete. Use the verifier in the source archive.','核对未通过。可使用源代码里的独立验证器检查。'):
      L('Uses only the five synthetic tapes on this device.','只使用本机内置的五份合成录音。');
  }
  async function auditAll(){
    if(auditing||!replay||!session?.isDemo||!master)return;
    auditing=true;auditCount=0;auditLabel();
    try{
      await TapeWitness.sweep({primary:master.primary,clips:master.clips,manifest:master.digests,
        db:embedded.db,receipts:embedded.receipts},n=>{auditCount=n;auditLabel();});
      auditOutcome='ok';
    }catch{auditOutcome='error';}
    finally{auditing=false;auditLabel();}
  }
  function flySheet(){
    if(!replay||!session?.isDemo)return;
    const found=result?.comparison;
    const full=embedded.receipts[15],partial=embedded.receipts[11];
    const day=embedded.db.checkedAt.slice(0,10);
    const intro=L('Your browser computes each repair from the backup tapes. Compare it with our saved Fly Sprite runs from '+day+'. No live connection is needed.',
      '浏览器会用备份录音重新计算。这里用 '+day+' 留存的 Fly Sprite 运行记录核对结果，无需实时连接云端。');
    let html='<p>'+intro+'</p>';
    if(found?.run){
      html+='<div class="verdict '+(found.ok?'same':'diff')+'">'+ico(found.ok?'good':'warn')+
        '<strong>'+L(found.ok?'This repair matches the Sprite':'This result differs',found.ok?'本次修复与云端记录一致':'本次结果与记录有差异')+'</strong></div>';
      const grid=(k,a,b)=>'<tr><th scope="row">'+k+'</th><td>'+a+'</td><td>'+b+'</td></tr>';
      const brief=s=>esc(s.slice(0,8))+'…';
      const local=result.receipt;
      const lookup=found.run;
      html+='<table class="pair"><thead><tr><th>'+L('Measure','核对项')+'</th><th>'+L('Browser','浏览器')+'</th><th>'+L('Saved Sprite','云端记录')+'</th></tr></thead><tbody>'+
        grid(L('Restored','已修复'),sec(local.recovered),sec(lookup.recoveredSamples))+
        grid(L('Still open','保留静音'),sec(local.missing-local.recovered),sec(lookup.openSamples))+
        grid('SHA-256',brief(local.outputSHA256),brief(lookup.sha256))+'</tbody></table>'+
        '<p class="muted">'+L('Compared all 64 hash digits, the sample counts and the source of each patch.','已逐一比对 64 位校验值、采样点数量与各段来源。')+'</p>';
    }else if(result)html+='<p>'+L('Could not check this repair in the current browser.','当前浏览器未能核验这次修复。')+'</p>';
    html+='<h4>'+L('Where the last line came from','最后一句从哪里来')+'</h4>'+
      '<p>'+L('Without Old phone the agent restored '+sec(partial.recovered)+'. The Sprite fetched a 3.9s reply through the Custom API connector. That supplied the missing 2.1s and enough sound on both sides to check it.',
        '去掉旧手机，助手只找回 '+sec(partial.recovered)+'。Sprite 通过 Custom API 连接器取回 3.9 秒语音，覆盖缺失的 2.1 秒和两端的比对片段。')+'</p>'+
      '<div class="actions"><button class="pill evergreen" id="runChecks"></button></div><p role="status" id="auditStatus" class="muted"></p>'+
      '<details class="receipts"><summary>'+L('Inspect the saved evidence','查看云端原始记录')+'</summary>'+
      '<p class="muted">'+L('The logs come from the application. They are not signed by Fly.io. The full repair returned '+full.recovered.toLocaleString('en-US')+' samples.','记录来自应用自身，未经 Fly.io 签名。完整修复补回了 '+full.recovered.toLocaleString('en-US')+' 个采样点。')+'</p>'+
      '<code>'+esc(full.outputSHA256)+'</code><div class="actions">'+
      [[11,L('No phone','无旧手机')],[15,L('All copies','完整修复')],[0,L('16 results','全部结果')]].map(([id,title])=>
        '<button class="pill" data-saved="'+id+'">'+ico('save')+title+'</button>').join('')+'</div></details>';
    sheet(L('Compare with Fly Sprite','比对 Fly 实测'),html);
    $('#runChecks').onclick=auditAll;auditLabel();
    for(const button of all('[data-saved]'))button.onclick=()=>{
      const id=Number(button.dataset.saved);
      download(id?'run-'+id+'.json':'matrix.json','application/json',JSON.stringify(id?embedded.receipts[id]:embedded.db,null,2)+'\n');
    };
  }
  function how(){
    sheet(L('How DarnTape works','修复原理'),
      '<h4>'+L('1. Find the dropouts','1. 定位缺口')+'</h4><p>'+
      L('Start with a voice note that has lost sound without losing time. I flag stretches of digital zero at least 150 ms long. You can also mark a damaged range yourself.',
        '长于或等于 150 毫秒的连续数字静音会被标记为缺口。时间轴必须保留。也可以手动标出损坏范围。')+'</p><h4>'+
      L('2. Search for the same take','2. 对照同一次录音')+'</h4><p>'+
      L('I look for waveform matches on both sides of each gap, at the same time offset. I can work with a cropped or quieter backup. A different performance or an unrelated recording cannot serve as a match.',
        '我在每份备份里寻找缺口两侧的波形，要求两侧的时间偏移一致。可以使用裁过或变小声的副本，不适合用另一遍朗读来补。')+'</p><h4>'+
      L('3. Copy or leave it open','3. 复制或留空')+'</h4><p>'+
      L('When matches agree, I copy samples from the best supported source with a measured volume adjustment. No speech is synthesized during repair. If no copy qualifies, or two copies disagree, I keep the original range. Matching edges alone cannot certify the truth of an edit.',
        '确认匹配后，我按测得的音量差直接复制备份中的采样点。修复过程不生成语音。找不到来源或内容冲突时，保留原段。两端吻合本身不能证明内容真实。')+'</p><h4>'+
      L('Try it','试一试')+'</h4><p>'+L('Uncheck Old phone and mend. Then check it again. Turn on Sweater mode to see which light comes back.',
        '先取消“旧手机”，点击修复。再把它勾上，打开毛衣模式，看看哪盏灯重新亮了。')+'</p>'+
      '<p class="muted">'+L('The fictional demo voice was made with OpenAI Sound. Personal files are processed in this tab. The public service accepts no uploads.','示例中的虚构留言由 OpenAI Sound 合成。个人文件只在此标签页处理，公开服务不接收上传。')+'</p>'+
      '<button class="pill" id="openLog">'+ico('receipt')+L('Repair log','查看记录')+'</button>');
    $('#openLog').onclick=logSheet;
  }
  const reasons={
    short:['Too short','过短'],mismatch:['Edges differ','两端不匹配'],match:['Both edges match','两端吻合'],silent:['Silent patch','空白片段'],
    damaged:['Another dropout','有同类损坏'],clipped:['Clipped audio','音量削波'],ambiguous:['Repeated context','位置不唯一'],'no-context':['Missing context','没有上下文']
  };
  function proofSheet(j){
    if(!result)return;
    const g=result.gaps[j],p=g.patch,c=p?session.clips[result.ids[p.source]]:null;
    const row=(k,v)=>'<div class="subrow"><span>'+k+'</span><strong>'+v+'</strong></div>';
    let html='<p>'+time(g.start/RATE,true)+' – '+time(g.end/RATE,true)+' · '+sec(g.end-g.start)+' · '+verdict(g)+'</p>'+
      '<div class="actions"><button id="hearA" class="pill">'+ico('play')+L('Original','原始缺口')+'</button>'+
      (p?'<button id="hearB" class="pill evergreen">'+ico('play')+L('Mended','修复片段')+'</button><button id="solo" class="pill">'+ico('tape')+L('Source only','只听来源')+'</button>':'')+'</div>';
    if(p){
      html+='<h4>'+esc(c.name)+'</h4>'+row(L('Source interval','来源区间'),time((g.start+p.offset)/RATE,true)+' – '+time((g.end+p.offset)/RATE,true))+
        row(L('Source samples','来源采样点'),'['+(g.start+p.offset)+', '+(g.end+p.offset)+')')+
        row(L('Left / right correlation','左右两端相关度'),p.before.toFixed(4)+' / '+p.after.toFixed(4))+
        row(L('Applied gain','音量倍率'),p.gain.toFixed(4)+'×')+
        '<p class="muted">'+L('Positions refer to decoded mono audio at 16,000 samples per second. Both correlations must reach 0.93.','位置对应每秒 16,000 个采样点的单声道解码音频。两端相关度都需达到 0.93。')+'</p>';
    }
    html+='<h4>'+L('Copies checked','已核对的副本')+'</h4>'+g.tests.map(t=>row(esc(session.clips[result.ids[t.source]].name),L(...reasons[t.reason]))).join('');
    const wanted=Darn.requestWindow(g,session.primary.samples.length);
    let request;
    if(wanted){
      const start=(wanted.start/RATE).toFixed(1),end=(Math.ceil(wanted.end*10/RATE)/10).toFixed(1);
      request=L('Do you still have the same voice note? I’m missing '+sec(g.end-g.start)+'. A WAV cut from '+start+'s to '+end+'s on the original timeline would include enough sound on both sides to check the match.',
        '你还留着同一条语音吗？我这里缺了 '+sec(g.end-g.start)+'。如果方便，请按原语音的时间轴，从第 '+start+' 秒到第 '+end+' 秒剪一份 WAV 给我，前后都留有一段声音就能核对。');
      html+='<h4>'+L('Ask for just '+sec(wanted.end-wanted.start),'只需再找 '+sec(wanted.end-wanted.start))+'</h4><p>'+esc(request)+'</p>'+
        '<button class="pill" id="requestCopy">'+ico('save')+L('Save request as text','保存求助文字')+'</button>'+
        '<p class="muted">'+L('Includes timing only. No names or audio. Nothing is sent.','只含时间信息，不附文件名或录音。不会自动发送。')+'</p>';
    }else if(g.reason==='conflict'){
      html+='<h4>'+L('Listen before choosing','先听一听冲突的片段')+'</h4><p>'+L('The edges agree but the middle differs. I left the original intact. Check which version you trust, then uncheck the other copies.','两端吻合，中间内容不同。原段已保留。请试听核对，再取消勾选不可信的副本。')+'</p>'+
        '<div class="actions">'+g.tests.filter(v=>v.reason==='match').map(v=>'<button class="pill" data-review="'+v.source+'">'+ico('play')+esc(session.clips[result.ids[v.source]].name)+'</button>').join('')+'</div>';
    }else if(!p){
      html+='<p>'+L('The original range is unchanged. Check the marked edges and the other copies.','该段未改动。请核对标记的两端和其他备份。')+'</p>';
    }
    sheet(L('Gap ','缺口 ')+(j+1),html);
    if(wanted)$('#requestCopy').onclick=()=>download('DarnTape-request.txt','text/plain;charset=utf-8',request);
    for(const b of all('[data-review]'))b.onclick=()=>{
      const t=g.tests[Number(b.dataset.review)];
      preview(result.ids[t.source],(g.start+t.offset)/RATE,(g.end+t.offset)/RATE);
    };
    $('#hearA').onclick=()=>around(j,0);
    if(p){$('#hearB').onclick=()=>around(j,1);$('#solo').onclick=()=>preview(result.ids[p.source],(g.start+p.offset)/RATE,(g.end+p.offset)/RATE);}
  }
  function logSheet(){
    if(!session)return;
    let data='<p>'+esc(runtime())+'</p>';
    const row=(n,s)=>'<div class="logitem"><b>'+n+'</b><span>'+s+'</span></div>';
    data+='<h4>'+L('Scan','扫描')+'</h4>'+row('01',esc(title())+' · '+sec(session.primary.samples.length))+
      row('02',L('Flagged ','标记了 ')+count(session.gaps.length,'gap','处缺口')+' · '+sec(session.missing))+
      row('03',count(selected.size,'backup','份备份')+L(' selected','已选择'));
    if(!result)data+='<p>'+L('Mend the tape to see matches, excluded copies and the output checksum.','修复后可查看匹配来源、未采用的副本和输出校验值。')+'</p>';
    else {
      const r=result.receipt;
      if(r.journal){
        const rows=r.journal.filter(v=>v.action==='compare');
        for(const [i,v] of rows.entries())data+=row('0'+(i+4),L(v.note==='cold archive'?'Cold archive':'Working copies',v.note==='cold archive'?'归档副本':'常用副本')+' · '+L(v.mended+' mended, '+v.open+' open',v.mended+' 处修复，'+v.open+' 处待查'));
        const reads=r.journal.filter(v=>v.action==='read').length;
        const cached=r.journal.filter(v=>v.action==='cache').length;
        if(r.via==='custom_api'){
          const phone=r.journal.find(v=>v.via==='custom_api'&&v.note==='old-phone.wav');
          const how=phone?(phone.action==='cache'?
            L('The Sprite reused the checked 3.9s phone excerpt from its Custom API cache.','Sprite 复用了从 Custom API 获取且校验过的 3.9 秒旧手机片段。'):
            L('The Sprite fetched just 3.9s of the phone recording through the Custom API connector.','Sprite 通过 Custom API 连接器读取了 3.9 秒旧手机片段。')):
            L('The agent left the shared phone excerpt out of this comparison.','这次比对未使用旧手机分享的片段。');
          data+='<p>'+how+'</p>';
        }
        data+='<p class="muted">'+L('Server run','服务端任务')+' · '+esc(result.scannedAt||'')+' · '+reads+L(' reads',' 次读取')+' · '+cached+L(' cache hits',' 次缓存命中')+'</p>';
      }
      data+='<h4>'+L('Decisions','逐段判断')+'</h4>'+result.gaps.map((g,i)=>'<div class="subrow"><strong>'+time(g.start/RATE,true)+' · '+esc(g.patch?session.clips[result.ids[g.patch.source]].name:verdict(g))+'</strong><button class="link" data-evidence="'+i+'">'+L('Inspect','查看')+ico('chev')+'</button></div>').join('')+
      '<h4>'+L('Verification','验证')+'</h4><p>'+L(sec(result.recovered)+' restored from matching copies.','从吻合的副本中找回 '+sec(result.recovered)+'。')+'</p>';
      if(r.referenceMatch)data+='<p>'+L('The recovered WAV exactly matches the SHA-256 of the withheld clean recording. Only the digest was supplied.','修复 WAV 与留存原音的 SHA-256 完全一致。程序只收到了原音的校验值。')+'</p>';
      if(r.outputSHA256)data+='<code>'+esc(r.outputSHA256)+'</code>';
      data+='<button class="pill" id="getProof">'+ico('save')+L('Save receipt','保存记录')+'</button>';
    }
    if(replay&&session.isDemo)data+='<p><button class="pill" id="openFlight">'+ico('chip')+L('Compare with Fly Sprite','比对 Fly 实测')+'</button></p>';
    data+='<p><button class="link" id="openHow">'+L('How it works','修复原理')+ico('chev')+'</button></p>';
    sheet(L('Repair log','修复记录'),data);
    $('#openHow').onclick=how;
    if($('#openFlight'))$('#openFlight').onclick=flySheet;
    if($('#getProof'))$('#getProof').onclick=saveProof;
  }
  function download(name,type,data) {
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function saveProof(){if(result)download('DarnTape-receipt.json','application/json',JSON.stringify(result.receipt,null,2));}
  function saveCard(){
    if(!result?.recovered)return;
    download('DarnTape-card.html','text/html;charset=utf-8',Sweater.card(write(result.output),Sweater.design(result.output,result.gaps),zh));
  }
  function saveSheet(){
    if(!result)return;
    sheet(L('Keep a copy','保存副本'),'<p>'+L('All downloads are made on this device. Your originals stay untouched.','所有下载均在本机生成。原文件不会被修改。')+'</p>'+
      '<div class="actions"><button class="pill evergreen" id="saveWav">'+ico('save')+L('Audio · WAV','音频 · WAV')+'</button>'+
      '<button class="pill" id="getProof">'+ico('receipt')+L('Receipt · JSON','记录 · JSON')+'</button></div>'+
      (result.recovered?'<h4>'+L('A playable sweater card','有声毛衣贺卡')+'</h4><p>'+L('Open the HTML file on a computer to play the message. It includes the audio, so only give it to someone who should hear it.','电脑打开 HTML 文件即可播放。文件中带有录音，请只发给有权收听的人。')+'</p><button class="pill" id="gift">'+ico('jumper')+L('Download card','保存贺卡')+'</button>':'')+
      '<p class="muted">'+L('The JSON receipt includes original filenames.','JSON 记录含有原始文件名。')+'</p>');
    $('#saveWav').onclick=()=>download('DarnTape-mended.wav','audio/wav',write(result.output));
    $('#getProof').onclick=saveProof;
    if($('#gift'))$('#gift').onclick=saveCard;
  }

  async function decode(file) {
    if(!file||file.size>12*1024*1024)throw Error(L('Each WAV must be under 12 MiB.','每个 WAV 请控制在 12 MiB 以内。'));
    const bytes=new Uint8Array(await file.arrayBuffer());
    return {name:file.name,samples:read(bytes),bytes:file.size,sha256:await hash(bytes)};
  }
  function fileSheet(){
    if(busy)return;
    sheet(L('Mend your recording','修复你的录音'),
      '<p>'+L('Choose a damaged WAV and up to eight copies of the same take. They stay in this tab.','选择一条受损 WAV 和同一次录音的最多 8 份备份。文件只在本标签页处理。')+'</p>'+
      '<form id="import"><label for="target">'+L('1 · Damaged recording','1 · 受损录音')+'</label><input id="target" type="file" accept=".wav,audio/wav" required>'+
      '<label for="copies">'+L('2 · Backups','2 · 备份')+'</label><input id="copies" type="file" accept=".wav,audio/wav" multiple required>'+
      '<label for="manual">'+L('3 · Optional ranges in seconds','3 · 手动标记区间（秒，可留空）')+'</label><input id="manual" type="text" placeholder="2.8-5, 8.5-11.2" maxlength="240" autocomplete="off">'+
      '<p class="muted">'+L('Leave blank to detect digital silence. Entering ranges replaces auto-detection. WAV only, 0.35–120 s per file, 12 MiB each, 48 MiB in total.','留空自动检测数字静音。手动区间将替代自动检测。仅限 WAV，每个文件 0.35 至 120 秒，单个上限 12 MiB，总计 48 MiB。')+'</p>'+
      '<div id="fileError" role="alert"></div><button class="primary" type="submit">'+ico('folder')+L('Open tapes','打开录音')+'</button></form>');
    $('#import').onsubmit=async e=>{
      e.preventDefault();
      const el=$('#fileError'),submit=$('#import button');
      submit.disabled=true;
      try{
        const files=[$('#target').files[0],...$('#copies').files];
        if(files.length<2 ||files.length>9 || files.reduce((n,f)=>n+f.size,0)>48*1024*1024)
          throw Error(L('Use one to eight backups and 48 MiB or less.','请选择 1 到 8 份备份，总大小不超过 48 MiB。'));
        const spec=$('#manual').value.trim();
        const manual=spec?spec.split(/[,，]/).map(v=>{
          const m=/^\s*(\d+\.?\d*)\s*[-–]\s*(\d+\.?\d*)\s*$/.exec(v);
          if(!m)throw Error(L('Try a range like 1.2-3.5.','请使用 1.2-3.5 这样的格式。'));
          return {start:Math.round(Number(m[1])*RATE),end:Math.round(Number(m[2])*RATE)};
        }).sort((a,b)=>a.start-b.start):undefined;
        const [primary,...clips]=await Promise.all(files.map(decode));
        if(!$('#sheet').open||!el.isConnected)return;
        openSession({primary,clips,isDemo:false},manual);
        $('#sheet').close();
      }catch(err){el.textContent=err.message;submit.disabled=false;}
    };
  }
  $('#about').onclick=how;
  $('#spriteLog').onclick=flySheet;
  $('#engine').onclick=how;
  $('#myFiles').onclick=fileSheet;
  $('#language').onclick=()=>{zh=!zh;language();};
  $('#reset').onclick=()=>{if(master){openSession(master);if(winter)$('#festive').click();}};
  $('#play').onclick=toggleMain;
  $('#mend').onclick=()=>mend(true);
  $('#cc').onclick=()=>{cc=!cc;renderDeck();updatePlayback();};
  $('#save').onclick=saveSheet;
  $('#proof').onclick=logSheet;
  $('#before').onclick=()=>selectView(0);
  $('#after').onclick=()=>selectView(1);
  $('#replay').onclick=()=>playMain(0,true);
  $('#cardButton').onclick=saveCard;
  $('#festive').onclick=()=>{
    winter=!winter;document.body.classList.toggle('winter',winter);
    $('#festive').setAttribute('aria-pressed',winter);renderDeck();paint();
  };
  $('#close').onclick=()=>$('#sheet').close();
  $('#sheet').onclick=e=>{if(e.target===$('#sheet') && e.clientX && !e.target.matches(':hover'))$('#sheet').close();};
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.select!==undefined)toggleSource(+b.dataset.select);
    if(b.dataset.preview!==undefined)preview(+b.dataset.preview);
    if(b.dataset.evidence!==undefined)proofSheet(+b.dataset.evidence);
  });
  const scrub=$('#scrub');
  function seek(e){
    if(!session)return;
    const r=scrub.getBoundingClientRect();
    const t=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
    playMain(t*playable().length/RATE,!player.paused&&playingClip===-1);
  }
  let down=null;
  scrub.addEventListener('pointerdown',e=>{
    if(!session)return;
    down={x:e.clientX,g:e.target.closest('[data-gap]')?.dataset.gap};
    scrub.setPointerCapture(e.pointerId);
  });
  scrub.addEventListener('pointermove',e=>{if(down&&Math.abs(down.x-e.clientX)>4){down.g=undefined;seek(e);}});
  scrub.addEventListener('pointercancel',()=>down=null);
  scrub.addEventListener('pointerup',e=>{
    if(!down)return;
    if(down.g!==undefined)around(+down.g);else seek(e);
    down=null;
  });
  document.addEventListener('keydown',e=>{
    if(!session||$('#sheet').open||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('button,input,a,textarea'))return;
    if(e.code==='Space'){e.preventDefault();toggleMain();}
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();playMain(Math.max(0,prevT+(e.key==='ArrowRight'?1:-1)),!player.paused);}
    else if(e.key==='1'||e.key==='2')selectView(+e.key-1);
  });
  all('i[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
  language();
  if(published&&'serviceWorker' in navigator){
    // Cache only the public demo with its synthetic data. The worker is
    // never installed by the Sprite, a local server or the offline file.
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .then(()=>navigator.serviceWorker.ready).then(async registration=>{
        const url=new URL('index.html',registration.scope).href;
        cachedPage=!!(await caches.match(url));
        if(cachedPage&&session?.isDemo)$('#mode').textContent=runtime();
      }).catch(()=>{ /* Private windows may disable persistent storage. */ });
  }
  new ResizeObserver(()=>paint()).observe($('#scrub'));
  if(!embedded && /^https?:$/.test(location.protocol)&&!location.hostname.endsWith('github.io')){
    fetch('api/health',{signal:AbortSignal.timeout(4500)}).then(r=>r.ok?r.json():null).then(x=>{
      if(x?.service==='darntape'){live=x;renderDeck();}
    }).catch(()=>{});
  }
  fixture().then(data=>{master=data;if(!session)openSession(data);}).catch(e=>{
    $('#summary').textContent=L('The demo source is unavailable. ','示例数据暂时不可用。');
    const link=document.createElement('a');
    link.href=published?'https://github.com/Mattenhaim/darntape/releases/download/v1.1.0/DarnTape-offline.zip':'https://mattenhaim.github.io/darntape/'+(zh?'#zh':'');
    link.rel='noreferrer';
    link.textContent=published?L('Download offline kit','下载离线包'):L('Open browser replay','打开备用演示');
    $('#summary').append(link);
    console.error(e.message);
  });
})();
