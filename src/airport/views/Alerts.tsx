import { useState } from "react";
import { Check, Ban, Plus } from "lucide-react";
import { ListPage } from "../components/ListPage";
import { FormDialog, MiniTable, type DialogSpec } from "../components/forms";
import { AlertTile, DateTime, Mono, RiskTag, StatusTag, TwoLine } from "../components/cells";
import { Button, Desc, SectionTitle, Tag } from "../components/ui";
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

function Detail({ a }: { a: AlertItem }) {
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
        { label: "最高风险等级", value: alertLevel(a) }, { label: "处理状态", value: <StatusTag s={dealState(a)} /> },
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
      <SectionTitle>告警地图与轨迹回放</SectionTitle>
      <Replay points={track} air={a.kind === "air"} marks />
      <SectionTitle>风险变化记录</SectionTitle>
      <MiniTable head={["时间", "风险等级", "说明"]} rows={[[track[0].time, "—", "目标进入监测范围"], [a.time, alertLevel(a), "触发告警规则"], ...(a.risk === "high" ? [[track[24].time, "严重", "进入跑道管控范围，风险升级（模拟）"]] : [])]} />
      <SectionTitle>处置信息与操作日志</SectionTitle>
      <Desc items={[{ label: "处理人员", value: a.handledBy ?? a.owner }, { label: "处理时间", value: a.handledAt ?? "—" }, { label: "误报原因", value: a.falseReason ?? "—" }, { label: "处置说明", value: a.note ?? "—" }]} />
      <div className="mt-2" />
      <MiniTable head={["时间", "事件", "操作人"]} rows={(a.history?.length ? [...alertTimeline(a).slice(0, 2), ...a.history.map((h) => ({ time: h.at, text: h.text, by: h.by }))] : alertTimeline(a)).map((x) => [x.time, x.text, x.by])} />
    </>
  );
}

export default function Alerts() {
  const { data, op, has, focusAlert, openAlert } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const act = has("security-operator");
  const report = () =>
    setDlg({
      title: "人工上报告警",
      initial: { type: "person", risk: "mid" },
      fields: [
        { key: "type", label: "目标类型", type: "select", options: ["person", "vehicle", "bird", "drone", "fod", "fence", "anomaly"].map((v) => ({ value: v, label: ALERT_TYPE_LABEL[v] })), required: true },
        { key: "risk", label: "风险等级", type: "select", options: [{ value: "high", label: "严重" }, { value: "mid", label: "一般" }], required: true },
        { key: "rule", label: "触发规则", type: "select", options: RULES },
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
        data={data.alerts}
        rowKey={(a) => a.id}
        focusKey={focusAlert}
        onFocusConsumed={() => openAlert(null)}
        searchPlaceholder="目标编号（工牌/终端）、告警编号、区域…"
        searchText={(a) => `${a.id} ${a.target} ${a.area} ${a.title}`}
        addLabel={act ? "人工上报" : undefined}
        onAdd={report}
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
          { key: "type", title: "告警类型", width: 210, grow: true, locked: true, card: "title", render: (a) => <div className="flex items-center gap-3"><AlertTile type={a.type} /><TwoLine title={a.title} sub={alertClass(a)} /></div> },
          { key: "target", title: "目标编号", width: 130, render: (a) => <span className="block truncate">{a.target}</span> },
          { key: "risk", title: "风险等级", width: 80, render: (a) => <RiskTag risk={a.risk} /> },
          { key: "rule", title: "触发规则", width: 140, render: (a) => a.rule ?? "—" },
          { key: "area", title: "侵入区域", width: 170, render: (a) => <span className="block truncate" title={a.area}>{a.area}</span> },
          { key: "time", title: "告警时间", width: 160, sort: (a, b) => a.time.localeCompare(b.time), render: (a) => <DateTime v={a.time} /> },
          { key: "src", title: "告警来源", width: 130, optional: true, render: (a) => a.source },
          { key: "st", title: "处理状态", width: 130, card: "badge", render: (a) => <div className="flex items-center gap-1.5"><StatusTag s={dealState(a)} />{dealState(a) === "未处置" && <span className="text-[11px] text-ink-500">{a.status}</span>}</div> },
          { key: "by", title: "处理人员", width: 90, render: (a) => a.handledBy ?? (a.owner === "未分配" ? "—" : a.owner) },
          { key: "at", title: "处理时间", width: 160, render: (a) => <DateTime v={a.handledAt ?? "—"} /> },
        ]}
        rowActions={(a) => [
          { key: "ok", icon: Check, label: "标记已处置", disabled: !act || a.closed, reason: a.closed ? "已闭环" : "需告警处置权限", onClick: () => setDlg(disposeDialog(a, op, false)) },
          { key: "no", icon: Ban, label: "标记误报", disabled: !act || a.closed, reason: a.closed ? "已闭环" : "需告警处置权限", onClick: () => setDlg(disposeDialog(a, op, true)) },
        ]}
        renderDetail={(a, close) => ({
          title: a.title,
          subtitle: <span className="num">{a.id}</span>,
          width: 780,
          body: <Detail a={a} />,
          footer: act && !a.closed ? (
            <>
              {a.status !== "处置中" && <Button icon={Plus} onClick={() => void op("alert.update", { id: a.id, status: a.status === "已确认" ? "处置中" : "已确认" }, "状态已更新")}>{a.status === "已确认" ? "派单处置" : "核实确认"}</Button>}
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
