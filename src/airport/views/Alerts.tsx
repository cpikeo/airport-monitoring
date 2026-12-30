import { useState } from "react";
import { Check, Ban } from "lucide-react";
import { ListPage } from "../components/ListPage";
import { FormDialog, MiniTable, type DialogSpec } from "../components/forms";
import { DateTime, Mono, RiskTag, StatusTag, Timeline, TwoLine } from "../components/cells";
import { Button, Desc, SectionTitle, Steps, Tag } from "../components/ui";
import { Replay } from "../components/Replay";
import { alertTrack } from "../lib/track";
import { useApp } from "../store";
import { ALERT_TYPE_LABEL, alertTimeline, type AlertItem } from "../data/mock";
import { ALERT_CLASSES, FALSE_REASONS, RULES, alertClass, alertLevel, dealState } from "@/domain/model";
import { TimeoutHistory } from "../components/TimeoutHistory";

export function disposeDialog(a: AlertItem, op: ReturnType<typeof useApp>["op"], wrong: boolean): DialogSpec {
  return wrong
    ? {
        title: `标记误报 ${a.id}`,
        fields: [
          { key: "falseReason", label: "误报原因", type: "radio", options: FALSE_REASONS, required: true, wide: true },
          { key: "note", label: "补充说明", type: "textarea" },
        ],
        onSubmit: async (v) => (await op("alert.update", { id: a.id, status: "误报", ...v }, "已标记误报")) !== false,
      }
    : {
        title: `确认标记已处置 ${a.id}`,
        note: <>{a.title} · {a.area}。处置后告警闭环，不可再次修改。</>,
        fields: [{ key: "note", label: "处置说明（选填）", type: "textarea" }],
        onSubmit: async (v) => (await op("alert.update", { id: a.id, status: "已关闭", note: v.note }, "已标记处置")) !== false,
      };
}

const duration = (a: AlertItem) => {
  if (!a.handledAt) return "持续中";
  return `${Math.max(0, Math.round((Date.parse(a.handledAt.replace(" ", "T")) - Date.parse(a.time.replace(" ", "T"))) / 60000))} 分钟`;
};

function FlowSteps({ a }: { a: AlertItem }) {
  const ds = dealState(a);
  if (ds === "误报") {
    return (
      <Steps
        items={[
          { title: "告警触发", desc: a.time.slice(5, 16), status: "done" },
          { title: "核实为误报", desc: a.falseReason || "已核实", status: "done" },
          { title: "闭环归档", desc: a.handledAt ? a.handledAt.slice(5, 16) : "已完成", status: "done" },
        ]}
      />
    );
  }
  const confirmed = ["已确认", "处置中", "已关闭"].includes(a.status);
  const dispatched = ["处置中", "已关闭"].includes(a.status);
  return (
    <Steps
      items={[
        { title: "告警触发", desc: a.time.slice(5, 16), status: "done" },
        { title: "核实确认", desc: confirmed ? (a.history?.find((h) => h.text.includes("已确认"))?.at ?? "已确认") : a.status, status: confirmed ? "done" : "current" },
        { title: "派单处置", desc: dispatched ? (a.owner !== "未分配" ? a.owner : "处置中") : confirmed ? "待派单" : undefined, status: dispatched ? "done" : confirmed ? "current" : "todo" },
        { title: "闭环处置", desc: a.status === "已关闭" ? (a.handledAt ? a.handledAt.slice(5, 16) : "已闭环") : a.status === "处置中" ? "处置进行中" : undefined, status: a.status === "已关闭" ? "done" : a.status === "处置中" ? "current" : "todo" },
      ]}
    />
  );
}

function nextStepHint(a: AlertItem): string {
  if (dealState(a) === "误报") return `该告警已作为误报闭环（原因：${a.falseReason ?? "—"}），处置记录已归档不可修改。`;
  if (a.status === "已关闭") return `该告警已于 ${a.handledAt ?? "—"} 由 ${a.handledBy ?? "—"} 闭环，不可再次处置。`;
  if (a.status === "待核实" || a.status === "待复核") return `当前处于「${a.status}」：请先点击底部「核实确认」确认告警真实性，核实后可派单处置或直接标记已处置。`;
  if (a.status === "已确认") return "当前已核实确认：请点击底部「派单处置」进入现场处置流程，完成后标记已处置。";
  return `当前处置中（负责人：${a.owner}）：完成现场核查后点击底部「标记已处置」闭环归档；确认为非真实入侵时可标记误报。`;
}

