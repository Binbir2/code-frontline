/* v1.29 构建脚本 · 把源码模块按顺序注入 skeleton.html，输出到本目录 demo.html
 * 用法：node build.js
 * 发布时把 demo.html 复制为单机版 HTML；联机版再复制为 web/index.html（Go 服务端 go:embed 读取）。
 */
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const skel = fs.readFileSync(path.join(dir, 'skeleton.html'), 'utf8');
const libs = ['three.js', 'loader.js', 'map3data.js', 'kitdata.js', 'assets2.js', 'modeldata.js', 'game.js', 'mp.js', 'userprofile.js', 'ui125.js', 'introdata.js', 'audiodata.js', 'opening.js']
  .map(f => `<script>\n${fs.readFileSync(path.join(dir, f), 'utf8')}\n</script>`)
  .join('\n');
const out = skel.replace('<!--__LIBS__-->', libs);
fs.writeFileSync(path.join(dir, 'demo.html'), out);
console.log('built', out.length, 'bytes ->', path.join(dir, 'demo.html'));
