"use client";

import { useMemo } from "react";
import {

  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bus,
  Car,
  Fuel,
  IdCard,
  RadioTower,
  RefreshCw,
  Siren,
  SignalHigh,
  SignalLow,
  SignalMedium,
  SignalZero,
  Tractor,
  Truck,
  BadgeX,
  BadgeCheck,
  type LucideIcon,
} from "lucide-react";
import { type Badge, type Person, type Terminal, type Vehicle } from "../data/mock";
import { ListPage, type Column, type FilterDef, type FormFieldDef, type RowAction, type TabDef } from "../components/ListPage";
import { DateTime, IconText, Mono, StatusTag, TwoLine } from "../components/cells";
import { Avatar, Chip, Desc, Icon, Tag, TypeTile } from "../components/ui";
import { useApp, useCollection } from "../store";
import { phoneRule, uniqueRule } from "../components/ListPage";


const withRules = (fields: FormFieldDef[], rules: Record<string, FormFieldDef["validate"]>): FormFieldDef[] =>
  fields.map((f) => (rules[f.key] ? { ...f, validate: rules[f.key] } : f));
const nextSeq = (xs: string[], prefix: string, base: number) =>
  `${prefix}${xs.reduce((m, k) => Math.max(m, Number(k.slice(prefix.length)) || 0), base) + 1}`;
const DEPT_OPTS = ["安全监察部", "运行指挥中心", "场务保障部", "机场公安分局", "信息技术部", "飞行区管理部"];

/* ============================== Personnel ============================== */
const PE_TABS: TabDef<Person>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "on", label: "在岗", match: (p) => p.status === "在岗" },
  { key: "off", label: "离岗", match: (p) => p.status === "离岗" },
  { key: "exp", label: "授权到期", match: (p) => p.status === "授权到期", risk: () => "warn" },
];
const PE_FILTERS: FilterDef<Person>[] = [
  { kind: "select", key: "dept", label: "所属部门", options: DEPT_OPTS, match: (p, v) => p.dept === v },
  { kind: "select", key: "pos", label: "岗位", options: ["安全总监", "值班指挥员", "场务巡检员", "安保队员", "运维工程师", "飞行区管理员"], match: (p, v) => p.position === v },
  { kind: "select", key: "st", label: "状态", options: ["在岗", "离岗", "授权到期"], match: (p, v) => p.status === v },
];
const PE_FIELDS: FormFieldDef[] = [
  { key: "name", label: "姓名", required: true },
  { key: "dept", label: "所属部门", type: "select", options: DEPT_OPTS },
  { key: "position", label: "岗位", required: true },
  { key: "phone", label: "联系电话" },
];

