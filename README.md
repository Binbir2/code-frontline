# C++交火 · CODE FRONTLINE

[![Version](https://img.shields.io/badge/version-1.29-1e7fd8?style=flat-square)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
[![Three.js](https://img.shields.io/badge/three.js-r128-000000?style=flat-square)](https://threejs.org)
[![Single File](https://img.shields.io/badge/single--file-3.8%20MB-1e7fd8?style=flat-square)](#-为什么特别)
[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Windows%20LAN-5b7c9b?style=flat-square)](#-下载与运行)

> **一款把「积木编程」做成技能系统的 3D 第一人称射击游戏。**
> 整作是一个单文件 HTML：双击即玩，断网可用，不需要安装、不需要引擎、不需要联网。

![主界面](screenshots/menu.png)

---

## ✨ 为什么特别

- **积木即代码**：技能不是预制按钮，而是用 Scratch 式积木在画布里搭出来的一段**真 C++**。`if / while / for / switch` 可以嵌套，右侧实时生成规范代码，语法错误当场标红；按 `1 / 2 / 3` 就在战场上跑你自己写的程序。
- **属性权衡**：生命、移速、伤害、算力、稳定五项互相挤占，40 点额度只能取舍——写得更复杂，算力消耗就更高，复杂度有代价。
- **三张战场**：5V5 别墅小镇（32 米房区巷战）、3V3 球场（中央高台 + 四面楼梯）、练习场。
- **真碰撞**：3V3 分层高度格网 + 台沿自动托举（0.45–1.28 m 落差直接跨上去）、闪现落点三重校验；5V5 精确「圆 vs 碰撞箱」推出 + 切向滑动，贴墙绕角顺滑不卡壳。
- **自定义键位**：主界面「键位设置」可改绑全部 12 个动作键，撞键自动互换、随存档保存；首次开场动画可按 `Esc` 或点击「跳过」一键跳过。
- **零依赖单文件**：three.js、GLB 模型、贴图、WebAudio 合成音效、开场影像全部内嵌在一个 HTML 里，没有任何外链请求。
- **局域网联机**：房主双击即开服，自动发现同网段房间，跨机请求自动代理转发；位置 / 姿态 / 射击 / 血量 / 比分全部同步，红蓝 5V5。

---

## 🎮 下载与运行

最新版本 **v1.29**（历代版本见下方[版本一览](#-版本一览)）：

| 版本 | 文件 | 怎么玩 |
| --- | --- | --- |
| **单机版** | [`versions/v1.29/release/C++交火v1.29单机版.html`](versions/v1.29/release/C++交火v1.29单机版.html) | 下载后用 Chrome / Edge 双击打开。练习场、无尽波次、配装、技能积木、开场动画全部可用，完全离线 |
| **联机版** | [`versions/v1.29/release/联机版/`](versions/v1.29/release/联机版/) | Windows 双击 `C++交火v1.29联机版.exe` 开服；队友用浏览器打开房主给出的局域网地址加入，红蓝 5V5 |

> 联机版首次启动若弹出 Windows 防火墙提示，请勾选「专用网络」并允许访问，否则队友连不上。
> 手机端打开会显示「请在电脑上打开」提示层——本作依赖键盘鼠标，手机无法正常操作。

### 操作

| 按键 | 功能 | 按键 | 功能 |
| --- | --- | --- | --- |
| `W A S D` | 移动 | `Shift` | 冲刺 |
| 鼠标 | 瞄准 | `Ctrl` | 蹲下（冲刺中按 = 滑铲） |
| 鼠标左键 | 开火 | 鼠标右键 | 开镜 |
| `R` | 换弹 | `E` | 拾取补给 |
| `Space` | 跳跃 | `1 / 2 / 3` | 技能 1 / 2 / 3 |
| `Tab` | 战术底盘（暂停 / 配装） | `Esc` | 暂停 / 释放鼠标 / 关闭弹层 |
| 滚轮 | 切换武器 | | |

> 以上按键均可在主界面底部「键位设置」中自定义，撞键自动互换，设置随存档保存。首次启动的开场动画可按 `Esc` 或点击右上角「跳过」。

![键位设置](screenshots/keys.png)

---

## 🧱 核心玩法：积木即技能

![积木编程界面](screenshots/build.png)

- **左侧积木库**：声明 / 读取 / 运算 / 控制流 / 动作 / 道具 六大类，共 44 块积木。
- **中间画布**：拖拽拼装，`如果 / 循环 N 次 / 当循环 / 多分支` 可嵌套；拖入垃圾桶即删除。
- **右侧实时 C++**：每块积木对应一行标准 C++，底部实时做语法检查与算力成本估算。
- **三个技能槽**：每个槽位可设「开关 / 长按 / 点击」三种触发模式；开启后按 1 秒一拍重复执行，算力按程序规模持续扣减，见底自动关闭。
- **顶栏只有四个动作**：预设技能、撤销（40 步撤销栈）、保存、返回大厅。

![实战](screenshots/gameplay.png)

---

## 🗂 版本一览

所有历史版本（**源码 + 打包产物 + 改动说明**）都完整保留在 [`versions/`](versions/) 目录下。每个版本目录里的 `README.md` 就是该版本的改动说明。

| 版本 | 日期 | 一句话亮点 | 源码 | 产物 | 说明 |
| --- | --- | --- | --- | --- | --- |
| v1.29 | 2026-12-16 | 自定义键位、开场可跳过；5V5 移速放慢 + 木箱 3/4 身位高；精确圆碰撞贴边不卡壳 | [source](versions/v1.29/source/) | [release](versions/v1.29/release/) | [改动](versions/v1.29/README.md) |
| v1.28 | 2026-12-14 | 发布前全量体检：位置回执轻量化、HUD 可读性、联机与 UI 细节修复 | [source](versions/v1.28/source/) | [release](versions/v1.28/release/) | [改动](versions/v1.28/README.md) |
| v1.27 | 2026-12-13 | 修复联机「看不到对方移动」，远端预测插值 | [source](versions/v1.27/source/) | [release](versions/v1.27/release/) | [改动](versions/v1.27/README.md) |
| v1.26 | 2026-12-10 | 首次启动不可跳过的开场序列 + 10 秒宣传动画 + 配乐 | [source](versions/v1.26/source/) | [release](versions/v1.26/release/) | [改动](versions/v1.26/README.md) |
| v1.25 | 2026-12-09 | 玻璃拖拽选择条、搭建区四按钮与撤销栈、蹲/滑姿态同步、台沿托举 | [source](versions/v1.25/source/) | [release](versions/v1.25/release/) | [改动](versions/v1.25/README.md) |
| v1.24 | 2026-12-09 | 局域网自动发现 + 跨机代理转发 | [source](versions/v1.24/source/) | [release](versions/v1.24/release/) | [改动](versions/v1.24/README.md) |
| v1.23 | 2026-12-09 | 红蓝阵营 5V5、玩家资料、比分；Go 单文件服务端 | [source](versions/v1.23/source/) | [release](versions/v1.23/release/) | [改动](versions/v1.23/README.md) |
| v1.22 | 2026-12-08 | 碰撞连续化、楼梯缝隙修补；菜单资料框右上、操作说明折叠 | [source](versions/v1.22/source/) | [release](versions/v1.22/release/) | [改动](versions/v1.22/README.md) |
| v1.21 | 2026-12-08 | 指针锁定、HUD 浅色磨砂玻璃、墙体体素碰撞与平台裙台 | [source](versions/v1.21/source/) | [release](versions/v1.21/release/) | [改动](versions/v1.21/README.md) |
| v1.20 | 2026-12-08 | 加密存档与密码锁、联机界面初版、HUD 紧凑化（附 Node 联机原型） | [source](versions/v1.20/source/) | [release](versions/v1.20/release/) | [改动](versions/v1.20/README.md) |
| v1.19 | 2026-12-08 | 早期形态《代码战线》：积木编程 + 双地图 + 练习/无尽 | [source](versions/v1.19/source/) | [release](versions/v1.19/release/) | [改动](versions/v1.19/README.md) |

完整的逐版本改动记录见 [`CHANGELOG.md`](CHANGELOG.md)。

---

## 📁 仓库结构

```text
code-frontline/
├─ README.md              项目主页（本文件）
├─ CHANGELOG.md           历代版本完整改动记录
├─ CREDITS.md             借物表：第三方库、素材与工具
├─ DISCLAIMER.md          声明与免责
├─ LICENSE                MIT 许可（代码部分）
├─ screenshots/           主界面 / 实战 / 积木编程 截图
├─ docs/                  游戏设计文档、交互树与代码逻辑树
├─ promo/                 10 秒宣传片工程（Canvas 动画 + 合成配乐）
└─ versions/
   ├─ v1.19/ … v1.29/     每个版本：README.md（改动说明）+ source/ + release/
   └─ …
```

每个版本目录的约定：

- `README.md` —— 该版本改了什么、有什么已知问题；
- `source/` —— 分模块源码（`skeleton.html` + `build.js` + 各 JS 模块；v1.23 起含 `server/` Go 服务端源码）；
- `release/` —— 可直接运行的打包产物（单机版 HTML、联机版 exe / web / 使用说明）。

---

## 🔧 从源码构建

需要 Node.js 18+（仅用于拼接，无 npm 依赖）。

```bash
cd versions/v1.29/source
node build.js        # 产物：同目录下 demo.html（约 3.8 MB 单文件）
```

`build.js` 把 `skeleton.html` 里的 `<!--__LIBS__-->` 占位符按顺序替换为内联模块：

```text
three.js → loader.js → map3data.js → kitdata.js → assets2.js → modeldata.js
→ game.js → mp.js → userprofile.js → ui125.js → introdata.js → audiodata.js → opening.js
```

- **单机版**：`demo.html` 就是最终的 `C++交火v1.29单机版.html`；
- **联机版网页**：把 `demo.html` 复制为 `web/index.html`（Go 服务端 `go:embed` 读取）。

### 联机服务端（Go 1.21+，仅标准库）

```bash
cd versions/v1.29/source/server
go build -o codefront-lan.exe main.go     # 本机平台直接 go run main.go 也行
./codefront-lan -port 27015 -no-open      # -no-open：不自动打开浏览器（可选）
```

服务端是一个单文件 HTTP 服务：`go:embed` 内嵌 `web/index.html`，内存房间状态 + 100 ms tick，无需数据库；默认监听 `27015` 端口并自动打开浏览器，界面里创建 / 加入房间即可。

> 说明：各版本 `source/build.js` 在仓库里已统一改为**只输出到本目录 `demo.html`**（原开发脚本写死了开发机绝对路径）。v1.24–v1.26 当年未单独留存分模块副本，`source/` 由同版本单文件产物按原脚本顺序**无损拆回**，并已验证可重新拼出逐字节一致的单文件。

---

## 🛠 技术栈

| 层 | 用了什么 |
| --- | --- |
| 运行时 | 浏览器 + WebGL，**three.js r128**（内联，不走 CDN） |
| 场景 / 物理 | 全部自写：分层高度格网碰撞（圆柱体玩家）、台阶 / 楼梯 / 裙台、台沿托举、闪现落点校验、射线命中（AABB 身体 + 头部球 ×2） |
| 音效 | Web Audio API：振荡器 + 包络实时合成枪声、脚步、命中、技能音效，不加载音频文件 |
| 交互 | Pointer Lock API（不支持时降级为拖拽转视角）+ Canvas 2D 积木画布拖拽 |
| 存档 | Web Crypto `SHA-256` 派生密钥 + 自写 CTR keystream / HMAC 标签，导出为密文包；密码锁 |
| 构建 | Node.js 脚本 `build.js`：拼接 13 个模块 → 单文件 HTML（无 webpack） |
| 联机 | Go 标准库 `net/http`：单文件 exe、`go:embed` 内嵌网页、内存房间、100 ms tick、局域网 96 并发自动发现、跨机代理 |
| 开场 / 宣传片 | `iframe.srcdoc` 内嵌 Canvas/DOM 开场动画 + Canvas 2D 逐帧宣传动画 + 脚本合成 MP3 配乐 |
| 开发期测试 | Playwright + Chromium（SwiftShader）无头回归：上楼、闪现、撤销栈、多分辨率布局 |

**联机协议**：客户端约 60–150 ms 轮询 `/api/state`，动作经 `/api/act` 上报（ready / team / settings / start / back / leave / pos / hit）；服务端权威判定——命中伤害钳制 1–120、同队或已死目标拒绝、死亡 3 秒复活、比分到上限结束。位置包附带蹲姿 `c` 与滑铲 `sl`，远端玩家模型会真的蹲下和滑铲。

---

## 📚 文档

- [`docs/游戏设计v1.25.md`](docs/游戏设计v1.25.md) —— 游戏设计、运行逻辑、技术选型与已知边界
- [`docs/交互树与代码逻辑树v1.25.md`](docs/交互树与代码逻辑树v1.25.md) —— 界面交互树、代码逻辑树与五条关键调用链
- [`CHANGELOG.md`](CHANGELOG.md) —— 历代版本改动
- [`promo/`](promo/) —— 10 秒宣传片 `C++交火v1.25_宣传片.mp4` 与可复现的 Canvas 动画工程

---

## 🙏 致谢与借物表

完整清单见 [`CREDITS.md`](CREDITS.md)。核心第三方组件：

- [three.js](https://threejs.org) r128（MIT License，Copyright © 2010-2021 three.js authors）
- GLTFLoader（three.js examples，MIT）
- Node.js · Go 标准库 · Playwright（仅开发期）

内嵌 GLB 模型 / 贴图 / 开场动画来自项目作者提供的素材，原始出处与授权信息请见借物表说明。

---

## ⚖️ 声明与许可

- **代码**：以 [MIT License](LICENSE) 开源。
- **美术 / 模型 / 开场影像等素材**：版权归各原作者所有，**不在 MIT 授权范围内**，详见 [`CREDITS.md`](CREDITS.md)。
- 使用前请阅读 [`DISCLAIMER.md`](DISCLAIMER.md)（项目性质、联机安全提示、免责条款）。
- 游戏内容纯属虚构，与任何现实人物、团体、品牌无关。