function ArchiveInfo({ a }: { a: AlertItem }) {
  const { data } = useApp();
  const track = alertTrack(a);
  const vehicle = data.vehicles.find((v) => a.target.includes(v.callSign));
  const person = data.persons.find((p) => a.target.includes(p.name));
  const miss = <Tag tone="mute">MISSING</Tag>;
  return (
    <>
      <SectionTitle>告警基础信息</SectionTitle>
      <Desc items={[
        { label: "告警类型", value: `${alertClass(a)} · ${ALERT_TYPE_LABEL[a.type] ?? a.type}` }, { label: "触发规则", value: a.rule ?? "—" },
        { label: "最高风险等级", value: <RiskTag risk={a.risk} /> }, { label: "处理状态", value: <StatusTag s={dealState(a)} /> },
        { label: "告警来源", value: `${a.source} · ${a.sourceCode} · SIMULATED` }, { label: "侵入区域", value: a.area },
      ]} />
      <SectionTitle>目标信息</SectionTitle>
      <Desc items={[
        { label: "目标名称 / 呼号", value: a.target }, { label: "车辆类型", value: vehicle?.type ?? (a.type === "vehicle" ? miss : "—") },
        { label: "告警时部门", value: person?.dept ?? vehicle?.dept ?? miss }, { label: "告警时绑定 / 准入", value: miss },
        { label: "日历版本与日期判定", value: miss }, { label: "授权方案及版本", value: "无匹配授权" },
      ]} />
      <SectionTitle>侵入事件信息</SectionTitle>
      <Desc items={[
        { label: "首次侵入时间", value: <Mono>{a.time}</Mono> }, { label: "最后监测时间", value: <Mono>{track[track.length - 1].time}</Mono> },
        { label: "持续时长", value: duration(a) }, { label: "恢复时间", value: a.handledAt ?? "—" },
        { label: "告警位置", value: <Mono>{track[16].lon.toFixed(5)}, {track[16].lat.toFixed(5)}</Mono> }, { label: "定位质量 / 偏离距离", value: <>PROVISIONAL · {miss}</> },
        { label: "概述", value: a.desc, span: 2 },
      ]} />
    </>
  );
}

function Overview({ a }: { a: AlertItem }) {
  const track = alertTrack(a);
  const events = [...alertTimeline(a), ...(a.history ?? []).map((h) => ({ time: h.at, text: h.text, by: h.by }))]
    .filter((x, i, arr) => arr.findIndex((y) => y.time === x.time && y.text === x.text) === i)
    .sort((x, y) => x.time.localeCompare(y.time));
  return (
    <>
      <div className="rounded-md border border-line bg-paper-2/50 p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <RiskTag risk={a.risk} />
            <StatusTag s={dealState(a)} />
            {a.closed ? null : <Tag tone="info">流程：{a.status}</Tag>}
          </div>
          <span className="num text-xs text-ink-500">{duration(a)}</span>
        </div>
        <FlowSteps a={a} />
      </div>
      <div className="mt-3 rounded-md border border-line bg-white px-3.5 py-2.5 text-xs leading-5 text-ink-700">{nextStepHint(a)}</div>

      <SectionTitle>处置时间线</SectionTitle>
      <Timeline items={events} />

      <SectionTitle>风险变化记录</SectionTitle>
      <MiniTable head={["时间", "风险等级", "说明"]} rows={[[track[0].time, "—", "目标进入监测范围"], [a.time, alertLevel(a), "触发告警规则"], ...(a.risk === "high" ? [[track[24].time, "严重", "进入跑道管控范围，风险升级（模拟）"]] : [])]} />
    </>
  );
}

