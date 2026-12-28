const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d", { alpha: false });
const statusEl = document.getElementById("status");
const replayBtn = document.getElementById("replay");
const recordBtn = document.getElementById("record");
const stopBtn = document.getElementById("stop");

const photo = new Image();
photo.decoding = "async";
photo.src = new URL("./assets/portrait.webp", document.baseURI).href;

const W = 540, H = 960;
canvas.width = W; canvas.height = H;

const DURATION = 18000;
const HEART_START = 0, HEART_END = 3000;
const GARDEN_START = 3000, GARDEN_END = 7600;
const SWIRL_START = 7600, SWIRL_END = 10800;
const PORTRAIT_START = 10800, PORTRAIT_FULL = 13900;
const PORTRAIT_END = DURATION;

let startAt = performance.now(), raf = 0;
let heartFlowers = [], gardenFlowers = [], portraitFlowers = [], butterflies = [];
let recorder = null, chunks = [], recording = false;

const rand = (a,b) => a + Math.random()*(b-a);
const clamp = v => Math.max(0, Math.min(1,v));
const smooth = v => { v=clamp(v); return v*v*(3-2*v); };
const mix = (a,b,t) => a+(b-a)*t;

function heartXY(t, scale=1) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t);
  return { x: W/2 + x*8.2*scale, y: 390 - y*8.2*scale };
}

function makeHeart() {
  heartFlowers = [];
  for (let i=0; i<520; i++) {
    const t = Math.random()*Math.PI*2;
    const p = heartXY(t, rand(.92,1.06));
    heartFlowers.push({
      x:p.x+rand(-5,5), y:p.y+rand(-5,5),
      sx:W/2+rand(-240,240), sy:rand(110,850),
      size:rand(2.0,5.0), hue:rand(285,355), phase:rand(0,Math.PI*2),
      delay:rand(0,.42)
    });
  }
  // A few inner flowers create a dense, clearly readable heart silhouette.
  for (let i=0; i<190; i++) {
    const t=Math.random()*Math.PI*2, r=Math.sqrt(Math.random())*.78;
    const p=heartXY(t,r);
    heartFlowers.push({
      x:p.x, y:p.y, sx:W/2+rand(-260,260), sy:rand(100,860),
      size:rand(1.5,3.8), hue:rand(285,355), phase:rand(0,6.28), delay:rand(0,.5)
    });
  }
}

function makeGarden() {
  gardenFlowers = [];
  const palettes = [
    [320,345,8], [265,285,310], [42,55,65], [185,200,220], [335,5,25]
  ];
  for (let i=0; i<230; i++) {
    const x=rand(-20,W+20), y=rand(360,990);
    const palette=palettes[Math.floor(Math.random()*palettes.length)];
    gardenFlowers.push({
      x,y,size:rand(5,15),hue:palette[Math.floor(Math.random()*palette.length)],
      depth:rand(.45,1), stem:rand(25,100), phase:rand(0,6.28),
      bloom:rand(0,1), leaf:Math.random()>.28
    });
  }
  butterflies = Array.from({length:11},(_,i)=>({
    x:rand(40,W-40), y:rand(260,790), r:rand(9,17),
    hue:rand(285,345), phase:rand(0,6.28), speed:rand(.5,1.15),
    drift:rand(18,55)
  }));
}

function cropPhotoToCanvas() {
  const off=document.createElement("canvas");
  const ow=180, oh=225;
  off.width=ow; off.height=oh;
  const o=off.getContext("2d",{willReadFrequently:true});
  const sw=photo.naturalHeight*(ow/oh);
  const sx=(photo.naturalWidth-sw)/2;
  o.drawImage(photo,sx,0,sw,photo.naturalHeight,0,0,ow,oh);
  const data=o.getImageData(0,0,ow,oh).data;
  portraitFlowers=[];
  const step=2;
  for(let y=0;y<oh;y+=step) for(let x=0;x<ow;x+=step) {
    const k=(y*ow+x)*4;
    const r=data[k],g=data[k+1],b=data[k+2];
    const lum=(r*.2126+g*.7152+b*.0722)/255;
    // Face and hair detail is preserved by sampling every small block.
    const px=75+(x/ow)*390;
    const py=265+(y/oh)*485;
    const a=rand(0,Math.PI*2);
    const d=rand(180,430);
    portraitFlowers.push({
      x:px+rand(-1.2,1.2), y:py+rand(-1.2,1.2),
      sx:W/2+Math.cos(a)*d, sy:H/2+Math.sin(a)*d,
      r,g,b, lum, size:rand(1.4,3.0), phase:rand(0,6.28),
      delay:rand(0,.34)
    });
  }
}

