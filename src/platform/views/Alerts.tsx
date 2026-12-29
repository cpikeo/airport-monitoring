import { grantTemporary } from "../runway/alarmActions";
import { useMemo } from "react";
import { CircleCheck, Clock, Send, ShieldCheck, UserRoundCheck, RotateCcw, XCircle } from "lucide-react";
import { useApp } from "../store";
import { ALERT_TYPE_LABEL, alertTimeline, type AlertItem } from "../data/mock";
import { ListPage, type Column, type FilterDef, type FormFieldDef, type RowAction, type TabDef } from "../components/ListPage";
import { AlertTile, DateTime, KindChip, Mono, Muted, RISK_META, RiskTag, StatusTag, Timeline, TwoLine } from "../components/cells";
import { Button, Desc, Panel, SectionTitle, Tag } from "../components/ui";
import { Donut, HBars, Legend, PALETTE, StackedBars } from "../components/charts";
import { buildHourly } from "../data/mock";

const TYPE_OPTIONS = Object.values(ALERT_TYPE_LABEL);
const labelOf = (a: AlertItem) => ALERT_TYPE_LABEL[a.type];

/* Workflow tabs: 待核实/待复核 → 已确认/处置中 → 已关闭. Event category (空中/地面) is a filter. */
const TABS: TabDef<AlertItem>[] = [
  { key: "all", label: "全部", match: () => true },
  {
    key: "pending", label: "待处理", match: (a) => a.status === "待核实" || a.status === "待复核",
    risk: (rows) => (rows.some((a) => a.risk === "high") ? "danger" : "warn"),
  },
  { key: "doing", label: "处理中", match: (a) => a.status === "已确认" || a.status === "处置中" },
  { key: "done", label: "已关闭", match: (a) => a.status === "已关闭" },
];

const FILTERS: FilterDef<AlertItem>[] = [
  { kind: "select", key: "kind", label: "事件类别", options: ["地面事件", "空中事件"], match: (a, v) => a.kind === (v === "空中事件" ? "air" : "ground") },
  { kind: "select", key: "type", label: "事件类型", options: TYPE_OPTIONS, match: (a, v) => labelOf(a) === v },
  { kind: "select", key: "risk", label: "风险等级", options: ["高风险", "中风险", "低风险"], match: (a, v) => RISK_META[a.risk].label === v },
  { kind: "select", key: "status", label: "处置状态", options: ["待核实", "待复核", "已确认", "处置中", "已关闭"], match: (a, v) => a.status === v },
  { kind: "select", key: "area", label: "发生区域", options: ["净空保护区", "低空管控区", "跑道", "滑行道", "机坪", "围界"], match: (a, v) => a.area.includes(v) },
  { kind: "select", key: "src", label: "告警来源", options: ["5GA-BS-01", "5GA-BS-02", "5GA-BS-03"], match: (a, v) => a.sourceCode === v },
  { kind: "date", key: "time", label: "发生时间", get: (a) => a.time },
  { kind: "check", key: "open", label: "仅看未闭环", match: (a) => !a.closed },
];

const ADD_FIELDS: FormFieldDef[] = [
  { key: "type", label: "事件类型", type: "select", options: TYPE_OPTIONS, required: true },
  { key: "risk", label: "风险等级", type: "select", options: ["高风险", "中风险", "低风险"], required: true },
  { key: "area", label: "发生区域", required: true, placeholder: "例如：跑道 01 端区域" },
  { key: "target", label: "目标", placeholder: "例如：无人机 / 人员" },
  { key: "desc", label: "现场描述", type: "textarea", placeholder: "补充现场情况" },
];

