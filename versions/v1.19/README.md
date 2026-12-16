# v1.19 · 早期形态《代码战线》（2026-12-08）

- 单机版：[release/C++交火_v1.19.html](release/C++交火_v1.19.html)
- 上一版基线：[release/代码战线_v1.18.html](release/代码战线_v1.18.html)（原 v1.19 源码包中附带，早于本仓库归档起点）
- 源码：[source/](source/)（`skeleton.html` + `build.js` + 7 个模块）

## 内容

- 单文件 HTML 3D 第一人称射击游戏早期形态（源码文件头注释自《代码战线》v1.09 起）
- 已具备核心玩法：
  - **积木编程技能系统**：Scratch 式积木画布、实时生成 C++、算力成本
  - 配装与属性权衡（生命 / 体力 / 算力 40 点额度）
  - 练习模式 / 无尽模式
  - 5V5 别墅小镇与 3V3 球场两张地图
- 模块化源码：`three.js`、`loader.js`、`map3data.js`、`kitdata.js`、`assets2.js`、`modeldata.js`、`game.js`、`mapdata.js`、`skeleton.html`
- 尚为纯单机：**无联机、无加密存档**

## 构建

```bash
cd source && node build.js      # demo.html 与 release/C++交火_v1.19.html 逐字节一致
```
