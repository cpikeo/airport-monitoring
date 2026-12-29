import { useState } from "react";
import { Download, KeyRound, Power, Upload, FileDown, History } from "lucide-react";
import { ListPage } from "../components/ListPage";
import { FormDialog, MiniTable, type DialogSpec } from "../components/forms";
import { Mono, StatusTag, TwoLine } from "../components/cells";
import { Button, Desc, Input, Panel, SectionTitle, Select, Tag } from "../components/ui";
import { useApp } from "../store";
import { Pills } from "../components/Pills";
import { downloadCsv, parseCsv } from "../lib/csv";
import { PERMISSIONS, grantState, type Holiday, type LoginLog, type Log, type PermDef, type Role } from "@/domain/model";

const t = (s?: string) => (s ? s.replace("T", " ") : "—");
const GROUPS = [...new Set(PERMISSIONS.map((p) => p.group))];

export function Roles() {
  const { data, op, has } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const manage = has("role-manage");
  const users = (r: Role) => data.users.filter((u) => u.roles.includes(r.code));
  const form = (r?: Role): DialogSpec => ({
    title: r ? `编辑角色 ${r.name}` : "新增角色",
    width: 760,
    initial: r ?? { rights: [], order: "20" },
    fields: [
      { key: "name", label: "角色名称", required: true },
      { key: "code", label: "角色编码", required: true, disabled: !!r },
      { key: "order", label: "显示顺序", type: "number", required: true },
      { key: "note", label: "角色说明", wide: true },
      ...(r?.code === "admin" ? [] : [{ key: "rights", label: "功能权限", type: "checks" as const, options: PERMISSIONS.filter((p) => !p.adminOnly).map((p) => ({ value: p.code, label: `${p.group}·${p.name}` })) }]),
    ],
    onSubmit: (v) =>
      new Promise((resolve) => {
        const before = new Set(r?.rights ?? []);
        const after: string[] = v.rights ?? [];
        const added = after.filter((x) => !before.has(x));
        const removed = [...before].filter((x) => !after.includes(x) && !PERMISSIONS.find((p) => p.code === x)?.adminOnly);
        const name = (c: string) => PERMISSIONS.find((p) => p.code === c)?.name ?? c;
        const save = async () => (await op("role.save", { isNew: !r, value: v }, "角色已保存")) !== false;
        if (r && r.code !== "admin" && (added.length || removed.length)) {
          resolve(true);
          setTimeout(() => setDlg({ title: "确认权限变更", note: <>新增 {added.length} 项：{added.map(name).join("、") || "无"}<br />移除 {removed.length} 项：{removed.map(name).join("、") || "无"}<br />关联账号须重新登录。</>, onSubmit: save }));
        } else void save().then(resolve);
      }),
  });
  return (
    <>
      <ListPage<Role>
        data={data.roles}
        rowKey={(r) => r.code}
        searchPlaceholder="角色名称或编码…"
        searchText={(r) => `${r.name} ${r.code}`}
        addLabel={manage ? "新增角色" : undefined}
        onAdd={() => setDlg(form())}
        columns={[
          { key: "name", title: "角色名称", width: 160, grow: true, locked: true, card: "title", render: (r) => <TwoLine title={r.name} sub={r.note} /> },
          { key: "code", title: "角色编码", width: 140, render: (r) => <Mono>{r.code}</Mono> },
          { key: "type", title: "类型", width: 80, render: (r) => <Tag tone={r.preset ? "info" : "mute"}>{r.preset ? "预置" : "自定义"}</Tag> },
          { key: "n", title: "权限数", width: 80, render: (r) => <Mono>{r.rights.length}</Mono> },
          { key: "u", title: "关联账号", width: 80, render: (r) => <Mono>{users(r).length}</Mono> },
          { key: "st", title: "状态", width: 80, card: "badge", render: (r) => <StatusTag s={r.enabled ? "启用" : "停用"} /> },
          { key: "o", title: "显示顺序", width: 80, sort: (a, b) => a.order - b.order, render: (r) => <Mono>{r.order}</Mono> },
        ]}
        filters={[
          { kind: "select", key: "p", label: "角色类型", options: ["预置", "自定义"], match: (r, v) => r.preset === (v === "预置") },
          { kind: "select", key: "s", label: "角色状态", options: ["启用", "停用"], match: (r, v) => r.enabled === (v === "启用") },
        ]}
        rowActions={(r) => [
          { key: "en", icon: Power, label: r.enabled ? "停用" : "启用", disabled: !manage || r.code === "admin", reason: "不可操作", onClick: () => setDlg({ title: `${r.enabled ? "停用" : "启用"}角色 ${r.name}`, note: "关联账号须重新登录。", onSubmit: async () => (await op("role.enable", { code: r.code, enabled: !r.enabled }, "操作完成")) !== false }) },
        ]}
        renderDetail={(r, close) => ({
          title: r.name,
          subtitle: <span className="num">{r.code}</span>,
          width: 640,
          body: (
            <>
              <Desc items={[{ label: "类型", value: r.preset ? "预置" : "自定义" }, { label: "状态", value: r.enabled ? "启用" : "停用" }, { label: "角色说明", value: r.note || "—", span: 2 }]} />
              <SectionTitle>功能权限（{r.rights.length}）</SectionTitle>
              {GROUPS.map((g) => {
                const list = PERMISSIONS.filter((p) => p.group === g && r.rights.includes(p.code));
                return list.length ? <div key={g} className="mb-2"><div className="mb-1 text-xs text-ink-500">{g}</div><div className="flex flex-wrap gap-1.5">{list.map((p) => <Tag key={p.code}>{p.name}</Tag>)}</div></div> : null;
              })}
              <SectionTitle>关联账号</SectionTitle>
              <MiniTable head={["账号", "姓名", "状态"]} rows={users(r).map((u) => [u.account, u.name, u.enabled ? "启用" : "禁用"])} />
              <SectionTitle>操作记录</SectionTitle>
              <MiniTable head={["时间", "操作", "操作人"]} rows={data.logs.filter((l) => l.module === "角色" && l.object === r.name).map((l) => [t(l.time), l.action, l.user])} />
            </>
          ),
          footer: manage ? (
            <>
              <Button variant="danger" disabled={r.preset} title={r.preset ? "预置角色不可删除" : undefined} onClick={() => { close(); setDlg({ title: `删除角色 ${r.name}`, danger: true, onSubmit: async () => (await op("role.delete", { code: r.code }, "已删除")) !== false }); }}>删除</Button>
              <Button variant="primary" onClick={() => { close(); setDlg(form(r)); }}>编辑</Button>
            </>
          ) : undefined,
        })}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}

export function Permissions() {
  const { data, op, has } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const roles = (p: PermDef) => data.roles.filter((r) => r.enabled && r.rights.includes(p.code));
  const accounts = (p: PermDef) => data.users.filter((u) => u.enabled && (u.extra?.includes(p.code) || u.roles.some((c) => roles(p).some((r) => r.code === c))));
  const assign = (p: PermDef) =>
    setDlg({
      title: `分配权限 · ${p.name}`,
      initial: { roles: data.roles.filter((r) => r.code !== "admin" && r.rights.includes(p.code)).map((r) => r.code) },
      fields: [{ key: "roles", label: "按角色勾选", type: "checks", options: data.roles.filter((r) => r.code !== "admin").map((r) => ({ value: r.code, label: r.name })) }],
      submitLabel: "预览影响账号",
      onSubmit: (v) => {
        const affected = data.users.filter((u) => data.roles.some((r) => u.roles.includes(r.code) && r.code !== "admin" && r.rights.includes(p.code) !== v.roles.includes(r.code)));
        setTimeout(() => setDlg({ title: "确认保存权限分配", note: <>受影响账号 {affected.length} 个：{affected.map((u) => u.name).join("、") || "无"}。受影响账号须重新登录。</>, onSubmit: async () => (await op("permission.assign", { code: p.code, roles: v.roles }, "权限已分配")) !== false }));
        return true;
      },
    });
  return (
    <>
      <ListPage<PermDef>
        data={PERMISSIONS}
        rowKey={(p) => p.code}
        searchPlaceholder="权限名称或编码…"
        searchText={(p) => `${p.name} ${p.code}`}
        columns={[
          { key: "name", title: "权限名称", width: 180, grow: true, locked: true, card: "title", render: (p) => <TwoLine title={p.name} sub={p.desc} /> },
          { key: "code", title: "权限编码", width: 170, render: (p) => <Mono>{p.code}</Mono> },
          { key: "g", title: "业务分类", width: 110, render: (p) => p.group },
          { key: "scope", title: "分配范围", width: 130, render: (p) => <Tag tone={p.adminOnly ? "warn" : "mute"}>{p.adminOnly ? "系统管理员专属" : "可分配给角色"}</Tag> },
          { key: "r", title: "启用角色", width: 90, render: (p) => <Mono>{roles(p).length}</Mono> },
          { key: "a", title: "生效账号", width: 90, render: (p) => <Mono>{accounts(p).length}</Mono> },
        ]}
        filters={[
          { kind: "select", key: "g", label: "业务分类", options: GROUPS, match: (p, v) => p.group === v },
          { kind: "select", key: "s", label: "分配范围", options: ["系统管理员专属", "可分配给角色"], match: (p, v) => !!p.adminOnly === (v === "系统管理员专属") },
        ]}
        rowActions={(p) => [{ key: "as", icon: KeyRound, label: "分配权限", disabled: !has("permission-assign") || !!p.adminOnly, reason: p.adminOnly ? "管理员专属" : "仅管理员可分配", onClick: () => assign(p) }]}
        renderDetail={(p) => ({
          title: p.name,
          subtitle: <span className="num">{p.code}</span>,
          body: (
            <>
              <Desc items={[{ label: "功能说明", value: p.desc, span: 2 }, { label: "同时获得的权限", value: p.implies?.map((c) => PERMISSIONS.find((x) => x.code === c)?.name).join("、") || "无" }, { label: "分配范围", value: p.adminOnly ? "系统管理员专属" : "可分配给角色" }]} />
              <SectionTitle>授权角色</SectionTitle>
              <MiniTable head={["角色", "编码"]} rows={roles(p).map((r) => [r.name, r.code])} />
              <SectionTitle>关联账号</SectionTitle>
              <MiniTable head={["账号", "姓名"]} rows={accounts(p).map((u) => [u.account, u.name])} />
              <SectionTitle>变更记录</SectionTitle>
              <MiniTable head={["时间", "操作", "对象", "操作人"]} rows={data.logs.filter((l) => l.module === "权限" && l.object.endsWith(p.name)).map((l) => [t(l.time), l.action, l.object, l.user])} />
            </>
          ),
        })}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}

const MODULES = ["跑道进出管理", "场务巡检管理", "人员", "用户", "部门", "角色", "权限", "工牌", "车载终端", "车辆", "授权方案", "节假日", "告警管理", "系统日志"];
export function Logs() {
  const { data, op, refresh, toast } = useApp();
  const [kind, setKind] = useState<"op" | "login">("op");
  const [q, setQ] = useState({ kw: "", module: "全部模块", result: "全部结果", from: "", to: "" });
  const [open, setOpen] = useState<Log | LoginLog | null>(null);
  const [page, setPage] = useState(1);
  const rows: (Log | LoginLog)[] = (kind === "op" ? data.logs : data.loginLogs).filter((l) => {
    const day = l.time.slice(0, 10);
    return (!q.kw || Object.values(l).join(" ").toLowerCase().includes(q.kw.toLowerCase())) && (kind === "login" || q.module === "全部模块" || (l as Log).module === q.module) && (q.result === "全部结果" || l.result === q.result) && (!q.from || day >= q.from) && (!q.to || day <= q.to);
  });
  const pages = Math.max(1, Math.ceil(rows.length / 15));
  const cur = Math.min(page, pages);
  const head = kind === "op" ? ["操作时间", "业务模块", "操作", "操作人", "业务对象", "结果", "说明"] : ["登录时间", "账号", "姓名", "结果", "结束时间", "说明", "客户端"];
  const cells = (l: Log | LoginLog) => kind === "op" ? [(l as Log).time, (l as Log).module, (l as Log).action, (l as Log).user, (l as Log).object, l.result, l.note] : [(l as LoginLog).time, (l as LoginLog).account, (l as LoginLog).name, l.result, (l as LoginLog).ended, l.note, (l as LoginLog).client];
  const set = (p: Partial<typeof q>) => { setQ({ ...q, ...p }); setPage(1); };
  return (
    <Panel title="系统日志" extra={<Pills value={kind} onChange={(v) => { setKind(v as "op" | "login"); setPage(1); }} items={[["op", "操作日志"], ["login", "登录日志"]]} />}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Input className="!w-52" placeholder="关键词" value={q.kw} onChange={(e) => set({ kw: e.target.value })} />
        {kind === "op" && <Select options={["全部模块", ...MODULES]} value={q.module} onChange={(v) => set({ module: v })} />}
        <Select options={["全部结果", "成功", "失败"]} value={q.result} onChange={(v) => set({ result: v })} />
        <Input type="date" aria-label="开始日期" className="!w-36" value={q.from} onChange={(e) => set({ from: e.target.value })} />
        <Input type="date" aria-label="结束日期" className="!w-36" value={q.to} onChange={(e) => set({ to: e.target.value })} />
        <Button onClick={() => set({ kw: "", module: "全部模块", result: "全部结果", from: "", to: "" })}>重置</Button>
        <Button onClick={() => void refresh().then(() => toast("已刷新"))}>刷新</Button>
        <Button className="ml-auto" icon={Download} variant="primary" onClick={() => { downloadCsv(`${kind === "op" ? "操作" : "登录"}日志.csv`, [head, ...rows.map((l) => cells(l).map((x) => t(x)))]); void op("log.export", { count: rows.length }); }}>导出筛选结果（{rows.length}）</Button>
      </div>
      <div className="scroll-thin overflow-auto">
        <table className="w-full min-w-[860px] text-left text-[13px]">
          <thead className="bg-thead text-ink-700"><tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {rows.slice((cur - 1) * 15, cur * 15).map((l) => (
              <tr key={l.id} tabIndex={0} onClick={() => setOpen(l)} onKeyDown={(e) => e.key === "Enter" && setOpen(l)} className="cursor-pointer border-t border-line hover:bg-paper-2">
                {cells(l).map((c, i) => <td key={i} className="max-w-[260px] truncate px-3 py-2">{head[i] === "结果" ? <StatusTag s={c} /> : t(c)}</td>)}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="py-10 text-center text-ink-400">没有符合条件的日志</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-2 text-xs text-ink-500">
        共 {rows.length} 条 · {cur}/{pages}
        <Button size="sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>上一页</Button>
        <Button size="sm" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>下一页</Button>
      </div>
      <FormDialog spec={open ? { title: "日志详情", submitLabel: "关闭", width: 560, note: <Desc items={head.map((h, i) => ({ label: h, value: t(cells(open)[i]), span: 2 as const }))} />, onSubmit: () => true } : null} onClose={() => setOpen(null)} />
    </Panel>
  );
}

const TYPES = ["国家节假日", "调休补班", "机场自定义"] as const;
const TONE: Record<string, string> = { 国家节假日: "#a8382d", 调休补班: "#8a5a12", 机场自定义: "#1f5bb5" };
const days = (h: Holiday) => Math.round((Date.parse(h.to) - Date.parse(h.from)) / 86400000) + 1;
export function Holidays() {
  const { data, op, has, fmtNow, toast } = useApp();
  const [year, setYear] = useState(Number(fmtNow.slice(0, 4)));
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const edit = has("holiday-edit");
  const items = data.holidays.filter((h) => h.year === year).sort((a, b) => a.from.localeCompare(b.from));
  const byDay = new Map<string, Holiday>();
  items.forEach((h) => { for (let d = Date.parse(h.from); d <= Date.parse(h.to); d += 86400000) byDay.set(new Date(d).toISOString().slice(0, 10), h); });
  const count = (type: string) => [...byDay.values()].filter((h) => h.type === type).length;
  const total = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  const stale = items.some((h) => h.state === "草稿" && Date.parse(fmtNow.slice(0, 10)) - Date.parse(h.at.slice(0, 10)) > 30 * 86400000);
  const form = (h?: Holiday, from = "", to = ""): DialogSpec => ({
    title: h ? `编辑 ${h.name}` : "新增特殊日期",
    initial: h ?? { from, to, type: TYPES[2], source: "机场内部安排" },
    fields: [
      { key: "name", label: "配置名称", required: true },
      { key: "type", label: "日期类型", type: "select", options: [...TYPES], required: true },
      { key: "source", label: "数据来源", type: "select", options: ["正式放假通知", "机场内部安排", "历史迁移"], required: true },
      { key: "from", label: "开始日期", type: "date", required: true },
      { key: "to", label: "结束日期", type: "date", required: true },
      { key: "basis", label: "配置依据" },
      { key: "note", label: "备注", type: "textarea" },
    ],
    onSubmit: async (v) => { const ok = (await op("holiday.save", { value: v }, "已保存为草稿")) !== false; if (ok) setPicked([]); return ok; },
  });
  const header = ["配置名称", "日期类型", "数据来源", "开始日期", "结束日期", "配置依据", "备注"];
  const importFile = async (file?: File) => {
    if (!file) return;
    const [h, ...rows] = parseCsv(await file.text());
    if (h?.join() !== header.join()) return toast("模板表头不匹配，请使用下载的模板", "danger");
    await op("holiday.save", { rows: rows.map(([name, type, source, from, to, basis, note]) => ({ name, type, source, from, to, basis, note })) }, `已导入 ${rows.length} 条`);
  };
  const impact = () => data.grants.filter((g) => ["有效", "未生效"].includes(grantState(g, fmtNow.slice(0, 16).replace(" ", "T"))) && g.end >= `${year}-01-01` && g.start <= `${year}-12-31T23:59`);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select options={[year - 1, year, year + 1].map(String)} value={String(year)} onChange={(v) => { setYear(Number(v)); setPicked([]); }} />
        <div className="flex flex-wrap gap-4 px-2 text-xs text-ink-500">
          {[["年度总天数", total], ["国家节假日", count(TYPES[0])], ["调休补班", count(TYPES[1])], ["机场自定义", count(TYPES[2])], ["节假日合计", count(TYPES[0]) + count(TYPES[2])]].map(([l, v]) => <span key={l as string}>{l} <b className="num text-base text-ink-900">{v}</b></span>)}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button icon={FileDown} onClick={() => downloadCsv("节假日导入模板.csv", [header])}>下载模板</Button>
          {edit && <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 text-[13px]"><Upload size={15} />批量导入<input type="file" accept=".csv" className="sr-only" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }} /></label>}
          <Button icon={Download} onClick={() => downloadCsv(`${year}节假日.csv`, [header, ...items.map((h) => [h.name, h.type, h.source, h.from, h.to, h.basis, h.note])])}>导出配置</Button>
          {edit && <Button onClick={() => setDlg(form(undefined, picked[0] ?? `${year}-01-01`, picked[picked.length - 1] ?? picked[0] ?? `${year}-01-01`))}>{picked.length ? `设置所选 ${picked.length} 天` : items.length ? "新增特殊日期" : "年度初始化 / 创建草稿"}</Button>}
          {has("holiday-publish") && <Button variant="primary" onClick={() => setDlg({ title: `发布 ${year} 年度日历`, note: <>授权影响分析：该年度内有 {impact().length} 条有效/待生效授权（涉及设备 {new Set(impact().map((g) => g.no)).size} 台）。发布不会自动撤销授权。</>, fields: [{ key: "note", label: "发布说明", type: "textarea", required: true }], onSubmit: async (v) => (await op("holiday.publish", { year, note: v.note }, "已发布")) !== false })}>发布</Button>}
        </div>
      </div>
      {stale && <div role="alert" className="rounded-md border border-warn-dot/40 bg-warn-bg px-3 py-2 text-xs text-warn">存在超过 30 天未发布的草稿。</div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 min-[1760px]:grid-cols-6">
        {Array.from({ length: 12 }, (_, m) => {
          const first = new Date(Date.UTC(year, m, 1)).getUTCDay();
          const n = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
          return (
            <Panel key={m} title={`${m + 1} 月`} bodyClass="p-2">
              <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
                {"日一二三四五六".split("").map((w) => <span key={w} className="text-ink-400">{w}</span>)}
                {Array.from({ length: first }, (_, i) => <span key={`e${i}`} />)}
                {Array.from({ length: n }, (_, i) => {
                  const key = `${year}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                  const h = byDay.get(key);
                  return <button key={key} type="button" disabled={!edit} title={h ? `${h.name}（${h.type}）` : undefined} onClick={() => (h ? setDlg(form(h)) : setPicked((p) => (p.includes(key) ? p.filter((x) => x !== key) : [...p, key].sort())))} className={`num rounded py-0.5 ${picked.includes(key) ? "ring-1 ring-brand-600" : ""}`} style={h ? { background: TONE[h.type], color: "#fff" } : undefined}>{i + 1}</button>;
                })}
              </div>
            </Panel>
          );
        })}
      </div>
      <ListPage<Holiday>
        data={items}
        rowKey={(h) => h.id}
        searchPlaceholder="配置名称…"
        searchText={(h) => h.name}
        columns={[
          { key: "name", title: "配置名称", width: 150, grow: true, card: "title", render: (h) => h.name },
          { key: "year", title: "年度", width: 70, render: (h) => h.year },
          { key: "type", title: "日期类型", width: 110, render: (h) => h.type },
          { key: "from", title: "开始日期", width: 110, render: (h) => <Mono>{h.from}</Mono> },
          { key: "to", title: "结束日期", width: 110, render: (h) => <Mono>{h.to}</Mono> },
          { key: "n", title: "天数", width: 60, render: (h) => <Mono>{days(h)}</Mono> },
          { key: "src", title: "数据来源", width: 120, render: (h) => h.source },
          { key: "st", title: "状态", width: 80, card: "badge", render: (h) => <StatusTag s={h.state} /> },
          { key: "by", title: "更新人员", width: 100, render: (h) => h.by },
          { key: "at", title: "更新时间", width: 140, render: (h) => <Mono>{t(h.at)}</Mono> },
        ]}
        filters={[
          { kind: "select", key: "t", label: "日期类型", options: [...TYPES], match: (h, v) => h.type === v },
          { kind: "select", key: "s", label: "数据来源", options: ["正式放假通知", "机场内部安排", "历史迁移"], match: (h, v) => h.source === v },
          { kind: "select", key: "st", label: "配置状态", options: ["草稿", "已发布"], match: (h, v) => h.state === v },
          { kind: "date", key: "d", label: "日期范围", get: (h) => h.from },
        ]}
        onDelete={edit ? (h) => setDlg({ title: `删除 ${h.name}`, danger: true, fields: [{ key: "reason", label: "删除原因", type: "textarea", required: true }], onSubmit: async (v) => (await op("holiday.delete", { id: h.id, reason: v.reason }, "已删除")) !== false }) : undefined}
        deleteName={(h) => h.name}
      />
      <Panel title="历史版本" bodyClass="p-3" extra={<History size={14} />}>
        <MiniTable head={["版本", "状态", "发布人员", "发布时间", "生效时间", "发布说明", "同步状态", "与当前差异", "操作"]} rows={data.holidayVersions.filter((v) => v.year === year).map((v) => {
          const sig = (h: Holiday) => `${h.name}|${h.from}|${h.to}|${h.type}`;
          const now = new Set(items.map(sig)), then = new Set(v.items.map(sig));
          return [`V${v.version}`, v.state, v.by, t(v.at), t(v.at), v.note, "已同步（模拟）", `+${[...now].filter((x) => !then.has(x)).length} / -${[...then].filter((x) => !now.has(x)).length}`, edit ? <Button key="r" size="sm" onClick={() => setDlg({ title: `恢复 V${v.version} 为草稿`, onSubmit: async () => (await op("holiday.restore", { id: v.id }, "已恢复为草稿")) !== false })}>恢复为草稿</Button> : "—"];
        })} />
      </Panel>
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </div>
  );
}