export function Personnel() {
  const { rows, create, update, remove } = useCollection("persons");
  const { now, toast } = useApp();
  const fields = useMemo(() => withRules(PE_FIELDS, { phone: phoneRule }), []);
  const columns: Column<Person>[] = useMemo(
    () => [
      {
        key: "name", title: "人员", width: 180, grow: true, locked: true, card: "title",
        render: (p) => (
          <div className="flex items-center gap-3"><Avatar name={p.name} size={32} /><TwoLine title={p.name} sub={p.id} subMono /></div>
        ),
      },
      { key: "dept", title: "部门 / 岗位", width: 160, render: (p) => <TwoLine title={p.dept} sub={p.position} /> },
      { key: "badge", title: "工牌", width: 124, render: (p) => <IconText icon={IdCard}><span className="num text-xs">{p.badge}</span></IconText> },
      { key: "zones", title: "授权区域", width: 184, optional: true, render: (p) => <span className="text-ink-700">{p.zones}</span> },
      { key: "phone", title: "联系电话", width: 124, optional: true, render: (p) => <Mono>{p.phone}</Mono> },
      { key: "seen", title: "最近活动", width: 164, sort: (a, b) => a.lastSeen.localeCompare(b.lastSeen), render: (p) => <DateTime v={p.lastSeen} /> },
      { key: "status", title: "状态", width: 100, card: "badge", render: (p) => <StatusTag s={p.status} /> },
    ],
    [],
  );
  return (
    <ListPage<Person>
      data={rows} rowKey={(p) => p.id} columns={columns} tabs={PE_TABS}
      searchPlaceholder="搜索姓名、编号、工牌、部门…"
      searchText={(p) => `${p.id} ${p.name} ${p.badge} ${p.dept} ${p.position}`}
      filters={PE_FILTERS} addLabel="新增人员" addFields={fields}
      onCreate={(v) => {
        const id = nextSeq(rows.map((r) => r.id), "P-", 1000);
        void create({ id, name: v.name, dept: v.dept, position: v.position, phone: v.phone || "—", badge: "未绑定", zones: "待授权", status: "离岗", lastSeen: now.toISOString().slice(0, 10) + " 00:00:00" }, { action: "新增人员", object: id });
      }}
      editValues={(p) => ({ name: p.name, dept: p.dept, position: p.position, phone: p.phone === "—" ? "" : p.phone })}
      onUpdate={(p, v) => void update({ ...p, name: v.name, dept: v.dept, position: v.position, phone: v.phone || "—" }, { action: "修改人员信息", object: p.id })}
      onDelete={(p) => void remove(p, { action: "删除人员", object: p.id })}
      deleteName={(p) => `${p.name}（${p.id}）`}
      rowActions={(p): RowAction[] => [
        {
          key: "renew", icon: RefreshCw, label: "授权续期", disabled: p.status !== "授权到期", reason: "仅授权到期人员可续期",
          onClick: () => { void update({ ...p, status: "在岗" }, { action: "人员授权续期", object: p.id }); toast(`${p.name} 授权已续期`); },
        },
      ]}
      renderDetail={(p) => ({
        title: p.name, subtitle: <span className="flex items-center gap-2"><span className="num">{p.id}</span><StatusTag s={p.status} /></span>,
        body: <Desc items={[
          { label: "所属部门", value: p.dept }, { label: "岗位", value: p.position },
          { label: "联系电话", value: <Mono>{p.phone}</Mono> }, { label: "绑定工牌", value: <Mono>{p.badge}</Mono> },
          { label: "授权区域", value: p.zones, span: 2 }, { label: "最近活动", value: <Mono>{p.lastSeen}</Mono>, span: 2 },
        ]} />,
      })}
    />
  );
}

/* ============================== Badges ============================== */
export function Battery({ v }: { v: number }) {
  const ic = v <= 20 ? BatteryLow : v <= 60 ? BatteryMedium : BatteryFull;
  return <span className={`inline-flex items-center gap-1.5 ${v <= 20 ? "text-warn" : "text-ink-700"}`}><Icon icon={ic} size="md" className={v <= 20 ? "" : "text-ink-400"} /><span className="num text-xs">{v}%</span></span>;
}
export function Signal({ n }: { n: number }) {
  const ic = n <= 0 ? SignalZero : n === 1 ? SignalLow : n === 2 ? SignalMedium : SignalHigh;
  return <Icon icon={ic} size="md" className={n <= 1 ? "text-ink-300" : "text-ink-600"} />;
}

const BG_TABS: TabDef<Badge>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "use", label: "使用中", match: (b) => b.status === "使用中" },
  { key: "idle", label: "未激活", match: (b) => b.status === "未激活" },
  { key: "lost", label: "已挂失", match: (b) => b.status === "已挂失", risk: () => "danger" },
  { key: "off", label: "已停用", match: (b) => b.status === "已停用" },
];
const BG_FILTERS: FilterDef<Badge>[] = [
  { kind: "select", key: "kind", label: "工牌类型", options: ["长期", "临时", "访客"], match: (b, v) => b.kind === v },
  { kind: "select", key: "st", label: "状态", options: ["使用中", "未激活", "已挂失", "已停用"], match: (b, v) => b.status === v },
  { kind: "date", key: "issued", label: "发放日期", get: (b) => b.issued },
  { kind: "check", key: "low", label: "仅看低电量", match: (b) => b.battery <= 20 },
];
const BG_FIELDS: FormFieldDef[] = [
  { key: "holder", label: "持有人", required: true },
  { key: "kind", label: "工牌类型", type: "select", options: ["长期", "临时", "访客"] },
  { key: "zones", label: "授权区域", placeholder: "例如：跑道 · 滑行道" },
  { key: "expire", label: "有效期至", type: "date" },
];

