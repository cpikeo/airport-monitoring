import { useMemo, useState } from "react";
import { ClipboardCheck, Link2, Link2Off, Power, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";
import { ListPage, type Column, type FilterDef, type RowAction, type TabDef } from "../components/ListPage";
import { FormDialog, MiniTable, phoneValidator, type DialogSpec, type FieldDef, type Values } from "../components/forms";
import { DateTime, Mono, StatusTag, TwoLine } from "../components/cells";
import { Desc, SectionTitle, Button } from "../components/ui";
import { useApp } from "../store";
import { access, grantState, liveGrants, type Device, type Grant, type Vehicle } from "@/domain/model";

const t = (s?: string) => (s ? s.replace("T", " ") : "—");
const has = (v: string, q: string) => v.toLowerCase().includes(q.toLowerCase());

/** 授权对话框（后台与大屏目标卡共用的参数口径） */
export function grantFields(plans: { code: string; name: string; version: number }[], modes: string[]): FieldDef[] {
  return [
    { key: "mode", label: "授权方式", type: "radio", options: modes, required: true, wide: true },
    { key: "planCode", label: "授权方案", type: "select", options: plans.map((p) => ({ value: p.code, label: `${p.name}（V${p.version}）` })), show: (v) => v.mode === "方案授权", required: true, wide: true },
    { key: "minutes", label: "临时时长（分钟）", type: "select", options: Array.from({ length: 12 }, (_, i) => String((i + 1) * 5)), show: (v) => v.mode === "临时授权", required: true },
    { key: "areas", label: "授权区域", type: "select", options: ["跑道禁区", "缓冲区", "机坪"], show: (v) => v.mode === "临时授权", required: true },
    { key: "confirm", label: "确认", type: "check", placeholder: "已核对对象、空间规则与生效时段", required: true, wide: true, show: () => true },
  ];
}

function DevicePage({ kind }: { kind: "badge" | "terminal" }) {
  const { data, now, op, has: can, fmtNow, refresh, toast } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const isBadge = kind === "badge";
  const label = isBadge ? "工牌" : "终端";
  const list = isBadge ? data.badges : data.terminals;
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const edit = can(`${kind}-edit`);
  const canPlan = can(`${kind}-grant-plan`);
  const canTemp = can(`${kind}-grant-temp`);
  const person = (id: string | null) => data.persons.find((p) => p.id === id);
  const vehicle = (id: string | null) => data.vehicles.find((v) => v.id === id);
  const owner = (d: Device) => (isBadge ? (person(d.bind)?.name ?? "") : (vehicle(d.bind)?.callSign ?? ""));
  const info = (d: Device) => access(d, kind, data.grants, minute);
  void now;

  const form = (d?: Device): DialogSpec => ({
    title: d ? `编辑${label} ${d.no}` : `新增${label}`,
    initial: d ? { ...d, enabled: d.enabled ? "启用" : "停用" } : { enabled: "启用" },
    fields: [
      { key: "no", label: `${label}编号`, required: true, disabled: !!d },
      { key: "name", label: `${label}名称`, required: true },
      { key: "model", label: "设备型号" },
      { key: "imei", label: "IMEI" },
      { key: "iccid", label: "物联网卡号" },
      { key: "vendor", label: "生产厂商" },
      ...(d ? [] : [{ key: "enabled", label: `${label}状态`, type: "select" as const, options: ["启用", "停用"] }]),
      { key: "note", label: "备注", type: "textarea" },
    ],
    onSubmit: async (v) => (await op("device.save", { kind, isNew: !d, value: v }, d ? "修改已保存" : "已新增")) !== false,
  });

  const bind = (d: Device) => {
    const used = new Set(list.map((x) => x.bind).filter(Boolean));
    const options = isBadge
      ? data.persons.filter((p) => p.status === "在职" && !used.has(p.id)).map((p) => ({ value: p.id, label: `${p.name} · ${p.dept} · ${p.empNo}` }))
      : data.vehicles.filter((x) => !used.has(x.id)).map((x) => ({ value: x.id, label: `${x.callSign} · ${x.type} · ${x.dept}` }));
    setDlg({
      title: `绑定${isBadge ? "人员" : "车辆"} · ${d.no}`,
      initial: { way: "现有档案" },
      fields: [
        ...(isBadge ? [{ key: "way", label: "绑定方式", type: "radio" as const, options: ["现有档案", "录入临时人员"], wide: true }] : []),
        { key: "target", label: isBadge ? "人员" : "车辆", type: "select", options, required: true, wide: true, show: (v: Values) => v.way !== "录入临时人员" },
        { key: "tname", label: "临时人员姓名", required: true, show: (v: Values) => v.way === "录入临时人员" },
        { key: "tphone", label: "联系电话", type: "tel", required: true, validate: phoneValidator, show: (v: Values) => v.way === "录入临时人员" },
      ],
      onSubmit: async (v) => (await op("device.bind", { kind, no: d.no, target: v.target, temp: v.way === "录入临时人员" ? { name: v.tname, phone: v.tphone } : undefined }, "绑定成功")) !== false,
    });
  };
  const grant = (d: Device) => {
    const plans = data.plans.filter((p) => p.state === "已发布" && (p.category === "通用" || p.category === (isBadge ? "人员" : "车辆")));
    const modes = [canPlan && "方案授权", canTemp && "临时授权"].filter(Boolean) as string[];
    setDlg({
      title: `准入授权 · ${d.no}`,
      initial: { mode: modes[0], minutes: "30", areas: "跑道禁区" },
      fields: grantFields(plans, modes),
      note: (
        <>
          对象：{owner(d)}
          {plans.map((p) => (
            <div key={p.code} className="text-xs text-ink-500">{p.name}：{p.rules.map((r) => `${r.type}「${r.name}」`).join("、")}</div>
          ))}
        </>
      ),
      onSubmit: async (v) => (await op("device.grant", { kind, no: d.no, ...v }, "授权已下发（模拟适配器）")) !== false,
    });
  };
  const revoke = (g: Grant) =>
    setDlg({ title: `撤销授权 ${g.no}`, danger: true, fields: [{ key: "reason", label: "撤销原因（选填）", type: "textarea" }], onSubmit: async (v) => (await op("device.revoke", { id: g.id, reason: v.reason }, "授权已撤销")) !== false });
  const confirm = (title: string, note: string, run: () => unknown) => setDlg({ title, note, danger: true, onSubmit: async () => (await run()) !== false });

  const columns: Column<Device>[] = [
    { key: "no", title: `${label}编号 / 名称`, width: 200, grow: true, locked: true, card: "title", render: (d) => <TwoLine title={d.no} sub={d.name} />, sort: (a, b) => a.no.localeCompare(b.no) },
    ...((isBadge
      ? [
          { key: "owner", title: "人员姓名 / 工号", width: 130, render: (d: Device) => <TwoLine title={owner(d) || "未绑定"} sub={person(d.bind)?.empNo ?? "—"} /> },
          { key: "phone", title: "联系电话", width: 120, optional: true, render: (d: Device) => <Mono>{person(d.bind)?.phone ?? "—"}</Mono> },
          { key: "dept", title: "部门 / 岗位", width: 150, optional: true, render: (d: Device) => <TwoLine title={person(d.bind)?.dept ?? "—"} sub={person(d.bind)?.position ?? "—"} /> },
        ]
      : [
          { key: "owner", title: "车辆呼号 / 类型", width: 130, render: (d: Device) => <TwoLine title={owner(d) || "未绑定"} sub={vehicle(d.bind)?.type ?? "—"} /> },
          { key: "dept", title: "所属部门", width: 130, render: (d: Device) => vehicle(d.bind)?.dept ?? "—" },
        ]) as Column<Device>[]),
    { key: "online", title: "在线", width: 80, render: (d) => <StatusTag s={d.online ? "在线" : "离线"} /> },
    { key: "enabled", title: `${label}状态`, width: 90, render: (d) => <StatusTag s={d.enabled ? "启用" : "停用"} /> },
    { key: "mode", title: "授权方式 / 版本", width: 130, optional: true, render: (d) => { const g = info(d).cur; return g ? <TwoLine title={g.mode} sub={g.planCode ? `${g.planCode} V${g.planVersion}` : "临时"} /> : "—"; } },
    { key: "auth", title: "授权状态", width: 90, render: (d) => <StatusTag s={info(d).authState} /> },
    { key: "space", title: "空间规则", width: 130, optional: true, render: (d) => <span className="block truncate" title={info(d).cur?.areas}>{info(d).cur?.areas || "—"}</span> },
    { key: "sync", title: "同步状态", width: 90, optional: true, render: (d) => { const g = info(d).cur; return g ? <StatusTag s={g.sync} /> : "—"; } },
    { key: "access", title: "准入状态", width: 100, card: "badge", render: (d) => <StatusTag s={info(d).status} /> },
    { key: "until", title: "准入截止", width: 150, optional: true, render: (d) => <DateTime v={t(info(d).cur?.end)} minute /> },
    { key: "last", title: "最后在线", width: 150, optional: true, render: (d) => <DateTime v={t(d.lastOnline)} minute /> },
  ];
  const filters: FilterDef<Device>[] = [
    { kind: "select", key: "online", label: "在线状态", options: ["在线", "离线"], match: (d, v) => d.online === (v === "在线") },
    { kind: "select", key: "enabled", label: `${label}状态`, options: ["启用", "停用"], match: (d, v) => d.enabled === (v === "启用") },
    { kind: "select", key: "bind", label: "绑定状态", options: ["已绑定", "未绑定"], match: (d, v) => !!d.bind === (v === "已绑定") },
    { kind: "select", key: "access", label: "准入状态", options: ["已准入", "未准入", "无法判定"], match: (d, v) => info(d).status === v },
    ...(isBadge ? [] : ([{ kind: "select", key: "vt", label: "车辆类型", options: ["场务", "灯光", "消防", "临时"], match: (d: Device, v: string) => vehicle(d.bind)?.type === v }] as FilterDef<Device>[])),
  ];
  const tabs: TabDef<Device>[] = [
    { key: "all", label: "全部", match: () => true },
    { key: "ok", label: "已准入", match: (d) => info(d).status === "已准入" },
    { key: "no", label: "未准入", match: (d) => info(d).status === "未准入" },
    { key: "x", label: "无法判定", match: (d) => info(d).status === "无法判定", risk: () => "warn" },
    { key: "off", label: "离线", match: (d) => !d.online },
  ];
  const actions = (d: Device): RowAction[] => {
    const g = liveGrants(data.grants, kind, d.no, minute)[0];
    return [
      { key: "bind", icon: d.bind ? Link2Off : Link2, label: d.bind ? "解绑" : "绑定", disabled: !edit, reason: "没有维护权限", onClick: () => (d.bind ? confirm(`解绑 ${d.no}`, "解绑将撤销该设备全部未到期授权。", () => op("device.unbind", { kind, no: d.no }, "已解绑")) : bind(d)) },
      g
        ? { key: "grant", icon: ShieldOff, label: "撤销授权", disabled: !(canPlan || canTemp), reason: "没有授权权限", onClick: () => revoke(g) }
        : { key: "grant", icon: ShieldCheck, label: "准入授权", disabled: !(canPlan || canTemp) || !d.bind || !d.enabled, reason: !d.bind ? "请先绑定" : !d.enabled ? "设备已停用" : "没有授权权限", onClick: () => grant(d) },
      g?.sync === "同步失败"
        ? { key: "power", icon: RefreshCw, label: "重试同步", onClick: () => void op("device.resync", { id: g.id }, "同步成功（模拟）") }
        : { key: "power", icon: Power, label: d.enabled ? "停用" : "启用", disabled: !edit, reason: "没有维护权限", onClick: () => (d.enabled ? confirm(`停用 ${d.no}`, "停用将撤销全部有效及待生效授权。", () => op("device.enable", { kind, no: d.no, enabled: false }, "已停用")) : void op("device.enable", { kind, no: d.no, enabled: true }, "已启用")) },
    ];
  };

  return (
    <>
      <ListPage<Device>
        ariaLabel={isBadge ? "工牌列表" : "车载终端列表"}
        data={list}
        rowKey={(d) => d.no}
        columns={columns}
        tabs={tabs}
        filters={filters}
        searchPlaceholder={isBadge ? "工牌编号、人员姓名…" : "终端编号、车辆呼号…"}
        searchText={(d) => `${d.no} ${d.name} ${owner(d)}`}
        addLabel={edit ? `新增${label}` : undefined}
        onAdd={() => setDlg(form())}
        onRefresh={async () => { await refresh(true); toast("已刷新设备列表"); }}
        rowActions={actions}
        renderDetail={(d, close) => {
          const g = liveGrants(data.grants, kind, d.no, minute)[0];
          return {
            title: d.name,
            subtitle: <span className="num">{d.no}</span>,
            width: 720,
            body: null,
            tabs: [
              {
                key: "live",
                label: "运行与准入",
                body: (
                  <>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-paper-2/60 px-3.5 py-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-600">
                        <span>当前准入：</span><StatusTag s={info(d).status} />
                        <StatusTag s={info(d).authState} />
                        {info(d).cur?.sync && <StatusTag s={info(d).cur!.sync} />}
                      </div>
                      {g?.sync === "同步失败" && edit && (
                        <Button size="sm" icon={RefreshCw} onClick={() => void op("device.resync", { id: g.id }, "同步成功（模拟）")}>重试同步</Button>
                      )}
                    </div>
                    <SectionTitle>{isBadge ? "绑定人员" : "绑定车辆"}与当前准入</SectionTitle>
                    <Desc items={[
                      { label: isBadge ? "姓名 / 工号" : "车辆呼号 / 类型", value: owner(d) ? `${owner(d)}${isBadge ? ` · ${person(d.bind)?.empNo ?? ""}` : ` · ${vehicle(d.bind)?.type ?? ""}`}` : "未绑定" },
                      { label: "所属部门", value: (isBadge ? person(d.bind)?.dept : vehicle(d.bind)?.dept) ?? "—" },
                      { label: "授权方式", value: info(d).cur?.mode ?? "—" }, { label: "授权时段", value: info(d).cur ? `${t(info(d).cur!.start)} 至 ${t(info(d).cur!.end)}` : "—" },
                      { label: "授权区域 / 空间规则", value: info(d).cur?.areas || "—", span: 2 },
                    ]} />
                    <SectionTitle>运行信息 · SIMULATED</SectionTitle>
                    <Desc items={[
                      { label: "在线状态", value: <StatusTag s={d.online ? "在线" : "离线"} /> }, { label: isBadge ? "设备电量" : "定位状态", value: isBadge ? `${d.battery ?? "—"}%` : d.locating ? "定位中" : "无定位" },
                      { label: "最后在线", value: t(d.lastOnline) }, { label: "绑定时间", value: t(d.boundAt) },
                    ]} />
                  </>
                ),
              },
              {
                key: "records",
                label: "授权与绑定记录",
                body: (
                  <>
                    <SectionTitle>授权记录</SectionTitle>
                    <MiniTable head={["方式", "方案", "时段", "状态", "授权人", "撤销原因"]} rows={data.grants.filter((g) => g.kind === kind && g.no === d.no).map((g) => [g.mode, g.planCode ? `${g.planCode} V${g.planVersion}` : "—", `${t(g.start)} ~ ${t(g.end)}`, grantState(g, minute), g.by, g.revokeReason || "—"])} />
                    <SectionTitle>绑定记录</SectionTitle>
                    <MiniTable head={["时间", "动作", "对象", "操作人"]} rows={data.bindings.filter((b) => b.kind === kind && b.no === d.no).map((b) => [t(b.at), b.action, b.target, b.by])} />
                  </>
                ),
              },
              {
                key: "archive",
                label: "档案与操作日志",
                body: (
                  <>
                    <SectionTitle>基础信息</SectionTitle>
                    <Desc items={[
                      { label: "设备型号", value: d.model || "—" }, { label: "IMEI", value: <Mono>{d.imei || "—"}</Mono> },
                      { label: "物联网卡号", value: <Mono>{d.iccid || "—"}</Mono> }, { label: "生产厂商", value: d.vendor || "—" },
                      { label: "创建人员", value: d.createdBy }, { label: "创建时间", value: t(d.created) },
                      { label: "备注", value: d.note || "—", span: 2 },
                    ]} />
                    <SectionTitle>操作日志</SectionTitle>
                    <MiniTable head={["时间", "操作", "操作人", "说明"]} empty={can("system-log-viewer") ? "暂无记录" : "需系统日志查询权限"} rows={data.logs.filter((l) => l.object === d.no).map((l) => [t(l.time), l.action, l.user, l.note || "—"])} />
                  </>
                ),
              },
            ],
            footer: (
              <>
                {edit && <Button variant="danger" onClick={() => { close(); confirm(`删除 ${d.no}`, "删除前须解绑并撤销未到期授权。", () => op("device.delete", { kind, no: d.no }, "已删除")); }}>删除</Button>}
                {edit && (
                  <Button icon={Power} onClick={() => { close(); if (d.enabled) confirm(`停用 ${d.no}`, "停用将撤销全部有效及待生效授权。", () => op("device.enable", { kind, no: d.no, enabled: false }, "已停用")); else void op("device.enable", { kind, no: d.no, enabled: true }, "已启用"); }}>{d.enabled ? "停用" : "启用"}</Button>
                )}
                {edit && (canPlan || canTemp) && (
                  <Button disabled={!!g || !d.bind || !d.enabled} title={g ? "已有未到期授权，请先撤销" : !d.bind ? "请先绑定" : !d.enabled ? "设备已停用" : undefined} onClick={() => { close(); grant(d); }}>准入授权</Button>
                )}
                {edit && <Button variant="primary" onClick={() => { close(); setDlg(form(d)); }}>编辑</Button>}
              </>
            ),
          };
        }}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}
export const Badges = () => <DevicePage kind="badge" />;
export const Terminals = () => <DevicePage kind="terminal" />;

export function Vehicles() {
  const { data, op, has: can, fmtNow, refresh, toast } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const edit = can("vehicle-edit");
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const terminal = (v: Vehicle) => data.terminals.find((x) => x.bind === v.id);
  const state = (v: Vehicle) => { const d = terminal(v); return d ? access(d, "terminal", data.grants, minute).status : "未准入"; };
  const depts = useMemo(() => data.depts.filter((d) => d.enabled && d.kind === "部门").map((d) => d.name), [data.depts]);
  const form = (v?: Vehicle): DialogSpec => ({
    title: v ? `编辑车辆 ${v.callSign}` : "新增车辆",
    initial: v ?? {},
    fields: [
      { key: "callSign", label: "车辆呼号", required: true },
      { key: "type", label: "车辆类型", type: "select", options: ["场务", "灯光", "消防", "临时"], required: true },
      { key: "dept", label: "所属部门", type: "select", options: depts, required: true },
      { key: "plate", label: "车牌号" }, { key: "brand", label: "品牌" }, { key: "model", label: "型号" }, { key: "color", label: "颜色" },
    ],
    note: v ? "呼号、类型或部门变更且存在有效授权时，将触发准入权限复核。" : undefined,
    onSubmit: async (val) => (await op("vehicle.save", { isNew: !v, value: val }, "车辆档案已保存")) !== false,
  });
  const review = (v: Vehicle) => {
    const r = data.reviews.find((x) => x.vehicleId === v.id && x.status === "待复核");
    if (!r) return;
    setDlg({
      title: `准入权限复核 · ${v.callSign}`,
      note: <>变更：{r.change}；终端 {r.terminal}，受影响授权 {r.affected} 条。</>,
      fields: [
        { key: "result", label: "复核结果", type: "radio", options: ["保留有效授权", "撤销有效授权", "重新授权", "无需调整"], required: true },
        { key: "note", label: "复核说明", type: "textarea", required: true },
      ],
      onSubmit: async (val) => (await op("vehicle.review", { id: r.id, ...val }, "复核完成")) !== false,
    });
  };
  return (
    <>
      <ListPage<Vehicle>
        ariaLabel="车辆档案列表"
        data={data.vehicles}
        rowKey={(v) => v.id}
        searchPlaceholder="车辆呼号、车牌、部门…"
        searchText={(v) => `${v.callSign} ${v.plate} ${v.dept}`}
        addLabel={edit ? "新增车辆" : undefined}
        onAdd={() => setDlg(form())}
        onRefresh={async () => { await refresh(true); toast("已刷新车辆档案"); }}
        columns={[
          { key: "call", title: "车辆呼号 / 车牌", width: 160, grow: true, locked: true, card: "title", render: (v) => <TwoLine title={v.callSign} sub={v.plate || "—"} /> },
          { key: "type", title: "类型", width: 80, render: (v) => v.type },
          { key: "dept", title: "所属部门", width: 130, render: (v) => v.dept },
          { key: "brand", title: "品牌 / 型号", width: 140, render: (v) => <TwoLine title={v.brand || "—"} sub={v.model || "—"} /> },
          { key: "color", title: "颜色", width: 70, render: (v) => v.color || "—" },
          { key: "term", title: "车载定位终端", width: 120, render: (v) => <Mono>{terminal(v)?.no ?? "—"}</Mono> },
          { key: "bind", title: "终端绑定", width: 90, render: (v) => <StatusTag s={terminal(v) ? "已绑定" : "未绑定"} /> },
          { key: "access", title: "准入状态", width: 100, card: "badge", render: (v) => <StatusTag s={state(v)} /> },
          { key: "rv", title: "权限复核", width: 100, render: (v) => <StatusTag s={v.reviewPending ? "待复核" : "无待办"} /> },
        ]}
        tabs={[
          { key: "all", label: "全部", match: () => true },
          { key: "rv", label: "待复核", match: (v) => v.reviewPending, risk: () => "warn" },
        ]}
        filters={[
          { kind: "select", key: "type", label: "车辆类型", options: ["场务", "灯光", "消防", "临时"], match: (v, x) => v.type === x },
          { kind: "select", key: "bind", label: "终端绑定状态", options: ["已绑定", "未绑定"], match: (v, x) => !!terminal(v) === (x === "已绑定") },
          { kind: "select", key: "acc", label: "准入状态", options: ["已准入", "未准入", "无法判定"], match: (v, x) => state(v) === x },
        ]}
        rowActions={(v) => [
          { key: "rv", icon: ClipboardCheck, label: "准入权限复核", disabled: !v.reviewPending || !can("vehicle-review"), reason: v.reviewPending ? "没有复核权限" : "无待办", onClick: () => review(v) },
        ]}
        renderDetail={(v, close) => {
          const reviews = data.reviews.filter((r) => r.vehicleId === v.id);
          return {
            title: v.callSign,
            subtitle: `${v.type}车辆 · ${v.dept}`,
            width: 720,
            body: null,
            tabs: [
              {
                key: "base",
                label: "档案与准入",
                body: (
                  <>
                    <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-ink-600">
                      <span>当前准入：</span><StatusTag s={state(v)} />
                      <StatusTag s={v.reviewPending ? "待复核" : "无待办"} />
                    </div>
                    <Desc items={[
                      { label: "车牌号", value: v.plate || "—" }, { label: "品牌 / 型号", value: `${v.brand || "—"} ${v.model || ""}` },
                      { label: "颜色", value: v.color || "—" }, { label: "建档时间", value: t(v.created) },
                      { label: "关联终端", value: terminal(v)?.no ?? "未绑定" }, { label: "当前准入", value: <StatusTag s={state(v)} /> },
                    ]} />
                    {v.reviewPending && can("vehicle-review") && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-bg px-3.5 py-3 text-xs text-ink-800">
                        <span>该车辆存在待复核的档案变更，需确认其有效授权是否继续保留。</span>
                        <Button size="sm" variant="primary" icon={ClipboardCheck} onClick={() => { close(); review(v); }}>立即复核</Button>
                      </div>
                    )}
                  </>
                ),
              },
              {
                key: "review",
                label: `权限复核（${reviews.length}）`,
                body: <MiniTable head={["状态", "触发时间", "变更前 → 后", "终端", "受影响/撤销", "结果", "复核人/时间", "说明"]} rows={reviews.map((r) => [r.status, t(r.at), r.change, r.terminal, `${r.affected}/${r.revoked ?? 0}`, r.result ?? "—", r.by ? `${r.by} ${t(r.reviewedAt)}` : "—", r.note ?? "—"])} />,
              },
              {
                key: "grant",
                label: "授权与绑定",
                body: (
                  <>
                    <SectionTitle>授权记录</SectionTitle>
                    <MiniTable head={["终端", "方式", "时段", "状态"]} rows={data.grants.filter((g) => g.kind === "terminal" && g.no === terminal(v)?.no).map((g) => [g.no, g.mode, `${t(g.start)} ~ ${t(g.end)}`, grantState(g, minute)])} />
                    <SectionTitle>绑定记录</SectionTitle>
                    <MiniTable head={["时间", "终端", "动作"]} rows={data.bindings.filter((b) => b.kind === "terminal" && b.target === v.callSign).map((b) => [t(b.at), b.no, b.action])} />
                  </>
                ),
              },
              {
                key: "log",
                label: "告警与日志",
                body: (
                  <>
                    <SectionTitle>历史告警</SectionTitle>
                    <MiniTable head={["时间", "告警", "状态"]} rows={data.alerts.filter((a) => has(a.target, v.callSign)).map((a) => [a.time, a.title, a.status])} />
                    <SectionTitle>操作日志</SectionTitle>
                    <MiniTable head={["时间", "操作", "操作人", "说明"]} rows={data.logs.filter((l) => l.object === v.callSign).map((l) => [t(l.time), l.action, l.user, l.note || "—"])} />
                  </>
                ),
              },
            ],
            footer: edit ? (
              <>
                <Button variant="danger" onClick={() => { close(); setDlg({ title: `删除车辆 ${v.callSign}`, danger: true, note: "已绑定终端或有未到期授权时将被拦截。", onSubmit: async () => (await op("vehicle.delete", { id: v.id }, "已删除")) !== false }); }}>删除</Button>
                <Button variant="primary" onClick={() => { close(); setDlg(form(v)); }}>编辑</Button>
              </>
            ) : undefined,
          };
        }}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}
