# 保山机场 · 5G-A 防侵入运行安全监测平台 · 全局设计系统

## 1. 页面骨架（所有业务页面唯一允许的结构）
```
PageHeader   面包屑（分组 / 页面）
             标题 + 说明 + 「演示数据」标识（左）      次要操作 … 主操作（右，主操作永远在最右）
KpiStrip     固定 4 格（可点击的指标直接联动下方 Tab）
Card
 ├ Row 1     Tab（左，高 40px，2px 底部指示线，数量为等宽数字）………… 视图切换（右：列表 / 卡片）
 ├ Row 2     搜索 │ 筛选器… │ 开关 ………… 重置 · 列配置
 ├ Data      表格（行高 60，粘性表头，排序）/ 卡片网格（RecordCard）
 └ Footer    「显示第 x–y 条，共 n 条」 + 每页条数 …… 分页器
```
* 骨架由 `src/ds/ListPage.tsx` 唯一定义；业务页面只传入配置（tabs / filters / columns / actions / card），不得自行拼装工具栏。
* 状态类分类一律使用 Tab（含数量）；下拉框仅用于次要维度；「重置」只清除搜索与筛选，不改变 Tab。
* 首页同样使用 PageHeader + KpiStrip，仅内容区为看板。

## 2. 组件规格
| 组件 | 规格 |
|---|---|
| 控件高度 | 34px（小号 28px），圆角 6px，卡片圆角 10px |
| Tab | 40px / 13px / 间距 28px / 选中 Semibold + 2px 品牌色指示线 |
| Modal | 标题区 · 滚动内容区 · 固定底部（取消 outline + 主操作最右），宽 440 / 560 / 720 |
| Drawer | 头部（编号 → 标题 + 状态 → 说明）· 分段内容 · 固定底部操作，宽 480 / 600 / 760 |
| 表单 | `FormModal` 配置化：所有「新增 / 编辑」统一入口，必填校验与错误文案一致 |
| 状态 | `StatusTag` 单一映射表：成功/进行中/待处理/严重/中性 五类语义色 |
| 图标 | 仅 lucide-react，描边 1.75，尺寸 12/14/16/18/20/24 |
| 数字 | 编号、时间、指标使用等宽数字 `.num` |

## 3. 色彩 Token（`src/index.css` @theme）
画布 `canvas` · 表面 `surface` · 墨色 `ink/ink-2/ink-3/ink-4` · 分割线 `line/line-soft` · 品牌 `brand-*` ·
语义 `ok / warn / bad / info / violet` · 导航与指挥中心 `navy-*`。业务页面禁止出现自定义色值（图表与示意图例外，见 `ds/charts.tsx`）。

## 4. 业务规则（沿用原系统，未新增）
* 告警状态机：待核实 → 已确认 → 处置中 → 待复核 → 已完成；核实阶段可判定为 误报 / 已排除；转交不改变状态但必须留痕。
* 动作与权限：`alert:verify / dispatch / dispose / review`；无权限时仅可查看。
* 风险研判矩阵、处置时限、设备在线判定等为【演示默认值】，界面持续标注「规则待机场确认」。
* 所有位置均为示意平面图（非 GIS 测绘），数据来自模拟适配器。

## 5. 目录
```
src/ds/        设计系统（ui / forms / overlay / ListPage / charts / AirportMap / InfoDrawer / cells）
src/layout/    AppShell（侧栏 + 顶栏 + 快速跳转 + 通知 + 身份切换）
src/pages/     14 个业务页面 + 指挥中心
src/data/      领域类型、种子数据、告警规则（状态机）
src/store.tsx  全局状态、路由、权限、审计日志、告警动作
```