export function Badges() {
  const { rows, create, update, remove } = useCollection("badges");
  const { toast, now } = useApp();
  const columns: Column<Badge>[] = useMemo(
    () => [
      { key: "no", title: "工牌", width: 170, grow: true, locked: true, card: "title", render: (b) => <div className="flex items-center gap-3"><TypeTile icon={IdCard} /><TwoLine title={b.no} mono sub={b.kind === "长期" ? "长期工牌" : b.kind === "临时" ? "临时工牌" : "访客工牌"} /></div> },
      { key: "holder", title: "持有人", width: 116, render: (b) => <span className="inline-flex items-center gap-2"><Avatar name={b.holder} size={22} />{b.holder}</span> },
      { key: "kind", title: "类型", width: 80, optional: true, render: (b) => <Chip>{b.kind}</Chip> },
      { key: "zones", title: "授权区域", width: 184, optional: true, render: (b) => b.zones },
      { key: "issued", title: "发放日期", width: 112, sort: (a, b) => a.issued.localeCompare(b.issued), render: (b) => <Mono>{b.issued}</Mono> },
      { key: "expire", title: "有效期至", width: 112, sort: (a, b) => a.expire.localeCompare(b.expire), render: (b) => <Mono>{b.expire}</Mono> },
      { key: "battery", title: "电量", width: 92, sort: (a, b) => a.battery - b.battery, render: (b) => <Battery v={b.battery} /> },
      { key: "status", title: "状态", width: 100, card: "badge", render: (b) => <StatusTag s={b.status} /> },
    ],
    [],
  );
  return (
    <ListPage<Badge>
      data={rows} rowKey={(b) => b.no} columns={columns} tabs={BG_TABS}
      searchPlaceholder="搜索工牌号、持有人、区域…"
      searchText={(b) => `${b.no} ${b.holder} ${b.zones}`}
      filters={BG_FILTERS} addLabel="发放工牌" addFields={BG_FIELDS}
      onCreate={(v) => {
        const no = nextSeq(rows.map((r) => r.no), "BD-", 20000);
        void create({ no, holder: v.holder, kind: v.kind as Badge["kind"], zones: v.zones || "机坪", issued: now.toISOString().slice(0, 10), expire: v.expire || "2027-12-31", status: "未激活", battery: 100 }, { action: "发放工牌", object: no });
      }}
      editValues={(b) => ({ holder: b.holder, kind: b.kind, zones: b.zones, expire: b.expire })}
      onUpdate={(b, v) => void update({ ...b, holder: v.holder, kind: v.kind as Badge["kind"], zones: v.zones || b.zones, expire: v.expire || b.expire }, { action: "修改工牌信息", object: b.no })}
      onDelete={(b) => void remove(b, { action: "删除工牌", object: b.no })}
      deleteName={(b) => `${b.no}（${b.holder}）`}
      deleteGuard={(b) => (b.status === "使用中" ? "使用中的工牌请先停用或挂失" : undefined)}
      rowActions={(b): RowAction[] => [
        b.status === "未激活"
          ? {
              key: "state", icon: BadgeCheck, label: "激活工牌",
              onClick: () => { void update({ ...b, status: "使用中" }, { action: "激活工牌", object: b.no }); toast(`${b.no} 已激活`); },
            }
          : {
              key: "state", icon: BadgeX, label: "挂失", tone: "danger", disabled: b.status !== "使用中", reason: "仅使用中的工牌可挂失",
              onClick: () => { void update({ ...b, status: "已挂失" }, { action: "工牌挂失", object: b.no, type: "安全" }); toast(`${b.no} 已挂失，权限已冻结`); },
            },
      ]}
      renderDetail={(b) => ({
        title: b.no, subtitle: <StatusTag s={b.status} />,
        body: <Desc items={[
          { label: "持有人", value: b.holder }, { label: "工牌类型", value: b.kind },
          { label: "授权区域", value: b.zones, span: 2 }, { label: "发放日期", value: <Mono>{b.issued}</Mono> },
          { label: "有效期至", value: <Mono>{b.expire}</Mono> }, { label: "电量", value: <Battery v={b.battery} />, span: 2 },
        ]} />,
      })}
    />
  );
}

