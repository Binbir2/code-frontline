/* C++交火 v1.29 · 首次启动开场序列
   A 段：内嵌的 Full Stack 展示动画（iframe.srcdoc，纯本地资源）
   B 段：游戏宣传动画（canvas 2D，逐帧状态即时间，无外部依赖）
   两段共用一条时间线，v1.29 起可按 Esc / 点击「跳过」直接跳过；
   播放完成或被跳过后写入本地标记，下次启动不再播放。 */
(function(){
'use strict';

/* ============ B 段渲染器 ============ */
function makePromo(cvs){

const W=1920,H=1080,DUR=10.0;
const ctx=cvs.getContext('2d',{alpha:false});
const CY='#62E9FF', BL='#4B7BFF', RD='#FF3F5A', ICE='#E7F1FF', DIM='#7C93AE';
const MONO='"DejaVu Sans Mono",monospace';
const SANS='"Noto Sans CJK SC","Droid Sans Fallback",sans-serif';

const cl=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const eOut=(x)=>{const t=cl(x,0,1);return 1-Math.pow(1-t,3);};
const eInOut=(x)=>{const t=cl(x,0,1);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;};
function h32(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
function rgba(hex,a){const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}

/* ---------------- camera ---------------- */
function camAt(t){
  const pitch=lerp(Math.PI/2, 25*Math.PI/180, eInOut(sstep(1.25,2.75,t)));
  const yaw=lerp(0.0, 0.40, eInOut(sstep(1.15,4.80,t))) + 0.030*Math.max(0,t-4.8);
  let zoom=33+29*eInOut(sstep(1.25,6.3,t));
  zoom+=14*sstep(6.5,7.32,t);
  const cy=lerp(0,-1.6,eInOut(sstep(1.25,3.0,t)));
  return {pitch,yaw,zoom,cy};
}
function makeProj(cam){
  const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw),cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch);
  const cx=W/2, cyy=H*0.545;
  const P=(x,y,z)=>{
    const xr=x*cy-z*sy, zr=x*sy+z*cy;
    return [cx+xr*cam.zoom, cyy+(zr*sp-(y+cam.cy)*cp)*cam.zoom, zr];
  };
  P.nrm=(x,z)=>{const xr=x*cy-z*sy, zr=x*sy+z*cy;return zr;};
  P.depth=(x,z)=>x*sy+z*cy;
  return P;
}

/* ---------------- world ---------------- */
const FOX=12.5, FOZ=8.5;
const boxes=[];
function B(x,z,w,d,h,y0,c){boxes.push({x,z,w,d,h,y0:y0||0,c:c||'#1b3d59'});}
B(-3.2,-3.2,6.4,6.4,2.0,0);
for(const s of [[0,-1],[0,1],[-1,0],[1,0]]){
  const n=4;
  for(let i=0;i<n;i++){
    const hh=2.0*(1-(i+0.6)/n);
    if(s[1]!==0) B(-1.8, s[1]*(3.1+0.42+i*0.84), 3.6, 0.84, hh, 0);
    else B(s[0]*(3.1+0.42+i*0.84), -1.8, 0.84, 3.6, hh, 0);
  }
}
// perimeter curb
B(0,-FOZ+0.35,FOX*2,0.7,0.5,0); B(0,FOZ-0.35,FOX*2,0.7,0.5,0);
B(-FOX+0.35,0,0.7,FOZ*2,0.5,0); B(FOX-0.35,0,0.7,FOZ*2,0.5,0);
// rear towers for silhouette
B(-10.2,-6.2,3.0,3.0,3.3,0); B(10.2,-6.2,3.0,3.0,3.3,0);
B(-10.2,6.0,2.2,2.2,1.6,0); B(10.2,6.0,2.2,2.2,1.6,0);
// crates
const cr=[[-7.6,-4.6,1.35],[-9.1,-2.2,1.05],[7.8,-4.9,1.25],[9.2,2.0,1.05],[-6.8,4.6,1.15],[6.6,5.0,1.35],[-4.4,-6.6,0.95],[4.6,6.8,1.05],[-2.0,6.2,1.0],[2.4,-6.4,1.1]];
for(const c of cr) B(c[0],c[1],c[2],c[2],c[2]*0.9,0);

const units=[];
const redSpot=[[-9.6,-4.6],[-10.6,-1.8],[-9.8,1.0],[-10.8,3.6],[-8.6,5.6]];
const bluSpot=[[9.6,-4.6],[10.6,-1.6],[9.8,1.4],[10.8,3.8],[8.6,5.4]];
const redTgt=[[-3.4,-2.2],[-4.4,0.6],[-2.6,2.9],[-4.8,-3.6],[-1.9,0.4]];
const bluTgt=[[3.6,-1.8],[4.6,1.0],[2.8,3.1],[5.0,-3.4],[2.1,0.6]];
for(let i=0;i<5;i++){
  units.push({team:'r',from:redSpot[i],to:redTgt[i],drop:3.30+i*0.10,dash:4.30+i*0.08,seed:i});
  units.push({team:'b',from:bluSpot[i],to:bluTgt[i],drop:3.42+i*0.10,dash:4.38+i*0.08,seed:i+9});
}
const tracers=[];
for(let i=0;i<22;i++){
  const r=h32(i*3.3), r2=h32(i*7.7), r3=h32(i*11.3);
  tracers.push({t0:4.95+i*0.098, r, r2, r3, from:i%2?'b':'r'});
}
const sparks=[];
for(let i=0;i<26;i++) sparks.push({t0:5.02+i*0.082, x:(h32(i*5.1)-.5)*11, z:(h32(i*9.4)-.5)*6.6, r:h32(i*2.2)});

/* ---------------- static layers ---------------- */
let noise=null;
function makeNoise(){
  const n=document.createElement('canvas');n.width=n.height=256;const g=n.getContext('2d');
  const d=g.createImageData(256,256);
  for(let i=0;i<d.data.length;i+=4){const v=Math.floor(h32(i*0.13)*255);d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}
  g.putImageData(d,0,0);noise=n;
}
function grain(t){
  ctx.save();ctx.globalAlpha=0.05;ctx.globalCompositeOperation='overlay';
  const off=Math.floor(t*60)*11%256;
  for(let y=-off;y<H;y+=256)for(let x=-((off*3)%256);x<W;x+=256)ctx.drawImage(noise,x,y);
  ctx.restore();
}
function vignette(){
  const g=ctx.createRadialGradient(W/2,H*0.46,H*0.24,W/2,H*0.5,H*0.9);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,1,4,0.86)');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
}

/* ---------------- boxes ---------------- */
function drawBox(P,b,hf,alpha){
  const y1=(b.y0+b.h)*hf;
  if(y1<0.03) return;
  const x0=b.x-b.w/2,x1=b.x+b.w/2,z0=b.z-b.d/2,z1=b.z+b.d/2;
  const t00=P(x0,y1,z0),t10=P(x1,y1,z0),t11=P(x1,y1,z1),t01=P(x0,y1,z1);
  const b00=P(x0,b.y0*hf,z0),b10=P(x1,b.y0*hf,z0),b11=P(x1,b.y0*hf,z1),b01=P(x0,b.y0*hf,z1);
  // contact shadow on the deck
  const gsc=P(b.x,0,b.z);
  const srad=(b.w+b.d)*0.55*(P(1,0,0)[0]-P(0,0,0)[0]);
  const sg=ctx.createRadialGradient(gsc[0],gsc[1],0,gsc[0],gsc[1],srad);
  sg.addColorStop(0,'rgba(0,2,6,'+(0.55*alpha)+')');sg.addColorStop(1,'rgba(0,2,6,0)');
  ctx.fillStyle=sg;ctx.beginPath();ctx.ellipse(gsc[0],gsc[1],srad,srad*0.42,0,0,7);ctx.fill();

  const faces=[
    {q:[t10,t11,b11,b10],n:P.nrm(1,0),a:'#1F4C68',c:'#123243'},
    {q:[t01,t00,b00,b01],n:P.nrm(-1,0),a:'#152F41',c:'#0A1E2B'},
    {q:[t11,t01,b01,b11],n:P.nrm(0,1),a:'#255C7B',c:'#142F41'},
    {q:[t00,t10,b10,b00],n:P.nrm(0,-1),a:'#1A3C51',c:'#0D2432'}
  ];
  for(const f of faces){
    if(f.n<=0.002) continue;
    const sh=cl(0.62+f.n*0.5,0,1);
    ctx.beginPath();ctx.moveTo(f.q[0][0],f.q[0][1]);
    for(let i=1;i<4;i++)ctx.lineTo(f.q[i][0],f.q[i][1]);
    ctx.closePath();
    const g=ctx.createLinearGradient(f.q[0][0],f.q[0][1],f.q[2][0],f.q[2][1]);
    g.addColorStop(0,rgba(f.a,alpha*sh));
    g.addColorStop(1,rgba(f.c,alpha*sh*0.92));
    ctx.fillStyle=g;ctx.fill();
    ctx.strokeStyle=rgba('#000000',0.22*alpha);ctx.lineWidth=1;ctx.stroke();
  }
  // top face
  const g2=ctx.createLinearGradient(t00[0],t00[1],t11[0],t11[1]);
  g2.addColorStop(0,rgba('#4E8FB0',alpha));
  g2.addColorStop(.45,rgba('#356E8E',alpha));
  g2.addColorStop(1,rgba('#24506B',alpha));
  ctx.beginPath();ctx.moveTo(t00[0],t00[1]);ctx.lineTo(t10[0],t10[1]);ctx.lineTo(t11[0],t11[1]);ctx.lineTo(t01[0],t01[1]);ctx.closePath();
  ctx.fillStyle=g2;ctx.fill();
  // top rim light on camera-facing edges
  ctx.strokeStyle=rgba(CY,0.65*alpha);ctx.lineWidth=1.5;ctx.shadowColor=rgba(CY,0.55);ctx.shadowBlur=8;
  ctx.beginPath();
  ctx.moveTo(t00[0],t00[1]);ctx.lineTo(t10[0],t10[1]);ctx.lineTo(t11[0],t11[1]);ctx.lineTo(t01[0],t01[1]);ctx.closePath();
  ctx.stroke();ctx.shadowBlur=0;
  // inner deck line
  if(b.w>2.2&&b.h>1.2&&hf>0.92){
    ctx.save();ctx.globalAlpha=0.45*alpha;
    ctx.strokeStyle=rgba(CY,0.3);ctx.lineWidth=1.2;
    const p1=P(x0+0.55,y1+0.005,z0+0.55),p2=P(x1-0.55,y1+0.005,z1-0.55);
    ctx.beginPath();ctx.moveTo(p1[0],p1[1]);ctx.lineTo(p2[0],p2[1]);ctx.stroke();
    ctx.restore();
  }
}

/* ---------------- arena ---------------- */
function drawArena(P,t,alpha){
  const hf=eOut(sstep(1.28,2.60,t));
  const c=[P(-FOX,0,-FOZ),P(FOX,0,-FOZ),P(FOX,0,FOZ),P(-FOX,0,FOZ)];
  // glow pool
  const gc=P(0,0,0);
  const pg=ctx.createRadialGradient(gc[0],gc[1],10,gc[0],gc[1],600);
  pg.addColorStop(0,rgba(CY,0.16*alpha));pg.addColorStop(.45,rgba(BL,0.08*alpha));pg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=pg;ctx.beginPath();ctx.ellipse(gc[0],gc[1],820,420,0,0,7);ctx.fill();
  // plate
  const fg=ctx.createLinearGradient(c[0][0],c[0][1],c[2][0],c[2][1]);
  fg.addColorStop(0,rgba('#061019',0.95*alpha));fg.addColorStop(.5,rgba('#08151F',0.97*alpha));fg.addColorStop(1,rgba('#040B12',0.95*alpha));
  ctx.beginPath();ctx.moveTo(c[0][0],c[0][1]);for(let i=1;i<4;i++)ctx.lineTo(c[i][0],c[i][1]);ctx.closePath();
  ctx.fillStyle=fg;ctx.fill();
  // grid
  const ga=(1-hf*0.5)*alpha;
  ctx.lineWidth=1;
  for(let x=-FOX;x<=FOX;x+=2.5){ctx.beginPath();ctx.moveTo(...P(x,0,-FOZ).slice(0,2));ctx.lineTo(...P(x,0,FOZ).slice(0,2));ctx.strokeStyle=rgba(CY,(Math.abs(x%5)<.1?0.17:0.075)*ga);ctx.stroke();}
  for(let z=-FOZ;z<=FOZ;z+=2.5){ctx.beginPath();ctx.moveTo(...P(-FOX,0,z).slice(0,2));ctx.lineTo(...P(FOX,0,z).slice(0,2));ctx.strokeStyle=rgba(CY,(Math.abs(z%5)<.1?0.17:0.075)*ga);ctx.stroke();}
  // border
  ctx.beginPath();ctx.moveTo(c[0][0],c[0][1]);for(let i=1;i<4;i++)ctx.lineTo(c[i][0],c[i][1]);ctx.closePath();
  ctx.strokeStyle=rgba(CY,0.50*alpha);ctx.lineWidth=1.8;ctx.shadowColor=rgba(CY,0.5);ctx.shadowBlur=18;ctx.stroke();ctx.shadowBlur=0;
  // team floor marks
  const mk=sstep(3.15,3.7,t);
  for(let i=0;i<2;i++){
    if(mk<=0) break;
    const col=i?BL:RD, cc=P(i?8.4:-8.4,0.02,-3.2);
    ctx.save();ctx.globalAlpha=0.55*alpha*mk;
    ctx.strokeStyle=rgba(col,0.85);ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(cc[0],cc[1],72,26,0,0,7);ctx.stroke();
    ctx.fillStyle=rgba(col,0.12);ctx.fill();
    ctx.restore();
  }
  // boxes sorted far -> near
  const srt=boxes.slice().sort((a,b)=>P.depth(a.x,a.z)-P.depth(b.x,b.z));
  for(const b of srt) drawBox(P,b,hf,alpha);
  // scan sweep
  const sz=lerp(-FOZ,FOZ,((t*0.6)%1));
  const s0=P(-FOX,0.02,sz), s1=P(FOX,0.02,sz);
  const sg=ctx.createLinearGradient(0,s0[1]-26,0,s0[1]+26);
  sg.addColorStop(0,rgba(CY,0));sg.addColorStop(.5,rgba(CY,0.26*alpha));sg.addColorStop(1,rgba(CY,0));
  ctx.strokeStyle=sg;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(s0[0],s0[1]);ctx.lineTo(s1[0],s1[1]);ctx.stroke();
}

/* ---------------- units ---------------- */
function standY(x,z){
  if(Math.abs(x)<3.25&&Math.abs(z)<3.25) return 2.0;
  return 0;
}
function drawUnit(P,u,t,alpha,Z){
  const dt=t-u.drop;
  if(dt<0) return;
  const fall=eOut(cl(dt/0.42,0,1));
  const y=lerp(7.0,0,fall)*1+standY(lerp(u.from[0],u.to[0],eInOut(cl((t-u.dash)/0.60,0,1))),lerp(u.from[1],u.to[1],eInOut(cl((t-u.dash)/0.60,0,1))));
  const dash=eInOut(cl((t-u.dash)/0.60,0,1));
  const x=lerp(u.from[0],u.to[0],dash), z=lerp(u.from[1],u.to[1],dash);
  const col=u.team==='r'?RD:BL;
  const s=P(x,y,z), gs=P(x,y-0.02,z);
  const bw=0.52*Z, bh=1.62*Z;
  // ground glow + shadow
  const gg=ctx.createRadialGradient(gs[0],gs[1],0,gs[0],gs[1],bw*3.2);
  gg.addColorStop(0,rgba(col,0.38*alpha));gg.addColorStop(.45,rgba(col,0.12*alpha));gg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gg;ctx.beginPath();ctx.ellipse(gs[0],gs[1],bw*3.2,bw*1.3,0,0,7);ctx.fill();
  // trail while falling
  if(fall<0.99){
    const tr=ctx.createLinearGradient(s[0],s[1]-bh*3,s[0],s[1]);
    tr.addColorStop(0,rgba(col,0));tr.addColorStop(1,rgba(col,0.35*alpha*(1-fall)));
    ctx.strokeStyle=tr;ctx.lineWidth=bw*0.9;ctx.beginPath();ctx.moveTo(s[0],s[1]-bh*3);ctx.lineTo(s[0],s[1]);ctx.stroke();
  }
  // aura
  const gl=ctx.createRadialGradient(s[0],s[1]-bh*0.55,0,s[0],s[1]-bh*0.55,bw*5);
  gl.addColorStop(0,rgba(col,0.30*alpha));gl.addColorStop(1,rgba(col,0));
  ctx.fillStyle=gl;ctx.beginPath();ctx.arc(s[0],s[1]-bh*0.55,bw*5,0,7);ctx.fill();
  // body capsule
  const rx=bw*0.58, yy=s[1]-bh;
  rr(ctx,s[0]-rx,yy,rx*2,bh,rx);
  const bg=ctx.createLinearGradient(s[0]-rx,yy,s[0]+rx,yy+bh*0.9);
  bg.addColorStop(0,rgba('#ffffff',0.92*alpha));
  bg.addColorStop(.18,rgba(col,0.95*alpha));
  bg.addColorStop(.72,rgba(col,0.55*alpha));
  bg.addColorStop(1,rgba(col,0.12*alpha));
  ctx.fillStyle=bg;ctx.fill();
  ctx.strokeStyle=rgba('#ffffff',0.55*alpha);ctx.lineWidth=1.1;ctx.stroke();
  // head
  ctx.beginPath();ctx.arc(s[0],yy+bh*0.09,rx*0.55,0,7);
  ctx.fillStyle=rgba('#ffffff',0.85*alpha);ctx.fill();
  // scrim line
  ctx.strokeStyle=rgba('#050d15',0.5*alpha);ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(s[0]-rx*0.8,yy+bh*0.30);ctx.lineTo(s[0]+rx*0.8,yy+bh*0.30);ctx.stroke();
}
function drawRipples(P,t,alpha,Z){
  for(const u of units){
    const dt=t-u.drop-0.42;
    if(dt<0||dt>0.9) continue;
    const p=dt/0.9;
    const s=P(u.from[0],0.04,u.from[1]);
    const rad=(0.8+p*3.0)*Z;
    ctx.beginPath();ctx.ellipse(s[0],s[1],rad,rad*0.42,0,0,7);
    ctx.strokeStyle=rgba(u.team==='r'?RD:BL,(1-p)*0.65*alpha);ctx.lineWidth=2.4;ctx.stroke();
  }
}

/* ---------------- fx ---------------- */
function unitPos(u,t){
  const dash=eInOut(cl((t-u.dash)/0.60,0,1));
  return [lerp(u.from[0],u.to[0],dash), lerp(u.from[1],u.to[1],dash)];
}
function drawTracers(P,t,alpha,Z){
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const tr of tracers){
    const age=t-tr.t0; if(age<0||age>0.34) continue;
    const k=cl(age/0.34,0,1);
    const nine=tr.from==='r'?0:5;
    const sh=units[Math.min(4,Math.floor(tr.r*5))+nine];
    const tg=units[Math.min(4,Math.floor(tr.r2*5))+(tr.from==='r'?5:0)];
    const sp=unitPos(sh,tr.t0), tp=unitPos(tg,tr.t0+0.12);
    const a=P(sp[0],1.25,sp[1]), b=P(tp[0],1.05,tp[1]);
    const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2-34-52*tr.r];
    const head=eOut(cl(k*1.7,0,1)), tail=cl(k*1.7-0.5,0,1);
    const col=tr.from==='r'?RD:BL;
    ctx.beginPath();
    for(let i=0;i<=26;i++){
      const s=lerp(tail,head,i/26), m=1-s;
      ctx.lineTo(m*m*a[0]+2*m*s*mid[0]+s*s*b[0], m*m*a[1]+2*m*s*mid[1]+s*s*b[1]);
    }
    ctx.strokeStyle=rgba(col,(1-k)*0.95*alpha);ctx.lineWidth=3.4;ctx.shadowColor=rgba(col,0.9);ctx.shadowBlur=22;ctx.stroke();
    ctx.shadowBlur=0;
    if(age<0.10){
      const f=1-age/0.10;
      const g=ctx.createRadialGradient(a[0],a[1],0,a[0],a[1],52*f+12);
      g.addColorStop(0,rgba('#ffffff',0.95*f));g.addColorStop(.35,rgba(col,0.6*f));g.addColorStop(1,rgba(col,0));
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(a[0],a[1],52*f+12,0,7);ctx.fill();
    }
  }
  for(const s of sparks){
    const age=t-s.t0; if(age<0||age>0.5) continue;
    const k=age/0.5, p=P(s.x,1.1,s.z);
    const r=6+(1-k)*10;
    const g=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],r+22);
    g.addColorStop(0,rgba('#ffffff',(1-k)*0.9*alpha));g.addColorStop(.3,rgba(CY,(1-k)*0.55*alpha));g.addColorStop(1,rgba(CY,0));
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(p[0],p[1],r+22,0,7);ctx.fill();
    // spike
    ctx.strokeStyle=rgba('#ffffff',(1-k)*0.5*alpha);ctx.lineWidth=1.4;
    const L=(1-k)*26;
    for(let j=0;j<4;j++){const ang=j*1.9+s.r*6;ctx.beginPath();ctx.moveTo(p[0]+Math.cos(ang)*6,p[1]+Math.sin(ang)*6);ctx.lineTo(p[0]+Math.cos(ang)*(6+L),p[1]+Math.sin(ang)*(6+L));ctx.stroke();}
  }
  ctx.restore();
}

