# v1.23 · 红蓝 5V5 与 Go 服务端（2026-12-09）

- 单机版：[release/C++交火_v1.23.html](release/C++交火_v1.23.html)
- 联机版：[release/联机版/](release/联机版/)（`C++交火_联机服务器.exe` + `C++交火_v1.23_单机可玩.html` + 使用说明）
- 源码：[source/](source/)（前端 9 个模块 + `skeleton.html` + `build.js`；`source/server/` 为 Go 服务端源码 `main.go` / `go.mod`）

## 改动

- 联机升级为**红蓝阵营 5V5**：自动分边、切换阵营、按队伍分列显示
- 房间内显示**玩家资料**（头像 + 昵称）与**红蓝比分**（`rmScoreA : rmScoreB`）、比分上限 20 / 50
- 游戏中显示「蓝 X : Y 红 · 比分上限 · 存活人数」
- 联机服务端由 Node 脚本换成 **Go 单文件可执行程序**，`go:embed` 内嵌同一份游戏页面，房主双击即开服并自动打开浏览器
- 联机包改名为 `C++交火_联机版_v1.23.zip`

## 构建

```bash
cd source && node build.js
cd source/server && cp ../demo.html web/index.html 2>/dev/null; go build main.go
```
