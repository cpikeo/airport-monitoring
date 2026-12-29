import { useState } from "react";
import { Maximize2, Minimize2, Send, ShieldCheck, Undo2, Eraser, Trash2 } from "lucide-react";
import { ListPage } from "../components/ListPage";
import { FormDialog, type DialogSpec } from "../components/forms";
import { DateTime, Mono, StatusTag, TwoLine } from "../components/cells";
import { Button, Checkbox, Desc, Field, Input, Modal, SectionTitle, Select, TypeTile } from "../components/ui";
import { GeoMap, type Shape } from "../components/GeoMap";
import { useApp } from "../store";
import { liveGrants, type Plan, type SpaceRule } from "@/domain/model";

const COLOR = { 已有禁区: "#d9534f", 自定义禁区: "#e8903a", 规定路径: "#4aa8d8" } as const;
const shapes = (rules: SpaceRule[]): Shape[] => rules.map((r) => ({ kind: r.type === "规定路径" ? "line" : "area", pts: r.points, color: COLOR[r.type], label: r.name }));
/** 引用的已有围栏（示意范围，沿跑道两侧） */
const FENCES: Record<string, [number, number][]> = {
  跑道禁区: [[99.16939, 25.06338], [99.17094, 25.06304], [99.16581, 25.04074], [99.16426, 25.04108]],
  缓冲区: [[99.16862, 25.06355], [99.17171, 25.06287], [99.16658, 25.04057], [99.16349, 25.04125]],
};
const time = (p: Plan) => (p.timeType === "长期时段" ? "长期" : `${p.dateFrom} ~ ${p.dateTo}`);
const daily = (p: Plan) => (p.allDay ? "全天" : `${p.dailyStart}–${p.dailyEnd}`);

/** 禁区优先：规定路径顶点落入任一禁区时提示冲突 */
function conflicts(rules: SpaceRule[]) {
  const inside = ([x, y]: [number, number], poly: [number, number][]) =>
    poly.reduce((c, [ax, ay], i) => {
      const [bx, by] = poly[(i + poly.length - 1) % poly.length];
      return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c;
    }, false);
  return rules.filter((r) => r.type === "规定路径").flatMap((path) =>
    rules.filter((z) => z.type !== "规定路径" && z.points.length > 2 && path.points.some((p) => inside(p, z.points))).map((z) => `「${path.name}」进入禁区「${z.name}」，以禁区为准`),
  );
}

const blank = (): Plan => ({ code: "", name: "", category: "人员", timeType: "长期时段", dateFrom: "", dateTo: "", dailyStart: "06:00", dailyEnd: "22:00", allDay: false, purpose: "", note: "", rules: [], state: "草稿", version: 0, created: "", updated: "" });

