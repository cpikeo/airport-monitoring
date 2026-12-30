# 交付说明 · 审计 · 覆盖 · 验收

状态只使用 `PASS`（本轮实际运行并取得证据）、`UNVERIFIED`（缺环境或证据）、`BLOCK`（阻止上线）。

## 1. 来源与许可（交付前核对）

| 来源 | 版本 | 许可 | 处理 |
| --- | --- | --- | --- |
| cpikeo/airport-monitoring（主项目） | 22eaa8e | **仓库未声明许可证** | 同一所有者的代码移植到本工程；对外分发前请补充许可声明 |
| cpikeo/airport-monitoring-two（原型） | 069341c | **仓库未声明许可证** | `domain.ts`（跑道状态机）与 `runwaySeed.ts` 移植复用 |
| cpikeo/world-class-designer | b442393 | MIT | 设计判断方法 |
| cpikeo/motion-design-intelligence | 87cd4e6 | 仓库根目录未见 LICENSE | 仅作方法参考，未复制内容 |
| wrong-nebula/sculta | 0.6.0 | **MIT** | 新增指示牌建模；工具不打入产物 |
| sculta-3d 0.5.1（主项目塔台 / 5G-A 塔原用版本） | 0.5.1 | **GPL-3.0-or-later** | 仅曾离线用作工具；重新生成建议改用 0.6.0 |
| CesiumJS 1.148.1 | CDN | Apache-2.0 | 运行时从 jsDelivr 加载 |
| Esri World Imagery / AWS Terrain Tiles | 在线 | 服务条款 | 商用前须确认授权（`UNVERIFIED`） |
| OpenStreetMap 矢量 | 随主项目 | ODbL | 保留署名 |

仅读取了三套技能的 `SKILL.md` 主体关键章节与宽屏空间参考的相关节，未通读全部 references。

## 2. 设计决策

- **问题**：三端各自为政。主项目的后台记录无法表达审批与锁定，数据存在浏览器本地；原型的业务规则与主项目的三维场景没有连在一起。
- **概念：一条跑道，一把锁。** 服务端唯一的跑道状态同时出现在移动端首页色块、后台状态条、大屏工具栏与三维场景（跑道描边、作业车辆、等待位置牌）。
- **空间**：大屏以三维地图为主体，左右抽屉默认收起；跑道业务收敛为地图上缘一条工具带，详情按需展开。
- **动态**：没有新增装饰动画。镜头只在用户请求时移动；减少动态偏好下冻结场景、直接切换。
- **被否**：整体改写为原型的 Vue + MapLibre（引入第二套地图与状态体系）；在大屏常驻三列待办卡片（挤占地图）。

## 3. KEEP / FIX / ADD

| 类别 | 内容 | 依据 |
| --- | --- | --- |
| KEEP | 后台视觉语言（Shell、ListPage、设计令牌）、Cesium 引擎、空间告警瞄点、时间轴、空地剖面、资产目录与检视器、52 个 GLB | 能力有效 |
| KEEP | 告警的“待核实→已确认→处置中”内部流程 | 由它派生清单口径“未处置 / 已处置 / 误报”，只存一个状态字段 |
| FIX | localStorage 业务数据 → PostgreSQL；所有写操作经服务端权限校验与串行事务 | 跨端分裂、无权限控制 |
| FIX | 主项目“进出记录 / 巡检任务”表 → 原型状态机业务 | 旧结构无法表达审批、锁定、移交 |
| FIX | 退出申请对普通作业也要求检查结果、适航、状况代码 | 功能清单 2.5；原型代码只对巡检强制 |
| FIX | 授权、绑定、离职、停用等级联规则 | 清单 1.7–1.13 |
| FIX | 演示时钟 → 北京时间；相机预设“低空监测”改名“低空视角” | 时间一致、避免同名按钮 |
| ADD | 登录（密码 + 短信 + 首次改密）、系统首页、移动端、授权方案与空间编辑、角色权限、日志导出、节假日 | 清单要求 |
| ADD | 大屏监测视图切换、三类待办与审批、超时、A/B/C 分区、方案规则图层、授权对象卡、误报 | 清单第三部分 |
| ADD | 跑道状态 → 三维映射；Sculta 等待位置牌 A–D | 空间表达业务状态 |

## 4. 功能覆盖与差异

后台 1.1–1.17、移动端 2.1–2.10、大屏 3.1–3.5 的菜单与主流程均已实现。与清单不一致或未实现之处：

| 项 | 现状 |
| --- | --- |
| 实时入侵判定（缓冲区 / 禁区自动生成告警、路径偏离计算） | **未实现**：没有实时定位源；告警为演示数据或人工上报 |
| 雷视跟踪视频画面 | **MISSING**：无视频源；仅提供镜头跟随 |
| 天气、能见度、定位轨迹、设备在线、同步 | `SIMULATED` / 示例值 |
| 短信验证码 | 演示模式页面回显；`DEMO_MODE=false` 时因无短信网关拒绝登录 |
| 移动端滚轮选择器 | 改为平铺单选 / 多选按钮与系统日期时间控件 |
| 节假日导入导出 | CSV（Excel 可打开），非 .xlsx |
| 授权下发到设备 | 仅记录，模拟适配器；不控制任何真实设备或灯具 |
| 节假日版本与授权判定联动 | 仅做发布前影响计数 |
| 清单 3.6 备用组件（热力、事件时间轴、视频弹窗） | 按清单说明不计入 |

## 5. 三维资产

`public/models/manifest.json` 记录 ID、LOD、分级、可信度、尺寸、面数、来源与校验结果。

