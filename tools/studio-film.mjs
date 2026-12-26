// Optional publishing tool. npm i --no-save @napi-rs/canvas@1.2.1
// The application and offline verifier both run without this package.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import '../site/wav.js';
import '../site/mender.js';
import '../studio/join.js';
import '../studio/cases.js';
const {createCanvas,loadImage,GlobalFonts}=createRequire(import.meta.url)('@napi-rs/canvas');
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=resolve(process.argv[2]||'dist/clip');
await mkdir(dir,{recursive:true});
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
function mast(note='LOCAL PROTOTYPE    /    SYNTHETIC VOICEMAIL') {
  c.drawImage(background,0,0);c.drawImage(logo,52,22,52,52);
  label('DarnTape',115,49,35,ink,'title',700);
  label(note,1228,48,19,quiet,'text',700,'right');
  stroke(54,91,1226,91,'#bcbfa9',1.6,[6,6]);
}

// Every shown interval and waveform is measured from a real local run.
const {RATE,read,write}=TapeWav;
const x=read(await readFile(join(root,'site/tapes/inbox.wav')));
const z=TapeCases.make(x,{preset:true,separated:true});
const {left,right,damaged,range}=z,clips=[left,right];
const initial=TapeJoin.run(damaged,clips);
const q=TapeJoin.request(initial.gaps[0],x.length,clips);
const reply=x.slice(q.start,q.end);
const result=TapeJoin.run(damaged,[...clips,reply]);
assert.deepEqual(result.output,x);
assert.equal(result.recovered,43200);
assert.equal(reply.length,RATE);
assert.equal(q.gap,6400);
assert.equal(q.saved,57600);
const {parts,shared,second}=result.gaps[0].patch;
const a0=3168,a1=range.end+800,len=a1-a0,duration=17,fps=24;
const time=t=>Math.round(t*RATE);
const start=.12,answer=7.15,restored=8.9,finish=13.9;
const track=new Int16Array(duration*RATE);
track.set(damaged.slice(a0,a1),time(start));
track.set(reply,time(answer));
track.set(result.output.slice(a0,a1),time(restored));
await writeFile(join(dir,'track.wav'),write(track));
const captions=[
 [0,2.21,'Your dad laughed so hard…','你爸笑得太厉害了……'],
 [2.21,4.95,'[2.7 seconds missing]','［缺失 2.7 秒］'],
 [5,7.1,'[Two backups end 0.4 seconds apart.]','［两份残片中间还缺 0.4 秒。］'],
 [7.1,8.8,'[One-second reply] …coffee…','［只补回 1 秒］……咖啡……'],
 [8.9,11,'Your dad laughed so hard…','你爸笑得太厉害了……'],
 [11,12.85,'he spilled his coffee.','把咖啡都洒了。'],
 [12.85,13.9,'[Mom laughs]','［妈妈笑了］'],
 [13.9,17,'[Every sample matches the original.]','［修复结果与留存原音逐点一致。］']
];
const ts=t=>'00:00:'+Math.floor(t).toString().padStart(2,'0')+','+(Math.round(t*1000)%1000).toString().padStart(3,'0');
for(const [k,lang] of [[2,'en'],[3,'zh']])await writeFile(join(dir,lang+'.srt'),
  captions.map((cue,i)=>[i+1,ts(cue[0])+' --> '+ts(cue[1]),cue[k]].join('\n')).join('\n\n')+'\n');