function drawFlower(x,y,size,hue,alpha=1,rotation=0) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(rotation);
  ctx.globalAlpha=alpha;
  const petals=5;
  for(let i=0;i<petals;i++) {
    const a=(Math.PI*2*i)/petals;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0,-size*.72,size*.34,size*.72,0,0,Math.PI*2);
    ctx.fillStyle=`hsl(${hue+rand(-8,8)} 92% 69%)`;
    ctx.shadowColor=`hsla(${hue},100%,70%,.75)`;
    ctx.shadowBlur=size*1.2;
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0,0,size*.24,0,Math.PI*2);
  ctx.fillStyle="#ffe59a";
  ctx.shadowColor="#ffd66d"; ctx.shadowBlur=size;
  ctx.fill();
  ctx.restore();
}

function background(time, garden=false) {
  const g=ctx.createRadialGradient(W*.5,H*.45,20,W*.5,H*.5,H*.8);
  g.addColorStop(0,garden?"#21102b":"#12091c");
  g.addColorStop(.55,"#090612"); g.addColorStop(1,"#020207");
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  // drifting tiny firefly lights
  for(let i=0;i<95;i++) {
    const x=(i*79.7+Math.sin(time*.0005+i)*32)%W;
    const y=(i*131.3+Math.cos(time*.0004+i*2)*42)%H;
    const a=.12+.2*(.5+.5*Math.sin(time*.002+i));
    ctx.fillStyle=`rgba(255,190,238,${a})`;
    ctx.beginPath(); ctx.arc(x,y,rand(.5,1.4),0,Math.PI*2); ctx.fill();
  }
}

function drawHeart(t,time) {
  const p=smooth(t/HEART_END);
  const pulse=1+.025*Math.sin(time*.003);
  heartFlowers.forEach(f=>{
    const q=smooth((p-f.delay)/(1-f.delay));
    const x=mix(f.sx,f.x,q), y=mix(f.sy,f.y,q);
    drawFlower(x,y,f.size*pulse,f.hue,.9,Math.sin(time*.001+f.phase)*.2);
  });
  // Heart-shaped soft halo.
  ctx.save(); ctx.globalCompositeOperation="screen";
  const glow=ctx.createRadialGradient(W/2,390,20,W/2,390,190);
  glow.addColorStop(0,"rgba(255,90,190,.10)");
  glow.addColorStop(1,"rgba(255,70,190,0)");
  ctx.fillStyle=glow; ctx.fillRect(0,170,W,450); ctx.restore();
}