- 56 个 GLB，Khronos glTF Validator：**0 error**（`scripts/validate-assets.cjs`）。
- 单位米，Y-up。WGS84；场景高程以场面为 0。
- 运行时：原有资产由 `assets3d` 代码生成 GLB 后加载（`public/models` 为同版本导出件）；等待位置牌与锁定作业车辆直接加载 `public/models` 静态文件。
- 等待位置牌：2.66 × 1.63 × 0.55 m，1452 三角面（A），watertight。布设位置为**示意**。
- 全部为概念模型 / 参考重建，**没有测绘级模型**。

## 6. 验收记录

环境：本地生产构建 + PostgreSQL + Playwright Chromium（SwiftShader 软件渲染）。脚本在 `scripts/verify/`，截图在 `docs/evidence/`。

| 项 | 结果 |
| --- | --- |
| 类型检查、生产构建 | PASS |
| 未登录拦截、错误密码、首次改密、退出后会话失效 | PASS |
| 预申请→审批→进入确认（锁定）→实际进入→退出→确认（解锁）；巡检全流程 | PASS |
| 锁定时拒绝新申请、越权审批、缺原因 / 缺确认项、不可直接申请 | PASS |
| 临时授权步长、停用撤销授权、解绑前禁删、误报必填原因、闭环不可改 | PASS |
| 后台 16 页无脚本错误；1366×768 抽查 5 页无整页横向溢出 | PASS |
| 移动端 390×844 预申请提交、草稿保留 | PASS |
| 大屏 1920×1080：场景加载、抽屉、分区、视图切换、审批、三维定位 | PASS |
| 真实 GPU 帧率、长时间运行内存、低端设备降级 | UNVERIFIED |
| 真机（iOS / Android）触控、屏幕阅读器、嵌入式 iframe 下的 Cookie | UNVERIFIED |
| 2D 俯视下影像清晰度（软件渲染中影像加载慢） | UNVERIFIED |
| 节假日导入 / 发布 / 恢复、角色与权限分配、部门级联、车辆复核、离职级联、演示复位（接口层） | PASS |
| 上述功能的界面表单逐项点击、CSV 文件选择 | UNVERIFIED |
| 真实设备、ADS-B / 雷达、短信、气象接入 | BLOCK（正式运行前必须完成） |

## 7. 上线前必须处理

1. 删除演示账号与登录页提示，接入短信网关，设置 `DEMO_MODE=false`。
2. 以测绘或 AIP 资料核验跑道、管制区与等待位置坐标。
3. 单表 JSON 存储与 3 秒轮询适合演示和小规模联调；正式系统应拆分关系表并改为推送。

---

## 8. 后台与移动端体验升级验收（上一轮历史记录；其中 `Cockpit.tsx` lint 与零改动结论已被第 9 节取代）

状态口径：本文件沿用 `PASS`（本轮实际运行并取得证据）、`UNVERIFIED`（缺环境或证据）、`BLOCK`（阻止上线）；对应任务要求的 `PASS / FAIL / BLOCKED / UNVERIFIED` 时，`FAIL` 指本轮实测不通过（当前无遗留 `FAIL` 项），`BLOCKED` 对应 `BLOCK`。

### 8.1 设计决定（WCD 四要素）