/* ---------------- hud ---------------- */
function hudText(str,x,y,size,color,align,sp,weight,alpha){
  ctx.save();ctx.font=`${weight||400} ${size}px ${MONO}`;ctx.textAlign=align||'left';
  ctx.letterSpacing=(sp||0)+'px';ctx.fillStyle=color;ctx.globalAlpha=alpha==null?1:alpha;
  ctx.fillText(str,x,y);ctx.restore();
}
function drawHud(t,alpha){
  const a1=sstep(0.22,0.65,t)*alpha; if(a1<=0) return;
  const m=64, L=54, k=eOut(sstep(0.22,0.85,t));
  ctx.strokeStyle=rgba(CY,0.55*a1);ctx.lineWidth=2;
  for(const c of [[m,m,1,1],[W-m,m,-1,1],[m,H-m,1,-1],[W-m,H-m,-1,-1]]){
    ctx.beginPath();ctx.moveTo(c[0],c[1]+L*k*c[3]);ctx.lineTo(c[0],c[1]);ctx.lineTo(c[0]+L*k*c[2],c[1]);ctx.stroke();
  }
  hudText('CODE FRONTLINE', m+18, m+42, 19, rgba(ICE,0.85*a1),'left',6,700);
  hudText('v1.29  //  LAN ARENA', m+18, m+70, 15, rgba(DIM,0.95*a1),'left',3.4,400);
  hudText('3V3 / 5V5', W-m-18, m+42, 19, rgba(ICE,0.85*a1),'right',4,700);
  hudText('SERVER  LOCAL', W-m-18, m+70, 15, rgba(DIM,0.95*a1),'right',3.2,400);
  // kill feed
  if(t>4.9){
    const fa=alpha*cl((t-4.9)/0.35,0,1);
    for(let i=0;i<4;i++){
      const st=4.98+i*0.44, age=t-st; if(age<0) break;
      const k2=eOut(cl(age/0.26,0,1)), y=H*0.28+i*46, x=W-m-18+(1-k2)*44;
      ctx.save();ctx.globalAlpha=k2*fa;
      ctx.fillStyle='rgba(5,13,22,0.86)';rr(ctx,x-330,y-27,330,38,8);ctx.fill();
      ctx.strokeStyle=rgba(CY,0.22);ctx.lineWidth=1;ctx.stroke();
      ctx.font=`700 17px ${MONO}`;ctx.textAlign='right';
      ctx.fillStyle=rgba(CY,0.7);ctx.fillText('▸',x-330+18,y);
      ctx.fillStyle=rgba(RD,1);ctx.fillText(['K1LLER','NAMI','ZERO','VECTOR'][i],x-112,y);
      ctx.fillStyle=rgba(DIM,0.9);ctx.fillText('×',x-90,y);
      ctx.fillStyle=rgba(BL,1);ctx.fillText(['TANGO','RUSH','ECHO','NOVA'][i],x-20,y);
      ctx.restore();
    }
  }
  // crosshair
  if(t>4.85&&t<7.25){
    const cx=W*0.5, cyy=H*0.5, s=16+5*Math.sin(t*17);
    ctx.strokeStyle=rgba(ICE,0.6*alpha);ctx.lineWidth=1.7;
    ctx.beginPath();ctx.moveTo(cx-s-9,cyy);ctx.lineTo(cx-7,cyy);ctx.moveTo(cx+7,cyy);ctx.lineTo(cx+s+9,cyy);
    ctx.moveTo(cx,cyy-s-9);ctx.lineTo(cx,cyy-7);ctx.moveTo(cx,cyy+7);ctx.lineTo(cx,cyy+s+9);ctx.stroke();
    ctx.strokeStyle=rgba(CY,0.55*alpha);ctx.beginPath();ctx.arc(cx,cyy,3.4,0,7);ctx.stroke();
  }
  const cap=(t0,t1,txt,sub)=>{
    if(t<t0||t>t1) return;
    const k2=eOut(cl((t-t0)/0.35,0,1))*cl((t1-t)/0.30,0,1);
    ctx.save();ctx.globalAlpha=k2;
    ctx.font=`800 44px ${SANS}`;ctx.letterSpacing='4px';ctx.textAlign='left';
    ctx.fillStyle=rgba(ICE,0.97);ctx.fillText(txt,W*0.5-ctx.measureText(txt).width/2,H*0.855);
    ctx.font=`400 15px ${MONO}`;ctx.letterSpacing='6px';ctx.fillStyle=rgba(CY,0.7);
    ctx.fillText(sub,W*0.5-ctx.measureText(sub).width/2,H*0.855+34);
    ctx.restore();
  };
  cap(2.20,3.30,'一座立体的竞技场','THREE-TIER ARENA  ·  FULL COLLISION');
  cap(4.35,5.15,'五人一队  ·  瞬间接火','5V5  ·  ZERO-LATENCY LAN');
}

