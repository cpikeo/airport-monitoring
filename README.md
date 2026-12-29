# 保山机场 5G-A 防侵入监测平台

后台管理、移动端、数字孪生指挥大屏三端，共用一套服务端业务状态。演示数据均为 `SIMULATED`，不控制任何真实设备。

| 入口 | 说明 |
| --- | --- |
| `#/portal` | 系统首页（登录后默认） |
| `#/` … `#/holidays` | 管理后台 |
| `#/mobile` | 移动端（屏宽 ≤640px 自动进入） |
| `#/cockpit` | 指挥大屏 |

演示账号：`admin / Admin@2026`；`tower`、`apply`、`operator`、`watch` 密码 `Demo@2026`；首次改密 `newuser / Init@2026`。短信验证码在演示模式下页面回显。

## 结构

- `src/domain`：跑道状态机、业务模型与权限目录（两端同一份）
- `src/server`：会话、业务操作（权限与状态转换在此强制）、播种、存储
- `src/app/api`：`auth`、`state`、`op`、`health`
- `src/airport`：界面（后台、`mobile/`、`cockpit/`）
- `public/models`：GLB 资产与清单；`scripts/assets-src`：Sculta 源文件

本地初始化：`npx drizzle-kit push`，首次读取时自动写入演示数据。管理员可在右上角菜单复位。

审计、功能差异、许可与验收状态见 [docs/DELIVERY.md](docs/DELIVERY.md)。
