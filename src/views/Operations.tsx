"use client";

import { useMemo } from "react";
import {

  Car,
  ClipboardList,
  Fence,
  Lightbulb,
  Plane,
  Route,
  ScanSearch,
  Bird,

  UserRound,
  ShieldCheck,
  CalendarClock,
  Ban,
  CalendarPlus,
  LogOut,
  Play,
  CircleCheck,
  type LucideIcon,
} from "lucide-react";
import { type AuthPlan, type PatrolTask, type RunwayRec } from "../data/mock";
import { ListPage, type Column, type FilterDef, type FormFieldDef, type RowAction, type TabDef } from "../components/ListPage";
import { DateTime, IconText, Mono, StatusTag, TwoLine } from "../components/cells";
import { AirfieldMap } from "../components/AirfieldMap";
import { Button, Chip, Desc, Panel, Progress, SectionTitle, Tag, TypeTile } from "../components/ui";
import { useApp, useCollection, fmtDate } from "../store";

const nextNo = (xs: string[], prefix: string, base: number, width = 0) =>
  `${prefix}${String(xs.reduce((m, k) => Math.max(m, Number(k.slice(prefix.length)) || 0), base) + 1).padStart(width, "0")}`;

/* ============================== Runway ============================== */
const SUBJECT_ICON: Record<RunwayRec["subjectType"], LucideIcon> = { 航空器: Plane, 车辆: Car, 人员: UserRound };
const RW_TABS: TabDef<RunwayRec>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "live", label: "进行中", match: (r) => r.status === "进行中" },
  { key: "done", label: "已离开", match: (r) => r.status === "已离开" },
  { key: "abn", label: "异常", match: (r) => r.status === "超时滞留" || r.status === "未授权", risk: () => "danger" },
];
const RW_FILTERS: FilterDef<RunwayRec>[] = [
  { kind: "select", key: "st", label: "对象类型", options: ["航空器", "车辆", "人员"], match: (r, v) => r.subjectType === v },
  { kind: "select", key: "rw", label: "进出位置", options: ["跑道 01/19", "跑道 01 端", "滑行道 A", "联络道 B2", "联络道 B3"], match: (r, v) => r.runway === v },
  { kind: "select", key: "status", label: "状态", options: ["进行中", "已离开", "超时滞留", "未授权"], match: (r, v) => r.status === v },
  { kind: "date", key: "enter", label: "进入日期", get: (r) => r.enter },
  { kind: "check", key: "noauth", label: "仅看无授权", match: (r) => r.authNo === "—" },
];
const RW_FIELDS: FormFieldDef[] = [
  { key: "subject", label: "对象名称", required: true, placeholder: "例如：场务巡检车 XJ-03" },
  { key: "type", label: "对象类型", type: "select", options: ["车辆", "人员", "航空器"] },
  { key: "runway", label: "进出位置", type: "select", options: ["跑道 01/19", "跑道 01 端", "滑行道 A", "联络道 B2", "联络道 B3"] },
  { key: "auth", label: "授权编号", placeholder: "无授权可留空" },
];