/* ---------------- intro ---------------- */
function scanY(t){return lerp(150,965,eInOut(cl(t/1.05,0,1)));}
function drawScanIntro(t){
  if(t>1.6) return;
  const y=scanY(t);
  ctx.save();
  const g=ctx.createLinearGradient(0,y-150,0,y);
  g.addColorStop(0,'rgba(98,233,255,0)');g.addColorStop(1,'rgba(98,233,255,0.14)');
  ctx.fillStyle=g;ctx.fillRect(0,y-150,W,150);
  ctx.strokeStyle=rgba(CY,0.95);ctx.lineWidth=2;ctx.shadowColor=rgba(CY,0.9);ctx.shadowBlur=26;
  ctx.beginPath();ctx.moveTo(160,y);ctx.lineTo(W-160,y);ctx.stroke();
  ctx.restore();
  if(t>0.28){
    const n=Math.floor(cl((t-0.28)/0.42,0,1)*17);
    const str='CODE FRONTLINE'.slice(0,n);
    ctx.save();ctx.font=`700 26px ${MONO}`;ctx.letterSpacing='12px';
    const full=ctx.measureText('CODE FRONTLINE').width;
    const typed=ctx.measureText(str).width;
    ctx.restore();
    const sx=W*0.5-full/2;
    hudText(str,sx,H*0.5+6,26,rgba(ICE,0.95),'left',12,700);
    if(Math.floor(t*4)%2===0){ctx.fillStyle=rgba(CY,0.95);ctx.fillRect(sx+typed+2,H*0.5-19,11,27);}
  }
  hudText('INITIALIZING ARENA',W*0.5,H*0.5+58,14,rgba(DIM,0.9),'center',7,400);
}