| 决定 | 依据 | 证据 | 未验证 |
| --- | --- | --- | --- |
| 后台采用 `Premium Enterprise Minimalism × Modern Aviation Technology × Swiss Information Design`，共享 Design Tokens（暖白 `--color-paper`、深海军蓝、品牌蓝 `--color-brand-600`、控件边界 `--color-ctl-line` 满足 ≥3:1），`Cockpit.tsx` 与大屏三维引擎零改动 | 保持三端同源令牌，大屏属于空间态势而非表格办公，不应被后台版式波及 | `git status` 未改动 `src/airport/cockpit/Cockpit.tsx`；大屏挂载与审批实测见 8.2 | 真实 GPU 下三维帧率 |
| 工作台与 Shell 全宽自适应，取消窄版心居中；侧栏 `<1440px` 默认折叠并持久化到 `localStorage`；统一面包屑、SIMULATED 顶栏标识与 `跳到主内容` 跳转链接 | 宽屏利用优先于装饰留白；模拟数据必须如实标注，不得表述为 `LIVE` | 1366 / 1440 / 1920 三档 × 15 个后台业务路由共 45 组实测 `pageOv=0`、`mainScrollDelta=0`、`SIMULATED=true` | — |
| 列表统一默认分页 10 条、筛选逻辑与 `列表 / 卡片` 双视图切换（卡片含文字标签操作与分页）；表格 `table-fixed` + 次级列 `optional` + 首帧同步测量容器宽度 + 右侧 `操作` 列 `sticky` 冻结，避免列被操作列遮挡或首帧溢出闪烁 | 内容关系优先于组件模板；实测曾出现部门名列被固定列挤压、告警处理人员列滑入操作列下方 | `func.cjs` 84 项断言全 PASS（含 15 路由 1366/1440 表体 `ov≤2` 与 `/runway` 首帧无溢出复测）；截图 `docs/evidence/` | — |
| 部门页改为「左组织树表 + 右详情面板」非对称双栏（窄屏自适应单列），去掉挤压名称的冗余列，合并负责人/电话两行展示，支持键盘选中 | 主从信息层级比多列平铺更适合组织管理 | `departments-1366x768.png`、`func.cjs` 部门行高/不裁切/点击联动断言 | — |
| 日志页从自制卡片列表改为 `Tabs + SearchInput + DataTable + Pagination + Drawer`，默认 10 条/页，导出时间字段不再误删非日期字符串中的 `T`；节假日页收敛为白底工具栏 + 紧凑日历 | 同类有状态列表共享同一交互逻辑，消除孤立自制分页与详情弹层 | `func.cjs` 日志 10 条/页、单抽屉打开、Escape 关闭断言全 PASS | CSV 在 Excel 外的解析兼容性 |
| 弹层可访问性：初始焦点落到正文首个输入框（避免关闭按钮 Tooltip 遮挡表单）、`Tip` 仅 `:focus-visible` 触发、Tab 焦点圈定、Escape 仅关最顶层并归还触发器焦点、字段级 `aria-invalid` + `role="alert"`；`FormDrawer` 条件挂载避免 3 秒轮询重置输入 | WCAG 2.2 AA；实测黑色「关闭对话框」提示曾遮挡姓名标签 | `func.cjs` 表单 3+ 内联错误、20 次 Tab 不逃逸、Escape 归还「新增人员」焦点全部 PASS；`personnel-modal-1440.png` | 屏幕阅读器实机朗读 |
| 移动端作为独立现场作业产品设计：根视图（首页/业务/我的）显示底部主导航，表单/详情任务视图隐藏底栏并配 `sticky` 安全区提交栏；硬件/浏览器返回回到上一移动视图而非退出 `#/mobile`；草稿内存 + `sessionStorage` 双写跨刷新保留 | 单手触控、防误触离开任务、弱网/中断恢复；不增删业务功能 | 360×800 / 390×844 / 430×932 三尺寸全交互断言 PASS（底栏显隐、提交按钮完整可见、空提交字段报错、Roster 底部抽屉勾选、刷新草稿保留、`goBack()` 回移动端首页） | iOS / Android 真机软键盘与安全区 |
| 移动端表单校验镜像 `src/domain/runway.ts` 状态机必填与时段规则，错误就地内联标红并平滑滚动聚焦首错字段；二次确认改为卡片内联确认条替代 `window.confirm`；退出申请仅校验通过后才弹 `alertdialog` | 必填与错误定位清晰、避免多层弹窗 | `m-form-err-430x932.png`；三尺寸空提交内联报错 ≥3 项断言 PASS | — |
| 移动端业务列表 5 个状态页签收紧内边距与计数徽标，全部同屏可见；角色显示中文名（不暴露 `runway-applicant` 原始码）；时段用 `rangeText()` 人性化展示（`待填报作业时段` / `起 · 未退出`） | 360px 窄屏下「不同意」页签原被挤出屏幕，申请人难以发现驳回入口 | 三档宽度实测 `count=5`、`stripOv=0`、`pageOv=0`、`lastRight ≤ innerWidth`；`m-list-390x844.png` | — |
| 清理本轮触及组件中的 ESLint 问题（派生状态替代 effect 内同步 setState、惰性初始化 localStorage、hooks 依赖完整），服务端 `ops.ts`/`store.ts` 仅清理无效 eslint 注释，业务逻辑零改动 | 交付代码自身不引入新 lint/类型债务 | 非 Cockpit 源码 `eslint src` 为 0 error / 0 warning（Cockpit.tsx 保留基线 6 errors，见 8.3） | — |

### 8.2 本轮实测证据矩阵

环境：Windows 11、PostgreSQL 17（`app_db` 干净初始种子 352 行）、`next start -p 3100`（Next 16.4.6 生产构建）、Playwright Chromium 1208（SwiftShader 软件渲染 WebGL）。

| 项 | 结果 | 证据说明 |
| --- | --- | --- |
| `npm run typecheck`（`tsc --noEmit`） | PASS | 0 error |
| `npm run build` 生产构建 | PASS | Turbopack 编译、类型检查、静态页生成全部通过 |
| `npm run lint`（`eslint .`） | UNVERIFIED（部分 FAIL） | 本轮修改与后台/移动端代码 0 error / 0 warning；全目录共 6 error / 0 warning，全部位于未改动的 `src/airport/cockpit/Cockpit.tsx`（基线 `react-hooks/refs` 4 项、`react-hooks/set-state-in-effect` 2 项，行号 123、125、137、159、225、396） |
| 跑道全流程与权限状态机 `scripts/verify/flow.cjs` | PASS | 干净基线实测 **28 PASS / 0 FAIL**（401 拦截、首登改密、禁直申、自审拦截、驳回原因、锁定排他、实际进入时间边界、退出核验与解锁、临时授权步长、解绑禁删、停用撤权、误报原因、闭环不可变、有成员部门禁删等） |
| 后台规则 `scripts/verify/admin-rules.cjs` | PASS | 干净基线实测 **22 PASS / 0 FAIL**（节假日导入/重叠/发布/恢复、角色与 adminOnly 权限保护、部门级联与环路、车辆复核、离职解绑、演示复位） |
| 端到端 UI `scripts/verify/ui.cjs` | PASS（非大屏步骤） | 首登改密 UI、无权访问 `/users` 拦截、移动端预申请真实提交、草稿保留、后台新增人员+账号一次性密码、告警标记已处置、方案预览发布→发布、5 路由 1366 无溢出、退出后 API 401 全部 PASS；`console errors: []` |
| 大屏塔台审批（`#/cockpit` `ReviewForm`） | PASS | 独立验证中 `.ck-ops` 挂载、`预申请进入跑道审批` 面板打开、`同意` 勾选与 `提交审批` 点击成功，服务端 `待预申请审批` 数从 3 减至 2。在 `ui.cjs` 四页面并发 + SwiftShader 下，原生非 force click 因渲染主线程阻塞在 30s 内未完成稳定性等待（属测试环境限制，见 8.3） |
| 自定义功能 / 可访问性 / 移动端矩阵（`func.cjs`） | PASS | **84 项断言全部 PASS**，桌面与移动端 `pageerror` 均为 0 |
| 三档桌面尺寸矩阵（1366×768、1440×900、1920×1080） | PASS | 15 个业务路由 × 3 尺寸共 45 组 `pageOv=0`、无暗部横向滚动、`SIMULATED` 可见；首页主区右侧无效留白 `deadRight ≤ 40px`；代表截图见 `docs/evidence/` |
| 三档移动尺寸矩阵（360×800、390×844、430×932） | PASS | 最终页面横向溢出均为 0，5 个状态页签完整同屏，关键页面截图经人工逐张看图复盘（`docs/evidence/m-*`） |
| 交付数据库清洁度 | PASS | 验收后已将 `records` 还原为干净初始种子（352 行，`newuser` 初始密码恢复为 `Init@2026`），临时备份表 `records_pre_design_bak` 已删除 |