/* ============================== Vehicles ============================== */
const VEH_ICON: Record<string, LucideIcon> = { 巡检车: Car, 牵引车: Tractor, 摆渡车: Bus, 消防车: Siren, 加油车: Fuel, 特种车: Truck };
const VE_TABS: TabDef<Vehicle>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "on", label: "在线", match: (v) => v.status === "在线" },
  { key: "off", label: "离线", match: (v) => v.status === "离线" },
  { key: "alarm", label: "告警", match: (v) => v.status === "告警", risk: () => "danger" },
];
const VE_FILTERS: FilterDef<Vehicle>[] = [
  { kind: "select", key: "kind", label: "车辆类型", options: Object.keys(VEH_ICON), match: (v, x) => v.kind === x },
  { kind: "select", key: "dept", label: "所属部门", options: DEPT_OPTS, match: (v, x) => v.dept === x },
  { kind: "select", key: "st", label: "状态", options: ["在线", "离线", "告警"], match: (v, x) => v.status === x },
];
const VE_FIELDS: FormFieldDef[] = [
  { key: "plate", label: "车牌 / 编号", required: true, placeholder: "云 M·XJ101" },
  { key: "kind", label: "车辆类型", type: "select", options: Object.keys(VEH_ICON) },
  { key: "dept", label: "所属部门", type: "select", options: DEPT_OPTS },
  { key: "driver", label: "驾驶员" },
];

export function Vehicles() {
  const { rows, create, update, remove } = useCollection("vehicles");
  const fields = useMemo(() => withRules(VE_FIELDS.map((f) => (f.key === "plate" ? { ...f, lockOnEdit: true } : f)), { plate: uniqueRule(rows.map((r) => r.plate), "车牌") }), [rows]);
  const columns: Column<Vehicle>[] = useMemo(
    () => [
      { key: "plate", title: "车辆", width: 180, grow: true, locked: true, card: "title", render: (v) => <div className="flex items-center gap-3"><TypeTile icon={VEH_ICON[v.kind] ?? Car} /><TwoLine title={v.plate} mono sub={v.kind} /></div> },
      { key: "dept", title: "所属部门", width: 140, render: (v) => v.dept },
      { key: "driver", title: "驾驶员", width: 96, render: (v) => v.driver },
      { key: "terminal", title: "车载终端", width: 124, optional: true, render: (v) => <Mono>{v.terminal}</Mono> },
      { key: "zone", title: "当前区域", width: 140, render: (v) => v.zone },
      { key: "speed", title: "速度", width: 104, align: "right", sort: (a, b) => a.speed - b.speed, render: (v) => <span className="num text-ink-700">{v.speed} <span className="text-xs text-ink-400">km/h</span></span> },
      { key: "status", title: "状态", width: 100, card: "badge", render: (v) => <StatusTag s={v.status} /> },
    ],
    [],
  );
  return (
    <ListPage<Vehicle>
      data={rows} rowKey={(v) => v.plate} columns={columns} tabs={VE_TABS}
      searchPlaceholder="搜索车牌、驾驶员、终端…"
      searchText={(v) => `${v.plate} ${v.driver} ${v.terminal} ${v.kind} ${v.dept}`}
      filters={VE_FILTERS} addLabel="新增车辆" addFields={fields}
      onCreate={(v) => void create({ plate: v.plate, kind: v.kind, dept: v.dept, driver: v.driver || "—", terminal: "未绑定", status: "离线", speed: 0, zone: "车库" }, { action: "新增车辆", object: v.plate })}
      editValues={(r) => ({ plate: r.plate, kind: r.kind, dept: r.dept, driver: r.driver === "—" ? "" : r.driver })}
      onUpdate={(r, v) => void update({ ...r, kind: v.kind, dept: v.dept, driver: v.driver || "—" }, { action: "修改车辆信息", object: r.plate })}
      onDelete={(r) => void remove(r, { action: "删除车辆", object: r.plate })}
      deleteName={(r) => r.plate}
      renderDetail={(v) => ({
        title: v.plate, subtitle: <StatusTag s={v.status} />,
        body: <Desc items={[
          { label: "车辆类型", value: <IconText icon={VEH_ICON[v.kind]}>{v.kind}</IconText> }, { label: "所属部门", value: v.dept },
          { label: "驾驶员", value: v.driver }, { label: "车载终端", value: <Mono>{v.terminal}</Mono> },
          { label: "当前区域", value: v.zone }, { label: "当前速度", value: <Mono>{v.speed} km/h</Mono> },
        ]} />,
      })}
    />
  );
}

