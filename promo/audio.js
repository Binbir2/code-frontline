const fs=require('fs');
const SR=44100, DUR=10.0, N=Math.floor(SR*DUR);
const L=new Float32Array(N), R=new Float32Array(N);
const rnd=(s)=>{const x=Math.sin(s*12.9898)*43758.5453;return x-Math.floor(x);};
function add(t0,dur,fn,pan=0,gain=1){
  const i0=Math.max(0,Math.floor(t0*SR)), i1=Math.min(N,Math.floor((t0+dur)*SR));
  for(let i=i0;i<i1;i++){
    const t=(i-i0)/SR, v=fn(t,dur)*gain;
    const l=gain*(1-pan)/2*2, r=gain*(1+pan)/2*2;
    L[i]+= v*(l*0.5+0.5)*(pan<=0?1:(1-pan)); // simple
    R[i]+= v*(pan>=0?1:(1+pan))*0.5+ v*0.5;
  }
}
// simpler stereo helpers
function put(t0,dur,fn,amp,pan){
  const i0=Math.max(0,Math.floor(t0*SR)), i1=Math.min(N,Math.floor((t0+dur)*SR));
  const gl=amp*Math.sqrt((1-pan)/2), gr=amp*Math.sqrt((1+pan)/2);
  for(let i=i0;i<i1;i++){const v=fn((i-i0)/SR);L[i]+=v*gl;R[i]+=v*gr;}
}
const declip=(x)=>Math.tanh(x*1.2);
// ---- sub drone
put(0,9.6,t=>{
  const env=Math.min(1,t/0.8)*(1-Math.max(0,(t-8.2)/1.4));
  return Math.sin(2*Math.PI*41*t)*0.32*env + Math.sin(2*Math.PI*61.5*t)*0.10*env;
},0.9,0);
// ---- noise riser
put(0,1.35,t=>{
  const p=t/1.35; const hp=(rnd(t*SR)*2-1);
  return hp*0.22*p*p;
},0.5,0);
put(6.55,0.75,t=>{const p=t/0.75;return (rnd(t*SR+7)*2-1)*0.20*p*p;},0.45,-0.2);
// ---- heartbeat pulses
for(const ht of [0.35,0.85,1.15]){
  put(ht,0.30,t=>Math.sin(2*Math.PI*52*t)*Math.exp(-t*13)*0.55,0.8,0);
}
// ---- arp (minor, 8th @130bpm => 0.2308s)
const scale=[0,3,5,7,10,12,15,19];
const arpStart=1.35, step=60/130/2;
for(let k=0;k<26;k++){
  const t0=arpStart+k*step; if(t0>7.1) break;
  const semi=scale[(k*3)%scale.length];
  const f=110*Math.pow(2,semi/12);
  const amp=0.11*Math.min(1,(t0-1.2)/1.2)*(t0>5?1.15:1);
  put(t0,0.26,t=>{
    const env=Math.exp(-t*11);
    return (Math.sin(2*Math.PI*f*t)*0.6+Math.sin(2*Math.PI*f*2*t+0.3)*0.22+Math.sin(2*Math.PI*f*0.5*t)*0.25)*env;
  },amp,(k%2?0.35:-0.35));
}
// ---- hats 16ths from 3.3
for(let k=0;k*0.115<9.4;k++){
  const t0=3.25+k*0.115;
  const amp=0.05*(t0<5?0.7:1)*(1-Math.max(0,(t0-8.6)/0.8));
  if(t0>9.4) break;
  put(t0,0.05,t=>(rnd(t*SR+k*13.7)*2-1)*Math.exp(-t*70),amp,(k%2?0.25:-0.25));
}
// ---- impacts
function impact(t0,big){
  put(t0,big?1.5:0.9,t=>{
    const f=big?58*Math.exp(-t*1.6)+34:70;
    return Math.sin(2*Math.PI*f*t)*Math.exp(-t*(big?3.2:6.5));
  },big?0.95:0.5,0);
  put(t0,0.4,t=>(rnd(t*SR+t0)*2-1)*Math.exp(-t*22),big?0.5:0.3,0);
  put(t0,big?1.1:0.5,t=>Math.sin(2*Math.PI*(big?90:140)*t)*Math.exp(-t*(big?4:11))*0.5,big?0.35:0.2,0);
}
impact(1.30,false); impact(3.30,false); impact(5.12,false); impact(6.10,false); impact(7.26,true); impact(8.30,false);
// ---- tension stab chords (7.3-10)
const chord=[220,261.63,329.63,440];
put(7.28,2.6,t=>{
  const env=Math.min(1,t/0.15)*Math.exp(-t*0.55);
  let s=0; for(const f of chord){s+=Math.sin(2*Math.PI*f*t)*0.25+Math.sin(2*Math.PI*f*2.005*t)*0.08;}
  return s*env;
},0.30,0);
put(8.10,1.9,t=>{
  const env=Math.min(1,t/0.4)*Math.exp(-t*0.75);
  return (Math.sin(2*Math.PI*880*t)*0.5+Math.sin(2*Math.PI*1320*t)*0.3)*env*0.5;
},0.10,0.2);
// ---- global fade & master
let peak=0;
for(let i=0;i<N;i++){L[i]=declip(L[i]*1.05);R[i]=declip(R[i]*1.05);peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}
const norm=0.85/(peak||1);
for(let i=0;i<N;i++){
  const t=i/SR;
  const fadeIn=Math.min(1,t/0.12), fadeOut=Math.min(1,Math.max(0,(DUR-t)/0.35));
  L[i]*=norm*fadeIn*fadeOut; R[i]*=norm*fadeIn*fadeOut;
}
// write wav 16bit stereo
const buf=Buffer.alloc(44+N*4);
buf.write('RIFF',0);buf.writeUInt32LE(36+N*4,4);buf.write('WAVE',8);buf.write('fmt ',12);
buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(2,22);
buf.writeUInt32LE(SR,24);buf.writeUInt32LE(SR*4,28);buf.writeUInt16LE(4,32);buf.writeUInt16LE(16,34);
buf.write('data',36);buf.writeUInt32LE(N*4,40);
for(let i=0;i<N;i++){
  buf.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(L[i]*32767))),44+i*4);
  buf.writeInt16LE(Math.max(-32767,Math.min(32767,Math.round(R[i]*32767))),46+i*4);
}
fs.writeFileSync('soundtrack.wav',buf);
console.log('wav ok peak',peak.toFixed(2));
