// Build only the two additional Pages subdirectories. All repair logic
// comes from the portable players. No Sprite, Box account or API call.
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {buildPlayer} from './box-player.mjs';
import {verifyCase} from './check-studio.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=process.argv[2]?resolve(process.argv[2]):join(root,'dist');
const out=join(dist,'public');
const read=async name=>(await readFile(join(root,name),'utf8')).replaceAll('\r\n','\n');
const publish=async(path,text)=>{
  const file=resolve(out,path);
  await mkdir(dirname(file),{recursive:true});
  await writeFile(file,text);
};
const copy=async(name,to)=>copyFile(join(root,name),join(out,to));
const home='https://mattenhaim.github.io/darntape/';
const repo='https://github.com/Mattenhaim/darntape';
const snapshot=repo+'/tree/box-proof/docs/box';
const packageUrl=repo+'/releases/download/studio-2026/DarnTape-Companion.zip';
const t=(en,zh)=>'<span class="dt-en">'+en+'</span><span class="dt-zh">'+zh+'</span>';
const link=(route,en,zh,classes='',locale=true,external=false)=>
  '<a href="'+route+'"'+(classes?' class="'+classes+'"':'')+(locale?' data-language':'')+
  (external?' target="_blank" rel="noopener noreferrer"':'')+'>'+t(en,zh)+'</a>';
function put(s,key,value) {
  assert.equal(s.split(key).length,2,'Unexpected template change at '+key);
  return s.replace(key,()=>value);
}
const paths=await Promise.all(['review/rail.css','review/film.html'].map(read));
const [rail,film]=paths;
const artifact=await verifyCase(await readFile(join(root,'review/studio/DarnTape-1s.zip')),
  await readFile(join(root,'site/tapes/inbox.wav')));
