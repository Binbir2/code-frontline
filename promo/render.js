const { chromium } = require('playwright');
const fs=require('fs');
const FPS=+(process.argv[2]||60), OUT=process.argv[3]||'frames';
(async()=>{
  if(!fs.existsSync(OUT)) fs.mkdirSync(OUT,{recursive:true});
  const b=await chromium.launch({executablePath:'/usr/local/bin/chromium',
    args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--font-render-hinting=none','--force-color-profile=srgb']});
  const p=await (await b.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1})).newPage();
  await p.addInitScript(()=>{window.__PAUSED=1;});
  await p.goto('file://'+process.cwd()+'/promo.html');
  await p.evaluate(()=>document.fonts.ready);
  await p.waitForTimeout(500);
  const N=Math.round(10*FPS);
  const t0=Date.now();
  for(let i=0;i<N;i++){
    await p.evaluate(t=>window.seek(t), i/FPS);
    await p.screenshot({path:`${OUT}/${String(i).padStart(4,'0')}.jpg`, type:'jpeg', quality:96});
    if(i%30===0) console.log(i, ((Date.now()-t0)/1000).toFixed(1)+'s');
  }
  console.log('frames',N,'total',((Date.now()-t0)/1000).toFixed(1)+'s');
  await b.close();
})();