/* ============================== Terminals ============================== */
const TE_TABS: TabDef<Terminal>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "on", label: "在线", match: (t) => t.status === "在线" },
  { key: "off", label: "离线", match: (t) => t.status === "离线" },
  { key: "abn", label: "异常", match: (t) => t.status === "异常", risk: () => "warn" },
];
const TE_FILTERS: FilterDef<Terminal>[] = [
  { kind: "select", key: "model", label: "设备型号", options: ["AT-5G A200", "AT-5G A300"], match: (t, v) => t.model === v },
  { kind: "select", key: "fw", label: "固件版本", options: ["v2.4.1", "v2.3.8"], match: (t, v) => t.firmware === v },
  { kind: "select", key: "st", label: "状态", options: ["在线", "离线", "异常"], match: (t, v) => t.status === v },
  { kind: "check", key: "old", label: "仅看待升级固件", match: (t) => t.firmware !== "v2.4.1" },
];
const TE_FIELDS: FormFieldDef[] = [
  { key: "sn", label: "设备序列号", required: true, placeholder: "OBU-7XXX" },
  { key: "model", label: "设备型号", type: "select", options: ["AT-5G A300", "AT-5G A200"] },
  { key: "vehicle", label: "绑定车辆", placeholder: "云 M·XJ101" },
];

export function Terminals() {
  const { rows, create, update, remove } = useCollection("terminals");
  const fields = useMemo(() => withRules(TE_FIELDS.map((f) => (f.key === "sn" ? { ...f, lockOnEdit: true } : f)), { sn: uniqueRule(rows.map((r) => r.sn), "序列号") }), [rows]);
  const { toast } = useApp();
  const columns: Column<Terminal>[] = useMemo(
    () => [
      { key: "sn", title: "终端", width: 180, grow: true, locked: true, card: "title", render: (t) => <div className="flex items-center gap-3"><TypeTile icon={RadioTower} /><TwoLine title={t.sn} mono sub={t.model} /></div> },
      { key: "vehicle", title: "绑定车辆", width: 128, render: (t) => <span className="num text-[12px]">{t.vehicle}</span> },
      { key: "signal", title: "信号", width: 72, render: (t) => <Signal n={t.signal} /> },
      { key: "battery", title: "电量", width: 92, sort: (a, b) => a.battery - b.battery, render: (t) => <Battery v={t.battery} /> },
      { key: "fw", title: "固件", width: 148, optional: true, render: (t) => t.firmware === "v2.4.1" ? <Mono>{t.firmware}</Mono> : <span className="inline-flex items-center gap-1.5"><Mono>{t.firmware}</Mono><Tag tone="warn">可升级</Tag></span> },
      { key: "last", title: "最近上报", width: 164, sort: (a, b) => a.lastReport.localeCompare(b.lastReport), render: (t) => <DateTime v={t.lastReport} /> },
      { key: "status", title: "状态", width: 100, card: "badge", render: (t) => <StatusTag s={t.status} /> },
    ],
    [],
  );
  return (
    <ListPage<Terminal>
      data={rows} rowKey={(t) => t.sn} columns={columns} tabs={TE_TABS}
      searchPlaceholder="搜索序列号、车辆、型号…"
      searchText={(t) => `${t.sn} ${t.vehicle} ${t.model}`}
      filters={TE_FILTERS} addLabel="接入终端" addFields={fields}
      onCreate={(v) => void create({ sn: v.sn, model: v.model, vehicle: v.vehicle || "未绑定", status: "离线", signal: 0, battery: 100, firmware: "v2.4.1", lastReport: "—" }, { action: "接入终端", object: v.sn })}
      editValues={(t) => ({ sn: t.sn, model: t.model, vehicle: t.vehicle === "未绑定" ? "" : t.vehicle })}
      onUpdate={(t, v) => void update({ ...t, model: v.model, vehicle: v.vehicle || "未绑定" }, { action: "修改终端绑定", object: t.sn })}
      onDelete={(t) => void remove(t, { action: "移除终端", object: t.sn })}
      deleteName={(t) => t.sn}
      rowActions={(t): RowAction[] => [
        { key: "reboot", icon: RefreshCw, label: "远程重启", disabled: t.status === "离线", reason: "终端离线，无法下发指令", onClick: () => { void update(t, { action: "远程重启终端", object: t.sn }); toast(`已向 ${t.sn} 下发重启指令`); } },
      ]}
      renderDetail={(t) => ({
        title: t.sn, subtitle: <StatusTag s={t.status} />,
        body: <Desc items={[
          { label: "设备型号", value: t.model }, { label: "绑定车辆", value: t.vehicle },
          { label: "信号强度", value: <Signal n={t.signal} /> }, { label: "电量", value: <Battery v={t.battery} /> },
          { label: "固件版本", value: <Mono>{t.firmware}</Mono> }, { label: "最近上报", value: <Mono>{t.lastReport}</Mono> },
        ]} />,
      })}
    />
  );
}
