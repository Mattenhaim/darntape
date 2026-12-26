for(const el of list('[data-icon]'))el.innerHTML=svg(el.dataset.icon);
on('lang',()=>{zh=!zh;translate();});
on('split',()=>{if(known)initial();});
on('home',()=>{if(known)initial();});
on('box',()=>{if(boxReplay)displayBox();});
on('files',()=>{if(!busy)files();});
on('try',()=>{if(!busy)files('test');});
on('add',()=>{if(!busy)files('add');});
on('close',()=>$('dialog').close());
$('dialog').addEventListener('close',()=>{
  if($('dialog').open)return;
  if(player.current()==='source')stop();
  releaseCut();$('inside').replaceChildren();
});
on('about',method);
on('solve',()=>{
  if(isBox())startCompare();
  else if(!S.r)run(true);
  else if(S.r.hint)comparePreview();
  else if(isDemo()&&!isConflict()&&!S.r.recovered&&!S.replied&&S.r.requests?.some(Boolean))reply();
  else if(isConflict()||!S.r.recovered)explain();
  else startCompare();
});
on('play',playTape);
on('before',()=>changeSide(false));on('after',()=>changeSide(true));
on('short',()=>chooseVariant('short'));on('both',()=>chooseVariant('both'));on('conflict',()=>chooseVariant('conflict'));
on('bridge',()=>chooseVariant('bridge'));
on('knit',()=>{if(S){isKnitted=!isKnitted;controls();drawWave();}});
on('shuffle',()=>{if(isBox())logBox();else if(isReal())files();else newGap();});
on('tryAction',()=>uiAction?.());
on('restore',()=>{if(known)initial();});on('see',explain);on('save',saving);
$('seek').oninput=e=>{
  const requested=Math.round(+e.target.value*RATE);
  const resume=player.current()==='tape';
  stop();pos=Math.max(0,Math.min(requested,S.primary.length));timeline();
  if(resume&&pos<S.primary.length)playTape();
};
$('placement').oninput=e=>{
  const x=+e.target.value/100;
  if(isTest()&&!busy){
    const original=S.clean;
    const c=TapeCases.make(original,{seed:S.seed,center:x});
    set('placementAt',mm(c.range.start)+' – '+seconds(c.range.end));
  }
};
$('placement').onchange=e=>newGap(+e.target.value/100);
$('lanes').addEventListener('click',e=>{
  const b=e.target.closest('[data-preview]');
  if(b)listenTo(+b.dataset.preview);
});
$('lanes').addEventListener('change',e=>{
  const b=e.target.closest('[data-include]');
  if(!b||busy)return;
  const i=+b.dataset.include;
  stop();const rerun=!!S.r;
  if(b.checked)S.enabled.add(i);else S.enabled.delete(i);
  S.r=null;S.proof=null;S.verifiedCase=false;bVersion=false;redraw();if(rerun&&S.enabled.size)run(false);
});
document.addEventListener('keydown',e=>{
  if(!S||e.metaKey||e.ctrlKey||e.altKey||$('dialog').open||e.target.closest('input,button,a,textarea,summary'))return;
  if(e.code==='Space'){e.preventDefault();playTape();}
  if(e.key==='1')changeSide(false);
  if(e.key==='2'&&S.r?.recovered)changeSide(true);
});
if(window.ResizeObserver)new ResizeObserver(()=>{if(S){drawWave();drawRows();}}).observe($('wave'));
else window.addEventListener('resize',()=>{if(S){drawWave();drawRows();}});
translate();
BoxReplay.open(pack).then(data=>{
  boxReplay=data;known=data.audio.get('inbox.wav');
  if(!S)initial();
}).catch(e=>{
  console.error('DarnTape startup',e);
  warn(boxReplay?L('The player could not start. Try reopening this file in a current browser.','播放器启动失败，请用新版浏览器重新打开。'):
    L('This copy could not verify its embedded examples. Open the complete file in a current browser.','当前副本无法核验内置示例。请使用新版浏览器打开完整文件。'));
});
