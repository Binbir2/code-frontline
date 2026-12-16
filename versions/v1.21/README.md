# v1.21 · 指针锁定与磨砂 HUD（2026-12-08）

- 单机版：[release/C++交火_v1.21.html](release/C++交火_v1.21.html)
- 源码：[source/](source/)

## 改动

- **Pointer Lock 指针锁定**正式启用；锁定失败自动降级为拖拽转视角（`onLockFail` / `useDragFallback`）
- **HUD 浅色磨砂玻璃**：底栏 `backdrop-filter: blur(22px) saturate(180%)`，浅色主题文字配色
- 碰撞：**墙体体素**——把模型里所有竖直面都计入碰撞，避免细柱 / 薄板穿模
- 3V3 球场新增**平台外沿裙台**（四周 0.45 m 宽沿），转到楼梯口不会踏空
- 枪口世界坐标 `muzzleWorld` 修正

## 构建

```bash
cd source && node build.js      # demo.html 与 release/C++交火_v1.21.html 逐字节一致
```