export function Runway() {
  const { rows, create, update, remove } = useCollection("runway");
  const { now, toast } = useApp();
  const columns: Column<RunwayRec>[] = useMemo(
    () => [
      {
        key: "subject", title: "对象", width: 210, grow: true, locked: true, card: "title",
        render: (r) => (
          <div className="flex items-center gap-3">
            <TypeTile icon={SUBJECT_ICON[r.subjectType]} />
            <TwoLine title={r.subject} sub={`${r.subjectType} · ${r.id}`} />
          </div>
        ),
      },
      { key: "runway", title: "进出位置", width: 124, render: (r) => <TwoLine title={r.runway} sub={r.action} /> },
      {
        key: "auth", title: "授权编号", width: 136,
        render: (r) => (r.authNo === "—" ? <Tag tone="danger">无授权</Tag> : <Mono>{r.authNo}</Mono>),
      },
      { key: "enter", title: "进入时间", width: 164, sort: (a, b) => a.enter.localeCompare(b.enter), render: (r) => <DateTime v={r.enter} /> },
      { key: "leave", title: "离开时间", width: 164, optional: true, render: (r) => <DateTime v={r.leave} /> },
      {
        key: "dur", title: "停留", width: 84, align: "right", sort: (a, b) => a.duration - b.duration,
        render: (r) => <span className={`num ${r.duration > 30 && r.subjectType !== "航空器" ? "font-medium text-warn" : "text-ink-700"}`}>{r.duration} min</span>,
      },
      { key: "op", title: "操作员", width: 84, optional: true, render: (r) => r.operator },
      { key: "status", title: "状态", width: 100, card: "badge", render: (r) => <StatusTag s={r.status} /> },
    ],
    [],
  );

  const checkout = (r: RunwayRec) => {
    void update({ ...r, status: "已离开", leave: fmtDate(now) }, { action: "登记离开", object: r.id });
    toast(`${r.subject} 已登记离开`);
  };

  const side = (
    <aside className="hidden w-[320px] shrink-0 flex-col gap-4 min-[1760px]:flex">
      <Panel title="跑道实时状态" extra={<span className="num">{fmtDate(now).slice(11)}</span>}>
        <div className="aspect-[800/420] w-full border-b border-line">
          <AirfieldMap alerts={[]} runwayState={{ runway: "busy" }} />
        </div>
        <ul className="divide-y divide-line">
          {[
            ["跑道 01/19", "占用 · XJ-03", "info"],
            ["滑行道 A", "空闲", "ok"],
            ["联络道 B2", "未授权占用", "danger"],
            ["联络道 B3", "空闲", "ok"],
          ].map(([n, s, t]) => (
            <li key={n} className="flex items-center justify-between px-4 py-2.5 text-[13px]">
              <span className="text-ink-700">{n}</span>
              <Tag tone={t as "info" | "ok" | "danger"} dot>{s}</Tag>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="今日进出统计" bodyClass="grid grid-cols-3 divide-x divide-line">
        {[["进出总数", rows.length, ""], ["异常", rows.filter((r) => r.status === "未授权" || r.status === "超时滞留").length, "text-danger"], ["航空器", rows.filter((r) => r.subjectType === "航空器").length, ""]].map(([l, v, c]) => (
          <div key={l as string} className="px-4 py-3.5">
            <div className="text-xs text-ink-500">{l}</div>
            <div className={`num mt-0.5 text-xl font-semibold ${c}`}>{v}</div>
          </div>
        ))}
      </Panel>
    </aside>
  );

  return (
    <ListPage<RunwayRec>
      data={rows}
      rowKey={(r) => r.id}
      columns={columns}
      tabs={RW_TABS}
      side={side}
      searchPlaceholder="搜索对象、授权编号、操作员…"
      searchText={(r) => `${r.id} ${r.subject} ${r.authNo} ${r.operator} ${r.runway}`}
      filters={RW_FILTERS}
      addLabel="登记进出"
      addFields={RW_FIELDS}
      rowActions={(r): RowAction[] => [
        {
          key: "leave", icon: LogOut, label: "登记离开", disabled: r.status === "已离开", reason: "该对象已离开",
          onClick: () => checkout(r),
        },
      ]}
      onCreate={(v) => {
        const id = nextNo(rows.map((r) => r.id), "RWY-", 1000);
        void create(
          { id, subject: v.subject, subjectType: v.type as RunwayRec["subjectType"], runway: v.runway, action: "进入", authNo: v.auth || "—", enter: fmtDate(now), leave: "—", duration: 0, operator: "陈维", status: v.auth ? "进行中" : "未授权" },
          { action: "登记进出", object: id },
        );
      }}
      editValues={(r) => ({ subject: r.subject, type: r.subjectType, runway: r.runway, auth: r.authNo === "—" ? "" : r.authNo })}
      onUpdate={(r, v) => {
        const authNo = v.auth || "—";
        const status: RunwayRec["status"] =
          r.status === "未授权" && authNo !== "—" ? "进行中" : r.status === "进行中" && authNo === "—" ? "未授权" : r.status;
        void update({ ...r, subject: v.subject, subjectType: v.type as RunwayRec["subjectType"], runway: v.runway, authNo, status }, { action: "修改进出记录", object: r.id });
      }}
      onDelete={(r) => void remove(r, { action: "删除进出记录", object: r.id })}
      deleteName={(r) => `${r.subject}（${r.id}）`}
      renderDetail={(r, close) => ({
        title: r.subject,
        subtitle: <span className="flex items-center gap-2"><span className="num">{r.id}</span><StatusTag s={r.status} /></span>,
        body: (
          <>
            <Desc
              items={[
                { label: "对象类型", value: <IconText icon={SUBJECT_ICON[r.subjectType]}>{r.subjectType}</IconText> },
                { label: "进出位置", value: `${r.runway} · ${r.action}` },
                { label: "授权编号", value: r.authNo === "—" ? <Tag tone="danger">无授权</Tag> : <Mono>{r.authNo}</Mono> },
                { label: "操作员", value: r.operator },
                { label: "进入时间", value: <Mono>{r.enter}</Mono> },
                { label: "离开时间", value: r.leave === "—" ? "尚未离开" : <Mono>{r.leave}</Mono> },
                { label: "累计停留", value: <Mono>{r.duration} min</Mono>, span: 2 },
              ]}
            />
            {(r.status === "未授权" || r.status === "超时滞留") && (
              <>
                <SectionTitle>风险提示</SectionTitle>
                <div className="rounded-md border border-danger-line bg-danger-bg p-3 text-[13px] leading-6 text-danger">
                  {r.status === "未授权" ? "该对象未持有有效授权方案，请立即核实身份并引导撤离。" : "停留时间超出授权窗口，请联系现场负责人确认作业进度。"}
                </div>
              </>
            )}
          </>
        ),
        footer: r.status === "已离开" ? undefined : (
          <>
            <Button onClick={close}>关闭</Button>
            <Button variant="primary" icon={LogOut} onClick={() => { checkout(r); close(); }}>登记离开</Button>
          </>
        ),
      })}
    />
  );
}

/* ============================== Patrol ============================== */
const PATROL_ICON: Record<string, LucideIcon> = { 道面检查: Route, 围界巡查: Fence, 灯光检查: Lightbulb, 鸟情巡查: Bird, "FOD 排查": ScanSearch };
const PT_TABS: TabDef<PatrolTask>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "todo", label: "待执行", match: (t) => t.status === "待执行" },
  { key: "run", label: "执行中", match: (t) => t.status === "执行中" },
  { key: "done", label: "已完成", match: (t) => t.status === "已完成" },
  { key: "abn", label: "有异常", match: (t) => t.status === "有异常", risk: () => "warn" },
];
const PT_FILTERS: FilterDef<PatrolTask>[] = [
  { kind: "select", key: "type", label: "巡检类型", options: Object.keys(PATROL_ICON), match: (t, v) => t.type === v },
  { kind: "select", key: "owner", label: "负责人", options: ["刘洋", "周婷", "赵敏", "李强", "王磊", "孙浩", "吴桐"], match: (t, v) => t.owner === v },
  { kind: "select", key: "st", label: "任务状态", options: ["待执行", "执行中", "已完成", "有异常"], match: (t, v) => t.status === v },
  { kind: "check", key: "find", label: "仅看有发现", match: (t) => t.findings > 0 },
];
const PT_FIELDS: FormFieldDef[] = [
  { key: "name", label: "任务名称", required: true },
  { key: "type", label: "巡检类型", type: "select", options: Object.keys(PATROL_ICON) },
  { key: "route", label: "巡检路线", required: true },
  { key: "owner", label: "负责人", type: "select", options: ["刘洋", "周婷", "赵敏", "李强", "王磊"] },
];

export function Patrol() {
  const { rows, create, update, remove } = useCollection("patrol");
  const { toast, now } = useApp();
  const columns: Column<PatrolTask>[] = useMemo(
    () => [
      {
        key: "name", title: "巡检任务", width: 204, grow: true, locked: true, card: "title",
        render: (t) => (
          <div className="flex items-center gap-3">
            <TypeTile icon={PATROL_ICON[t.type] ?? ClipboardList} />
            <TwoLine title={t.name} sub={t.id} subMono />
          </div>
        ),
      },
      { key: "type", title: "类型", width: 108, optional: true, render: (t) => <Chip icon={PATROL_ICON[t.type]}>{t.type}</Chip> },
      { key: "route", title: "巡检路线", width: 150, render: (t) => <span className="text-ink-700">{t.route}</span> },
      { key: "owner", title: "负责人 / 车辆", width: 112, render: (t) => <TwoLine title={t.owner} sub={t.vehicle} subMono /> },
      { key: "plan", title: "计划时间", width: 148, sort: (a, b) => a.plan.localeCompare(b.plan), render: (t) => <DateTime v={t.plan} minute /> },
      {
        key: "progress", title: "进度", width: 136,
        render: (t) => (
          <div className="flex items-center gap-2">
            <div className="flex-1"><Progress value={t.progress} tone={t.status === "有异常" ? "warn" : t.status === "已完成" ? "ok" : "brand"} /></div>
            <span className="num w-9 text-right text-xs text-ink-600">{t.progress}%</span>
          </div>
        ),
      },
      {
        key: "findings", title: "发现项", width: 84, align: "right", sort: (a, b) => a.findings - b.findings,
        render: (t) => (t.findings ? <span className="num font-semibold text-warn">{t.findings}</span> : <span className="num text-ink-300">0</span>),
      },
      { key: "status", title: "状态", width: 96, card: "badge", render: (t) => <StatusTag s={t.status} /> },
    ],
    [],
  );
  return (
    <ListPage<PatrolTask>
      data={rows}
      rowKey={(t) => t.id}
      columns={columns}
      tabs={PT_TABS}
      searchPlaceholder="搜索任务名称、路线、负责人…"
      searchText={(t) => `${t.id} ${t.name} ${t.route} ${t.owner} ${t.vehicle}`}
      filters={PT_FILTERS}
      addLabel="新建任务"
      addFields={PT_FIELDS}
      onCreate={(v) => {
        const id = nextNo(rows.map((r) => r.id), "PT-2612-", 0, 3);
        void create(
          { id, name: v.name, type: v.type, route: v.route, owner: v.owner, vehicle: "XJ-01", plan: fmtDate(now), status: "待执行", progress: 0, findings: 0 },
          { action: "新建巡检任务", object: id },
        );
      }}
      editValues={(t) => ({ name: t.name, type: t.type, route: t.route, owner: t.owner })}
      onUpdate={(t, v) => void update({ ...t, name: v.name, type: v.type, route: v.route, owner: v.owner }, { action: "修改巡检任务", object: t.id })}
      onDelete={(t) => void remove(t, { action: "删除巡检任务", object: t.id })}
      deleteName={(t) => `${t.name}（${t.id}）`}
      deleteGuard={(t) => (t.status === "执行中" ? "执行中的任务不可删除" : undefined)}
      rowActions={(t): RowAction[] => [
        t.status === "执行中"
          ? {
              key: "step", icon: CircleCheck, label: "完成巡检",
              onClick: () => { void update({ ...t, status: t.findings > 0 ? "有异常" : "已完成", progress: 100 }, { action: "完成巡检任务", object: t.id }); toast(`任务 ${t.id} 已完成`); },
            }
          : {
              key: "step", icon: Play, label: "开始执行", disabled: t.status !== "待执行", reason: "任务已结束",
              onClick: () => { void update({ ...t, status: "执行中", progress: 5 }, { action: "开始巡检任务", object: t.id }); toast(`任务 ${t.id} 已开始`); },
            },
      ]}
      renderDetail={(t) => ({
        title: t.name,
        subtitle: <span className="flex items-center gap-2"><span className="num">{t.id}</span><StatusTag s={t.status} /></span>,
        body: (
          <>
            <Desc
              items={[
                { label: "巡检类型", value: <IconText icon={PATROL_ICON[t.type]}>{t.type}</IconText> },
                { label: "负责人", value: t.owner },
                { label: "巡检路线", value: t.route, span: 2 },
                { label: "巡检车辆", value: <Mono>{t.vehicle}</Mono> },
                { label: "计划时间", value: <Mono>{t.plan}</Mono> },
              ]}
            />
            <SectionTitle>执行进度</SectionTitle>
            <div className="mt-3 flex items-center gap-3"><div className="flex-1"><Progress value={t.progress} /></div><span className="num text-xs">{t.progress}%</span></div>
            <SectionTitle>检查项</SectionTitle>
            <ul className="mt-1 divide-y divide-line text-[13px]">
              {["道面裂缝与破损", "标志线清晰度", "异物与积水", "助航灯具完好"].map((c, i) => (
                <li key={c} className="flex items-center justify-between py-2.5">
                  <span>{c}</span>
                  {t.progress >= (i + 1) * 25 ? <Tag tone={t.findings > 0 && i === 2 ? "warn" : "ok"} dot>{t.findings > 0 && i === 2 ? `发现 ${t.findings} 项` : "正常"}</Tag> : <Tag tone="mute">未检查</Tag>}
                </li>
              ))}
            </ul>
          </>
        ),
      })}
    />
  );
}

/* ============================== Auth plans ============================== */
const AP_TABS: TabDef<AuthPlan>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "on", label: "生效中", match: (p) => p.status === "生效中" },
  { key: "pending", label: "待生效", match: (p) => p.status === "待生效" },
  { key: "expired", label: "已过期", match: (p) => p.status === "已过期" },
];
const AP_FILTERS: FilterDef<AuthPlan>[] = [
  { kind: "select", key: "zone", label: "授权区域", options: ["跑道", "滑行道", "机坪", "围界", "净空"], match: (p, v) => p.zones.includes(v) },
  { kind: "select", key: "st", label: "状态", options: ["生效中", "待生效", "已过期"], match: (p, v) => p.status === v },
  { kind: "date", key: "from", label: "生效日期", get: (p) => p.from },
];
const AP_FIELDS: FormFieldDef[] = [
  { key: "name", label: "方案名称", required: true },
  { key: "zones", label: "授权区域", required: true, placeholder: "例如：跑道 01/19" },
  { key: "subjects", label: "适用对象", required: true },
  { key: "window", label: "时间窗口", placeholder: "例如：每日 01:00-04:00" },
  { key: "from", label: "生效日期", type: "date" },
  { key: "to", label: "截止日期", type: "date", validate: (v, all) => (all.from && v < all.from ? "截止日期不能早于生效日期" : undefined) },
];