/* ---------------- title ---------------- */
function drawTitle(t){
  if(t<7.28) return;
  const base=7.32, by=H*0.545;
  const k1=eOut(cl((t-base)/0.45,0,1));
  const k2=eOut(cl((t-base-0.22)/0.6,0,1));
  const k3=eOut(cl((t-base-0.50)/0.7,0,1));
  // converging beams
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const s of [-1,1]){
    const k=eOut(cl((t-base-0.02)/0.6,0,1))*(1-cl((t-base-0.85)/1.8,0,1)*0.45);
    const y=by+44;
    const x0=W*0.5+s*880, x1=W*0.5+s*360;
    const g=ctx.createLinearGradient(x0,y,x1,y);
    g.addColorStop(0,rgba(s<0?RD:BL,0));g.addColorStop(1,rgba(s<0?RD:BL,0.5));
    ctx.fillStyle=g;ctx.fillRect(Math.min(x0,x1),y-1,Math.abs(x1-x0)*k,2);
  }
  ctx.restore();
  // eyebrow
  ctx.save();ctx.globalAlpha=k2;
  hudText('CODE  FRONTLINE   /   v1.29',W*0.5,by-206,18,rgba(CY,0.8),'center',10,700);
  ctx.restore();
  // mixed-type lockup: mono "C++" + heavy CJK
  ctx.save();ctx.globalAlpha=k1;ctx.textAlign='left';ctx.textBaseline='alphabetic';
  const fA=`700 138px ${MONO}`, fB=`900 178px "Noto Sans CJK SC Black","Noto Sans CJK SC",${SANS}`;
  ctx.font=fA; ctx.letterSpacing='1px';
  const wA=ctx.measureText('C++').width;
  ctx.font=fB; ctx.letterSpacing='4px';
  const wB=ctx.measureText('交火').width;
  const gap=16, total=wA+gap+wB;
  const ty=by+(1-k1)*46;
  let x0=W*0.5-total/2;
  // gradient shared
  const tg=ctx.createLinearGradient(0,ty-150,0,ty+20);
  tg.addColorStop(0,'#FFFFFF');tg.addColorStop(.45,'#E8F5FF');tg.addColorStop(1,'#8FBDDC');
  ctx.font=fA;ctx.fillStyle=tg;ctx.fillText('C++',x0,ty);
  ctx.font=fB;ctx.fillStyle=tg;ctx.fillText('交火',x0+wA+gap,ty-6);
  // sheen across both
  const sw=sstep(0.4,1.6,t-base);
  if(sw>0.01&&sw<0.99){
    ctx.globalCompositeOperation='source-atop';
    const sx=lerp(W*0.5-820,W*0.5+820,sw);
    const sg=ctx.createLinearGradient(sx-210,0,sx+210,0);
    sg.addColorStop(0,'rgba(255,255,255,0)');sg.addColorStop(.5,'rgba(255,255,255,0.9)');sg.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=sg;
    ctx.font=fA;ctx.fillText('C++',x0,ty);
    ctx.font=fB;ctx.fillText('交火',x0+wA+gap,ty-6);
  }
  ctx.restore();
  // rule
  ctx.save();ctx.globalAlpha=k3;
  const half=520*eInOut(k3);
  ctx.fillStyle=rgba(RD,0.9);ctx.fillRect(W*0.5-half,by+44,half-30,1.6);
  ctx.fillStyle=rgba(BL,0.9);ctx.fillRect(W*0.5+30,by+44,half-30,1.6);
  ctx.fillStyle=rgba(CY,0.95);ctx.fillRect(W*0.5-15,by+39,30,11);
  ctx.restore();
  // sub
  ctx.save();ctx.globalAlpha=k3*eOut(cl((t-base-0.62)/0.5,0,1));
  ctx.textAlign='center';
  ctx.font=`400 23px ${SANS}`;ctx.letterSpacing='3px';
  ctx.fillStyle='#A9BFD2';
  ctx.fillText('局域网 5V5   ·   多层立体地图   ·   技能积木自由构建',W*0.5,by+112);
  ctx.font=`400 14px ${MONO}`;ctx.letterSpacing='7px';ctx.fillStyle=rgba(CY,0.55);
  ctx.fillText('SINGLE FILE  ·  NO PLUGIN  ·  3V3 READY',W*0.5,by+152);
  ctx.restore();
}

