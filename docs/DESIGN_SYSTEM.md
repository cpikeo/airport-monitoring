# AIRPORT MONITORING · 设计系统与统一规范

## 1. 页面骨架（所有列表页）
```
PageHeader   标题 · 次级统计（左）            [次要操作]  [主操作]（右，次要在前、主操作在最右）
KPI 概览条   （可选，仅限有业务意义的指标；可点击筛选的必须同步到 Tab/筛选状态）
FilterBar    第 1 行：Tab 分类（左）………………… 视图切换（右）
             第 2 行：搜索 │ 筛选器… ………………… 重置（最右）
             高级筛选（同卡片内展开，如告警「更多筛选」）
DataView     表格 / 卡片 + 分页 + 列配置
```
* 以上结构由 `components/common/FilterBar.tsx` 唯一定义；业务页面只传入内容，不得自行拼装工具栏。
* 状态类分类一律使用 **Tab**（含数量），不再使用下拉框承载主状态；下拉框仅用于次要维度（部门、区域、类型…）。
* 「重置」只清除搜索与下拉筛选，不改变当前 Tab（Tab 属于视图分类）。

## 2. Tab（`components/common/Tabs.tsx`）
线性：高度 40px、13px、选中 Semibold + 2px 底部指示线（#2457B8）、数量为等宽弱化数字。
无胶囊、无卡片、无背景。旧名称 `SegmentedTabs` 仍保留，但是同一实现的别名。

## 3. 日期与时间
`DateInput` / `DateTimeInput`（`components/common/DatePicker.tsx`）：自绘日历面板（周一起始，min/max 限制，
今天/清除，日期时间含小时/分钟列），取代浏览器原生 `<input type=date|datetime-local>`。值格式保持
`YYYY-MM-DD` / `YYYY-MM-DDTHH:mm`，API 与存储不变。

## 4. 弹窗与抽屉
* Modal：标题区 / 滚动内容区 / 固定底部区；底部取消（outline）+ 主操作（primary，最右）。
* Drawer：头部（元信息→标题→说明）/ 分段内容 / 固定底部操作；关闭按钮与 Modal 同规格。
* 宽度体系见 `DESIGN_TOKENS.overlays`；层级：Overlay/Content z-50，下拉/日期面板 z-80。

## 5. 图标
仅使用 `design-system/icons.tsx`（lucide-react，统一 1.75 描边，标准尺寸 14/16/18/20/24）。禁止 Emoji、禁止在业务页面直接 import 其它图标库。

## 6. 复选
`CheckboxField`（Radix Checkbox + 线性对勾），替代原生 checkbox。