function PlanEditor({ initial, onClose }: { initial: Plan; onClose: () => void }) {
  const { op } = useApp();
  const [p, setP] = useState<Plan>(() => structuredClone(initial));
  const [active, setActive] = useState(p.rules.length ? 0 : -1);
  const [full, setFull] = useState(false);
  const set = (patch: Partial<Plan>) => setP((o) => ({ ...o, ...patch }));
  const rule = p.rules[active];
  const setRule = (patch: Partial<SpaceRule>) => set({ rules: p.rules.map((r, i) => (i === active ? { ...r, ...patch } : r)) });
  const add = (type: SpaceRule["type"]) => {
    set({ rules: [...p.rules, { type, name: type === "已有禁区" ? "跑道禁区" : `${type}${p.rules.length + 1}`, risk: type === "规定路径" ? "一般" : "严重", deviation: type === "规定路径" ? 20 : 0, confirmSec: 5, note: "", points: type === "已有禁区" ? FENCES["跑道禁区"] : [] }] });
    setActive(p.rules.length);
  };
  const map = (
    <GeoMap height={full ? "72vh" : 300} shapes={shapes(p.rules)} zoom={14} onDraw={rule && rule.type !== "已有禁区" ? (pt) => setRule({ points: [...rule.points, pt] }) : undefined} />
  );
  return (
    <Modal open onClose={onClose} width={full ? 1200 : 900} title={p.code ? `编辑授权方案 ${p.code}` : "新增授权方案"} footer={
      <>
        <span className="mr-auto text-xs text-ink-500">保存为草稿；发布后生成新版本，既有授权沿用原版本。</span>
        <Button onClick={onClose}>取消</Button>
        <Button variant="primary" onClick={async () => { if ((await op("plan.save", { value: p }, "草稿已保存")) !== false) onClose(); }}>保存草稿</Button>
      </>
    }>
      <div className="max-h-[74vh] space-y-3 overflow-auto pr-1">
        {!full && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="方案名称" required><Input value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="分类" required><Select options={["人员", "车辆", "通用"]} value={p.category} onChange={(v) => set({ category: v as Plan["category"] })} /></Field>
            <Field label="时间规则" required><Select options={["指定日期时段", "长期时段"]} value={p.timeType} onChange={(v) => set({ timeType: v as Plan["timeType"] })} /></Field>
            {p.timeType === "指定日期时段" && (
              <>
                <Field label="授权开始日期"><Input type="date" value={p.dateFrom} onChange={(e) => set({ dateFrom: e.target.value })} /></Field>
                <Field label="授权结束日期"><Input type="date" value={p.dateTo} onChange={(e) => set({ dateTo: e.target.value })} /></Field>
              </>
            )}
            <Field label="每日开始"><Input type="time" disabled={p.allDay} value={p.dailyStart} onChange={(e) => set({ dailyStart: e.target.value })} /></Field>
            <Field label="每日结束"><Input type="time" disabled={p.allDay} value={p.dailyEnd} onChange={(e) => set({ dailyEnd: e.target.value })} /></Field>
            <div className="flex items-end pb-1.5"><Checkbox checked={p.allDay} onChange={(v) => set({ allDay: v })} label="全天" /></div>
            <Field label="用途"><Input value={p.purpose} onChange={(e) => set({ purpose: e.target.value })} /></Field>
            <Field label="备注"><Input value={p.note} onChange={(e) => set({ note: e.target.value })} /></Field>
          </div>
        )}
        <SectionTitle>空间规则</SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          {(["已有禁区", "自定义禁区", "规定路径"] as const).map((k) => <Button key={k} size="sm" onClick={() => add(k)}>+ {k}</Button>)}
          <span className="mx-1 h-4 w-px bg-line" />
          {p.rules.map((r, i) => (
            <Button key={i} size="sm" variant={i === active ? "soft" : "ghost"} onClick={() => setActive(i)}>
              <span className="size-2 rounded-full" style={{ background: COLOR[r.type] }} />{r.name}
            </Button>
          ))}
        </div>
        {rule && (
          <div className="grid gap-3 sm:grid-cols-5">
            {rule.type === "已有禁区" ? (
              <Field label="引用围栏"><Select options={Object.keys(FENCES)} value={rule.name} onChange={(v) => setRule({ name: v, points: FENCES[v] })} /></Field>
            ) : (
              <Field label="名称"><Input value={rule.name} onChange={(e) => setRule({ name: e.target.value })} /></Field>
            )}
            <Field label="风险等级"><Select options={["一般", "严重"]} value={rule.risk} onChange={(v) => setRule({ risk: v as SpaceRule["risk"] })} /></Field>
            <Field label="允许偏离(米)"><Input type="number" value={rule.deviation} onChange={(e) => setRule({ deviation: Number(e.target.value) })} /></Field>
            <Field label="偏离确认(秒)"><Input type="number" value={rule.confirmSec} onChange={(e) => setRule({ confirmSec: Number(e.target.value) })} /></Field>
            <Field label="规则说明"><Input value={rule.note} onChange={(e) => setRule({ note: e.target.value })} /></Field>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500">
          {rule && rule.type !== "已有禁区" && (
            <>
              在地图上点击添加顶点（{rule.points.length}）
              <Button size="sm" icon={Undo2} onClick={() => setRule({ points: rule.points.slice(0, -1) })}>撤销顶点</Button>
              <Button size="sm" icon={Eraser} onClick={() => setRule({ points: [] })}>重绘</Button>
            </>
          )}
          {rule && <Button size="sm" icon={Trash2} onClick={() => { set({ rules: p.rules.filter((_, i) => i !== active) }); setActive(-1); }}>删除规则</Button>}
          <Button size="sm" className="ml-auto" icon={full ? Minimize2 : Maximize2} onClick={() => setFull(!full)}>{full ? "退出全屏绘制" : "全屏绘制"}</Button>
        </div>
        {conflicts(p.rules).map((c) => <div key={c} role="alert" className="rounded-md border border-warn-dot/40 bg-warn-bg px-3 py-1.5 text-xs text-warn">{c}</div>)}
        {map}
      </div>
    </Modal>
  );
}

export function AuthPlans() {
  const { data, op, has, fmtNow } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const unfinished = (p: Plan) => data.grants.filter((g) => g.planCode === p.code && liveGrants([g], g.kind, g.no, minute).length).length;
  const publish = (p: Plan) => setDlg({
    title: `预览并发布 ${p.name}`,
    width: 760,
    note: (
      <div className="space-y-2">
        <Desc items={[{ label: "分类", value: p.category }, { label: "时段", value: `${time(p)} · ${daily(p)}` }, { label: "空间规则", value: p.rules.map((r) => `${r.type}「${r.name}」`).join("、") || "无", span: 2 }, { label: "将生成版本", value: `V${p.version + 1}`, span: 2 }]} />
        {conflicts(p.rules).map((c) => <div key={c} className="text-warn">{c}</div>)}
        <GeoMap height={220} shapes={shapes(p.rules)} zoom={14} />
      </div>
    ),
    submitLabel: "发布",
    onSubmit: async () => (await op("plan.publish", { code: p.code }, "方案已发布")) !== false,
  });
  return (
    <>
      <ListPage<Plan>
        data={data.plans}
        rowKey={(p) => p.code}
        searchPlaceholder="方案名称或编号…"
        searchText={(p) => `${p.name} ${p.code}`}
        addLabel={has("plan-edit") ? "新增方案" : undefined}
        onAdd={() => setEditing(blank())}
        columns={[
          { key: "name", title: "方案名称", width: 200, grow: true, locked: true, card: "title", render: (p) => <div className="flex items-center gap-3"><TypeTile icon={ShieldCheck} /><TwoLine title={p.name} sub={p.code} /></div> },
          { key: "code", title: "方案编号", width: 110, optional: true, render: (p) => <Mono>{p.code}</Mono> },
          { key: "cat", title: "分类", width: 70, render: (p) => p.category },
          { key: "time", title: "期限 / 每日时段", width: 180, render: (p) => <TwoLine title={time(p)} sub={daily(p)} /> },
          { key: "rules", title: "空间规则", width: 180, render: (p) => <span className="block truncate">{p.rules.map((r) => r.name).join("、") || "—"}</span> },
          { key: "ver", title: "版本", width: 60, render: (p) => <Mono>V{p.version}</Mono> },
          { key: "state", title: "状态", width: 90, card: "badge", render: (p) => <StatusTag s={p.state} /> },
          { key: "upd", title: "更新时间", width: 150, sort: (a, b) => a.updated.localeCompare(b.updated), render: (p) => <DateTime v={p.updated.replace("T", " ")} minute /> },
        ]}
        tabs={["全部", "草稿", "已发布", "停用"].map((k) => ({ key: k, label: k, match: (p: Plan) => k === "全部" || p.state === k }))}
        filters={[
          { kind: "select", key: "cat", label: "方案分类", options: ["人员", "车辆", "通用"], match: (p, v) => p.category === v },
          { kind: "select", key: "tt", label: "时间规则", options: ["指定日期时段", "长期时段"], match: (p, v) => p.timeType === v },
          { kind: "select", key: "sr", label: "空间规则", options: ["已有禁区", "自定义禁区", "规定路径"], match: (p, v) => p.rules.some((r) => r.type === v) },
          { kind: "date", key: "created", label: "创建日期", get: (p) => p.created.replace("T", " ") },
        ]}
        rowActions={(p) => [
          { key: "pub", icon: Send, label: "预览发布", disabled: p.state !== "草稿" || !has("plan-publish"), reason: p.state !== "草稿" ? "仅草稿可发布" : "没有发布权限", onClick: () => publish(p) },
        ]}
        renderDetail={(p, close) => ({
          title: p.name,
          subtitle: <span className="num">{p.code} · V{p.version}</span>,
          width: 680,
          body: (
            <>
              <SectionTitle>基础信息</SectionTitle>
              <Desc items={[{ label: "分类", value: p.category }, { label: "状态", value: <StatusTag s={p.state} /> }, { label: "用途", value: p.purpose || "—" }, { label: "备注", value: p.note || "—" }]} />
              <SectionTitle>时间规则</SectionTitle>
              <Desc items={[{ label: "类型", value: p.timeType }, { label: "授权日期", value: time(p) }, { label: "每日时段", value: daily(p), span: 2 }]} />
              <SectionTitle>空间规则</SectionTitle>
              <Desc items={p.rules.map((r) => ({ label: `${r.type} · ${r.risk}`, value: `${r.name}${r.type === "规定路径" ? ` · 偏离 ${r.deviation} m / ${r.confirmSec} s` : ""}${r.note ? ` · ${r.note}` : ""}`, span: 2 as const }))} />
              <GeoMap className="mt-3" height={260} shapes={shapes(p.rules)} zoom={14} />
            </>
          ),
          footer: (
            <>
              {has("plan-change") && <Button variant="danger" onClick={() => { close(); setDlg({ title: `删除方案 ${p.name}`, danger: true, note: "存在未结束授权时不可删除。", onSubmit: async () => (await op("plan.delete", { code: p.code }, "已删除")) !== false }); }}>删除</Button>}
              {has("plan-change") && p.state !== "草稿" && (
                <Button onClick={() => { close(); if (p.state === "停用") void op("plan.state", { code: p.code, enabled: true }, "已启用"); else setDlg({ title: `停用方案 ${p.name}`, danger: true, note: `当前有 ${unfinished(p)} 条未结束授权，停用后不可用于新授权，既有授权保持原版本。`, onSubmit: async () => (await op("plan.state", { code: p.code, enabled: false }, "已停用")) !== false }); }}>{p.state === "停用" ? "启用" : "停用"}</Button>
              )}
              {has("plan-edit") && <Button variant="primary" onClick={() => { close(); setEditing(p); }}>编辑</Button>}
            </>
          ),
        })}
      />
      {editing && <PlanEditor initial={editing} onClose={() => setEditing(null)} />}
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}
