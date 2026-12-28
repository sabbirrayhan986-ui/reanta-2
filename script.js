(() => {
"use strict";
const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d", { alpha:false });
const statusEl = document.getElementById("status");
const replayBtn = document.getElementById("replay");
const recordBtn = document.getElementById("record");
const stopBtn = document.getElementById("stop");
const W=540,H=960,DURATION=17930;
const photo=new Image(); photo.decoding="async";
photo.src=new URL("./assets/portrait.webp",document.baseURI).href;

let started=performance.now(), raf=0, ready=false;
let heart=[], garden=[], butterflies=[], swirl=[], portrait=[];
let recorder=null, chunks=[], recording=false;
const rand=(a,b)=>a+Math.random()*(b-a);
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;

function heartXY(t,scale=1){
  const x=16*Math.pow(Math.sin(t),3);
  const y=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t);
  return {x:W/2+x*8.8*scale,y:390-y*8.8*scale};
}
function makeHeart(){
  heart=[];
  for(let i=0;i<1050;i++){
    const t=rand(0,TAU), r=i<700?rand(.90,1.06):Math.sqrt(Math.random())*.88;
    const p=heartXY(t,r);
    heart.push({x:p.x+rand(-3,3),y:p.y+rand(-3,3),
      sx:rand(-30,W+30),sy:rand(120,900),size:rand(2.0,5.2),
      hue:[rand(315,355),rand(265,300),rand(35,58),rand(185,210)][i%4],
      phase:rand(0,TAU),delay:rand(0,.38)});
  }
}
function makeGarden(){
  garden=[];
  const colors=[330,345,5,18,275,292,305,42,52,185,205];
  // Dense flower carpet, distant blooms small and foreground blooms larger.
  for(let i=0;i<1450;i++){
    const depth=Math.pow(Math.random(),1.55);
    const y=420+depth*560;
    const size=1.8+depth*rand(2,12);
    garden.push({x:rand(-18,W+18),y,size,depth,
      hue:colors[Math.floor(rand(0,colors.length))],phase:rand(0,TAU),
      stem:rand(15,70)*depth,kind:Math.floor(rand(0,4)),sway:rand(1,7)});
  }
  // Larger hero flowers in the foreground, similar to the reference garden close-up.
  for(let i=0;i<38;i++){
    garden.push({x:rand(-15,W+15),y:rand(700,1010),size:rand(13,28),
      depth:rand(.85,1.2),hue:colors[Math.floor(rand(0,colors.length))],
      phase:rand(0,TAU),stem:rand(25,80),kind:Math.floor(rand(0,4)),sway:rand(2,8),hero:true});
  }
  butterflies=Array.from({length:18},()=>({
    x:rand(20,W-20),y:rand(120,650),size:rand(9,18),
    hue:[185,205,275,315,335,45][Math.floor(rand(0,6))],
    phase:rand(0,TAU),speed:rand(.65,1.3),drift:rand(20,70)
  }));
}
function makeSwirl(){
  swirl=[];
  for(let i=0;i<3000;i++){
    const a=rand(0,TAU),r=rand(30,390);
    swirl.push({a,r,spin:rand(.7,1.7)*(Math.random()<.5?-1:1),
      hue:rand(275,355),size:rand(.8,3.2),phase:rand(0,TAU),seed:rand(0,100)});
  }
}
function isBackground(r,g,b){
  const max=Math.max(r,g,b), min=Math.min(r,g,b), sat=max===0?0:(max-min)/max;
  const bright=(r*.2126+g*.7152+b*.0722)/255;
  // Remove the pale blue sky and green foliage, while retaining dark hair,
  // warm skin, black scarf and orange clothing.
  const paleBlue=(b>r*1.08 && b>g*.98 && bright>.40);
  const foliage=(g>r*1.10 && g>b*.92 && bright>.18 && sat>.12);
  const nearWhite=bright>.86 && sat<.18;
  return paleBlue || foliage || nearWhite;
}
function makePortrait(){
  const off=document.createElement("canvas");
  const sw=220,sh=208; off.width=sw;off.height=sh;
  const o=off.getContext("2d",{willReadFrequently:true});
  // Preserve the full supplied photo composition, with a gentle crop to the subject.
  const scale=Math.max(sw/photo.naturalWidth,sh/photo.naturalHeight);
  const dw=photo.naturalWidth*scale,dh=photo.naturalHeight*scale;
  o.drawImage(photo,(sw-dw)/2,(sh-dh)/2,dw,dh);
  const data=o.getImageData(0,0,sw,sh).data;
  portrait=[];
  const step=2;
  for(let y=0;y<sh;y+=step) for(let x=0;x<sw;x+=step){
    const k=(y*sw+x)*4,r=data[k],g=data[k+1],b=data[k+2];
    if(isBackground(r,g,b)) continue;
    const lum=(r*.2126+g*.7152+b*.0722)/255;
    // Slightly increase saturation while preserving the source colour.
    const avg=(r+g+b)/3,boost=1.12;
    const cr=Math.round(clamp((avg+(r-avg)*boost)/255)*255);
    const cg=Math.round(clamp((avg+(g-avg)*boost)/255)*255);
    const cb=Math.round(clamp((avg+(b-avg)*boost)/255)*255);
    // Vertical portrait placement: head and shoulders remain comfortably visible.
    const tx=75+x/sw*390,ty=315+y/sh*370;
    const a=rand(0,TAU),d=rand(250,510);
    portrait.push({x:tx,y:ty,sx:W/2+Math.cos(a)*d,sy:H*.50+Math.sin(a)*d,
      r:cr,g:cg,b:cb,lum,size:rand(1.35,2.55),phase:rand(0,TAU),delay:rand(0,.32)});
  }
}
function flower(x,y,size,hue,alpha=1,rot=0,style=0){
  ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.globalAlpha=alpha;
  const n=style===1?8:style===2?6:5;
  const petal=size*(style===1?.48:.38);
  for(let j=0;j<n;j++){
    const a=j*TAU/n;
    ctx.save();ctx.rotate(a);
    const grad=ctx.createLinearGradient(0,-size*1.1,0,size*.12);
    grad.addColorStop(0,`hsla(${hue+7},98%,86%,1)`);
    grad.addColorStop(.55,`hsla(${hue},94%,67%,1)`);
    grad.addColorStop(1,`hsla(${hue-8},88%,48%,1)`);
    ctx.fillStyle=grad;ctx.shadowColor=`hsla(${hue},100%,70%,.7)`;
    ctx.shadowBlur=Math.max(1,size*.8);
    ctx.beginPath();
    ctx.ellipse(0,-size*.66,petal,size*(style===1?.70:.82),0,0,TAU);
    ctx.fill();ctx.restore();
  }
  const center=ctx.createRadialGradient(-size*.08,-size*.08,0,0,0,size*.34);
  center.addColorStop(0,"#fff9d2");center.addColorStop(.6,"#ffd66d");center.addColorStop(1,"#c77c32");
  ctx.fillStyle=center;ctx.shadowColor="#ffe49a";ctx.shadowBlur=size*.7;
  ctx.beginPath();ctx.arc(0,0,size*.25,0,TAU);ctx.fill();ctx.restore();
}
function clearBackground(time,kind="night"){
  const g=ctx.createRadialGradient(W*.5,H*.46,25,W*.5,H*.52,H*.78);
  g.addColorStop(0,kind==="garden"?"#22152c":"#160b20");
  g.addColorStop(.55,"#090713");g.addColorStop(1,"#010107");
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let i=0;i<115;i++){
    const x=(i*83.13+Math.sin(time*.0005+i)*24+W)%W;
    const y=(i*139.7+Math.cos(time*.0004+i*2)*30+H)%H;
    const a=.14+.32*(.5+.5*Math.sin(time*.002+i));
    ctx.fillStyle=`rgba(255,205,241,${a})`;
    ctx.beginPath();ctx.arc(x,y,rand(.45,1.35),0,TAU);ctx.fill();
  }
}
function drawHeart(elapsed,time){
  const p=smooth(elapsed/1700);
  // subtle heart-shaped halo behind the flower outline
  const halo=ctx.createRadialGradient(W/2,390,15,W/2,390,245);
  halo.addColorStop(0,"rgba(255,75,180,.16)");halo.addColorStop(1,"rgba(255,50,180,0)");
  ctx.fillStyle=halo;ctx.fillRect(80,150,380,500);
  heart.forEach(f=>{
    const q=smooth((p-f.delay)/(1-f.delay));
    const pulse=1+.035*Math.sin(time*.003+f.phase);
    flower(mix(f.sx,f.x,q),mix(f.sy,f.y,q),f.size*pulse,f.hue,.95,Math.sin(time*.001+f.phase)*.18,Math.floor(f.phase)%3);
  });
  // a few loose flowers drift around the heart
  for(let i=0;i<85;i++){
    const a=i*2.399+time*.00018,r=rand(175,255);
    flower(W/2+Math.cos(a)*r,390+Math.sin(a)*r,rand(1.3,3.0),rand(275,355),.65, a,0);
  }
}
function drawGarden(elapsed,time){
  const t=smooth((elapsed-1700)/2200);
  // Camera slowly travels forward through layered flower beds.
  ctx.save();
  const zoom=1+.12*t;
  ctx.translate(W/2,H*.67);ctx.scale(zoom,zoom);ctx.translate(-W/2,-H*.67);
  const sky=ctx.createLinearGradient(0,0,0,570);
  sky.addColorStop(0,"#080711");sky.addColorStop(.58,"#1b1028");sky.addColorStop(1,"#392039");
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,650);
  // distant glowing horizon and flower field
  const horizon=ctx.createRadialGradient(W*.5,520,8,W*.5,520,340);
  horizon.addColorStop(0,"rgba(255,184,220,.22)");horizon.addColorStop(1,"rgba(255,100,180,0)");
  ctx.fillStyle=horizon;ctx.fillRect(0,250,W,500);
  ctx.fillStyle="#101322";ctx.beginPath();ctx.moveTo(0,520);
  ctx.quadraticCurveTo(130,450,260,520);ctx.quadraticCurveTo(410,440,540,510);
  ctx.lineTo(540,960);ctx.lineTo(0,960);ctx.fill();
  // stems, leaves and blooms
  garden.forEach(f=>{
    const sway=Math.sin(time*.0015+f.phase)*f.sway;
    const x=f.x+sway, y=f.y;
    const top=y-f.stem;
    if(f.depth>.34){
      ctx.strokeStyle=`rgba(64,133,77,${.24+.45*f.depth})`;
      ctx.lineWidth=Math.max(.6,f.depth*1.4);
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x-sway, y-f.stem*.5,x,top);ctx.stroke();
      if(f.depth>.55){
        ctx.fillStyle="rgba(66,144,83,.62)";
        ctx.beginPath();ctx.ellipse(x+8,y-f.stem*.38,9*f.depth,3.2*f.depth,-.45,0,TAU);ctx.fill();
      }
    }
    const bloom=smooth((elapsed-1800)/900);
    flower(x,top,f.size*(.25+.75*bloom),f.hue,.9*f.depth,Math.sin(time*.001+f.phase)*.08,f.kind);
  });
  // Large close-up blooms in foreground.
  garden.filter(f=>f.hero).forEach(f=>{
    const sway=Math.sin(time*.0012+f.phase)*5;
    flower(f.x+sway,f.y-f.stem,f.size,f.hue,.96,Math.sin(time*.0008+f.phase)*.1,f.kind);
  });
  ctx.restore();
  if(elapsed>5200) drawButterflies(time,smooth((elapsed-5200)/500));
}
function drawButterflies(time,opacity=1){
  butterflies.forEach(b=>{
    const x=b.x+Math.sin(time*.001*b.speed+b.phase)*b.drift;
    const y=b.y+Math.cos(time*.0011*b.speed+b.phase)*b.drift*.6;
    const flap=.25+.75*Math.abs(Math.sin(time*.014+b.phase));
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(time*.001+b.phase)*.32);ctx.globalAlpha=opacity*.9;
    const col=`hsla(${b.hue},100%,70%,.9)`;
    ctx.shadowColor=col;ctx.shadowBlur=18;ctx.fillStyle=col;
    ctx.beginPath();ctx.ellipse(-b.size*.55,0,b.size*.58,b.size*.92*flap,-.55,0,TAU);ctx.fill();
    ctx.beginPath();ctx.ellipse(b.size*.55,0,b.size*.58,b.size*.92*flap,.55,0,TAU);ctx.fill();
    ctx.strokeStyle="rgba(255,240,255,.85)";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,-b.size*.4);ctx.lineTo(0,b.size*.55);ctx.stroke();
    ctx.restore();
  });
}
function drawSwirl(elapsed,time){
  const p=smooth((elapsed-7900)/2900);
  const cx=W/2,cy=H*.50;
  // Flower field dissolves into a thick, moving spiral of petals.
  swirl.forEach((f,i)=>{
    const a=f.a+time*.0008*f.spin;
    const radius=f.r*(.55+.45*Math.sin(time*.0006+f.seed))+p*25;
    const x=cx+Math.cos(a)*radius*.75;
    const y=cy+Math.sin(a)*radius*1.08;
    const alpha=.28+.65*p;
    flower(x,y,f.size,f.hue,alpha,a,0);
  });
  const glow=ctx.createRadialGradient(cx,cy,3,cx,cy,270);
  glow.addColorStop(0,`rgba(255,210,244,${.32+.42*p})`);
  glow.addColorStop(.25,`rgba(255,112,205,${.20+.22*p})`);
  glow.addColorStop(1,"rgba(50,12,60,0)");
  ctx.fillStyle=glow;ctx.fillRect(0,180,W,600);
  // Bright central flash grows just before portrait reveal.
  const flash=smooth((elapsed-9900)/800);
  if(flash>0){ctx.fillStyle=`rgba(255,228,248,${flash*.55})`;ctx.fillRect(0,0,W,H);}
}
function drawPortrait(elapsed,time){
  const reveal=smooth((elapsed-10800)/3000);
  const breathe=1+.012*Math.sin(time*.0014);
  ctx.save();ctx.translate(W/2,H*.51);ctx.scale(breathe,breathe);ctx.translate(-W/2,-H*.51);
  portrait.forEach(f=>{
    const q=smooth((reveal-f.delay)/(1-f.delay));
    const x=mix(f.sx,f.x,q),y=mix(f.sy,f.y,q);
    const twinkle=.82+.18*Math.sin(time*.0022+f.phase);
    const alpha=(.18+.82*q)*twinkle;
    const size=f.size*(.68+.32*q);
    // Three tiny petals per sample make a floral mosaic in the original pixel colour.
    ctx.save();ctx.globalAlpha=alpha;
    for(let j=0;j<3;j++){
      const a=f.phase+j*TAU/3+time*.00022;
      ctx.beginPath();
      ctx.ellipse(x+Math.cos(a)*size*.38,y+Math.sin(a)*size*.38,size*.34,size*.70,a,0,TAU);
      ctx.fillStyle=`rgb(${f.r},${f.g},${f.b})`;
      ctx.shadowColor=`rgb(${f.r},${f.g},${f.b})`;ctx.shadowBlur=1.8;
      ctx.fill();
    }
    ctx.beginPath();ctx.arc(x,y,size*.2,0,TAU);
    ctx.fillStyle=`rgb(${Math.min(255,f.r+38)},${Math.min(255,f.g+32)},${Math.min(255,f.b+28)})`;ctx.fill();
    ctx.restore();
  });
  ctx.restore();
  // butterflies and drifting petals frame the finished portrait
  drawButterflies(time,.72);
  for(let i=0;i<105;i++){
    const a=i*2.399+time*.00028,r=rand(205,255);
    flower(W/2+Math.cos(a)*r,H*.52+Math.sin(a)*r,rand(1.1,2.5),rand(285,355),.48,a,0);
  }
}
function frame(now){
  const elapsed=(now-started)%DURATION;
  clearBackground(now,elapsed>1700&&elapsed<7900?"garden":"night");
  if(elapsed<1700){statusEl.textContent="01 / FLOWER HEART";drawHeart(elapsed,now);}
  else if(elapsed<7900){statusEl.textContent="02 / CINEMATIC FLOWER GARDEN";drawGarden(elapsed,now);}
  else if(elapsed<10800){statusEl.textContent="03 / PETAL PARTICLE TRANSFORMATION";drawSwirl(elapsed,now);}
  else {statusEl.textContent="04 / YOUR GF’S FLOWER PORTRAIT";drawPortrait(elapsed,now);}
  raf=requestAnimationFrame(frame);
}
function begin(){
  if(!ready)return;
  makeHeart();makeGarden();makeSwirl();makePortrait();
  started=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
}
photo.onload=()=>{ready=true;statusEl.textContent="Ready — press Replay";begin();};
photo.onerror=()=>{statusEl.textContent="IMAGE ERROR: assets/portrait.webp not found";};
replayBtn.addEventListener("click",begin);
recordBtn.addEventListener("click",()=>{
  if(!canvas.captureStream||!window.MediaRecorder){alert("Please use the latest Chrome or Edge.");return;}
  const stream=canvas.captureStream(30);
  const mime=MediaRecorder.isTypeSupported("video/webm;codecs=vp9")?"video/webm;codecs=vp9":"video/webm";
  chunks=[];recorder=new MediaRecorder(stream,{mimeType:mime});
  recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{
    const blob=new Blob(chunks,{type:"video/webm"}),url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="blooming-memories-gf-portrait.webm";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2500);
    recordBtn.disabled=false;stopBtn.disabled=true;recording=false;
    statusEl.textContent="VIDEO SAVED";
  };
  recorder.start();recording=true;recordBtn.disabled=true;stopBtn.disabled=false;
  statusEl.textContent="RECORDING — click Stop when finished";
});
stopBtn.addEventListener("click",()=>{if(recording&&recorder&&recorder.state!=="inactive")recorder.stop();});
})();