export default function Alerts() {
  const app = useApp();
  const { alerts, updateAlert, addAlert, toast, focusAlert, openAlert } = useApp();

  const columns: Column<AlertItem>[] = useMemo(
    () => [
      {
        key: "risk", title: "风险", width: 100, locked: true,
        sort: (a, b) => RISK_META[a.risk].order - RISK_META[b.risk].order,
        render: (a) => <RiskTag risk={a.risk} />,
        card: "badge",
      },
      {
        key: "event", title: "事件", width: 300, grow: true, locked: true, card: "title",
        render: (a) => (
          <div className="flex items-center gap-3">
            <AlertTile type={a.type} />
            <div className="min-w-0 leading-[18px]">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium text-ink-900">{a.title}</span>
                <KindChip kind={a.kind} />
              </div>
              <div className="truncate text-xs text-ink-500">{a.desc}</div>
            </div>
          </div>
        ),
      },
      { key: "id", title: "事件编号", width: 176, hidden: true, render: (a) => <Mono>{a.id}</Mono> },
      {
        key: "target", title: "目标 / 区域", width: 196,
        render: (a) => <TwoLine title={a.target} sub={`${a.area}${a.altitude ? ` · 高 ${a.altitude} m` : ""}`} />,
      },
      { key: "time", title: "发现时间", width: 164, sort: (a, b) => a.time.localeCompare(b.time), render: (a) => <DateTime v={a.time} /> },
      { key: "source", title: "来源", width: 136, optional: true, render: (a) => <TwoLine title={a.source} sub={a.sourceCode} subMono /> },
      { key: "status", title: "处置状态", width: 100, render: (a) => <StatusTag s={a.status} /> },
      { key: "owner", title: "负责人", width: 88, optional: true, render: (a) => (a.owner === "未分配" ? <Muted>未分配</Muted> : a.owner) },
    ],
    [],
  );

  const step = (a: AlertItem, patch: Partial<AlertItem>, msg: string, action: string) => {
    updateAlert(a.id, patch, { action, object: a.id });
    toast(msg);
  };

  /** exactly one contextual next-step per status → one stable action slot */
  const quick = (a: AlertItem): RowAction =>
    a.status === "待核实"
      ? { key: "q", icon: ShieldCheck, label: "确认告警", onClick: () => step(a, { status: "已确认" }, `已确认 ${a.id}`, "确认告警") }
      : a.status === "待复核"
        ? { key: "q", icon: ShieldCheck, label: "复核通过", onClick: () => step(a, { status: "已确认" }, `已确认 ${a.id}`, "复核通过") }
        : a.status === "已确认"
          ? { key: "q", icon: Send, label: "派单处置", onClick: () => step(a, { status: "处置中", owner: "张超" }, "已派单给 张超", "指派告警") }
          : a.status === "处置中"
            ? { key: "q", icon: CircleCheck, label: "完成处置并关闭", onClick: () => step(a, { status: "已关闭", closed: true }, "处置完成，告警已闭环", "关闭告警") }
            : { key: "q", icon: RotateCcw, label: "重新打开", onClick: () => step(a, { status: "待复核", closed: false }, "已重新打开，转待复核", "重新打开告警") };

  return (
    <ListPage<AlertItem>
      data={alerts}
      rowKey={(a) => a.id}
      columns={columns}
      tabs={TABS}
      extraTabs={[{ key: "stats", label: "分布统计", render: () => <Stats alerts={alerts} /> }]}
      searchPlaceholder="搜索编号、目标、区域、设备…"
      searchText={(a) => `${a.id} ${a.title} ${a.target} ${a.area} ${a.sourceCode} ${a.owner}`}
      filters={FILTERS}
      addLabel="人工上报"
      addTitle="人工上报告警"
      addFields={ADD_FIELDS}
      onCreate={(v) => addAlert(v)}
      focusKey={focusAlert}
      onFocusConsumed={() => openAlert(null)}
      rowActions={(a): RowAction[] => [quick(a)]}
      renderDetail={(a, close) => ({
        title: (
          <span className="flex items-center gap-2.5">
            {a.title}
            <RiskTag risk={a.risk} />
          </span>
        ),
        subtitle: (
          <span className="flex items-center gap-2">
            <span className="num">{a.id}</span>
            <StatusTag s={a.status} />
          </span>
        ),
        body: (
          <>
            <div className="rounded-md border border-line bg-paper-2 p-3.5 text-[13px] leading-6 text-ink-800">{a.desc}</div>
            <SectionTitle>事件信息</SectionTitle>
            <Desc
              items={[
                { label: "事件类型", value: <span className="flex items-center gap-2">{labelOf(a)} <KindChip kind={a.kind} /></span> },
                { label: "风险等级", value: <RiskTag risk={a.risk} /> },
                { label: "目标", value: a.target },
                { label: "发现时间", value: <Mono>{a.time}</Mono> },
                { label: "发生区域", value: a.area, span: a.altitude ? 1 : 2 },
                ...(a.altitude ? [{ label: "目标高度", value: <Mono>{a.altitude} m</Mono> }] : []),
                { label: "告警来源", value: `${a.source} · ${a.sourceCode}` },
                { label: "负责人", value: a.owner === "未分配" ? <Muted>未分配</Muted> : a.owner },
                ...(a.resolution ? [{ label: "处置结论", value: a.resolution }, { label: "处置依据", value: a.reason ?? "—" }] : []),
              ]}
            />
            <SectionTitle>处置记录</SectionTitle>
            <Timeline items={alertTimeline(a)} />
          </>
        ),
        footer: (
          <>
            {!a.closed && a.kind === "ground" && ["person", "vehicle"].includes(a.type) && app.can("authPlans") && (
              <Button onClick={() => { void grantTemporary(app, a, 1); close(); }}>临时授权 1 小时</Button>
            )}
            {a.status === "待核实" && (
              <>
                <Button icon={XCircle} onClick={() => { step(a, { status: "已关闭", closed: true, resolution: "误报", reason: "值班员现场核实" }, "已标记误报并关闭", "误报关闭"); close(); }}>误报关闭</Button>
                <Button icon={Clock} onClick={() => step(a, { status: "待复核", owner: "王磊" }, "已转待复核", "转复核")}>转复核</Button>
                <Button variant="primary" icon={ShieldCheck} onClick={() => step(a, { status: "已确认" }, `已确认 ${a.id}`, "确认告警")}>确认告警</Button>
              </>
            )}
            {a.status === "待复核" && (
              <>
                <Button icon={XCircle} onClick={() => { step(a, { status: "已关闭", closed: true }, "已关闭", "关闭告警"); close(); }}>关闭</Button>
                <Button variant="primary" icon={ShieldCheck} onClick={() => step(a, { status: "已确认" }, `已确认 ${a.id}`, "复核通过")}>复核通过</Button>
              </>
            )}
            {a.status === "已确认" && (
              <Button variant="primary" icon={UserRoundCheck} onClick={() => step(a, { status: "处置中", owner: "张超" }, "已派单给 张超", "指派告警")}>派单处置</Button>
            )}
            {a.status === "处置中" && (
              <Button variant="primary" icon={CircleCheck} onClick={() => { step(a, { status: "已关闭", closed: true }, "处置完成，告警已闭环", "关闭告警"); close(); }}>完成处置并关闭</Button>
            )}
            {a.status === "已关闭" && (
              <Button icon={RotateCcw} onClick={() => step(a, { status: "待复核", closed: false }, "已重新打开，转待复核", "重新打开告警")}>重新打开</Button>
            )}
          </>
        ),
      })}
    />
  );
}

