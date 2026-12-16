# v1.26 · 首次启动开场序列（2026-12-10）

- 单机版：[release/C++交火v1.26单机版.html](release/C++交火v1.26单机版.html)
- 联机版：[release/联机版/](release/联机版/)
- 源码：[source/](source/)

## 改动

- 新增**首次启动开场序列**：进入游戏界面前播放，**不可跳过**，总时长约 37 秒（单机版 / 联机版共用）
  - **A 段**：内嵌 `full-opening.html` 展示动画（`iframe.srcdoc`，纯本地资源，节奏提速 1.55×）→ `introdata.js`
  - **B 段**：10 秒游戏宣传动画（Canvas 2D 逐帧绘制，状态即时间）→ `opening.js`
  - **配乐**：脚本合成约 10 秒 stinger，内联为 `audiodata.js`
- 播放结束写入 `localStorage` 键 `codefront_intro_v1`，之后启动直接进入主菜单
- 新增源码模块：`opening.js`、`introdata.js`、`audiodata.js`、`build-intro.js`

## 构建说明

- 该版本当年未单独留存分模块源码副本；`source/` 由同版本单文件产物按原 `build.js` 的模块顺序**无损拆回**（`three/loader/map3data/kitdata/assets2/modeldata/game/mp/userprofile/ui125/introdata/audiodata/opening` + `skeleton.html`），已验证 `node build.js` 可重新拼出逐字节一致的文件（md5 `9e96a75ac0f9c250ea5c9c398bda8476`）
