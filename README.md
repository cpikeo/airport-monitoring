# 保山云瑞机场 · 空地一体化数字孪生可视化指挥中心

| 入口 | 说明 |
| --- | --- |
| `#/cockpit`（默认） | 指挥大屏 |
| `#/`、`#/alerts`、`#/runway` … | 管理后台（未改动） |

## 结构
- `src/views`、`src/components`：管理后台
- `src/cockpit`：指挥大屏（`engine/` 三维引擎、地形与标记；`data/` 业务与测绘数据；`components/` 界面）
- `src/store.tsx`：两端共用的状态、处置与审计日志

## 地理数据与可信状态
| 数据 | 来源 | 状态 |
| --- | --- | --- |
| 卫星影像 | Esri World Imagery | 第三方，非实时 |
| 地形 | AWS Terrain Tiles (Terrarium)，飞行区整平 | PROVISIONAL |
| 跑道 / 滑行道 / 机坪 / 建筑轮廓 | 影像目视数字化 `data/baoshanSurvey.ts` | PROVISIONAL |
| 建筑高度、净空保护区、塔台位置 | 示意 | UNVERIFIED |
| 告警与资源台账、目标航迹、设备 | 演示数据 | SIMULATED |
| ADS-B / 雷达实时链路 | 未接入 | MISSING |

坐标统一为 WGS84，未混用 GCJ-02 / CGCS2000。告警坐标由后台 800×420 态势示意图换算，接入真实 GIS 时应替换 `model.ts` 中的 `schematicToGeo`。
正式使用前须以测绘成果或 AIP 航图核验跑道与飞行区要素；在线底图需确认使用授权。

## 快捷键
空格：回放 / 暂停 · R：回到全景 · H：沉浸模式 · F：全屏 · Esc：关闭弹层、退出跟随与巡航

Cesium、影像与地形在运行时从公网加载，需要联网。