/* ------------------------------ Distribution tab ------------------------------ */
function Stats({ alerts }: { alerts: AlertItem[] }) {
  const count = (f: (a: AlertItem) => string) => {
    const m = new Map<string, number>();
    alerts.forEach((a) => m.set(f(a), (m.get(f(a)) ?? 0) + 1));
    return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  };
  const byType = count(labelOf);
  const byStatus = count((a) => a.status);
  const byArea = count((a) => a.area.split(" · ")[0]);
  const bySrc = count((a) => a.sourceCode);
  const risk = [
    { label: "高风险", value: alerts.filter((a) => a.risk === "high").length, color: "#a8382d" },
    { label: "中风险", value: alerts.filter((a) => a.risk === "mid").length, color: "#c9a05a" },
    { label: "低风险", value: alerts.filter((a) => a.risk === "low").length, color: "#8fa9c8" },
  ];
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-12">
      <Panel className="lg:col-span-8" title="24 小时告警趋势" extra={<TrendLegend />} bodyClass="p-4">
        <StackedBars data={buildHourly(alerts)} height={188} highlightFrom={16} />
      </Panel>
      <Panel className="lg:col-span-4" title="风险等级分布" bodyClass="flex items-center gap-6 p-4">
        <Donut items={risk} center={{ value: alerts.length, label: "事件总数" }} />
        <div className="flex-1"><Legend items={risk.map((r) => ({ label: r.label, value: r.value, color: r.color }))} /></div>
      </Panel>
      <Panel className="lg:col-span-4" title="事件类型" bodyClass="p-4">
        <HBars items={byType} />
      </Panel>
      <Panel className="lg:col-span-4" title="发生区域" bodyClass="p-4">
        <HBars items={byArea.map((x, i) => ({ ...x, color: PALETTE[(i + 1) % 6] }))} />
      </Panel>
      <Panel className="lg:col-span-4" title="处置状态 / 来源" bodyClass="space-y-5 p-4">
        <HBars items={byStatus} />
        <div className="border-t border-line pt-4">
          <HBars items={bySrc.map((x) => ({ ...x, color: "#6d8fb8" }))} />
        </div>
      </Panel>
    </div>
  );
}

function TrendLegend() {
  return (
    <span className="flex items-center gap-3">
      {[["高", "#a8382d"], ["中", "#c9a05a"], ["低", "#8fa9c8"]].map(([l, c]) => (
        <span key={l} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: c }} />{l}</span>
      ))}
      <Tag tone="mute">今日</Tag>
    </span>
  );
}
