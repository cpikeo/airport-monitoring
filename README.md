# 保山云瑞机场 · 空地一体化数字孪生指挥中心

由原仓库的两套代码融合为一个 Vite + React 应用。

| 入口 | 说明 |
| --- | --- |
| `#/cockpit`（默认） | 指挥大屏 |
| `#/`、`#/alerts`、`#/runway` … | 管理后台（页面路径与原项目一致） |

## 结构
- `src/views`、`src/components`：管理后台页面与组件
- `src/cockpit`：指挥大屏（界面、三维引擎、模型）
- `src/lib/records-api.ts`：统一数据层（浏览器 localStorage）。接回 PostgreSQL 时，按相同职责替换为接口调用即可
- `src/store.tsx`：两端共用的状态、处置与审计日志

## 大屏快捷键
空格：回放 / 暂停 · R：回到全景 · H：沉浸模式 · F：全屏 · Esc：退出跟随与巡航

Cesium 引擎与卫星影像在运行时从公网加载，需要联网。
