import { useMemo, useState } from "react";
import { Maximize2, Minimize2, Send, Undo2, Eraser, Trash2, MapPin } from "lucide-react";
import { ListPage } from "../components/ListPage";
import { FormDialog, MiniTable, type DialogSpec } from "../components/forms";
import { DateTime, Mono, StatusTag, TwoLine } from "../components/cells";
import { Button, Checkbox, Desc, Drawer, Field, Input, SectionTitle, Select, Tag } from "../components/ui";
import { GeoMap, type Shape } from "../components/GeoMap";
import { useApp } from "../store";
import { liveGrants, type Plan, type SpaceRule } from "@/domain/model";

const COLOR = { 已有禁区: "#a8382d", 自定义禁区: "#b26b21", 规定路径: "#1f5bb5" } as const;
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

const minPoints = (t: SpaceRule["type"]) => (t === "规定路径" ? 2 : 3);

function validatePlan(p: Plan): { field: string; msg: string; ruleIdx?: number }[] {
  const errs: { field: string; msg: string; ruleIdx?: number }[] = [];
  if (!p.name.trim()) errs.push({ field: "name", msg: "请填写方案名称" });
  else if (p.name.trim().length > 40) errs.push({ field: "name", msg: "方案名称不能超过 40 个字符" });
  if (p.timeType === "指定日期时段" && (!p.dateFrom || !p.dateTo || p.dateTo < p.dateFrom)) errs.push({ field: "dateTo", msg: "请选择有效的授权起止日期（结束日期不得早于开始日期）" });
  if (!p.allDay && p.dailyEnd <= p.dailyStart) errs.push({ field: "dailyEnd", msg: "每日结束时间须晚于开始时间" });
  p.rules.forEach((r, i) => {
    if (!r.name.trim()) errs.push({ field: "ruleName", msg: `第 ${i + 1} 条空间规则未填写规则名称`, ruleIdx: i });
    if (r.points.length < minPoints(r.type)) errs.push({ field: "rulePoints", msg: `空间规则「${r.name || `第 ${i + 1} 条`}」顶点不足（${r.type}至少需 ${minPoints(r.type)} 个顶点，当前 ${r.points.length} 个）`, ruleIdx: i });
  });
  return errs;
}

const blank = (): Plan => ({ code: "", name: "", category: "人员", timeType: "长期时段", dateFrom: "", dateTo: "", dailyStart: "06:00", dailyEnd: "22:00", allDay: false, purpose: "", note: "", rules: [], state: "草稿", version: 0, created: "", updated: "" });