### 8.3 环境说明与未验证 / 阻塞项

- **跨日数据库重建说明**：验收过程中宿主机 PostgreSQL 数据目录内原 `app_db` 跨日丢失（`3D000`），已按项目 `drizzle-kit push` + 服务端 `ensureSeed` 重新初始化干净种子库（352 行）。此前测试期数据无遗留，所有种子账号密码与初始一致。
- **测试环境 `browser.close()` 挂起**：临时 shim 的 `playwright-core`（期望 chromium-1260）与本机 Chromium 1208 在退出握手时不兼容，脚本打印完全部结果后 `browser.close()` 会挂起而 `chrome.exe` 已退出；验收脚本均以 `timeout` 外层兜底或显式 `process.exit(0)` 结束，不影响上述已输出的断言结论。
- **未改动大屏 `Cockpit.tsx` 的 6 条基线 lint error**：受「不影响指挥大屏与三维场景」约束刻意保留，非本轮引入。
- **以下项维持原判（未因本轮改动而转为 PASS）**：
  - 真实 GPU 帧率、长时间运行内存与低端设备降级：`UNVERIFIED`。
  - iOS / Android 真机触控、软键盘交互、屏幕阅读器朗读、嵌入式 iframe Cookie：`UNVERIFIED`。
  - 大屏非 force 点击在 4 页并发 SwiftShader 软件渲染下的自动化稳定性：`UNVERIFIED`（独立环境或 force 点击实测功能 PASS）。
  - 2D 俯视影像清晰度与在线影像服务商用授权：`UNVERIFIED`。
  - 真实设备、ADS-B / 雷达、短信网关、气象接入：`BLOCK`（正式运行前必须完成）。

---

## 9. WCD × Arco 方法企业级后台设计升级验收（本轮最终构建）

### 9.1 Arco 引入评估与决策

- 目标环境：Next.js `16.4.6`（App Router 单页壳 + hash 路由）、React `19.2.6`、Tailwind CSS `4.1.17`、TypeScript `5.9.3`。
- **决策：不引入 `@arco-design/web-react` 运行时包**，依据：① 当前环境 npm registry 拉取返回 502，无法完成真实安装与 React 19 类型兼容验证；② Arco 默认 Less 全局样式体系与项目 Tailwind v4 `@theme` 令牌层叠加风险高，会破坏既有品牌令牌与移动/大屏共用样式；③ React 19.2 对第三方组件库 ref/类型定义要求严格，强行引入不可验证包违反任务书「引入前必须验证兼容性」红线。
- **落地方式：在现有组件层完整实现 Arco 的设计方法与交互模型**（零新增运行时依赖、业务状态机与服务端接口零破坏）：页头主操作槽（`PageActions` Portal 挂载 + 窄屏整行换行）、列表工具栏（列配置 Popover、行密度、刷新旋转仅作用于图标）、批量操作确认 Modal、原生 `<form>` 提交 + 首错 `aria-invalid` 聚焦 + 字段内联 `role="alert"` + 关闭脏检查（`继续编辑 / 放弃修改`）、`ChoiceGroup` 业务域分组全选/半选/搜索与原生 radio 漫游、流程 `Steps`（严格映射服务端状态机 `NEXT`）、详情抽屉多签分区、权限矩阵草稿覆盖层（轮询不冲掉草稿、仅下发差异行、确认 Modal 列受影响账号）。

### 9.2 视觉与艺术方向

`Premium Enterprise Minimalism × Modern Aviation Technology × Swiss Information Design`：暖白 `--color-paper` 工作区、深海军蓝侧栏、克制品牌蓝交互色；移除业务列表装饰性方块图标（改 `TwoLine` 纯排印层级与语义色标签），禁止过度渐变、玻璃拟态与滥用阴影；跑道锁定以 4px 左侧状态色边细条呈现，不用厚重 Banner。

### 9.3 看图复盘发现并已修复的真实缺陷（本轮最终构建均已回归 PASS）