function drawAtomos(t,alpha){
  ctx.save();
  const hg=ctx.createRadialGradient(W*0.5,H*0.34,20,W*0.5,H*0.34,780);
  hg.addColorStop(0,rgba(BL,0.20*alpha));hg.addColorStop(.45,rgba(CY,0.07*alpha));hg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=hg;ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<5;i++){
    const x=W*(0.18+i*0.16)+Math.sin(t*0.3+i)*20;
    const g=ctx.createLinearGradient(x,H*0.10,x,H*0.78);
    g.addColorStop(0,rgba(CY,0));g.addColorStop(.5,rgba(CY,0.055*alpha));g.addColorStop(1,rgba(CY,0));
    ctx.fillStyle=g;ctx.fillRect(x-70,H*0.10,140,H*0.68);
  }
  for(let i=0;i<46;i++){
    const sx=(h32(i*3.1)*W+(t*10*(0.4+h32(i*7.7))))%W;
    const sy=H*0.16+h32(i*5.3)*H*0.66+Math.sin(t*0.7+i)*14;
    const a=(0.10+0.22*h32(i*1.7))*alpha*(0.5+0.5*Math.sin(t*1.6+i));
    ctx.fillStyle=rgba(CY,a);ctx.beginPath();ctx.arc(sx,sy,1.1+h32(i*2.3)*1.5,0,7);ctx.fill();
  }
  ctx.restore();
}
function drawBase(P,t,alpha){
  const c=P(0,-0.4,0), R=760, Ry=270;
  ctx.save();
  const g=ctx.createRadialGradient(c[0],c[1],R*0.55,c[0],c[1],R*1.1);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.55,rgba(CY,0.10*alpha));g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(c[0],c[1],R*1.1,Ry*1.1,0,0,7);ctx.fill();
  ctx.beginPath();ctx.ellipse(c[0],c[1],R,Ry,0,0,7);
  ctx.strokeStyle=rgba(CY,0.18*alpha);ctx.lineWidth=1.4;ctx.stroke();
  const rot=t*0.25;
  for(const off of [0,Math.PI]){
    ctx.beginPath();
    for(let k=0;k<=40;k++){
      const a=rot+off+k/40*1.1;
      const x=c[0]+Math.cos(a)*R, y=c[1]+Math.sin(a)*Ry;
      k?ctx.lineTo(x,y):ctx.moveTo(x,y);
    }
    ctx.strokeStyle=rgba(CY,0.35*alpha);ctx.lineWidth=2;ctx.stroke();
  }
  ctx.restore();
}

