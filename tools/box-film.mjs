// Optional publishing tool. npm i --no-save @napi-rs/canvas@1.2.1
// The application and offline verifier both run without this package.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {packRun} from './box-player.mjs';
import '../box/replay.js';

const {createCanvas,loadImage,GlobalFonts}=createRequire(import.meta.url)('@napi-rs/canvas');
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=resolve(process.argv[2]||'dist/story');
await mkdir(dir,{recursive:true});
const pack=await packRun();
const {frames,comparison}=await BoxReplay.open(pack);
const {RATE,write}=TapeWav;
const {receipts,reads}=pack.report;
const length=(pack.report.ask.end-pack.report.ask.start)/RATE;
const seconds=k=>(frames[k].recovered/RATE).toFixed(1);
const saved=reads.at(-1).bytes.toLocaleString('en-US');
const line=frames[15].gaps.at(-1);
const hole=(line.end-line.start)/RATE;
const full=frames[15].output.length/RATE;
const paper='#faf5e9',ink='#123e34',coral='#bd3c23',mint='#89e7bc',gold='#ffcb72';
const warm='#fff5da',mid='#bddacc',quiet='#466458',rose='#ff977c';
for(const [family,f] of Object.entries({
  'DText':'dm-sans-latin-wght-normal','DSerif':'fraunces-latin-full-normal',
  'DSlant':'fraunces-latin-full-italic','DHand':'caveat-latin-700-normal'
})) {
  if(!GlobalFonts.registerFromPath(join(root,'site/fonts',f+'.woff2'),family))throw Error(f);
}
const art=async (name,w,h)=>loadImage(Buffer.from((await readFile(join(root,'site',name+'.svg'),'utf8'))
  .replace('<svg ','<svg width="'+w+'" height="'+h+'" ')));
const tape=await art('tape',1060,530),logo=await art('logo',126,126);
const canvas=createCanvas(1280,720),c=canvas.getContext('2d');
const font={text:'DText',title:'DSerif',italic:'DSlant',pen:'DHand'};
const rect=(x,y,w,h,color,r=0)=>{
  c.fillStyle=color;c.beginPath();
  if(r)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
  c.fill();
};
const stroke=(x,y,u,v,color,s=1,d=[])=>{
  c.save();c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.strokeStyle=color;c.lineWidth=s;c.setLineDash(d);c.stroke();c.restore();
};
function label(str,x,y,size,col=ink,kind='text',weight=500,align='left',max=1250) {
  c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;
  c.font=weight+' '+size+'px '+font[kind];
  if(c.measureText(str).width>max+.5)throw Error('Too wide ('+c.measureText(str).width+'/'+max+') '+str);
  c.fillText(str,x,y);
  return c.measureText(str).width;
}
const background=createCanvas(1280,720),bg=background.getContext('2d');
bg.fillStyle=paper;bg.fillRect(0,0,1280,720);
bg.fillStyle='#785e2916';
for(let y=2;y<720;y+=6)for(let x=2;x<1280;x+=6)bg.fillRect(x,y,1.4,1.4);
function mast(note='FLY SPRITES    /    BOX     ·     SYNTHETIC VOICEMAIL') {
  c.drawImage(background,0,0);c.drawImage(logo,52,22,52,52);
  label('DarnTape',115,49,35,ink,'title',700);
  label(note,1228,48,19,quiet,'text',700,'right');
  stroke(54,91,1226,91,'#bcbfa9',1.6,[6,6]);
}
function heading(name,sub) {
  const w=label(name,56,167,58,ink,'title',620,'left',862);
  stroke(59,206,Math.min(295,58+w),206,coral,4);
  label(sub,57,251,28,quiet,'text',540,'left',827);
  c.drawImage(tape,873,106,353,176.5);
}
const cache=new Map();
function envelope(mask,bars) {
  const {output}=frames[mask],n=output.length;
  const key=mask+'-'+bars;
  if(!cache.has(key)) {
    const heights=[];
    for(let i=0;i<bars;i++) {
      const a=Math.floor(i*n/bars),z=Math.floor((i+1)*n/bars);
      let peak=0;
      for(let j=a;j<z;j++)peak=Math.max(peak,Math.abs(output[j]));
      heights.push(Math.min(.46,Math.sqrt(peak/32768)*.515));
    }
    cache.set(key,heights);
  }
  return cache.get(key);
}
function wave(mask,x,y,w,h,play=null,reveal=0) {
  const {output,gaps}=frames[mask],n=output.length;
  const bars=Math.floor(w/4.35);
  const heights=envelope(mask,bars);
  const restored=envelope(15,bars);
  for(const g of gaps) {
    const left=x+g.start*w/n,width=(g.end-g.start)*w/n;
    rect(left,y,width,h,g.patch?'#27594c':'#474b3b',6);
    if(!g.patch) {
      c.save();c.beginPath();c.rect(left,y,width,h);c.clip();
      for(let i=left-h;i<left+width;i+=12)stroke(i,y+h,i+h,y,'#f1a68048',1.5);
      c.restore();
      if(reveal>0)rect(left,y,width*reveal,h,'#3b745b',5);
    }
  }
  c.lineCap='round';
  for(let i=0;i<bars;i++) {
    const midSample=(i+.5)*n/bars;
    const g=gaps.find(v=>v.start<=midSample && midSample<v.end);
    const newPiece=g&&!g.patch && midSample<g.start+reveal*(g.end-g.start);
    const ready=g?.patch||newPiece;
    const value=newPiece?restored[i]:heights[i];
    const d=g&&!ready ? .65 : Math.max(.8,value*h);
    const tx=x+w*(i+.5)/bars;
    stroke(tx,y+h/2-d,tx,y+h/2+d,!g?warm:ready?mint:rose,2.8);
  }
  if(play!==null) {
    const p=x+w*play/full;
    stroke(p,y-7,p,y+h+6,'#ffffff',3.2);
    c.fillStyle=gold;c.beginPath();c.arc(p,y-7,6,0,Math.PI*2);c.fill();
  }
}
function staticCard() {
  mast('HACK-MAS 2026     /     FLY SPRITES     +     BOX');
  heading('One last line.','A private Box folder. Five files. No voice cloning.');
  rect(52,308,1176,338,ink,29);
  for(const [i,mask] of [11,15].entries()) {
    const y=342+i*150;
    label(i?'02   +   OLD PHONE':'01    FOUR FILES',88,y+5,21,i?mint:gold,'text',740);
    label(i?'All three gaps repaired':hole.toFixed(1)+' s still missing',1193,y+5,22,i?mint:rose,'text',680,'right');
    label(seconds(mask)+' s',87,y+73,52,warm,'title',600);
    wave(mask,277,y+35,912,87);
  }
  stroke(87,476,1191,476,'#aac8ae69',1.5,[6,5]);
  label('Six connector requests',54,684,22,quiet,'text',630);
  label('16 / 16 selections reproduced',640,684,22,quiet,'text',630,'center');
  label('Synthetic recording',1226,684,22,quiet,'text',630,'right');
}
staticCard();
await writeFile(join(dir,'recovery.png'),canvas.toBuffer('image/png'));
await writeFile(join(dir,'before-after.wav'),write(comparison));

