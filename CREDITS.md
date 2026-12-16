# 借物表 · CREDITS & ACKNOWLEDGEMENTS

《C++交火 · CODE FRONTLINE》使用了以下第三方组件、开源库与外部素材。感谢所有原作者与开源社区。

> 标注「**待核实**」的条目表示：素材确实内嵌在仓库中，但从仓库内容无法确认原始作者与授权条款。若你是权利人或有准确出处，欢迎提交 Issue 补充，我们会立即更正。

---

## 一、开源库 / 运行时

| 组件 | 版本 | 用途 | 许可证 | 版权 / 来源 |
| --- | --- | --- | --- | --- |
| [three.js](https://github.com/mrdoob/three.js) | r128 | 3D 渲染引擎：几何、材质、光照、相机、阴影、雾 | **MIT** | Copyright © 2010-2021 three.js authors — 内联于 `three.js` 模块（文件头保留 `@license` 声明） |
| three.js `GLTFLoader` | r128 examples | 解析 GLB / glTF 模型与动画 | **MIT** | 同上 — 内联于 `loader.js` |
| Go 标准库 `net/http`、`embed` | Go 1.21 | 局域网联机服务端（单文件 exe、内嵌页面、HTTP 接口、局域网扫描） | BSD-3-Clause（Go 项目） | 仅链接使用，未复制源码 |

**构建 / 开发期工具**（不随游戏二进制分发）：

| 工具 | 用途 | 许可证 |
| --- | --- | --- |
| Node.js + 自写 `build.js` | 把 `skeleton.html` 与 13 个 JS 模块拼接为单文件 HTML | Node.js 为 MIT |
| Playwright + Chromium（SwiftShader 软渲染） | 开发期无头回归测试（上楼、闪现、撤销栈、多分辨率布局）与截图 | Apache-2.0 / BSD |
| Go 工具链 | 交叉编译 Windows 服务端 exe | BSD-3-Clause |

---

## 二、美术与音频素材

| 素材 | 位置（模块） | 来源 / 作者 | 授权说明 |
| --- | --- | --- | --- |
| 角色模型 `character-soldier`（士兵 GLB，含骨骼 / 动画） | `modeldata.js` | 项目作者提供的内嵌 GLB（由 UnityGLTF 导出） | **待核实**：原始作者与授权条款未在仓库中记录 |
| 武器模型（匕首 / 手枪 / 步枪 / 狙击，GLB） | `assets2.js` | 项目作者提供的内嵌 GLB（由 UniGLTF-1.27 导出） | **待核实** |
| 建筑套件 `Building_01` 等（GLB） | `kitdata.js` | 项目作者提供的内嵌 GLB（由 FBX2glTF v0.9.7 转换） | **待核实** |
| 5V5 别墅小镇地图 GLB（含碰撞体） | `mapdata.js` | 内嵌 GLB（由 FBX 经 `fbx-to-glb` / three.js FBXLoader 转换） | **待核实**：原始作者与授权条款未在仓库中记录 |
| 3V3 球场 GLB 几何数据 | `map3data.js` | 内嵌 GLB（`window.MAP3_B64`） | **待核实**；碰撞格网与楼梯由 `game.js` 自建 |
| 3V3 球场 / 别墅小镇碰撞体、楼梯、台沿 | `game.js` | 代码程序化建模 | 项目自有 |
| 贴图（地面、枪口焰、烟雾、弹孔等） | `game.js` | 代码 / Canvas 程序化生成 | 项目自有 |
| 全部音效（枪声、脚步、命中、技能、UI） | `game.js` 中 `Sfx` | **Web Audio API 实时合成**（振荡器 + 包络），不加载任何音频文件 | 项目自有 |
| 首次启动开场动画 A 段（Full Stack 展示动画） | `introdata.js`（原始文件 `full-opening.html`） | 由项目作者提供并内嵌，节奏提速 1.55× | 项目作者提供；如为第三方作品请补充出处 |
| 开场配乐（约 10 秒 stinger） | `audiodata.js` | 由 `build-intro.js` 脚本合成生成 | 项目自有 |
| 10 秒宣传片《C++交火 v1.25》及配乐 | `promo/` | `promo.html` Canvas 逐帧动画 + `audio.js` 纯合成配乐 | 项目自有 |
| 界面图标（favicon、工具行图标等） | `skeleton.html` | 内联 SVG 自绘 | 项目自有 |
| 字体 | — | 仅使用系统字体栈（`system-ui`、`Consolas` 等），**未内嵌任何字体文件** | 不适用 |

> **关于模型来源的说明**：内嵌 GLB 由 FBX / Unity 资产转换而来（文件元数据可见 `FBX2glTF`、`UnityGLTF`、`UniGLTF`），仓库历史中未保留原始素材包的名称与许可文本。如这些模型来自公开素材包（例如低多边形 FPS 地图 / 角色素材），请在发布前把**素材包名称、作者、原始链接与许可证**补入上表对应行；若无法确认授权，建议将其替换为自制或明确 CC0 / CC-BY 授权的素材。

---

## 三、文档与协作

| 项目 | 说明 |
| --- | --- |
| `docs/游戏设计v1.25.md`、`docs/交互树与代码逻辑树v1.25.md` | 项目自有设计文档 |
| `交互树与代码逻辑树v1.25.md` 中引用的 three.js、Web Audio、Pointer Lock、Web Crypto 等 | 均为各规范 / 库的公开名称，无代码复制 |
| 开发协作 | 豆包 / 飞书文档（文档协作与自动化交付） |

---

## 四、如何补充 / 更正

如果你认为本项目中的某项素材侵犯了你的权利，或希望补充出处与许可证信息：

1. 在仓库提交 Issue，标题注明 `[CREDITS]`，并附上素材名称、原始链接与许可证；
2. 我们会尽快在 `CREDITS.md` 中更新，或按权利人要求移除相关素材。

许可证正文见 [`LICENSE`](LICENSE)，免责与使用边界见 [`DISCLAIMER.md`](DISCLAIMER.md)。