1. **跳转主内容链接破坏 hash 路由**：原 `href="#main-content"` 被 hash 路由解析为路径进入 `NotFound`；改为阻止默认并程序化 `focus()` + `scrollIntoView()`，实测 Tab 首焦点 Enter 后 hash 保持 `#/` 且焦点进入 `#main-content`。
2. **首页 390px 跑道状态带竖排单字挤压**：根因是左栏 `flex-1`（`flex-basis: 0%`）在 flex-wrap 换行计算中让右侧按钮组占满整行宽度；改为移动端 `w-full`、桌面 `sm:w-auto sm:flex-1`，实测说明文字宽度恢复为整行（高度正常，非竖排）。
3. **节假日 390px 页头操作被隐藏**：`#page-header-actions` 原 `shrink-0` 导致宽度按按钮总宽撑开而不换行；改为 `w-full min-w-0 sm:w-auto` 后「发布年度日历」等全部按钮在 390px 下换行可见（按钮 `right ≤ innerWidth` 实测通过）。
4. **告警人工上报触发规则空值被服务端 400 拒绝**：`alert.report` 的 `oneOf` 拒绝空串 `""`，原表单未给默认值且未标必填；现默认选中首条规则并标 `required`，空表单提交给出 ≥4 项内联错误，合法填写真实落库（235 → 236）。
5. **细节修正**：告警处理状态列改为状态标签 + 次行子状态（消除省略号截断贴边）；`Popover`/`useDialogA11y` 的 Escape 监听改 `stopImmediatePropagation()`，避免关弹层连带关抽屉；`Switch` 扩大至 44×24 可点击轨道并补焦点环；`Tag` 支持 `title`；`Cockpit.tsx` 仅清理 React Compiler lint 规则（ref 读写移入 effect、去掉 effect 内同步 setState），三维业务逻辑零改动，页脚确认按钮图标由 `Plus` 改为 `Check`。

### 9.4 工程门禁与自动化实测结果（最终生产构建，`next start -p 3100`）

| 检查项 | 结果 | 实测数据与证据 |
| --- | --- | --- |
| `npx tsc --noEmit` | PASS | 0 错误 |
| `npm run lint`（`eslint .` 全仓） | PASS | **0 错误、0 警告**（第 8 节 Cockpit 6 条基线 lint 已清零，业务逻辑未改） |
| `npm run build` | PASS | Next 16.4.6 Turbopack 编译、类型检查、5 个静态页生成全部通过 |
| `scripts/verify/flow.cjs` | PASS | 干净种子单次实测 **28/28 PASS** |
| `scripts/verify/admin-rules.cjs` | PASS | **22/22 PASS**（末尾 `demo.reset` 与 `session ended after reset` 均 PASS） |
| `scripts/verify/ui.cjs`（非大屏步骤） | PASS | 首登改密、越权 `/users` 拦截、移动端预申请与草稿、后台新增人员+账号、UI 标记告警、UI 发布方案、1366 五路由无溢出、退出会话失效全 PASS |
| 大屏塔台审批 UI（`#/cockpit`） | PASS（隔离） | `.ck-queue` 审批面板打开、`同意` 勾选、`提交审批` 后待预申请数 `3 → 2` PASS；`ui.cjs` 四页并发 SwiftShader 下点击稳定性超时为环境主线程争用所致（见 9.6） |
| 六档分辨率全路由矩阵（`matrix.cjs`） | PASS | **105/105 PASS**：15 后台路由 × 6 尺寸（1920×1080、1440×900、1366×768、1024×768、768×1024、390×844）共 90 组 `scrollWidth - innerWidth ≤ 1`、表格无越出未滚动容器、固定操作列背景不透明；门户 ×3、登录 ×6、移动端 390/360、大屏 1920 全部通过，`pageerror=0`、非预期 console error=0。原始 JSON：`docs/evidence/arco/matrix-results.json` |
| 逐页业务/键盘交互套件（`interactions.cjs` + 补测脚本） | PASS | 最终全部场景实测 PASS；过程中脚本报错导致的 2 项失败（批量按钮定位选择器、Playwright `.context()` 方法名笔误）修正后单独复测 PASS（批量闭环数 `225 → 227`、选择集清空；Popover Escape 独立关闭；误报弹窗 Escape 正常归还）。脚本原始日志归档于 `interactions-script-log.json` 供追溯，其中未修正前的脚本级 FAIL 不冒充产品缺陷 |
| 种子数据复位 | PASS | 最终 `demo.reset` 完成，`/api/state` 告警总数恢复 235（闭环 225），最终生产构建冒烟加载与详情抽屉打开正常 |

### 9.5 逐页验收清单（15 后台路由 + 门户/登录/移动端/大屏）