// The soundtrack consists only of exact slices of the two recovered WAVs.
const t0=.25,cut=t0+line.end/RATE,second=17.30,lead=frames[11].gaps[1].end/RATE;
const finish=second+full-lead,duration=28,fps=24;
const track=new Int16Array(duration*RATE);
track.set(frames[11].output.subarray(0,line.end),Math.round(t0*RATE));
track.set(frames[15].output.subarray(Math.round(lead*RATE)),Math.round(second*RATE));
await writeFile(join(dir,'track.wav'),write(track));
const words=[
  [0,1.93,'Hey, honey. It’s Mom.','亲爱的，是妈妈。'],
  [1.93,2.8,'I wore that…','我穿上了那件……'],
  [2.8,5,'ridiculous sweater you knitted me','你给我织的那件搞怪毛衣'],
  [5,6.4,'to the Christmas party.','去参加了圣诞派对。'],
  [6.4,8.5,'Your dad laughed so hard…','你爸笑得太厉害了……'],
  [8.5,10.33,'he spilled his coffee.','把咖啡都洒了。'],
  [10.33,11.2,'[Mom laughs]','［妈妈笑了］'],
  [11.2,14,'Well, he just called me from work.','嗯，他刚刚从公司打来电话。'],
  [14,16.1,'He wants one too.','他也想要一件。'],
  [16.1,18.15,'With the little lights.','还要带小灯泡的那种。'],
  [18.15,20,'Love you.','爱你。']
];
const captions=[];
for(const [a,b,en,zh] of words) {
  if(a<line.end/RATE)captions.push([t0+a,t0+b,...(a>=14?['[2.1 seconds missing]','［缺失 2.1 秒］']:[en,zh])]);
  if(a>=lead)captions.push([second+a-lead,second+b-lead,en,zh]);
}
captions.push([cut,second,'[One more read from Box]','［再从 Box 读取一个片段］']);
captions.sort((a,b)=>a[0]-b[0]);
const ts=t=>'00:00:'+Math.floor(t).toString().padStart(2,'0')+','+(Math.round(t*1000)%1000).toString().padStart(3,'0');
for(const [k,lang] of [[2,'en'],[3,'zh']])await writeFile(join(dir,lang+'.srt'),
  captions.map((cue,i)=>[i+1,ts(cue[0])+' --> '+ts(cue[1]),cue[k]].join('\n')).join('\n\n')+'\n');