/* ---------------- master ---------------- */
function render(t){
  const cam=camAt(t), P=makeProj(cam), Z=cam.zoom;
  const bg=ctx.createRadialGradient(W*0.5,H*0.40,40,W*0.5,H*0.5,H*1.0);
  bg.addColorStop(0,'#0d1d2e');bg.addColorStop(.55,'#07101b');bg.addColorStop(1,'#03060b');
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);

  const arenaA=t<7.08?1:Math.max(0,1-(t-7.08)/0.26);
  drawAtomos(t,arenaA*0.9);
  if(arenaA>0) drawBase(P,t,arenaA*0.8);
  const sh=(t>4.9&&t<7.25)?2.2*Math.sin(t*57)*Math.sin(t*19):0;
  ctx.save();ctx.translate(sh,sh*0.55);
  if(arenaA>0){
    if(t<1.34){
      const sy=scanY(t);
      ctx.save();ctx.beginPath();ctx.rect(0,0,W,Math.max(0,sy));ctx.clip();
      drawArena(P,t,arenaA);
      ctx.restore();
    } else drawArena(P,t,arenaA);
    drawRipples(P,t,arenaA,Z);
    const us=units.slice().sort((a,b)=>{
      const pa=sstep(0,1,cl((t-a.drop)/0.42,0,1)),pb=sstep(0,1,cl((t-b.drop)/0.42,0,1));
      return lerp(P.depth(a.from[0],a.from[1]),P.depth(a.to[0],a.to[1]),0.5)-lerp(P.depth(b.from[0],b.from[1]),P.depth(b.to[0],b.to[1]),0.5);
    });
    for(const u of us) drawUnit(P,u,t,arenaA,Z);
  }
  ctx.restore();
  drawTracers(P,t,arenaA,Z);
  drawHud(t,arenaA);
  drawScanIntro(t);

  const fl=cl((t-7.16)/0.08,0,1)*(1-cl((t-7.24)/0.15,0,1));
  if(fl>0){
    const fg=ctx.createLinearGradient(W*0.5,0,W*0.5,H);
    fg.addColorStop(0,rgba('#BFE9FF',0.55*fl));
    fg.addColorStop(.45,rgba('#FFFFFF',0.85*fl));
    fg.addColorStop(1,rgba('#9ED6F5',0.6*fl));
    ctx.fillStyle=fg;ctx.fillRect(0,0,W,H);
  }

  drawTitle(t);
  vignette();
  grain(t);

  const lb=92;
  ctx.fillStyle='#000';ctx.fillRect(0,0,W,lb);ctx.fillRect(0,H-lb,W,lb);

  const fin=1-cl(t/0.42,0,1);
  if(fin>0){ctx.fillStyle=rgba('#000000',fin);ctx.fillRect(0,0,W,H);}
  const fout=cl((t-9.62)/0.38,0,1);
  if(fout>0){ctx.fillStyle=rgba('#000000',fout);ctx.fillRect(0,0,W,H);}
}
  makeNoise();
  return { draw: function(t){ render(t); }, DUR: DUR };
}

