# 保山云瑞机场 · 空地一体化数字孪生可视化指挥中心

| 入口 | 说明 |
| --- | --- |
| `#/cockpit`（默认） | 指挥大屏 |
| `#/`、`#/alerts`、`#/runway` … | 管理后台（未改动） |

## 指挥大屏要点
- **跑道基准**：所有空地事件以「里程 K · 侧距 · 场高」表达；底部空地剖面与三维场景、告警列表联动。
- **空间告警瞄点**：形状 = 风险等级，环开合 = 是否确认，脉冲只给当前焦点；设计见 `docs/ALERT-SYSTEM.md`。
- **光照**：日间（默认）/ 黄昏 / 夜航；含助航灯光与停止排灯联动（示意，不控制真实设备）。
- **影像优先**：卫星底图下隐藏程序化道面与道路，切换暗色 / 离线底图时恢复。影像非实时，最高 z18。
- **动态**：可冻结全部场景动态；系统开启“减少动态”时默认冻结、镜头直接切换。
- **对象绑定**：车辆、人员与后台台账为按车种 / 姓名的 DEMO 绑定。
- 文档：`docs/ACCEPTANCE.md`（验收与回归）、`docs/ALERT-SYSTEM.md`（告警瞄点）、`docs/ASSETS.md`（资产规范）。

## 结构
- `src/views`、`src/components`：管理后台
- `src/cockpit`：指挥大屏（`engine/` 三维引擎、地形与标记；`assets3d/` 三维资产生产；`data/` 业务与测绘数据；`components/` 界面）
- `assets/models`：导出的 GLB 资产与 `manifest.json`（ID、分级、可信度、版本、尺寸、面数、校验结果）
- `src/store.tsx`：两端共用的状态、处置与审计日志

## 地理数据与可信状态
| 数据 | 来源 | 状态 |
| --- | --- | --- |
| 卫星影像 | Esri World Imagery | 第三方，非实时 |
| 地形 | AWS Terrain Tiles (Terrarium)，飞行区整平 | PROVISIONAL |
| 跑道 / 滑行道 / 机坪 / 建筑轮廓 | 影像目视数字化 `data/baoshanSurvey.ts` | PROVISIONAL |
| 周边道路、建筑、水系、滑行道 | © OpenStreetMap contributors (ODbL) | PROVISIONAL |
| 塔台平面位置 | 影像识别圆形管制室 | PROVISIONAL |
| 建筑高度、净空保护区、助航灯与台站布局 | 示意 | UNVERIFIED |
| 植被点位 | 影像颜色与纹理分类推断 | UNVERIFIED |
| 告警与资源台账、目标航迹、设备 | 演示数据 | SIMULATED |
| ADS-B / 雷达实时链路 | 未接入 | MISSING |

坐标统一为 WGS84，未混用 GCJ-02 / CGCS2000。告警坐标由后台 800×420 态势示意图换算，接入真实 GIS 时应替换 `model.ts` 中的 `schematicToGeo`。
正式使用前须以测绘成果或 AIP 航图核验跑道与飞行区要素；在线底图需确认使用授权。

## 三维资产
- 分级：Hero（航站楼、塔台、客机）· Secondary（车辆、无人机、鸟类、人员、感知设备）· Environment（场道、建筑群、围界、道路、植被）。
- 可信度：参考重建 / 概念模型 / 开放数据。没有测绘或 BIM 数据，**不含任何测绘级模型**。
- 生产方式：`assets3d/` 中以代码建模（PBR 程序化贴图、顶点 AO、节点动画、LOD1、GPU 实例化），运行时生成 GLB；塔台与 5G-A 塔的 LOD0 由 Sculta 建模（`models-src/`）。
- 导出与校验：`npm i --no-save playwright gltf-validator && npx playwright install chromium && npm run build && node scripts/export-assets.mjs`
- 远距离动态目标按最小像素放大显示，非真实比例。

## 快捷键
空格：回放 / 暂停 · M：冻结动态 · V：空地剖面 · L：切换光照 · R：回到全景 · H：沉浸模式 · F：全屏 · P：性能读数 · Esc：关闭弹层、取消选中、退出跟随与巡航
1 指挥全景 · 2 机场俯瞰 · 3 跑道巡检 · 4 航站楼 · 5 低空监测 · 6 告警追踪 · 7 鸟情 · 8 保山坝

设备覆盖半球与圆环按台账覆盖半径绘制，表示设计覆盖，不代表实测探测结果。

Cesium、影像与地形在运行时从公网加载，需要联网。