const scenes=[
  [0,'Can we find Mom’s laugh?','A Fly Sprite starts with no audio and opens one Box folder.','First read    /    A broken voicemail, two copies and one decoy'],
  [2.8+t0,'The sweater comes back.','The laptop copy matches both sides of the first gap.','Source    /    laptop.wav      + 2.2 s'],
  [6.4+t0,'Listen for her laugh.','An inbox attachment still has the spilled-coffee story.','Source    /    inbox.wav      + 2.7 s'],
  [11.2+t0,'One last line is missing.','DarnTape leaves the gap silent until both edges match.','Still needed    /    14.0–16.1 s, plus the sound on either side'],
  [14+t0,'Only ask for '+length.toFixed(1)+' seconds.','The old phone has that exact excerpt in Box.','Requested window    /    12.5–16.4 s     ·     Includes both edges'],
  [cut,'One more read from Box.','Four verified files stay in the cache. One clip arrives.','Box    /    old-phone.wav      ·      '+saved+' bytes'],
  [second,'Now listen again.','The phone clip matches at both edges of the last gap.','Source    /    old-phone.wav      + '+hole.toFixed(1)+' s'],
  [second+14-lead,'There’s the punchline.','The missing line comes straight from the same take.','Source    /    old-phone.wav      + '+hole.toFixed(1)+' s'],
  [second+16.1-lead,'All seven seconds are back.','The restored WAV matches the reference byte for byte.','5 files    /    3 repairs      ·      No voice cloning'],
  [finish,'Every sample matches.','All 16 backup choices reproduce the original Sprite results.','Try the offline replay     /     github.com/Mattenhaim/darntape/tree/box-proof']
];
function frame(t) {
  const b=t>=second,bridge=t>=cut&&!b,over=t>=finish;
  const mask=b?15:11;
  const play=over?null:bridge?null:b?lead+t-second:Math.max(0,t-t0);
  const [,title,detail,credit]=scenes.filter(x=>x[0]<=t).at(-1);
  const words=captions.find(v=>t>=v[0] && t<v[1])?.[2]||'';
  mast();heading(title,detail);
  rect(52,306,1176,336,ink,28);
  const tag=over?'BOX    /    SIX SUCCESSFUL REQUESTS':bridge?'BOX    /    OLD-PHONE.WAV':b?'PASS 02    /    + OLD PHONE':'PASS 01    /    FOUR BOX FILES';
  label(tag,87,348,21,b?mint:gold,'text',720);
  label(bridge?'Reading '+saved+' bytes':seconds(mask)+' / 7.0 s recovered',1190,348,24,warm,'text',670,'right');
  wave(mask,88,394,1101,103,play,bridge?Math.min(1,(t-cut)/(second-cut)):0);
  const gap=words.startsWith('[2.1');
  const caption=over?'112,000 samples restored':words;
  label(caption,640,573,over?46:43,gap?rose:over?mint:gold,'italic',570,'center',1102);
  label(credit,55,682,22,ink,'text',615,'left',1050);
  label((Math.floor(t)+1).toString().padStart(2,'0')+'  /  28',1225,682,19,quiet,'text',670,'right');
  rect(0,714,1280*t/duration,6,coral);
}
if(process.argv.includes('--proofs')) {
  for(const t of [.8,4,8,12,15,16.8,19,21,23,27]){
    frame(t);
    await writeFile(join(dir,'frame-'+t+'.png'),canvas.toBuffer('image/png'));
  }
}else {
  const job=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s','1280x720','-r',String(fps),'-i','pipe:0','-i','track.wav','-i','en.srt','-i','zh.srt',
    '-map','0:v','-map','1:a','-map','2:0','-map','3:0','-c:v','libx264','-threads','4','-preset','fast',
    '-crf','16','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-b:a','128k','-c:s','mov_text',
    '-metadata:s:s:0','language=eng','-metadata:s:s:1','language=zho','-disposition:s:0','0',
    '-disposition:s:1','0','-metadata','title=DarnTape | A Box recovery on Fly Sprites',
    '-movflags','+faststart','DarnTape-Box.mp4'],{cwd:dir,stdio:['pipe','inherit','inherit']});
  const done=once(job,'close');
  for(let i=0;i<fps*duration;i++) {
    frame(i/fps);
    if(!job.stdin.write(Buffer.from(canvas.data())))await once(job.stdin,'drain');
  }
  job.stdin.end();
  const [exit]=await done;
  if(exit!==0)throw Error('Video export failed.');
}
