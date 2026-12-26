// Every column in the chest motif samples the actual recording. A missing
// patch leaves an unlit bulb and a blank section in the stripe.
(function(root) {
  'use strict';
  function design(samples,gaps) {
    const levels=[];
    for(let x=0;x<59;x++) {
      const a=Math.floor(samples.length*x/59),b=Math.floor(samples.length*(x+1)/59);
      let sum=0;
      for(let k=a;k<b;k++) sum+=samples[k]*samples[k];
      const p=Math.sqrt(sum/(b-a))/32768;
      const height=p>0?Math.max(1,Math.min(6,Math.round(6*(p**.32)))):0;
      const g=gaps.find(t=>t.start<b && t.end>a && (a+b)/2>=t.start&&(a+b)/2<t.end);
      levels.push([height,g?g.patch?g.patch.source+1:-1:0]);
    }
    return {levels,bulbs:gaps.slice(0,10).map(g=>[.5*(g.start+g.end)/samples.length,!!g.patch])};
  }
  function knit(c,chart,pos=-1) {
    const g=c.getContext('2d');
    const {width:w,height:h}=c;
    g.setTransform(w/1040,0,0,h/540,0,0);
    g.clearRect(0,0,1040,540);
    const red='#d9412c',dark='#852733',gold='#ffc541',green='#115142',cream='#ffedbf',mint='#86cca7',sky='#68a8eb';
    const colors=[cream,'#ff8861',gold,mint,sky,'#fec8df',gold,sky,mint];
    const path=new Path2D('M348 38 Q384 26 441 17 Q520 67 599 17 Q657 26 692 38 L937 299 L841 386 L724 266 L724 518 L316 518 L316 266 L199 386 L103 299Z');
    g.fillStyle='#072c26';g.translate(0,10);g.fill(path);g.translate(0,-10);
    g.lineWidth=8;g.strokeStyle='#103e30';g.stroke(path);g.fillStyle=red;g.fill(path);g.save();g.clip(path);
    function stitch(x,y,color,size=1) {
      g.strokeStyle=color;g.lineWidth=3.02*size;g.lineCap='round';g.beginPath();
      g.moveTo(x-2.35*size,y-2.8*size);g.lineTo(x-.45*size,y+2.3*size);
      g.moveTo(x+2.35*size,y-2.8*size);g.lineTo(x+.45*size,y+2.3*size);g.stroke();
    }
    const tree=['0001000','0011100','0001000','0011100','0111110','0011100','0111110','1111111','0001000'];
    const star=['0001000','0101010','0011100','1111111','0011100','0101010','0001000'];
    const heart=['0110110','1111111','1111111','0111110','0011100','0001000'];
    for(let y=0;y<65;y++) {
      const row=y*8+4;
      for(let x=-65;x<=65;x++){
        const dx=Math.abs(x),col=x*7+520;
        let color=red;
        const sleeve=dx>29;
        const line=sleeve?(y+Math.floor((dx-30)*.68)+2)%64:y;
        if(line<6||line>=58)color=(dx%2)?green:'#25755a';
        if([6,12,22,38,50,57].includes(line))color=gold;
        if(line>6&&line<12 || line>50&&line<57) {
          const h=line>50?line-51:line-7;
          color=(Math.abs((dx%8)-4)===h || Math.abs((dx%8)-4)===4-h)?cream:dark;
        }
        if(line>=13&&line<22) {
          const pattern=dx%20<10?star:tree,idx=((x+200+5)%10)-1;
          if(pattern[line-13]?.[idx]==='1') color=pattern===tree?green:cream;
          else if(dx%10===5 && line===16)color=gold;
        }
        if(line>=23&&line<=37) {
          color=green;
          if(!sleeve) {
            const item=chart.levels[x+29];
            if(item && Math.abs(30-line)<item[0] && item[1]!==-1) color=colors[item[1]];
            if(pos>=0&&Math.round(pos*58)===x+29)color='#fffced';
          } else if(((dx+line)%5)===1)color=cream;
        }
        if(line>38&&line<50){
          const pattern=Math.floor((x+95)/10)%2?star:heart;
          if(pattern[line-41]?.[((x+105)%10)-1]==='1')color=cream;
          else if(dx%5===0 && line===48)color=gold;
        }
        if(line>=58&&sleeve)color=dark;
        g.fillStyle=color;g.fillRect(col-3.6,row-4,7.2,8.2);
        stitch(col,row,'#39101e56');stitch(col,row-.9,'#fff5da38',.78);
      }
    }
    g.lineWidth=21;g.strokeStyle=green;g.beginPath();g.ellipse(520,0,87,60,0,0,Math.PI);g.stroke();
    g.lineWidth=3;g.setLineDash([3,4]);g.strokeStyle=mint;g.stroke();g.setLineDash([]);
    for(const s of [-1,1]) {
      g.save();g.translate(520+369*s,342);g.rotate(s*.75);g.fillStyle=green;
      g.fillRect(-76,-31,152,40);
      for(let k=-72;k<=72;k+=7){g.fillStyle='#347a60';g.fillRect(k,-30,3.5,40);}
      g.restore();
    }
    g.restore();
    const lamps=chart.bulbs;
    for(const [j,[part,on]] of lamps.entries()) {
      const x=317+406*part,y=325;
      g.fillStyle='#173a2d';g.fillRect(x-7,y-11,14,12);
      g.save();
      g.fillStyle=on?[gold,'#ff91aa','#89fcdf','#a2c8ff'][j%4]:'#773436';
      g.strokeStyle='#602425';g.lineWidth=2.5;
      if(on) {g.shadowColor=g.fillStyle;g.shadowBlur=pos>=0&&Math.abs(pos-part)<.08?42:14;}
      g.beginPath();g.ellipse(x,y+9,10,14,0,0,2*Math.PI);g.fill();g.stroke();
      if(on){g.fillStyle='#fffce7';g.beginPath();g.ellipse(x-3,y+4,2.6,5,.3,0,2*Math.PI);g.fill();}
      g.restore();
    }
    for(const [x,y,r] of [[182,112,24],[810,56,16],[921,173,22],[108,413,12],[799,466,25],[246,493,15],[53,222,20],[994,328,12]]) {
      g.save();g.translate(x,y);g.strokeStyle=(y%2?gold:cream);g.lineWidth=4;
      for(let k=0;k<4;k++) {g.rotate(Math.PI/4);g.beginPath();g.moveTo(0,-r);g.lineTo(0,r);g.stroke();}
      g.restore();
    }
  }
  // The gift is a real, self-contained audio player. Only WAV bytes and
  // numeric stitch instructions travel with it. No names, logs or URLs.
  function card(bytes,chart,zh) {
    let bin='';for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
    const title=zh?'会说话的毛衣':'The sweater that talks';
    const play=zh?'播放语音':'Play message',pause=zh?'暂停':'Pause';
    return '<!doctype html><html lang="'+(zh?'zh-CN':'en')+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; media-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'" +'"><title>'+title+
      '</title><style>*{box-sizing:border-box}body{min-height:100svh;margin:0;display:grid;place-items:center;text-align:center;background:#113e34;color:#fff0c8;font:18px system-ui;padding:25px}main{width:min(94vw,780px)}canvas{width:100%;margin:16px 0;display:block}h1{font:italic 700 clamp(37px,6vw,64px) Georgia,serif;margin:12px 0}button{display:block;margin:20px auto;padding:14px 30px;border:none;background:#ffc34e;color:#312016;font:700 18px system-ui;border-radius:50px;cursor:pointer}small{display:block;letter-spacing:.12em;font-size:12px;margin:16px 0}input{width:min(85%,440px);accent-color:#fa8350}</style>'+
      '<main><small>D A R N T A P E　 ✳　 '+(zh?'有声贺卡':'A VOICE IN EVERY STITCH')+'</small><h1>'+title+
      '</h1><canvas id="cloth" width="1040" height="540"></canvas><audio id="note" preload="metadata" src="data:audio/wav;base64,'+btoa(bin)+'"></audio>'+
      '<button id="player">▶ '+play+'</button><input type="range" id="where" min="0" max="1000" value="0" aria-label="Seek">'+
      '<small>'+(zh?'织在胸口的，是这段录音的声波。':'THE STRIPE IS THE WAVEFORM YOU HEAR.')+'</small></main><script>'+
      knit.toString()+';const chart='+JSON.stringify(chart)+';const c=document.getElementById("cloth"),a=document.getElementById("note"),b=document.getElementById("player"),s=document.getElementById("where");knit(c,chart);'+
      'b.onclick=()=>a.paused?a.play():a.pause();a.onplay=()=>b.textContent="Ⅱ '+pause+'";a.onpause=()=>b.textContent="▶ '+play+'";'+
      'a.ontimeupdate=()=>{s.value=1000*a.currentTime/a.duration;knit(c,chart,a.currentTime/a.duration)};s.oninput=()=>{if(a.duration)a.currentTime=s.value*a.duration/1000};<\/script></html>';
  }
  root.Sweater=Object.freeze({design,knit,card});
})(globalThis);