window.__makePromo = makePromo;

/* ============ 开场序列控制 ============ */
var KEY = 'codefront_intro_v1';
var STATE = { done:false };

function seen(){
  try { return localStorage.getItem(KEY) === '1'; } catch(e){ return false; }
}
function markSeen(){
  try { localStorage.setItem(KEY, '1'); } catch(e){}
}

function start(){
  if (STATE.done) return;
  STATE.done = true;

  var dpr = 1;
  var over = document.createElement('div');
  over.id = 'introOverlay';
  over.innerHTML =
    '<div class="io-stage">' +
      '<iframe id="ioFrame" scrolling="no" frameborder="0" title="opening"></iframe>' +
      '<canvas id="ioCanvas" width="1920" height="1080"></canvas>' +
    '</div>' +
    '<div class="io-veil"></div>' +
    '<div class="io-bar"><i></i></div>' +
    '<button class="io-skip" type="button" aria-label="跳过开场动画"><span>跳过</span><kbd>Esc</kbd></button>' +
    '<div class="io-sound"><span>点击任意处开启声音</span></div>';
  document.body.appendChild(over);

  var stageEl = over.querySelector('.io-stage');
  var frame = over.querySelector('#ioFrame');
  var canvas = over.querySelector('#ioCanvas');
  var veil = over.querySelector('.io-veil');
  var bar = over.querySelector('.io-bar i');
  var soundTip = over.querySelector('.io-sound');
  var skipBtn = over.querySelector('.io-skip');
  var ended = false;
  var skipShowTimer = setTimeout(function(){ if (!ended && skipBtn) skipBtn.classList.add('show'); }, 800);

  /* 画布按 16:9 覆盖窗口 */
  function fit(){
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.max(vw / 1920, vh / 1080);
    canvas.style.width = (1920 * s) + 'px';
    canvas.style.height = (1080 * s) + 'px';
    canvas.style.left = ((vw - 1920 * s) / 2) + 'px';
    canvas.style.top  = ((vh - 1080 * s) / 2) + 'px';
  }
  window.addEventListener('resize', fit);
  fit();

  /* 声音 */
  var audio = null, soundOn = false, bRunning = false, unlocked = false;
  try {
    audio = new Audio(window.__STING || '');
    audio.volume = 0.95;
    audio.preload = 'auto';
  } catch(e){ audio = null; }
  function trySound(){
    if (!audio || soundOn || !bRunning) return;
    try { audio.currentTime = 0; } catch(e){}
    var p = audio.play();
    if (p && p.then) p.then(function(){ soundOn = true; soundTip.classList.remove('show'); })
      .catch(function(){ if (!unlocked) soundTip.classList.add('show'); });
    else { soundOn = true; soundTip.classList.remove('show'); }
  }
  function unlock(){
    unlocked = true;
    trySound();
  }

  /* 交互拦在遮罩内，避免误触下层游戏；v1.29：Esc 或点击「跳过」可跳过开场 */
  over.addEventListener('keydown', function(e){
    e.preventDefault(); e.stopPropagation();
    if (e.repeat) return;
    if (e.code === 'Escape' || e.key === 'Escape') skip();
  }, { passive:false, capture:true });
  /* iframe 聚焦时按键不会冒泡到遮罩，窗口级兜底监听 Esc（仅跳过，不干扰下层） */
  function onWinKey(e){
    if (e.code === 'Escape' || e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) skip();
    }
  }
  window.addEventListener('keydown', onWinKey, { capture:true, passive:false });
  ['keyup','keypress','wheel','touchmove','contextmenu'].forEach(function(ev){
    over.addEventListener(ev, function(e){ e.preventDefault(); e.stopPropagation(); }, { passive:false, capture:true });
  });
  ['pointerdown','mousedown'].forEach(function(ev){
    over.addEventListener(ev, function(e){ unlock(); e.stopPropagation(); }, { capture:true });
  });
  if (skipBtn) {
    skipBtn.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation(); skip();
    });
    skipBtn.addEventListener('pointerdown', function(e){ e.stopPropagation(); }, { capture:true });
  }

  /* A 段 */
  var stageADone = false, stageAStart = performance.now();
  var A_TIMEOUT = 28500;
  function onMsg(e){
    if (e && e.data && e.data.t === 'cf-intro-done') finishA();
  }
  window.addEventListener('message', onMsg);

  function finishA(){
    if (stageADone || ended) return;
    stageADone = true;
    window.removeEventListener('message', onMsg);
    frame.style.opacity = '0';
    setTimeout(function(){ try { frame.remove(); } catch(e){} }, 700);
    startB();
  }

  /* A 段 iframe 内的键盘事件不会冒泡到父页面：注入同源监听，聚焦在开场画面里也能按 Esc 跳过 */
  function onFrameKey(e){
    if (e.code === 'Escape' || e.key === 'Escape') {
      e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (!e.repeat) skip();
    }
  }
  frame.addEventListener('load', function(){
    try {
      var cw = frame.contentWindow;
      if (cw) cw.addEventListener('keydown', onFrameKey, true);   /* 捕获阶段：先于开场页自己的键盘处理 */
    } catch(e){}
  });
  try { frame.srcdoc = window.__INTRO_HTML || ''; } catch(e){ finishA(); }
  var aTimer = setTimeout(finishA, A_TIMEOUT);

  /* B 段 */
  var promo = null, bStart = 0, raf = 0, tipTimer = 0;
  function startB(){
    if (ended) return;
    if (!promo){
      try { promo = window.__makePromo(canvas); } catch(e){ promo = null; }
    }
    if (!promo){ end(); return; }
    bStart = performance.now();
    bRunning = true;
    trySound();
    tipTimer = setTimeout(function(){ if (!soundOn && !ended) soundTip.classList.add('show'); }, 1200);
    loop();
  }

  function loop(){
    if (ended) return;
    var el = (performance.now() - bStart) / 1000;
    var t = Math.min(el, promo.DUR);
    promo.draw(t);
    progress();
    if (el >= promo.DUR) { end(); return; }
    raf = requestAnimationFrame(loop);
  }

  function progress(){
    if (ended) return;
    // 进度条按“已经过 / 预计总时长”平滑推进
    var elapsed = (performance.now() - stageAStart) / 1000;
    var total = 27.5 + 10;
    var p = Math.min(1, elapsed / total);
    bar.style.width = (p * 100).toFixed(2) + '%';
  }

  function end(fast){
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    clearTimeout(skipShowTimer);
    clearTimeout(aTimer);
    clearTimeout(tipTimer);
    window.removeEventListener('message', onMsg);
    window.removeEventListener('keydown', onWinKey, { capture:true });
    try { if (audio) { audio.pause(); } } catch(e){}
    over.classList.add('out');
    if (fast) over.classList.add('fast');
    markSeen();
    setTimeout(function(){
      try { over.remove(); } catch(e){}
      window.dispatchEvent(new Event('intro-finished'));
    }, fast ? 260 : 760);
  }

  function skip(){ end(true); }

  requestAnimationFrame(function(){ requestAnimationFrame(progress); });
}

