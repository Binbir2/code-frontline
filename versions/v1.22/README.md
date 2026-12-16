# v1.22 · 碰撞连续化与菜单布局（2026-12-08）

- 单机版：[release/C++交火_v1.22.html](release/C++交火_v1.22.html)
- 源码：[source/](source/)

## 改动

- **碰撞连续化**：
  - 格内存在抬脚够不着的高台 / 裙台顶面时按墙处理，不再走进平台侧沿
  - 楼梯踏步沿坡向两端各多涂 0.10 m，消除相邻踏步间的高度缝隙；楼梯两侧碰撞墙外扩 0.22 m 防侧漏
- **菜单布局**：资料框移到右上角；存档按钮收拢为小尺寸图标按钮（`saveFab` / `saveMenu`）
- **操作说明**改为折叠分区（`details.help-sections`）
- 版本号写入存档 `ver: '1.22'`

## 构建

```bash
cd source && node build.js      # demo.html 与 release/C++交火_v1.22.html 逐字节一致
```