| 路由 / 页面 | 状态 | 本轮实际运行检查内容 |
| --- | --- | --- |
| `/` 工作台首页 | PASS | 6 尺寸无溢出；跑道锁定状态带（含 390 几何断言）、KPI 深链 `#/alerts` 激活 `未处置` 页签、趋势/数据表切换、趋势键盘方向键、风险待办与设备准入面板截图复盘 |
| `/runway` 跑道进出管理 | PASS | 6 尺寸无溢出；页头「业务权限」「移动端办理」挂载；详情 3 签与轨迹回放；`业务权限` 抽屉 Escape 关闭；既有 UI 审批与状态机回归 28/28 |
| `/patrol` 场务巡检管理 | PASS | 6 尺寸无溢出；列表加载与详情抽屉打开；审批统一引导至跑道进出办理（业务规则未改） |
| `/alerts` 告警管理 | PASS | 6 尺寸无溢出；指标条、处理状态双行排版；人工上报空表单 ≥4 项内联错误与首错聚焦、脏关闭保护（继续编辑/放弃修改）、合法上报服务端 +1；批量勾选 2 条「标记已处置」确认 Modal 闭环 +2 且清空选择；详情 3 签与 ArrowRight 键盘漫游、Escape 归还触发器焦点；误报弹窗 |
| `/badges` 工牌管理 | PASS | 6 尺寸无溢出；批量启用/停用入口与停用确认 Modal（取消不写入服务端）；详情签切换（`授权与绑定记录` 等）、页脚编辑替换弹窗 Escape；授权/重试同步逻辑由 `flow.cjs` 覆盖 |
| `/terminals` 车载终端管理 | PASS | 与工牌共用准入组件（逐路由 6 尺寸无溢出、`flow.cjs` 临时授权/解绑禁删/停用撤权通过）；3 个详情页签字段级验证与页脚编辑脏检查已在第 10 节补测 PASS（见 10.4） |
| `/vehicles` 车辆管理 | PASS | 6 尺寸无溢出；车辆复核状态机在 `admin-rules.cjs`（`review needs note`、`review revoke`）实测 PASS；车辆 4 签详情为本轮代码重构并经路由零错误加载 |
| `/auth-plans` 授权方案管理 | PASS | 6 尺寸无溢出；1160px 全高编辑器空名称拦截并显示待修正清单、`+ 已有禁区` 后草稿真实保存服务端（`state=草稿`、规则数 1）、编辑器脏保护、详情页脚「预览发布」与发布弹窗；既有 UI 发布 PLAN-002 在 `ui.cjs` PASS |
| `/personnel` 人员管理 | PASS | 6 尺寸无溢出；错误手机号 `12345` 被 `type=tel` + 校验器拦截（`aria-invalid=true`、弹窗保持打开）、脏保护关闭；新增人员开账号与一次性密码在 `ui.cjs` PASS |
| `/users` 用户管理 | PASS | 6 尺寸无溢出；角色列多标签 `+n`、详情抽屉与日期/结果筛选 `aria-label` 打开检查；首登改密与越权拦截在 `ui.cjs` PASS |
| `/departments` 部门管理 | PASS | 6 尺寸无溢出；左树右详情主从点击联动（右栏更新为场务保障部）、组织树折叠/展开、树表吸顶独立滚动；部门增删改/环检测在 `admin-rules.cjs` PASS |
| `/roles` 角色管理 | PASS | 6 尺寸无溢出；新增角色 820px 弹窗业务域分组「全选」勾选使已选权限变更（隔离实测 `已选 11/39`）、Escape 脏保护；角色权限规则在 `admin-rules.cjs` PASS |
| `/permissions` 权限管理 | PASS | 6 尺寸无溢出；权限目录业务域侧栏过滤（`共 11 条记录`）；角色权限矩阵切换单元格 → 预览影响 Modal → 确认保存 → `/api/state` 核对服务端 `role.rights` 真实变更 → API 恢复原分配成功 |
| `/logs` 系统日志 | PASS | 6 尺寸无溢出；`失败` 筛选无记录时导出按钮禁用与空态处理、`全部结果` 下真实浏览器 `download` 事件触发且文件名 `.csv`；详情抽屉打开与 Escape 关闭 |
| `/holidays` 年度节假日 | PASS | 6 尺寸无溢出；年度日历/配置清单/历史版本三视图切换；日历点击空白日期出现底部批量条与清空选择；390px 页头全部按钮换行可见（含「发布年度日历」）；导入/发布/恢复在 `admin-rules.cjs` PASS |
| `/portal` 门户 | PASS | 1920/1024/390 无横向溢出；`今日预警概览` 正常渲染、入口按钮焦点环与导航可用（首登改密落门户在 `ui.cjs` PASS） |
| `/login` 登录 | PASS | 6 尺寸无溢出；登录账号框加载、错误提示 `role="alert"`、第三步新密码本地强度/一致性校验与显隐按钮命中区；首登改密 UI 在 `ui.cjs` PASS |
| `/mobile` 移动端 | PASS | 390×844、360×800 无溢出、底部主导航贴底（底边误差 ≤2px）；移动端预申请提交与跨刷新草稿保留在 `ui.cjs` PASS |
| `/cockpit` 三维大屏 | PASS（环境受限项见 9.6） | 1920×1080 下 `.ck-ops`、三维 `canvas`、审批队列加载且无 `pageerror`；塔台审批功能在隔离脚本 PASS |

### 9.6 本轮维持 `UNVERIFIED` / `BLOCKED` 的事项（未验证绝不声称通过）

- **屏幕阅读器实机朗读**（NVDA / VoiceOver）：`UNVERIFIED`。已实测键盘 Tab/Shift-Tab 圈定、ArrowLeft/ArrowRight 页签漫游、Escape 层级与焦点归还、`aria-invalid`/`role="alert"` 存在性，但未使用读屏软件听读。
- **真机触控、iOS/Android 软键盘与安全区**：`UNVERIFIED`（仅用 Playwright 模拟触控视口）。
- **CSV 在桌面 Excel 中打开的实际解析效果**：`UNVERIFIED`（已验证浏览器下载事件、`.csv` 文件名与代码内 BOM/引号/公式注入转义逻辑）。
- **车载终端 `/terminals`、车辆 `/vehicles` 详情页签字段级人工点击**：第 9 节曾标 `UNVERIFIED`，已在第 10 节完成全部详情页签、键盘切签与页脚编辑取消的服务端无写入断言，转为 **`PASS`**（见 10.4）。
- **真实 GPU 三维帧率、长时内存、低端设备降级**及 **2D 俯视影像清晰度 / 在线影像商用授权**：`UNVERIFIED`。SwiftShader 软件渲染下三维建模主线程长任务导致 `ui.cjs` 四页面并发时非 force 点击偶发超过默认 30s 稳定性等待：`UNVERIFIED`（隔离单页步骤实测审批 `3 → 2` PASS）。
- **真实设备、ADS-B / 雷达、短信网关、气象接入**：`BLOCKED`（正式运行前必须完成）。

---

## 10. WCD 深化优化与实证复核验收（最终生产构建追加轮次）

本节为第 9 节交付后的第二轮深化与独立实跑复核，未回退前序成果。所有结论均以本轮重新执行的命令、真实 Chromium 浏览器断言与人工看图复盘为依据。

### 10.1 本轮代码改动与 WCD 四要素