/* 样式 */
(function injectStyle(){
  var css = ''
  + '#introOverlay{position:fixed;inset:0;z-index:99999;background:#000;overflow:hidden;'
  +   'cursor:default;contain:strict}'
  + '#introOverlay .io-stage{position:absolute;inset:0}'
  + '#introOverlay iframe{position:absolute;inset:0;width:100%;height:100%;border:0;'
  +   'background:#040406;transition:opacity .55s cubic-bezier(.23,1,.32,1)}'
  + '#introOverlay canvas{position:absolute;display:block;image-rendering:auto}'
  + '#introOverlay .io-veil{position:absolute;inset:0;pointer-events:none;'
  +   'background:radial-gradient(120% 90% at 50% 50%,rgba(0,0,0,0) 45%,rgba(0,0,0,.55) 100%)}'
  + '#introOverlay .io-bar{position:absolute;left:0;right:0;bottom:0;height:2px;background:rgba(255,255,255,.07)}'
  + '#introOverlay .io-bar i{display:block;height:100%;width:0;'
  +   'background:linear-gradient(90deg,rgba(98,233,255,.15),rgba(98,233,255,.85));'
  +   'box-shadow:0 0 12px rgba(98,233,255,.55);transition:width .2s linear}'
  + '#introOverlay .io-sound{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);'
  +   'font:400 13px/1 "DejaVu Sans Mono",monospace;letter-spacing:.18em;color:rgba(230,242,255,.55);'
  +   'opacity:0;transition:opacity .4s ease;pointer-events:none;white-space:nowrap}'
  + '#introOverlay .io-sound.show{opacity:1}'
  + '#introOverlay .io-sound.off{opacity:0}'
  + '#introOverlay .io-skip{position:absolute;right:26px;top:22px;z-index:5;display:inline-flex;'
  +   'align-items:center;gap:8px;padding:8px 14px 8px 16px;border-radius:999px;cursor:pointer;'
  +   'font:500 13px/1 "Noto Sans CJK SC","DejaVu Sans Mono",sans-serif;letter-spacing:.14em;'
  +   'color:rgba(231,241,255,.82);background:rgba(10,16,26,.42);border:1px solid rgba(231,241,255,.20);'
  +   'backdrop-filter:blur(14px) saturate(140%);-webkit-backdrop-filter:blur(14px) saturate(140%);'
  +   'box-shadow:0 6px 24px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.10);'
  +   'opacity:0;transform:translateY(-4px);pointer-events:none;'
  +   'transition:opacity .35s ease,transform .35s cubic-bezier(.23,1,.32,1),background-color .2s ease,border-color .2s ease,color .2s ease}'
  + '#introOverlay .io-skip.show{opacity:1;transform:translateY(0);pointer-events:auto}'
  + '#introOverlay .io-skip:hover{color:#fff;background:rgba(20,32,50,.62);border-color:rgba(98,233,255,.55)}'
  + '#introOverlay .io-skip:active{transform:scale(.97)}'
  + '#introOverlay .io-skip:focus-visible{outline:2px solid rgba(98,233,255,.8);outline-offset:3px}'
  + '#introOverlay .io-skip kbd{font:600 10.5px/1 "DejaVu Sans Mono",monospace;letter-spacing:.08em;'
  +   'padding:4px 6px;border-radius:6px;color:rgba(231,241,255,.72);background:rgba(255,255,255,.09);'
  +   'border:1px solid rgba(255,255,255,.16)}'
  + '#introOverlay.out{opacity:0;transition:opacity .7s cubic-bezier(.23,1,.32,1)}'
  + '#introOverlay.out.fast{transition-duration:.22s}'
  + '@media (prefers-reduced-motion:reduce){#introOverlay .io-sound{display:none}'
  +   '#introOverlay .io-skip,#introOverlay .io-skip:active{transform:none;transition:opacity .2s ease}}';
  var st = document.createElement('style');
  st.id = 'introSeqStyle';
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
})();

/* 启动判定 */
function boot(){
  if (seen()) return;
  start();
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function(){ setTimeout(boot, 60); });
} else {
  setTimeout(boot, 60);
}

})();