export function AuthPlans() {
  const { rows, create, update, remove } = useCollection("authPlans");
  const { toast, now } = useApp();
  const columns: Column<AuthPlan>[] = useMemo(
    () => [
      {
        key: "name", title: "授权方案", width: 220, grow: true, locked: true, card: "title",
        render: (p) => (
          <div className="flex items-center gap-3">
            <TypeTile icon={ShieldCheck} tone={p.status === "生效中" ? "brand" : "mute"} />
            <TwoLine title={p.name} sub={p.code} subMono />
          </div>
        ),
      },
      { key: "zones", title: "授权区域", width: 150, render: (p) => p.zones },
      { key: "subjects", title: "适用对象", width: 190, optional: true, render: (p) => p.subjects },
      { key: "window", title: "时间窗口", width: 156, render: (p) => <IconText icon={CalendarClock}>{p.window}</IconText> },
      { key: "period", title: "有效期", width: 206, sort: (a, b) => a.from.localeCompare(b.from), render: (p) => <Mono>{p.from} → {p.to}</Mono> },
      { key: "creator", title: "创建人", width: 80, optional: true, render: (p) => p.creator },
      { key: "status", title: "状态", width: 96, card: "badge", render: (p) => <StatusTag s={p.status} /> },
    ],
    [],
  );
  return (
    <ListPage<AuthPlan>
      data={rows}
      rowKey={(p) => p.code}
      columns={columns}
      tabs={AP_TABS}
      searchPlaceholder="搜索方案名称、编号、区域…"
      searchText={(p) => `${p.code} ${p.name} ${p.zones} ${p.subjects}`}
      filters={AP_FILTERS}
      addLabel="新增方案"
      addFields={AP_FIELDS}
      onCreate={(v) => {
        const code = nextNo(rows.map((r) => r.code), "AP-2612-", 0, 3);
        const from = v.from || fmtDate(now).slice(0, 10);
        void create(
          { code, name: v.name, zones: v.zones, subjects: v.subjects, window: v.window || "全天候", from, to: v.to || "2027-12-31", status: from <= fmtDate(now).slice(0, 10) ? "生效中" : "待生效", creator: "陈维" },
          { action: "新增授权方案", object: code },
        );
      }}
      editValues={(p) => ({ name: p.name, zones: p.zones, subjects: p.subjects, window: p.window, from: p.from, to: p.to })}
      onUpdate={(p, v) => void update({ ...p, name: v.name, zones: v.zones, subjects: v.subjects, window: v.window || "全天候", from: v.from || p.from, to: v.to || p.to }, { action: "修改授权方案", object: p.code })}
      onDelete={(p) => void remove(p, { action: "删除授权方案", object: p.code })}
      deleteName={(p) => `${p.name}（${p.code}）`}
      deleteGuard={(p) => (p.status === "生效中" ? "生效中的方案请先终止" : undefined)}
      rowActions={(p): RowAction[] => [
        p.status !== "已过期"
          ? { key: "stop", icon: Ban, label: "终止方案", tone: "danger", onClick: () => { void update({ ...p, status: "已过期" }, { action: "终止授权方案", object: p.code }); toast(`已终止 ${p.code}`); } }
          : {
              key: "renew", icon: CalendarPlus, label: "续期 90 天",
              onClick: () => {
                const d = new Date(now.getTime() + 90 * 864e5);
                const to = fmtDate(d).slice(0, 10);
                void update({ ...p, to, status: "生效中" }, { action: "授权方案续期", object: p.code });
                toast(`${p.code} 已续期至 ${to}`);
              },
            },
      ]}
      renderDetail={(p) => ({
        title: p.name,
        subtitle: <span className="flex items-center gap-2"><span className="num">{p.code}</span><StatusTag s={p.status} /></span>,
        body: (
          <Desc
            items={[
              { label: "授权区域", value: p.zones },
              { label: "时间窗口", value: p.window },
              { label: "适用对象", value: p.subjects, span: 2 },
              { label: "生效日期", value: <Mono>{p.from}</Mono> },
              { label: "截止日期", value: <Mono>{p.to}</Mono> },
              { label: "创建人", value: p.creator },
            ]}
          />
        ),
      })}
    />
  );
}