function drawGarden(t,time) {
  const p=smooth((t-GARDEN_START)/(GARDEN_END-GARDEN_START));
  // lush dark ground and softly lit distant flower rows
  const floor=ctx.createLinearGradient(0,420,0,H);
  floor.addColorStop(0,"rgba(30,14,42,.05)");
  floor.addColorStop(1,"rgba(12,27,20,.9)");
  ctx.fillStyle=floor; ctx.fillRect(0,360,W,H-360);

  gardenFlowers.forEach((f,i)=>{
    const sway=Math.sin(time*.0014+f.phase)*4*f.depth;
    const y=f.y+(1-p)*110;
    const stemTop=y-f.stem*f.depth;
    ctx.strokeStyle=`rgba(73,150,91,${.25+.45*f.depth})`;
    ctx.lineWidth=1.2*f.depth;
    ctx.beginPath(); ctx.moveTo(f.x,y); ctx.quadraticCurveTo(f.x+sway, y-f.stem*.55, f.x+sway,stemTop); ctx.stroke();
    if(f.leaf) {
      ctx.fillStyle="rgba(65,139,82,.72)";
      ctx.beginPath(); ctx.ellipse(f.x+sway+8, y-f.stem*.38, 8*f.depth,3*f.depth,-.45,0,Math.PI*2); ctx.fill();
    }
    const bloom=ease((p-.08-f.bloom*.25)/.65);
    drawFlower(f.x+sway,stemTop,f.size*f.depth*bloom,f.hue,.95*bloom,time*.0004+f.phase);
  });

  butterflies.forEach((b,i)=>{
    const x=b.x+Math.sin(time*.001*b.speed+b.phase)*b.drift;
    const y=b.y+Math.cos(time*.0012*b.speed+b.phase)*b.drift*.65;
    const flap=Math.abs(Math.sin(time*.012+b.phase))*b.r;
    ctx.save(); ctx.translate(x,y); ctx.rotate(Math.sin(time*.001+b.phase)*.35);
    ctx.globalAlpha=.82;
    ctx.fillStyle=`hsla(${b.hue},95%,72%,.85)`;
    ctx.shadowColor=`hsl(${b.hue},100%,70%)`; ctx.shadowBlur=13;
    ctx.beginPath(); ctx.ellipse(-flap*.55,0,flap*.55,b.r*.52,-.45,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(flap*.55,0,flap*.55,b.r*.52,.45,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle="rgba(255,235,255,.8)"; ctx.beginPath(); ctx.moveTo(0,-4); ctx.lineTo(0,5); ctx.stroke();
    ctx.restore();
  });
}

function drawSwirl(t,time) {
  const p=smooth((t-SWIRL_START)/(SWIRL_END-SWIRL_START));
  // Garden flowers lift into a spiral of petals.
  for(let i=0;i<1250;i++) {
    const seed=i*12.9898;
    const a=seed+time*.0014*(i%2?1:-1);
    const radius=35+(i%97)*2.15+(1-p)*130;
    const x=W/2+Math.cos(a)*radius*.72;
    const y=H*.48+Math.sin(a)*radius*1.15;
    const hue=285+(i%75);
    drawFlower(x,y,1.1+(i%4)*.55,hue,.25+.6*p,a);
  }
  // bright central vortex
  const glow=ctx.createRadialGradient(W/2,H*.48,2,W/2,H*.48,250);
  glow.addColorStop(0,`rgba(255,185,238,${.22+.22*p})`);
  glow.addColorStop(.35,"rgba(208,90,220,.12)");
  glow.addColorStop(1,"rgba(0,0,0,0)");
  ctx.fillStyle=glow; ctx.fillRect(0,180,W,560);
}

function drawPortrait(t,time) {
  const p=smooth((t-PORTRAIT_START)/(PORTRAIT_FULL-PORTRAIT_START));
  const zoom=1+.035*Math.sin(time*.0014);
  ctx.save(); ctx.translate(W/2,H*.51); ctx.scale(zoom,zoom); ctx.translate(-W/2,-H*.51);
  // flower petals inherit sampled colours from the girlfriend's actual photo
  portraitFlowers.forEach((f,i)=>{
    const q=smooth((p-f.delay)/(1-f.delay));
    const x=mix(f.sx,f.x,q), y=mix(f.sy,f.y,q);
    const shimmer=.82+.18*Math.sin(time*.002+f.phase);
    const alpha=(.25+.75*q)*shimmer;
    const hueShift=Math.sin(f.phase)*5;
    const hueColor=`rgb(${f.r},${f.g},${f.b})`;
    ctx.save(); ctx.globalAlpha=alpha;
    const size=f.size*(.78+.22*q);
    // Tiny clustered petals create a floral mosaic rather than a flat pixel image.
    for(let j=0;j<3;j++) {
      const a=f.phase+j*2.094+time*.00025;
      ctx.beginPath();
      ctx.ellipse(x+Math.cos(a)*size*.45,y+Math.sin(a)*size*.45,size*.36,size*.7,a,0,Math.PI*2);
      ctx.fillStyle=hueColor;
      ctx.shadowColor=hueColor; ctx.shadowBlur=1.8;
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(x,y,size*.22,0,Math.PI*2);
    ctx.fillStyle=`rgba(${Math.min(255,f.r+45)},${Math.min(255,f.g+35)},${Math.min(255,f.b+25)},${alpha})`;
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

function frame(now) {
  const elapsed=(now-startAt)%DURATION;
  background(now,elapsed>=GARDEN_START&&elapsed<GARDEN_END);
  if(elapsed<HEART_END) {
    statusEl.textContent="01 / FLOWER HEART";
    drawHeart(elapsed,now);
  } else if(elapsed<GARDEN_END) {
    statusEl.textContent="02 / MAGICAL FLOWER GARDEN";
    drawGarden(elapsed,now);
  } else if(elapsed<PORTRAIT_START) {
    statusEl.textContent="03 / FLOWER PETAL SWIRL";
    drawSwirl(elapsed,now);
  } else {
    statusEl.textContent="04 / YOUR FLOWER PORTRAIT";
    // keep a few drifting petals around the portrait
    drawPortrait(elapsed,now);
    for(let i=0;i<95;i++) {
      const a=i*2.4+now*.0005, r=rand(0,1);
      const x=W/2+Math.cos(a)*(220+r*35), y=H*.5+Math.sin(a)*(330+r*25);
      drawFlower(x,y,rand(1.2,2.5),rand(285,350),.45,a);
    }
  }
  raf=requestAnimationFrame(frame);
}

function start() {
  makeHeart(); makeGarden(); cropPhotoToCanvas();
  startAt=performance.now();
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(frame);
}
photo.onload=()=>{ start(); };
photo.onerror=()=>{ statusEl.textContent="Could not load assets/portrait.webp"; };
replayBtn.addEventListener("click",start);

recordBtn.addEventListener("click",()=>{
  if(!canvas.captureStream||!window.MediaRecorder) {
    alert("Use the latest Chrome or Edge to record this animation."); return;
  }
  const stream=canvas.captureStream(30);
  const mime=MediaRecorder.isTypeSupported("video/webm;codecs=vp9")?"video/webm;codecs=vp9":"video/webm";
  chunks=[];
  recorder=new MediaRecorder(stream,{mimeType:mime});
  recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{
    const blob=new Blob(chunks,{type:"video/webm"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=url; a.download="flower-particle-gf-portrait.webm"; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
    recordBtn.disabled=false; stopBtn.disabled=true; recording=false;
    statusEl.textContent="VIDEO SAVED";
  };
  recorder.start(); recording=true; recordBtn.disabled=true; stopBtn.disabled=false;
  statusEl.textContent="RECORDING — stop when ready";
});
stopBtn.addEventListener("click",()=>{if(recording&&recorder&&recorder.state!=="inactive")recorder.stop();});