assert.equal(artifact.editedSamples,43200);
assert.equal(artifact.independentReferenceMatch,true);
execFileSync(process.execPath,[join(root,'tools/studio.mjs'),join(dist,'DarnTape-Studio.html')]);
const studio=await readFile(join(dist,'DarnTape-Studio.html'),'utf8');
const box=await buildPlayer();
await writeFile(join(dist,'DarnTape-Box.html'),box);
function metadata(isBox,video=false){
  const slug=isBox?'box':'studio';
  const title=isBox?'DarnTape · One last line from Box':'DarnTape Studio · The one-second reply';
  const desc=isBox?'Hear the last line come back. Replay a saved Fly Sprite run with the official Box connector and check all 16 combinations.':
    'A one-second reply connects two broken copies of a Christmas voicemail. Try the repair or give the agent a conflicting copy.';
  return [
    '<meta name="description" content="'+desc+'">',
    '<meta property="og:title" content="'+title+'">',
    '<meta property="og:type" content="website">',
    '<meta property="og:description" content="'+desc+'">',
    '<meta property="og:url" content="'+home+slug+'/'+(video?'watch/':'')+'">',
    '<meta property="og:image" content="'+home+slug+'/poster.jpg">',
    '<meta property="og:image:width" content="1280">',
    '<meta property="og:image:height" content="720">',
    '<meta name="twitter:card" content="summary_large_image">'
  ].join('\n');
}
for(const isBox of [false,true]){
  const slug=isBox?'box':'studio',other=isBox?'studio':'box';
  const title=isBox?'DarnTape · One last line from Box':'DarnTape Studio · The one-second reply';
  const otherRoute=isBox?'../studio/?case=reply':'../box/';
  const otherLabel=isBox?['Try Studio','体验新版']:['Box evidence','Box 实测'];
  const seconds=isBox?28:17;
  const code=isBox?snapshot:repo+'/tree/studio';
  const railLinks=link('../','Original demo','原版演示','',true,true)+
    link(otherRoute,...otherLabel,'',true,true)+link('watch/','Watch '+seconds+' s','看 '+seconds+' 秒短片','dt-film',true,true);
  const top='<div class="dt-bar"><div class="dt-bar-inner"><span class="dt-label">HACK-MAS 2026 &nbsp; / &nbsp; '+
    (isBox?'BOX CONNECTOR':'DARNTAPE STUDIO')+'</span>'+railLinks+'</div></div>';
  const details=isBox?link(repo+'/blob/box-proof/docs/box/snapshot.json','Read the log','查看运行记录','',false,true):
    link('DarnTape-1s.zip','1-second case ZIP','一秒回复案例 ZIP','',false,true);
  const bottom='<div class="dt-links"><span class="dt-here">'+
    (isBox?t('Recorded on Fly · Replayed here','Fly 实测 · 本机重放'):t('Studio · Runs in your browser','Studio · 浏览器本机运行'))+
    '</span>'+details+link(code,isBox?'Box method':'Studio source',isBox?'Box 实测方法':'Studio 源码','',false,true)+
    link(packageUrl,'Offline kit','离线包','',false,true)+'</div>';
  const language=`<script>
(()=>{
  const links=[...document.querySelectorAll('.dt-bar a[data-language]')];
  function choose(){for(const a of links)a.hash=document.documentElement.lang.startsWith('zh')?'zh':'en';}
  new MutationObserver(choose).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  choose();
})();
</script>`;
  let html=isBox?box:studio;
  html=put(html,'</head>','<meta name="referrer" content="no-referrer">\n'+metadata(isBox)+'\n<style>'+rail+'</style>\n</head>');
  html=put(html,'<body>','<body>\n'+top);
  html=put(html,'</footer>','</footer>\n'+bottom+'\n'+language);
  if(!isBox){
    // The optional URL selects the existing "Shorten both" exercise.
    // The result is computed in a worker. Playback needs a human gesture.
    html=put(html,'  if(!S)initial();',`  if(!S){
    initial();
    if(new URLSearchParams(location.search).get('case')==='reply')chooseVariant('bridge');
  }`);
    html=put(html,'    else if(req&&!S.replied)set',`    else if(req?.side==='middle'&&!S.replied)set('intro',L(
      'The backups stop '+seconds(req.gap)+' apart. Try a simulated one-second reply. The agent checks both ends before it puts the laugh back.',
      '两份备份之间还差 '+seconds(req.gap)+'。试试从原音截取一秒来模拟回复。程序会核对两头，再把笑声拼回来。'));
    else if(req&&!S.replied)set`);
  }
  assert.equal(html.includes("connect-src 'none'"),true);
  assert.doesNotMatch(html,/\bfetch\(|\bXMLHttpRequest\b|serviceWorker|<script[^>]+src=|\.sprites\.app/);
  // The embedded font notices contain line-end spaces in the upstream files.
  await publish(slug+'/index.html',html.replace(/[ \t]+\n/g,'\n'));
  let watch=film;
  const options={
    TITLE:title,ZH_TITLE:isBox?'DarnTape · Box 找回最后一句':'DarnTape Studio · 一秒回复',
    META:metadata(isBox,true),
    TOP:link('../../','Original demo','原版演示')+
      link('../../'+other+'/watch/',isBox?'Studio film · 17 s':'Box film · 28 s',isBox?'Studio 短片 · 17 秒':'Box 短片 · 28 秒'),
    KICKER:isBox?t('FLY SPRITES  /  BOX   ·   28 SECONDS','FLY SPRITES  /  BOX   ·   28 秒'):
      t('STUDIO  /  ON DEVICE   ·   17 SECONDS','STUDIO  /  本机运行   ·   17 秒'),
    HEADING:isBox?t('One last line from Box.','从 Box 找回最后一句。'):t('The one-second reply.','一秒钟的回复。'),
    CTA:link(isBox?'../':'../?case=reply',isBox?'Replay the run':'Try the repair',isBox?'重放实测':'亲手试试','primary'),
    MORE:link(isBox?'../../studio/?case=reply':'../../box/',isBox?'Try the one-second reply':'Replay the Box run',isBox?'试试一秒回复':'重放 Box 实测')+
      link('../demo.mp4','Open MP4','打开 MP4','',false)+link(code,isBox?'Inspect the evidence':'View the code',isBox?'核对实测记录':'查看源码','',false),
    NOTE:isBox?t('A private Fly Sprite started with zero recordings. Four files retrieved through the official Box connector restored 4.9 seconds. The agent requested one more excerpt and recovered all 7 seconds. The film uses the saved results.',
      '私有 Fly Sprite 启动时没有录音。通过官方 Box 连接器读取四份文件后，找回了 4.9 秒。按需再读一段后，共找回 7 秒。短片展示已保存的实测结果。'):
      t('Two incomplete copies stop 0.4 seconds apart. A one-second reply covers that gap with 0.3 seconds on each side to check the join. Studio runs locally in your browser.',
        '两份不完整的录音之间还差 0.4 秒。回复只需一秒，两头各留 0.3 秒核对。Studio 在你的浏览器里完成计算。'),
    FOOT:t('Synthetic voicemail · No speech generated during repair','合成留言 · 修复时不生成语音')+
      link(packageUrl,'Get the offline kit','下载离线包','',false)
  };
  for(const [k,v] of Object.entries(options))watch=watch.replaceAll('%%'+k+'%%',()=>v);
  assert.doesNotMatch(watch,/%%[A-Z_]+%%/);
  await publish(slug+'/watch/index.html',watch);
  for(const f of ['poster.jpg','en.vtt','zh.vtt'])await copy('review/'+slug+'/'+f,slug+'/'+f);
  await copy(isBox?'docs/box/DarnTape-Box.mp4':'review/studio/one-second.mp4',slug+'/demo.mp4');
  if(!isBox)await copy('review/studio/DarnTape-1s.zip','studio/DarnTape-1s.zip');
}
console.log('Built Studio and Box under',out);
