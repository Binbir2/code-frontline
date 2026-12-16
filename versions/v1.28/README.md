# v1.28 · 发布前体检（2026-12-14）

> 发布候选版本 · 本仓库当前主推版本

- 单机版：[release/C++交火v1.28单机版.html](release/C++交火v1.28单机版.html)（3,763,942 字节，md5 `5afaeb6f3a6bfa4fe09f324457be3fdd`）
- 联机版：[release/联机版/](release/联机版/)（`C++交火v1.28联机版.exe` 9,978,880 字节 + `web/index.html` + 使用说明 + 单机版）
- 源码：[source/](source/)（前端 13 个模块 + `skeleton.html` + `build.js`；`source/server/` 为 Go 服务端）

## 改动

### 联机
- 位置上报响应由整包房间快照改为 **12 字节轻量回执** `{ok:true}`；10 人局 2189 req/s 压测通过
- 大厅玩家列表按数据签名**增量渲染**，头像不再随轮询闪烁；房主改地图 / 比分时下拉框不被轮询重置
- 联机重生回到**队伍出生点**

### 主界面与交互
- 修复配装方案条窄窗口「点不动」：`bindStrip` 改为位移 > 6 px 才 `setPointerCapture`
- 右上资料条与右栏等宽（`ui125.js` 末尾 `syncRail`）
- `Esc` 逐层关闭弹层（`closeTopModal`）
- 标题中性化为「C++交火 · CODE FRONTLINE v1.28」+ 内联 SVG favicon
- 手机端 `#mobileGate` 桌面端提示层

### HUD 与结算
- HUD 在 1560 px / 2100 px 两档放大，浅色主题技能状态文字对比度修正
- 结算面板浅底对比度提升（`#resultPanel.modal .panel`）
- 删除废弃 `#hudBottom` 重复 id 块

### 构建与文案
- `build.js` 自动同步 `web/index.html`（Go `go:embed` 读取）
- 联机大厅文案修正为「C++交火v1.28联机版.exe」

## 构建

```bash
cd source && node build.js      # 产出 demo.html，等同于 release/ 中的单机版 HTML
# 联机版：把 demo.html 复制为 source/server/web/index.html，再 go build main.go
```

## 已知边界

- Windows exe 在 Linux 上交叉编译，只做了 PE32+ 文件结构与内嵌页面字节级校验，未在 Windows 真机运行
- 浏览器自动化基于 SwiftShader 软渲染，帧率类表现不作为判定依据
