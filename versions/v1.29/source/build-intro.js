// 把用户提供的 full-opening.html 打包成可直接内嵌的字符串资源
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SRC = '/home/user/.doubao/agent_mode/workspace/.sessions/38459308930901762/attachments/full-opening.html';
const TMP = '/tmp/introimg';
const OUT = path.join(__dirname, 'introdata.js');
const SPEED = 1.55;

let html = fs.readFileSync(SRC, 'utf8');
const urls = Array.from(new Set(html.match(/src="(https:\/\/media\.doubao\.com[^"]+)"/g) || []))
  .map(s => s.slice(5, -1));

fs.mkdirSync(TMP, { recursive: true });
const map = {};
urls.forEach((u, i) => {
  const raw = path.join(TMP, `raw${i}.png`);
  const small = path.join(TMP, `s${i}.png`);
  execFileSync('curl', ['-sS', '-L', '-o', raw, u]);
  // 缩到长边 240px，控制内嵌体积
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-vf',
    "scale='if(gt(iw,ih),min(240,iw),-2)':'if(gt(iw,ih),-2,min(240,ih))'", '-frames:v', '1', small]);
  const b64 = fs.readFileSync(small).toString('base64');
  map[u] = 'data:image/png;base64,' + b64;
});
for (const u of urls) html = html.split(u).join(map[u]);

// 注入：提速、隐藏重播、屏蔽按键、结束回报
const patch = `
<style>#replay{display:none!important}</style>
<script>
(function(){
  var SPEED = ${SPEED};
  var real = performance.now.bind(performance);
  var t0 = real();
  try { performance.now = function(){ return t0 + (real() - t0) * SPEED; }; } catch(e){}
  // 屏蔽重播
  window.addEventListener('keydown', function(e){ e.stopPropagation(); }, true);
  var END = 41.0;                       // 原时间轴：定格片尾
  function tick(){
    var elapsed = (real() - t0) / 1000;
    if (elapsed >= END / SPEED) {
      try { parent.postMessage({ t: 'cf-intro-done' }, '*'); } catch(e){}
      return;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
<\/script>
`;
html = html.replace('</body>', patch + '</body>');

const js = 'window.__INTRO_HTML = ' + JSON.stringify(html).replace(/<\/script/g, '<\\/script') + ';\n';
fs.writeFileSync(OUT, js);
console.log('introdata.js', (js.length / 1024 / 1024).toFixed(2) + 'MB', 'imgs', urls.length, 'speed', SPEED);
