# 历代版本目录

每个子目录对应一个版本，结构统一：

```text
vX.XX/
├─ README.md      该版本的改动说明（写清楚改了什么、怎么构建、已知边界）
├─ source/        分模块源码
│   ├─ skeleton.html   页面骨架 + 全部 CSS + 界面
│   ├─ build.js        构建脚本：node build.js → demo.html
│   ├─ three.js / loader.js   渲染引擎与 GLTF 加载器（three.js r128，MIT）
│   ├─ mapdata.js / map3data.js / kitdata.js / assets2.js / modeldata.js   内嵌 GLB 数据
│   ├─ game.js     主体：积木编辑器、地图建模、移动碰撞、射击、技能解释器、敌人 AI、主循环
│   ├─ mp.js       联机：轮询、房间同步、远端插值
│   ├─ userprofile.js  存档：资料卡、加密导入导出、密码锁
│   ├─ ui125.js    交互层：玻璃拖拽选择条、撤销栈（v1.25 起）
│   ├─ introdata.js / audiodata.js / opening.js   开场序列与配乐（v1.26 起）
│   └─ server/     Go 联机服务端 main.go + go.mod（v1.23 起）
└─ release/       可直接运行的打包产物
    ├─ C++交火vX.XX单机版.html    单机版（双击即玩）
    └─ 联机版/                    exe + web/index.html + 使用说明 + 单机版
```

| 版本 | 说明 |
| --- | --- |
| [v1.19](v1.19/README.md) | 早期形态《代码战线》 |
| [v1.20](v1.20/README.md) | 加密存档、密码锁、联机界面初版；附 Node 联机原型 |
| [v1.21](v1.21/README.md) | 指针锁定、磨砂 HUD、墙体体素碰撞与平台裙台 |
| [v1.22](v1.22/README.md) | 碰撞连续化、楼梯缝隙修补、菜单布局 |
| [v1.23](v1.23/README.md) | 红蓝 5V5、玩家资料与比分、Go 单文件服务端 |
| [v1.24](v1.24/README.md) | 局域网自动发现 + 跨机代理 |
| [v1.25](v1.25/README.md) | 玻璃拖拽条、撤销栈、蹲/滑姿态同步、台沿托举与闪现安全落点 |
| [v1.26](v1.26/README.md) | 首次启动不可跳过的开场序列 + 10 秒宣传动画 |
| [v1.27](v1.27/README.md) | 修复联机看不到对方移动，远端预测插值 |
| [v1.28](v1.28/README.md) | 发布前全量体检与打磨（**当前主推**） |

> v1.24–v1.26 当年未单独留存分模块副本，其 `source/` 由同版本单文件产物按原 `build.js` 模块顺序无损拆回，并已验证可重新拼出逐字节一致的单文件。