| 文件 | 决定（改了什么） | 依据（解决什么真实问题） | 证据 | 未验证部分 |
| --- | --- | --- | --- | --- |
| `src/airport/components/QuickNav.tsx`（新增） | 新增 `Ctrl/Cmd + K` 全局快速跳转命令面板：仅列当前账号 RBAC 可访问页面（`NAV` 按 `right` 过滤 + 门户 + 有权限的大屏）；支持名称前缀/包含/分组/路径/说明五级相关性排序；输入框 ArrowDown/ArrowUp 进入列表循环漫游，Enter 跳转，无结果给出空态 | 后台 15+ 页面下跨模块切换层级深；管理员、塔台、场务不同角色需要直达自己有权页面而非翻侧栏 | 实测打开后输入框自动聚焦（5/5）、`ArrowDown + Enter` 跳转、按钮打开 Escape 后焦点归还触发器、相关性「人员」首项为「人员管理」且 Enter 跳 `#/personnel`；`watch` 账号不显示无权限的 `/users`；截图 `final-quicknav-open-1440.png` | 屏幕阅读器对列表框实时朗读的听感（未跑 NVDA） |
| `src/airport/components/AppShell.tsx`、`Shell.tsx` | 挂载全局 `Ctrl/Cmd+K` 监听与 `QuickNav`；顶栏原静态跑道号升级为实时跑道锁定状态胶囊（`<a href="#/runway">`），显示空闲/锁定/占用中/占用超时与超时时长，优先使用服务端 `board.busy` 避免脱敏字段误判；窄屏用精简文案，方位文字移至 `2xl:inline` | 塔台/管理后台跨页办理时跑道被占用是最高优先级安全态势，原顶栏只显示静态跑道号「01/19」无业务含义 | 走完整 `pre → review(pre) → linked → review(entry)` 产生真实锁定后顶栏变琥珀色「锁定」，复位后恢复「空闲」；截图 `final-topbar-locked-1440.png`；6 档分辨率胶囊与右侧按钮组无重叠 | — |
| `src/airport/components/ListPage.tsx` | ① 列表状态按路由持久化到 `sessionStorage`（页签、搜索词、页码、页大小、已应用筛选、视图、密度、排序）；深链 KPI（`consumeInitialTab`）命中时清空旧搜索词与页码，优先级：显式初始页签 > 深链 > 会话存档；② 新增 `rowLabel`，批量确认 Modal 展示受影响对象前 8 项清单；③ 跨页保留选择时提示「含其他分页 N 项」（以当前页 `slice` 计算而非全量筛选集） | ① 从工作台 KPI 跳入「未处置告警」时若残留旧搜索词会导致看似“无数据”的误判；② 跨页勾选批量停用/闭环是不可逆或影响面大的操作，仅显示一个数字无法核对受影响对象；③ 原跨页判断基于全量筛选集，第一页勾选翻页后仍误判为“跨页” | 实测跨页切换路由与刷新恢复列表状态 PASS；KPI 深链覆盖旧搜索 PASS；跨页提示「含其他分页 1 项」出现、Modal 受影响对象清单 2 条完整显示，点击「取消」后服务端闭环数不变；截图 `final-batch-modal-1440.png` | — |
| `src/airport/components/Pagination.tsx` | 仅 1 页时隐藏「上一页/下一页/页码」导航，保留总数文案与「每页条数」下拉 | WCD「交互真实性」：只有一页的分页箭头是不可用的伪交互 | `/vehicles` 单页数据下分页导航不存在、总数与每页条数仍可见（`v2-vehicles-singlepage-1440.png`） | — |
| `src/airport/views/Access.tsx` | ① 权限目录删除与首列几乎重复的「分配范围/可分配给角色」Tag 列，改为「授权角色（已启用）」前 2 个角色名 + `+N`（`title` 悬停全量），`adminOnly` 标「专属」Tag 并注明固有持有，启用角色/生效账号数右对齐；搜索覆盖名称/编码/说明；② 角色管理数字列右对齐；③ 节假日页头把下载模板、CSV 导入、导出配置收进「导入导出」`Popover`，页头只保留视图切换、新增/批量设置、主按钮「发布年度日历」 | ① 权限目录原先两列 Tag 内容高度雷同，挤压编码与说明列；② 数字列左对齐不利于比较规模；③ 节假日低频导入导出与主行动平铺，在 390px 页头形成按钮墙 | 截图 `final-permissions-1440.png`、`final-holidays-390.png`；Popover 内点击下载模板触发真实浏览器 `download` 事件（`.csv`），导入/导出可达；390px 所有按钮 `right ≤ innerWidth` | CSV 在桌面 Excel 中实际打开解析效果仍为 UNVERIFIED |
| `src/airport/components/cells.tsx`、`Alerts.tsx`、`Devices.tsx` | `TwoLine` 副行补原生 `title` 防止截断后无法阅读全名；`DateTime` 空值破折号颜色从 `text-ink-400`（实测对比度 2.32）提升为 `text-ink-500` 并用 `sr-only`「无」+ `aria-hidden` 装饰横线；告警、工牌/终端、车辆补 `rowLabel` | 破折号 2.32:1 不满足 WCAG 2.2 AA；无 role 的 `<span>` 不应挂 `aria-label`；批量清单需要能辨识业务对象的名称（标题/编号/车牌）而非抽象 ID | 改动路由（`/`、`/users`、`/vehicles`、`/permissions`、`/holidays`）在 1440 与 390 全页文本节点 TreeWalker 对比度复测 0 FAIL（正文 ≥4.5:1） | 其余未变更路由未发现低于 4.5:1 文本（1440 全路由扫描仅上述 1 处破折号） |
| `scripts/verify/lib.cjs` | 账号登录 `page.reload()` 后增加 1200ms 稳定等待 | 修复测试脚本在 Next App Router 首次客户端引导 `replaceState` 完成前立即 `goto("#/...")` 导致 hash 被初始 URL 覆盖回 `/`（落入 Portal）的竞态 | `ui.cjs` 非大屏 13 项复跑 **13 PASS / 0 FAIL**、`console errors: []`；另实测真实冷启动直接访问 `/#/personnel` 5/5 正常（非产品缺陷） | — |

