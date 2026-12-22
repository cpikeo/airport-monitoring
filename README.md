# 保山机场 5G-A 防侵入监测管理平台

在原 Vite 前端项目（github.com/cpikeo/airport-monitoring）基础上渐进式升级：保留全部成熟业务模块、Design System 与图标体系，迁移到 Next.js（App Router）+ PostgreSQL（Drizzle），并补齐服务端权限与业务规则。

## 架构
- `src/airport/**`：原有前端（模块视图、Design System、领域逻辑 `domainLogic.ts`），原样保留。
- `src/airport/stores/AirportStoreContext.tsx`：由 localStorage 改为服务端权威数据。本地操作 → 按实体差异提交 `/api/state` → 被拒绝则回滚到服务端数据；15 秒心跳拉取他人变更；断网显示「离线·待同步」并在恢复后补发。
- `src/db/schema.ts`：`entities(collection,id,data jsonb,sort_order)` + `app_meta(data_version)`。
- `src/server/guard.ts`：服务端写入守卫（权限、状态机、审计链、关联完整性、唯一键）。
- `src/server/session.ts`：身份来源（见「待确认/未实现」）。
- API：`GET/POST /api/state`、`POST /api/session`、`POST /api/state/reset`、`GET /api/health`。

## 服务端强制的规则
- 权限：告警处置 `action:alert-handle`；进出审批 `action:runway-approve`；巡检复核 `action:inspection-review`；授权审批/撤销 `action:auth-approve`；设备绑定 `action:device-bind`；人员/车辆档案维护 `action:archive-edit`（本次新增，原先只读角色也可编辑）；系统管理各 `menu:sys-*`。
- 状态机沿用 `domainLogic.ts`：告警、授权、巡检不可跳转；进出记录仅 待审批→在场/已驳回、在场→已离场。
- 审计：告警时间线与授权审计轨迹只能追加，操作人必须是当前登录用户；日志不可改删；`actor`/`ip` 由服务端写入；被拒绝的写入自动记入日志。
- 关联：人员⇄工牌、车辆⇄终端必须双向一致；授权/进出/巡检引用的区域、人员、车辆必须存在；工号、车牌、工牌号、终端号、账号、角色/部门编码唯一。
- 数据裁剪：无日志权限者不下发日志；非用户管理员看不到他人联系方式。
- 告警只能由感知链路生成，禁止人工创建与删除；内置角色不可删除；不能给自己所属角色加权限、不能改自己的角色/状态。

## 待确认 / 未实现（不得视为正式运行规则）
- 跑道侵入判定、危险等级、处置时限、准入放行条件：**无制度依据，未硬编码**，需机场运行部门确认。
- 身份认证：当前为「演示账号切换」（httpOnly Cookie），无密码/SSO；生产前必须接入机场统一认证。
- 5G-A 基站、GIS、闸机：仅有适配器接口（`src/airport/services/apiAdapter.ts`），数据为演示数据，界面已全程标注「演示数据」。
- 数据范围（全机场/本部门/仅本人）目前仅作为角色属性展示，未在查询层执行。
- 实体存储为 JSONB 通用表；接入生产数据源时按集合逐步拆分强类型表。

## 运行与验证
```
npm run build   # 类型生成 + 类型检查 + 生产构建
```
已验证：类型检查、生产构建、API 权限/状态机/审计/完整性规则（curl 脚本）、13 个模块浏览器导航无控制台错误与横向溢出（Chromium 1440×900）。
UNVERIFIED：各模块新增/编辑/删除表单的逐项浏览器操作、窄屏（<1024px）布局、多用户并发写入、真实设备接入。
