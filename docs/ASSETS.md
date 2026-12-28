# 三维资产规范

清单：`assets/models/manifest.json`（ID、LOD、分级、可信度、依据、版本、三角面、尺寸、字节数、glTF 校验结果）。当前版本 2.2.0。字段含来源、许可、轴向、材质、PBR 与校验结果。

## 约定
- 单位米；glTF Y-up；+Z 前向；原点在落地面中心。环境类资产以机场基准点 ARP 为原点。
- ID：`类别.对象[.状态]`，例如 `bld.tower`、`air.a320.gear`、`sen.5ga`。
- 材质：只用 `assets3d/materials.ts` 的 PBR 键（金属度 / 粗糙度，顶点烘焙 AO）。
- 分级：Hero（LOD0 + LOD1）、Secondary、Environment；按视距切换，植被用 GPU 实例化。
- 动画节点：在 `Node.anim` 上声明旋转或摆动，导出为 glTF 动画。
- 可信度：参考重建 / 概念模型 / 开放数据。**不使用“测绘级”表述。**

- 圆角车身 / 设备舱用 `Node.rbox`；客机机身母线做样条细分（LOD1 不细分）。

## 生产路径
1. 程序化建模（`assets3d/*.ts`）：大多数资产。
2. Sculta（`models-src/*.sculta`，`sculta-3d@0.5.1`）：塔台 LOD0、5G-A 塔 LOD0。
   ```bash
   npx sculta-3d@0.5.1 eval --strict --scene --out models-src/tower.glb models-src/tower.sculta
   npx sculta-3d@0.5.1 eval --strict --scene --out models-src/bs5g.glb  models-src/bs5g.sculta
   node models-src/convert.mjs   # 按材质名映射到项目 PBR，写入 assets3d/sculta/
   ```
   转换后与其他资产共用 AO、检视器、LOD 和导出校验。新增 Sculta 材质名须在 `convert.mjs` 登记。
   Sculta 工具本身为 GPL-3.0-or-later，仅离线使用，未打入产物。
3. 导出与校验：
   ```bash
   npm run build && TOOLS_DIR=/path/node_modules node scripts/export-assets.mjs
   ```

## 替换为真实资产
拿到 BIM 或实景三维后：保持 ID、原点和轴向，在 `catalog.ts` 更新可信度与依据，重新导出清单。建议同时加 Meshopt / Draco 压缩（当前未做）。