### 10.2 本轮最终构建实测门禁与回归（`next start -p 3100`，Next 16.4.6 生产构建）

| 检查项 | 状态 | 实测结果与证据 |
| --- | --- | --- |
| `npx tsc --noEmit` | PASS | 0 错误（本轮改动完成及收尾时均复跑通过） |
| `npx eslint .`（全仓） | PASS | 0 错误、0 警告（含 `src/airport/components/QuickNav.tsx` 与单独校验的 `scripts/verify/lib.cjs`） |
| `npm run build` 生产构建 | PASS | Turbopack 编译、类型检查、5 个静态页生成全部通过；本表后续浏览器证据均来自该构建产物 |
| `scripts/verify/flow.cjs` | PASS | **28 PASS / 0 FAIL**（跑道状态机、锁定排他、退出核验、RBAC 等） |
| `scripts/verify/admin-rules.cjs` | PASS | **22 PASS / 0 FAIL**（节假日、角色权限、部门、车辆复核、演示复位等） |
| `scripts/verify/ui.cjs`（非大屏步骤） | PASS | **13 PASS / 0 FAIL**，`console errors: []`（原始输出归档 `docs/evidence/final/ui-nocockpit-final.txt`） |
| 15 后台路由 × 6 档分辨率矩阵 | PASS | **90/90 PASS**（1920×1080、1440×900、1366×768、1024×768、768×1024、390×844）：整页横向溢出 `scrollWidth - innerWidth ≤ 1`、顶栏跑道胶囊与右侧操作组不重叠、hash 路由匹配、`pageerror/scriptErrors = []`（汇总 `docs/evidence/final/final-matrix-and-smoke.json`） |
| 逐页视觉看图复盘 | PASS | 15 个后台路由 1440 截图（`docs/evidence/final/live-*.png`）与本轮深化截图（`final-quicknav-open-1440.png`、`final-batch-modal-1440.png`、`final-topbar-locked-1440.png`、`final-permissions-1440.png`、`final-holidays-390.png`、`v2-holidays-popover-1440.png`、`v2-vehicle-detail-tab4-1440.png` 等）均经 ViewImage 人工查看 |
| 测试后种子复位与当前状态 | PASS | 已执行 `demo.reset`：无 `board.lock`、`/api/state` 告警 235 条（闭环 225）、人员 18 名，`newuser` 初始密码 `Init@2026` 登录接口返回 200；当前生产服务在 `http://localhost:3100` 运行健康（`/api/health` 返回 `{"ok":true}`） |

### 10.3 本轮 FAIL / UNVERIFIED 状态核对

- **FAIL（当前遗留产品失败项）**：0 项。首轮自写测试脚本出现的失败均已定位并区分「产品问题」与「脚本/测试编排问题」：产品侧真实问题（权限目录冗余列与数字对齐、节假日 390 页头按钮拥挤、破折号对比度 2.32、跨页批量误判、跨页确认缺少对象清单）已全部修复并复测 PASS；脚本侧问题（误取弹窗关闭按钮做排序断言、无数据表格本无 `<thead>` 而断言 `thead`、固定 900ms 等待未等顶栏挂载即按 `Ctrl+K`、大量未关闭 context 争用）修正测试后均复测 PASS。

### 10.4 仍维持 UNVERIFIED / BLOCKED 的事项

- `/terminals` 详情 3 签（运行与准入 / 授权与绑定记录 / 档案与操作日志）字段级验证、ArrowRight 键盘切签、页脚编辑弹窗脏检查「放弃修改」后无残留弹窗：**PASS（本轮补测，原 UNVERIFIED 清零）**。
- `/vehicles` 详情 4 签（档案与准入 / 权限复核 / 授权与绑定 / 告警与日志）字段级验证与页脚编辑取消后服务端车牌未变：**PASS（本轮补测，原 UNVERIFIED 清零）**。
- 以下事项本轮未具备验证环境，继续诚实标注为 `UNVERIFIED`：
  - 屏幕阅读器实机朗读（NVDA / VoiceOver）：`UNVERIFIED`（键盘可达、焦点圈定/归还、ARIA 属性已实测）。
  - iOS / Android 真机触控、软键盘弹起遮挡、安全区与实体设备握持：`UNVERIFIED`（仅用浏览器模拟视口）。
  - CSV 文件在桌面版 Microsoft Excel 中双击打开的实际列分隔与中文编码表现：`UNVERIFIED`（已验证浏览器真实 `download` 事件与代码内 BOM/转义）。
  - 三维场景真实硬件 GPU 帧率、长时运行内存与低端设备降级，以及 2D 俯视影像商用授权：`UNVERIFIED`。
  - `ui.cjs` 中四页面并发 SwiftShader 软件渲染下的原生非 force 点击稳定性：`UNVERIFIED`（隔离单页环境下大屏塔台审批实测 PASS，非大屏全流程 13/13 PASS）。
- **外部业务接入**（正式投产前必须完成）：真实 5G-A 基站/防侵入设备、ADS-B / 雷达数据源、短信网关、气象数据接入均为 `BLOCKED`。