function PlanEditor({ initial, onClose }: { initial: Plan; onClose: () => void }) {
  const { op } = useApp();
  const initialJson = useMemo(() => JSON.stringify(initial), [initial]);
  const [p, setP] = useState<Plan>(() => structuredClone(initial));
  const [active, setActive] = useState(p.rules.length ? 0 : -1);
  const [drawFocus, setDrawFocus] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty = JSON.stringify(p) !== initialJson;
  const errs = validatePlan(p);
  const conflictsList = conflicts(p.rules);
  const rule = p.rules[active];
  const set = (patch: Partial<Plan>) => { setP((o) => ({ ...o, ...patch })); setConfirmDiscard(false); };
  const setRule = (patch: Partial<SpaceRule>) => { set({ rules: p.rules.map((r, i) => (i === active ? { ...r, ...patch } : r)) }); };
  const add = (type: SpaceRule["type"]) => {
    const next = [...p.rules, { type, name: type === "已有禁区" ? "跑道禁区" : `${type}${p.rules.length + 1}`, risk: type === "规定路径" ? "一般" : "严重", deviation: type === "规定路径" ? 20 : 0, confirmSec: 5, note: "", points: type === "已有禁区" ? FENCES["跑道禁区"] : [] } as SpaceRule];
    set({ rules: next });
    setActive(next.length - 1);
  };
  const save = async () => {
    setSubmitted(true);
    if (errs.length || saving) {
      const firstRule = errs.find((e) => e.ruleIdx !== undefined)?.ruleIdx;
      if (firstRule !== undefined) setActive(firstRule);
      return;
    }
    setSaving(true);
    try {
      if ((await op("plan.save", { value: { ...p, name: p.name.trim() } }, "草稿已保存")) !== false) onClose();
    } finally {
      setSaving(false);
    }
  };
  const closeSafe = () => {
    if (saving) return;
    if (dirty && !confirmDiscard) { setConfirmDiscard(true); return; }
    onClose();
  };
  const fieldErr = (key: string) => (submitted ? errs.find((e) => e.field === key)?.msg : undefined);

  return (
    <Drawer
      open
      onClose={closeSafe}
      title={p.code ? `编辑授权方案 ${p.code}` : "新增授权方案"}
      subtitle={`当前状态：${p.state} · 保存后状态为草稿，发布后生成新版本（V${p.version + 1}）`}
      width={1160}
      bodyClassName="flex flex-col overflow-y-auto !p-0 lg:overflow-hidden"
      footer={
        <>
          <span className="mr-auto hidden text-xs text-ink-500 sm:inline">既有授权沿用原版本；保存草稿不影响已发布版本。</span>
          {dirty && <span className="text-xs font-medium text-warn">有未保存修改</span>}
          <Button onClick={closeSafe} disabled={saving}>取消</Button>
          <Button variant="primary" onClick={() => void save()} loading={saving}>{saving ? "正在保存…" : "保存草稿"}</Button>
        </>
      }
    >
      {confirmDiscard && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-warn-line bg-warn-bg px-4 py-2.5 text-xs text-warn">
          <span>编辑器中有未保存的修改，确认放弃？</span>
          <span className="flex gap-2">
            <Button size="sm" onClick={() => setConfirmDiscard(false)}>继续编辑</Button>
            <Button size="sm" variant="danger" onClick={onClose}>放弃修改</Button>
          </span>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
        {/* 左列：基础参数（独立滚动） */}
        {!drawFocus && (
          <div className="scroll-thin w-full shrink-0 space-y-4 border-b border-line bg-white p-4 lg:w-[340px] lg:border-b-0 lg:border-r lg:overflow-y-auto xl:w-[380px]">
            <SectionTitle>基础参数</SectionTitle>
            <div className="space-y-3.5">
              <Field label="方案名称" required hint={!submitted ? "不超过 40 字，用于授权与告警溯源" : undefined} error={fieldErr("name")}>
                <Input id="plan-name-input" value={p.name} maxLength={40} placeholder="如：场务日间例行巡检" onChange={(e) => set({ name: e.target.value })} aria-invalid={!!fieldErr("name")} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="分类" required><Select aria-label="方案分类" options={["人员", "车辆", "通用"]} value={p.category} onChange={(v) => set({ category: v as Plan["category"] })} /></Field>
                <Field label="时间规则" required><Select aria-label="时间规则" options={["指定日期时段", "长期时段"]} value={p.timeType} onChange={(v) => set({ timeType: v as Plan["timeType"] })} /></Field>
              </div>
              {p.timeType === "指定日期时段" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="授权开始日期" required><Input type="date" value={p.dateFrom} onChange={(e) => set({ dateFrom: e.target.value })} aria-invalid={!!fieldErr("dateTo")} /></Field>
                    <Field label="授权结束日期" required><Input type="date" value={p.dateTo} min={p.dateFrom || undefined} onChange={(e) => set({ dateTo: e.target.value })} aria-invalid={!!fieldErr("dateTo")} /></Field>
                  </div>
                  {fieldErr("dateTo") && <p role="alert" className="-mt-1.5 text-xs text-danger">{fieldErr("dateTo")}</p>}
                </>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="每日开始"><Input type="time" aria-label="每日开始时间" disabled={p.allDay} value={p.dailyStart} onChange={(e) => set({ dailyStart: e.target.value })} aria-invalid={!!fieldErr("dailyEnd")} /></Field>
                <Field label="每日结束"><Input type="time" aria-label="每日结束时间" disabled={p.allDay} value={p.dailyEnd} onChange={(e) => set({ dailyEnd: e.target.value })} aria-invalid={!!fieldErr("dailyEnd")} /></Field>
              </div>
              {fieldErr("dailyEnd") && <p role="alert" className="-mt-1.5 text-xs text-danger">{fieldErr("dailyEnd")}</p>}
              <Checkbox checked={p.allDay} onChange={(v) => set({ allDay: v })} label="全天有效（不受每日起止时间限制）" />
              <Field label="用途"><Input value={p.purpose} placeholder="说明方案适用业务场景" onChange={(e) => set({ purpose: e.target.value })} /></Field>
              <Field label="备注"><Input value={p.note} placeholder="选填" onChange={(e) => set({ note: e.target.value })} /></Field>
            </div>

            {submitted && errs.length > 0 && (
              <div role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2.5 text-xs text-danger">
                <div className="font-semibold">存在 {errs.length} 项待修正问题（点击定位）：</div>
                <ul className="mt-1.5 space-y-1">
                  {errs.map((e, i) => (
                    <li key={i}>
                      <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => { if (e.ruleIdx !== undefined) setActive(e.ruleIdx); else document.getElementById("plan-name-input")?.focus(); }}>
                        · {e.msg}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* 右列：空间规则列表 + 参数检查器 + 固定大画布 */}
        <div className="flex min-w-0 flex-1 flex-col lg:min-h-0">
          <div className="shrink-0 space-y-2.5 border-b border-line bg-paper-2 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["已有禁区", "自定义禁区", "规定路径"] as const).map((k) => <Button key={k} size="sm" onClick={() => add(k)}>+ {k}</Button>)}
              <span className="mx-1 hidden h-4 w-px bg-line-strong sm:block" aria-hidden />
              <div className="flex min-w-0 flex-wrap items-center gap-1" role="group" aria-label="空间规则列表">
                {p.rules.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={i === active}
                    onClick={() => setActive(i)}
                    className={`inline-flex h-7 max-w-[170px] items-center gap-1.5 rounded-md border px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${i === active ? "border-brand-300 bg-brand-50 font-medium text-brand-800" : "border-line bg-white text-ink-700 hover:bg-wash"}`}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: COLOR[r.type] }} aria-hidden />
                    <span className="truncate">{r.name || `未命名 ${i + 1}`}</span>
                  </button>
                ))}
              </div>
              <Button size="sm" variant="ghost" className="ml-auto" icon={drawFocus ? Minimize2 : Maximize2} onClick={() => setDrawFocus(!drawFocus)} aria-pressed={drawFocus}>{drawFocus ? "显示参数栏" : "专注绘制"}</Button>
            </div>

            {rule ? (
              <div className="rounded-md border border-line bg-white p-2.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink-800">
                    <Tag tone="mute">{rule.type}</Tag>
                    <span className={`num ${rule.points.length >= minPoints(rule.type) ? "text-ink-500" : "font-semibold text-danger"}`}>顶点 {rule.points.length} / 至少 {minPoints(rule.type)}</span>
                  </span>
                  <Button size="sm" variant="ghost" icon={Trash2} className="text-danger hover:bg-danger-bg hover:text-danger" onClick={() => { const next = p.rules.filter((_, i) => i !== active); set({ rules: next }); setActive(Math.min(active, next.length - 1)); }}>删除此规则</Button>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
                  {rule.type === "已有禁区" ? (
                    <Field label="引用围栏"><Select aria-label="引用围栏" options={Object.keys(FENCES)} value={rule.name} onChange={(v) => setRule({ name: v, points: FENCES[v] })} /></Field>
                  ) : (
                    <Field label="规则名称" error={submitted && !rule.name.trim() ? "必填" : undefined}><Input value={rule.name} onChange={(e) => setRule({ name: e.target.value })} aria-label="规则名称" /></Field>
                  )}
                  <Field label="风险等级"><Select aria-label="风险等级" options={["一般", "严重"]} value={rule.risk} onChange={(v) => setRule({ risk: v as SpaceRule["risk"] })} /></Field>
                  <Field label="允许偏离(米)"><Input type="number" aria-label="允许偏离米数" value={rule.deviation} onChange={(e) => setRule({ deviation: Math.max(0, Number(e.target.value) || 0) })} /></Field>
                  <Field label="偏离确认(秒)"><Input type="number" aria-label="偏离确认秒数" value={rule.confirmSec} onChange={(e) => setRule({ confirmSec: Math.max(0, Number(e.target.value) || 0) })} /></Field>
                  <div className="col-span-2 sm:col-span-1 xl:col-span-2"><Field label="规则说明"><Input aria-label="规则说明" value={rule.note} placeholder="选填" onChange={(e) => setRule({ note: e.target.value })} /></Field></div>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-line-strong bg-white px-3 py-2 text-xs text-ink-500">尚未选择空间规则。点击上方「+ 已有禁区 / 自定义禁区 / 规定路径」创建规则并在地图上绘制范围。</div>
            )}
            {conflictsList.map((c) => <div key={c} role="status" className="rounded-md border border-warn-line bg-warn-bg px-3 py-1.5 text-xs text-warn">{c}</div>)}
          </div>

          <div className="relative min-h-[300px] flex-1">
            <GeoMap
              height="100%"
              className="absolute inset-0 !rounded-none !border-0"
              shapes={shapes(p.rules)}
              zoom={14}
              onDraw={rule && rule.type !== "已有禁区" ? (pt) => setRule({ points: [...rule.points, pt] }) : undefined}
            />
            <div className="pointer-events-none absolute left-3 top-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-md border border-line bg-white/95 px-3 py-1.5 text-xs text-ink-700 shadow-sm">
                <MapPin size={13} className="text-brand-600" aria-hidden />
                {rule && rule.type !== "已有禁区"
                  ? <span>绘制模式：<b>{rule.name || "未命名规则"}</b> · 点击地图添加顶点（已有 <b className="num">{rule.points.length}</b> 个）</span>
                  : <span>{rule ? "引用围栏自动定位，无需手工绘制" : "未选中可绘制规则"}</span>}
              </div>
              {rule && rule.type !== "已有禁区" && (
                <div className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-line bg-white/95 p-1 shadow-sm">
                  <Button size="sm" icon={Undo2} disabled={!rule.points.length} onClick={() => setRule({ points: rule.points.slice(0, -1) })}>撤销顶点</Button>
                  <Button size="sm" icon={Eraser} disabled={!rule.points.length} onClick={() => setRule({ points: [] })}>重绘</Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

export function AuthPlans() {
  const { data, op, has, fmtNow, refresh, toast } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const unfinished = (p: Plan) => data.grants.filter((g) => g.planCode === p.code && liveGrants([g], g.kind, g.no, minute).length).length;
  const publish = (p: Plan) => setDlg({
    title: `预览并发布 ${p.name}`,
    width: 760,
    note: (
      <div className="space-y-3">
        {p.rules.length === 0 && <div role="alert" className="rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">该方案尚未配置空间规则，服务端将拒绝发布。请先点击「编辑」补充空间规则。</div>}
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
        ariaLabel="授权方案列表"
        data={data.plans}
        rowKey={(p) => p.code}
        searchPlaceholder="方案名称或编号…"
        searchText={(p) => `${p.name} ${p.code}`}
        addLabel={has("plan-edit") ? "新增方案" : undefined}
        onAdd={() => setEditing(blank())}
        onRefresh={async () => { await refresh(true); toast("已刷新授权方案"); }}
        columns={[
          { key: "name", title: "方案名称", width: 200, grow: true, locked: true, card: "title", render: (p) => <TwoLine title={p.name} sub={p.code} /> },
          { key: "code", title: "方案编号", width: 110, optional: true, render: (p) => <Mono>{p.code}</Mono> },
          { key: "cat", title: "分类", width: 76, render: (p) => p.category },
          { key: "time", title: "期限 / 每日时段", width: 180, render: (p) => <TwoLine title={time(p)} sub={daily(p)} /> },
          { key: "rules", title: "空间规则", width: 180, render: (p) => <span className="block truncate" title={p.rules.map((r) => r.name).join("、")}>{p.rules.length ? `${p.rules.length} 条：${p.rules.map((r) => r.name).join("、")}` : "—"}</span> },
          { key: "ver", title: "版本", width: 64, render: (p) => <Mono>V{p.version}</Mono> },
          { key: "state", title: "状态", width: 92, card: "badge", render: (p) => <StatusTag s={p.state} /> },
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
          width: 720,
          body: null,
          tabs: [
            {
              key: "info",
              label: "方案概览",
              body: (
                <>
                  <SectionTitle>基础信息</SectionTitle>
                  <Desc items={[{ label: "分类", value: p.category }, { label: "状态", value: <StatusTag s={p.state} /> }, { label: "用途", value: p.purpose || "—" }, { label: "备注", value: p.note || "—" }]} />
                  <SectionTitle>时间规则</SectionTitle>
                  <Desc items={[{ label: "类型", value: p.timeType }, { label: "授权日期", value: time(p) }, { label: "每日时段", value: daily(p), span: 2 }]} />
                  <SectionTitle>空间规则（{p.rules.length}）</SectionTitle>
                  <MiniTable
                    head={["类型", "名称", "风险", "偏离 / 确认", "顶点数", "说明"]}
                    rows={p.rules.map((r) => [<span key="t" className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: COLOR[r.type] }} />{r.type}</span>, r.name, r.risk, r.type === "规定路径" ? `${r.deviation} m / ${r.confirmSec} s` : "—", r.points.length, r.note || "—"])}
                  />
                  {unfinished(p) > 0 && <p className="mt-3 text-xs text-ink-500">当前有 {unfinished(p)} 条未结束授权正在引用该方案。</p>}
                </>
              ),
            },
            {
              key: "map",
              label: "空间分布图",
              body: (
                <>
                  {conflicts(p.rules).map((c) => <div key={c} className="mb-2 rounded-md border border-warn-line bg-warn-bg px-3 py-1.5 text-xs text-warn">{c}</div>)}
                  <GeoMap height={420} shapes={shapes(p.rules)} zoom={14} />
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-600">
                    {(Object.keys(COLOR) as (keyof typeof COLOR)[]).map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: COLOR[k] }} />{k}</span>)}
                  </div>
                </>
              ),
            },
          ],
          footer: (
            <>
              {has("plan-change") && <Button variant="danger" onClick={() => { close(); setDlg({ title: `删除方案 ${p.name}`, danger: true, note: "存在未结束授权时不可删除。", onSubmit: async () => (await op("plan.delete", { code: p.code }, "已删除")) !== false }); }}>删除</Button>}
              {has("plan-change") && p.state !== "草稿" && (
                <Button onClick={() => { close(); if (p.state === "停用") void op("plan.state", { code: p.code, enabled: true }, "已启用"); else setDlg({ title: `停用方案 ${p.name}`, danger: true, note: `当前有 ${unfinished(p)} 条未结束授权，停用后不可用于新授权，既有授权保持原版本。`, onSubmit: async () => (await op("plan.state", { code: p.code, enabled: false }, "已停用")) !== false }); }}>{p.state === "停用" ? "启用" : "停用"}</Button>
              )}
              {p.state === "草稿" && has("plan-publish") && <Button icon={Send} onClick={() => { close(); publish(p); }}>预览发布</Button>}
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
