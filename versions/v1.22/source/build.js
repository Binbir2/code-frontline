const fs = require('fs');
const path = require('path');
const dir = __dirname;
const skel = fs.readFileSync(path.join(dir, 'skeleton.html'), 'utf8');
const libs = ['three.js', 'loader.js', 'map3data.js', 'kitdata.js', 'assets2.js', 'modeldata.js', 'game.js', 'mp.js', 'userprofile.js']
  .map(f => `<script>\n${fs.readFileSync(path.join(dir, f), 'utf8')}\n</script>`)
  .join('\n');
const out = skel.replace('<!--__LIBS__-->', libs);
const target = '/home/user/Doubao/chats/38459308930901762/demo.html';
fs.writeFileSync(target, out);
fs.writeFileSync(path.join(dir, 'demo.html'), out);
fs.writeFileSync('/home/user/Doubao/chats/38459308930901762/C++交火_联机版/index.html', out);
console.log('built', out.length, 'bytes ->', target);
