# v1.20 · 加密存档与联机界面初版（2026-12-08）

- 单机版：[release/C++交火_v1.20.html](release/C++交火_v1.20.html)
- 联机原型：[联机版-v1.2.0-Node/](联机版-v1.2.0-Node/)（Node.js 零依赖局域网服务器 `server.js` + 启动脚本 + 启动说明）
- 源码：[source/](source/)（新增 `mp.js`、`userprofile.js`）

## 改动

- **加密存档**（`userprofile.js`）：
  - 玩家资料卡（头像 / 昵称 / 灵敏度）、导入信息 / 导出信息
  - Web Crypto `SHA-256` 派生密钥 + 自写 CTR keystream，密文包带 16 字节 HMAC 标签防篡改
  - **密码锁** `lockScreen`：设过密码后启动需验证；忘记密码可清除站点数据重置
- **联机界面初版**：局域网大厅 `lanScreen`（房间名 / 地图 / 比分）、房间页、准备 / 开局、死亡与复活倒计时面板
- **HUD 紧凑化**：底栏重做（`#hudDock`）
- 3V3 球场碰撞数据补充：平台 / 清墙（`yardPlatforms` / `yardClearWall` / `yardFlight`）
- 附 **Node.js 局域网联机原型**（`v1.2.0 联机版`）：同一局域网内运行 `node server.js`，浏览器访问房主地址即可建房 / 加入

## 构建

```bash
cd source && node build.js
```

> 备注：`source/` 取自当年归档的源码包，与 `release/C++交火_v1.20.html` 相比仅少 2 行（密码锁下方的「忘记密码：清除本站浏览数据可重置本地存档」提示），以 `release/` 中的 HTML 为最终产物。