const confine=n=>Math.max(0,Math.min(1,n));
const ease=t=>1-(1-confine(t))**3;
const fSec=t=>(t/RATE).toFixed(1);
const role=['#90e6bf','#ffc96c','#ff9a82'];
const wrap=(s,x,y,w,h,col=ink)=>rect(x,y,w,h,col,26);
function header(title,sub,tag,t){
  mast();
  label(tag,56,136,20,coral,'text',780);
  label(title,54,205,59,ink,'title',655,'left',880);
  label(sub,56,271,26,quiet,'text',510,'left',883);
  c.save();c.translate(1052,202);c.rotate(Math.sin(t*2.15)*.024);
  c.drawImage(tape,-176,-88,352,176);c.restore();
}
const cache=new Map();
function bars(data,base,lo,hi,key,w=189) {
  if(cache.has(key))return cache.get(key);
  const arr=[];
  for(let i=0;i<w;i++){
    const a=Math.floor(lo+(hi-lo)*i/w),b=Math.floor(lo+(hi-lo)*(i+1)/w);
    const middle=Math.floor((a+b)*.5);
    if(middle<base||middle>=base+data.length)continue;
    let peak=0;
    for(let j=Math.max(0,a-base);j<Math.min(b-base,data.length);j++)peak=Math.max(peak,Math.abs(data[j]));
    arr.push({p:middle,u:(i+.5)/w,h:Math.pow(peak/32768,.47)});
  }
  cache.set(key,arr);return arr;
}
function needle(x,y,h) {
  stroke(x,y+4,x,y+h,warm,2.8);
  c.beginPath();c.arc(x,y+4,6,0,Math.PI*2);c.fillStyle=warm;c.fill();
}
function play(t,fixed) {
  const dt=Math.max(0,t-(fixed?restored:start));
  const off=Math.min(a1,a0+time(dt)),missing=off>=range.start;
  const words=dt<2.1?'Your dad laughed so hard…':!fixed?'[ 2.7 seconds missing ]':dt<3.95?'he spilled his coffee.':'[ Mom laughs ]';
  header(fixed?'Listen for the laugh.':'Where did Mom’s laugh go?',
    fixed?'The agent uses each sample once, even where the clips overlap.':'Her voicemail goes quiet just before the punchline.',
    fixed?'03    /    REPAIRED':'01    /    BROKEN VOICEMAIL',t);
  wrap('deck',54,320,1172,298);
  const x0=95,w=1090,X=v=>x0+w*(v-a0)/len;
  const area=X(range.end)-X(range.start);
  rect(X(range.start),397,area,114,fixed?'#1f594a':'#493f32',4);
  if(!fixed){
    for(let i=0;i<area-32;i+=14)stroke(X(range.start)+i,511,X(range.start)+i+32,397,'#fed19b20',2);
  }else for(const g of [shared,second]){
    rect(X(g.start),397,X(g.end)-X(g.start),114,'#ffd27733');
    for(const i of [g.start,g.end])stroke(X(i),397,X(i),511,'#ffd475',1.4,[4,5]);
  }
  label(fixed?'THREE SOURCES':'DAMAGED COPY',94,362,20,fixed?mint:gold,'text',760);
  label(fixed?'2.7 s restored':'2.7 s missing',1185,362,23,warm,'text',650,'right');
  for(const {u,p,h} of bars(fixed?result.output:damaged,0,a0,a1,'wave'+fixed,209)){
    const k=parts.find(v=>p>=v.start&&p<v.end);
    const tint=k?(fixed?role[k.source]:rose):warm;
    const scale=k&&!fixed?1.4:Math.max(1.9,58*h);
    stroke(x0+u*w,454-scale,x0+u*w,454+scale,tint,3.3);
  }
  needle(X(off),393,124);
  label(words,640,565,43,missing&&!fixed?rose:gold,'italic',520,'center',1090);
  label(fixed?'Two checked joins    ·    Same-take copies only':'The damaged recording stays the same length.',56,664,22,quiet,'text',610);
}
function joinScene(t){
  const shown=ease((t-6.85)/.44),started=t>=6.85;
  header(started?'A one-second reply.':'Both ends survived.',
    started?'Check 0.3 s on each side of the missing 0.4 s.':'The backups stop 0.4 seconds apart. Neither can fill the gap.',
    '02    /    FIND THE MISSING MIDDLE',t);
  wrap('fragment',54,320,1172,300);
  const x0=273,w=893,X=v=>x0+w*(v-range.start)/(range.end-range.start);
  label('Inside the 2.7 s gap',95,360,22,warm,'text',650);
  label(started?'Requested    '+fSec(q.start)+' – '+fSec(q.end)+' s':'Gap between copies    0.4 s',1186,360,22,gold,'text',700,'right');
  const rows=[[left,0,'Clip A',0],[reply,q.start,'Reply',2],[right,z.starts[1],'Clip B',1]];
  const a=shared.end,b=second.start;
  rect(X(a),394,X(b)-X(a),189,'#ff937f16',2);
  for(const pos of [a,b])stroke(X(pos),395,X(pos),586,rose,1.3,[4,5]);
  if(started)for(const q of [shared,second]){
    c.save();c.globalAlpha=shown;rect(X(q.start),394,X(q.end)-X(q.start),189,'#f5d78430',3);c.restore();
  }
  for(const [i,[samples,base,name,color]] of rows.entries()){
    let y=421+i*68;
    stroke(x0,y,x0+w,y,'#d8e0bb3d',1.2);
    if(i===1&&!started){label('Reply',95,y,25,'#9db6a9','text',630);label('?',X((a+b)/2),y,32,gold,'title',700,'center');continue;}
    const p=i===1?shown:ease((t-4.85-i*.08)/.49);
    c.save();c.globalAlpha=p;c.translate(0,(1-p)*12);
    label(name,95,y,26,role[color],'text',670);
    for(const v of bars(samples,base,range.start,range.end,'piece'+i,181)){
      const u=Math.max(1.5,v.h*33);
      stroke(x0+w*v.u,y-u,x0+w*v.u,y+u,role[color],3.2);
    }
    c.restore();
  }
  if(t>=answer&&t<=answer+1)needle(X(q.start+time(t-answer)),457,63);
  label(started?'Only one second is requested. The longer copy stays with its owner.':'The agent measures what is missing before it asks for anything.',56,664,22,quiet,'text',610);
}
function summary(t){
  mast();
  label('THE RESULT    /    LOCAL TEST',57,152,20,coral,'text',760);
  label('Every sample matches.',50,237,74,ink,'title',640,'left',862);
  label('The hidden original was used to check the answer.',57,313,30,quiet,'text',530);
  c.drawImage(tape,869,120,350,175);
  const stats=[['43,200','samples restored'],['0','changes outside the gap'],['0','new words generated']];
  wrap('closure',54,376,1172,190);
  stats.forEach(([big,small],i)=>{
    const x=54+1172*(i+.5)/3;
    if(i>0)stroke(x-1172/6,414,x-1172/6,528,'#91b6a7',1.4,[4,6]);
    c.save();const p=ease((t-finish-i*.07)/.36);c.globalAlpha=p;c.translate(0,14*(1-p));
    label(big,x,444,60,i===0?gold:mint,'title',650,'center');
    label(small,x,516,23,warm,'text',600,'center');c.restore();
  });
  label('Try it yourself',58,637,29,coral,'title',640);
  label('Choose “Shorten both” in DarnTape Studio, then try the reply.',291,638,25,ink,'text',620);
}
function frame(t){
  if(t<4.98)play(t,false);else if(t<restored)joinScene(t);
  else if(t<finish)play(t,true);else summary(t);
  rect(0,713,1280*t/duration,7,coral);
}
if(process.argv.includes('--proofs')){
  for(const t of [1,3.5,6,7.65,11.97,14.7]){
    frame(t);await writeFile(join(dir,'frame-'+t+'.png'),canvas.toBuffer('image/png'));
  }
}else {
  const job=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s','1280x720','-r',String(fps),'-i','pipe:0','-i','track.wav','-i','en.srt','-i','zh.srt',
    '-map','0:v','-map','1:a','-map','2:0','-map','3:0','-c:v','libx264','-threads','4','-preset','fast',
    '-crf','16','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-b:a','128k','-c:s','mov_text',
    '-metadata:s:s:0','language=eng','-metadata:s:s:1','language=zho','-disposition:s:0','0',
    '-disposition:s:1','0','-metadata','title=DarnTape | The one-second reply',
    '-movflags','+faststart','DarnTape-1s.mp4'],{cwd:dir,stdio:['pipe','inherit','inherit']});
  const done=once(job,'close');
  for(let i=0;i<fps*duration;i++) {
    frame(i/fps);
    if(!job.stdin.write(Buffer.from(canvas.data())))await once(job.stdin,'drain');
  }
  job.stdin.end();
  const [exit]=await done;
  if(exit!==0)throw Error('Video export failed.');
}