export default function Alerts() {
  const { data, op, has, focusAlert, openAlert, refresh, toast } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const act = has("security-operator");

  const report = () =>
    setDlg({
      title: "人工上报告警",
      initial: { type: "person", risk: "mid", rule: RULES[0] },
      fields: [
        { key: "type", label: "目标类型", type: "select", options: ["person", "vehicle", "bird", "drone", "fod", "fence", "anomaly"].map((v) => ({ value: v, label: ALERT_TYPE_LABEL[v] })), required: true },
        { key: "risk", label: "风险等级", type: "select", options: [{ value: "high", label: "严重" }, { value: "mid", label: "一般" }], required: true },
        { key: "rule", label: "触发规则", type: "select", options: RULES, required: true },
        { key: "title", label: "标题", required: true },
        { key: "target", label: "目标编号/名称", required: true },
        { key: "area", label: "侵入区域", required: true },
        { key: "desc", label: "概述", type: "textarea", required: true },
      ],
      onSubmit: async (v) => (await op("alert.report", v, "告警已上报")) !== false,
    });
  return (
    <>
      <ListPage<AlertItem>
        ariaLabel="告警管理列表"
        data={data.alerts}
        rowKey={(a) => a.id}
        focusKey={focusAlert}
        onFocusConsumed={() => openAlert(null)}
        searchPlaceholder="目标编号（工牌/终端）、告警编号、区域…"
        searchText={(a) => `${a.id} ${a.target} ${a.area} ${a.title}`}
        addLabel={act ? "人工上报" : undefined}
        onAdd={report}
        onRefresh={async () => { await refresh(true); toast("已刷新告警列表"); }}
        extraTabs={[{ key: "timeout", label: "跑道占用超时", render: () => <TimeoutHistory /> }]}
        tabs={[
          { key: "all", label: "全部", match: () => true },
          { key: "open", label: "未处置", match: (a) => dealState(a) === "未处置", risk: () => "danger" },
          { key: "done", label: "已处置", match: (a) => dealState(a) === "已处置" },
          { key: "false", label: "误报", match: (a) => dealState(a) === "误报" },
        ]}
        filters={[
          { kind: "select", key: "type", label: "告警类型", options: [...ALERT_CLASSES], match: (a, v) => alertClass(a) === v },
          { kind: "select", key: "level", label: "风险等级", options: ["一般", "严重"], match: (a, v) => alertLevel(a) === v },
          { kind: "select", key: "rule", label: "触发规则", options: RULES, match: (a, v) => a.rule === v },
          { kind: "date", key: "time", label: "告警时间", get: (a) => a.time },
        ]}
        columns={[
          { key: "type", title: "告警标题 / 类型", width: 210, grow: true, locked: true, card: "title", render: (a) => <TwoLine title={a.title} sub={alertClass(a)} /> },
          { key: "target", title: "目标编号", width: 128, render: (a) => <span className="block truncate" title={a.target}>{a.target}</span> },
          { key: "risk", title: "风险等级", width: 88, render: (a) => <RiskTag risk={a.risk} /> },
          { key: "rule", title: "触发规则", width: 140, optional: true, render: (a) => <span className="block truncate" title={a.rule}>{a.rule ?? "—"}</span> },
          { key: "area", title: "侵入区域", width: 170, render: (a) => <span className="block truncate" title={a.area}>{a.area}</span> },
          { key: "time", title: "告警时间", width: 156, sort: (a, b) => a.time.localeCompare(b.time), render: (a) => <DateTime v={a.time} /> },
          { key: "src", title: "告警来源", width: 128, optional: true, render: (a) => a.source },
          { key: "st", title: "处理状态", width: 128, card: "badge", render: (a) => <div><StatusTag s={dealState(a)} />{dealState(a) === "未处置" && <span className="mt-1 block truncate text-[11px] leading-4 text-ink-500" title={a.status}>{a.status}</span>}</div> },
          { key: "by", title: "处理人员", width: 96, optional: true, render: (a) => a.handledBy ?? (a.owner === "未分配" ? "—" : a.owner) },
          { key: "at", title: "处理时间", width: 156, optional: true, render: (a) => <DateTime v={a.handledAt ?? "—"} /> },
        ]}
        rowActions={(a) => [
          { key: "ok", icon: Check, label: "标记已处置", disabled: !act || a.closed, reason: a.closed ? "已闭环" : "需告警处置权限", onClick: () => setDlg(disposeDialog(a, op, false)) },
          { key: "no", icon: Ban, label: "标记误报", disabled: !act || a.closed, reason: a.closed ? "已闭环" : "需告警处置权限", onClick: () => setDlg(disposeDialog(a, op, true)) },
        ]}
        renderDetail={(a, close) => ({
          title: a.title,
          subtitle: <span className="num">{a.id} · {alertClass(a)}</span>,
          width: 780,
          body: null,
          tabs: [
            { key: "flow", label: "处理概览", body: <Overview a={a} /> },
            { key: "archive", label: "告警档案", body: <ArchiveInfo a={a} /> },
            {
              key: "map",
              label: "地图与处置记录",
              body: (
                <>
                  <SectionTitle>告警地图与轨迹回放</SectionTitle>
                  <Replay points={alertTrack(a)} air={a.kind === "air"} marks />
                  <SectionTitle>处置信息</SectionTitle>
                  <Desc items={[{ label: "处理人员", value: a.handledBy ?? a.owner }, { label: "处理时间", value: a.handledAt ?? "—" }, { label: "误报原因", value: a.falseReason ?? "—" }, { label: "处置说明", value: a.note ?? "—" }]} />
                </>
              ),
            },
          ],
          footer: act && !a.closed ? (
            <>
              {a.status !== "处置中" && (
                <Button
                  icon={Check}
                  onClick={() => void op("alert.update", { id: a.id, status: a.status === "已确认" ? "处置中" : "已确认" }, "状态已更新")}
                >
                  {a.status === "已确认" ? "派单处置" : "核实确认"}
                </Button>
              )}
              <Button onClick={() => { close(); setDlg(disposeDialog(a, op, true)); }}>标记误报</Button>
              <Button variant="primary" onClick={() => { close(); setDlg(disposeDialog(a, op, false)); }}>标记已处置</Button>
            </>
          ) : undefined,
        })}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}
