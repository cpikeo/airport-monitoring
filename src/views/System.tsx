"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Building2,
  ClipboardList,
  Cog,
  KeyRound,
  LockOpen,
  LogIn,
  Power,
  Save,
  Shield,
  ShieldCheck,
  UserRoundCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  DEPT_TREE, PERM_GROUPS, PERM_SEED, ROLES, USER_SEED,
  type LogRec, type PermRec, type UserRec,
} from "../data/mock";
import { ListPage, phoneRule, uniqueRule, type Column, type FilterDef, type FormFieldDef, type RowAction, type TabDef } from "../components/ListPage";
import { DateTime, Mono, StatusTag, TwoLine } from "../components/cells";
import { Avatar, Button, Checkbox, Chip, Desc, Icon, Panel, Tag, TypeTile } from "../components/ui";
import { useApp, useCollection } from "../store";
import { cn } from "../utils/cn";

const DEPT_OPTS = DEPT_TREE[0].children;

/* ============================== Users ============================== */
const US_TABS: TabDef<UserRec>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "on", label: "启用", match: (u) => u.status === "启用" },
  { key: "off", label: "停用", match: (u) => u.status === "停用" },
  { key: "lock", label: "锁定", match: (u) => u.status === "锁定", risk: () => "warn" },
];
const US_FILTERS: FilterDef<UserRec>[] = [
  { kind: "select", key: "dept", label: "所属部门", options: DEPT_OPTS, match: (u, v) => u.dept === v },
  { kind: "select", key: "role", label: "角色", options: ROLES, match: (u, v) => u.role === v },
  { kind: "select", key: "st", label: "状态", options: ["启用", "停用", "锁定"], match: (u, v) => u.status === v },
  { kind: "date", key: "login", label: "登录日期", get: (u) => u.lastLogin },
];
const US_FIELDS: FormFieldDef[] = [
  { key: "name", label: "姓名", required: true },
  { key: "account", label: "登录账号", required: true },
  { key: "dept", label: "所属部门", type: "select", options: DEPT_OPTS },
  { key: "role", label: "角色", type: "select", options: ROLES },
  { key: "phone", label: "手机号" },
];

function userColumns(withDept: boolean): Column<UserRec>[] {
  return [
    { key: "name", title: "用户", width: 190, grow: true, locked: true, card: "title", render: (u) => <div className="flex items-center gap-3"><Avatar name={u.name} size={32} /><TwoLine title={u.name} sub={u.account} subMono /></div> },
    ...(withDept ? [{ key: "dept", title: "所属部门", width: 150, render: (u: UserRec) => u.dept }] : []),
    { key: "role", title: "角色", width: 128, render: (u) => <Chip icon={UserRoundCog}>{u.role}</Chip> },
    { key: "phone", title: "手机号", width: 124, optional: true, render: (u) => <Mono>{u.phone}</Mono> },
    { key: "login", title: "最近登录", width: 164, sort: (a, b) => a.lastLogin.localeCompare(b.lastLogin), render: (u) => <DateTime v={u.lastLogin} /> },
    { key: "status", title: "状态", width: 96, card: "badge", render: (u) => <StatusTag s={u.status} /> },
  ];
}

function useUsers() {
  const { rows, create, update, remove } = useCollection("users");
  const { toast } = useApp();
  const fields = useMemo(
    () =>
      US_FIELDS.map((f) =>
        f.key === "account"
          ? { ...f, lockOnEdit: true, validate: (v: string, all: Record<string, string>) => /^[a-z][a-z0-9_]{2,19}$/.test(v) ? uniqueRule(rows.map((r) => r.account), "账号")(v, all) : "3–20 位小写字母、数字或下划线，字母开头" }
          : f.key === "phone"
            ? { ...f, validate: phoneRule }
            : f,
      ),
    [rows],
  );
  const set = (u: UserRec, status: UserRec["status"], action: string) =>
    update({ ...u, status }, { action, object: u.account, type: status === "启用" ? "操作" : "安全" });
  const crud = {
    addFields: fields,
    onCreate: (v: Record<string, string>) =>
      void create({ account: v.account, name: v.name, dept: v.dept, role: v.role, phone: v.phone || "—", lastLogin: "—", status: "启用" }, { action: "新增用户", object: v.account }),
    editValues: (u: UserRec) => ({ name: u.name, account: u.account, dept: u.dept, role: u.role, phone: u.phone.includes("*") || u.phone === "—" ? "" : u.phone }),
    onUpdate: (u: UserRec, v: Record<string, string>) =>
      void update({ ...u, name: v.name, dept: v.dept, role: v.role, phone: v.phone || u.phone }, { action: "修改用户", object: u.account }),
    onDelete: (u: UserRec) => void remove(u, { action: "删除用户", object: u.account, type: "安全" }),
    deleteName: (u: UserRec) => `${u.name}（${u.account}）`,
    deleteGuard: (u: UserRec) => (u.account === "chenwei" ? "不能删除当前登录账号" : undefined),
  };
  // one stable slot: 解锁 (locked) · 停用 (enabled) · 启用 (disabled)
  const actions = (u: UserRec): RowAction[] => [
    u.status === "锁定"
      ? { key: "unlock", icon: LockOpen, label: "解锁", onClick: () => { void set(u, "启用", "解锁用户"); toast(`已解锁 ${u.name}`); } }
      : u.status === "启用"
        ? { key: "toggle", icon: Power, label: "停用账号", tone: "danger", disabled: u.account === "chenwei", reason: "不能停用当前登录账号", onClick: () => { void set(u, "停用", "停用用户"); toast(`已停用 ${u.name}`); } }
        : { key: "toggle", icon: Power, label: "启用账号", onClick: () => { void set(u, "启用", "启用用户"); toast(`已启用 ${u.name}`); } },
  ];
  return { rows, crud, actions };
}

const userDetail = (u: UserRec) => ({
  title: u.name,
  subtitle: <span className="flex items-center gap-2"><span className="num">{u.account}</span><StatusTag s={u.status} /></span>,
  body: <Desc items={[
    { label: "所属部门", value: u.dept }, { label: "角色", value: u.role },
    { label: "手机号", value: <Mono>{u.phone}</Mono> }, { label: "最近登录", value: <Mono>{u.lastLogin}</Mono> },
  ]} />,
});

export function UsersPage() {
  const { rows, crud, actions } = useUsers();
  const columns = useMemo(() => userColumns(true), []);
  return (
    <ListPage<UserRec>
      data={rows} rowKey={(u) => u.account} columns={columns} tabs={US_TABS}
      searchPlaceholder="搜索姓名、账号、部门…" searchText={(u) => `${u.name} ${u.account} ${u.dept} ${u.role}`}
      filters={US_FILTERS} addLabel="新增用户" {...crud}
      rowActions={actions} renderDetail={userDetail}
    />
  );
}

/* ============================== Departments ============================== */
export function Departments() {
  const { rows, crud: baseCrud, actions } = useUsers();
  const [dept, setDept] = useState<string | null>(null);
  const columns = useMemo(() => userColumns(false), []);
  const ext = useCallback((u: UserRec) => !dept || u.dept === dept, [dept]);
  // 选中部门后，新增成员默认归属该部门
  const crud = useMemo(
    () => ({
      ...baseCrud,
      addFields: baseCrud.addFields.map((f) => (f.key === "dept" && dept ? { ...f, options: [dept, ...DEPT_OPTS.filter((d) => d !== dept)] } : f)),
    }),
    [baseCrud, dept],
  );
  const count = (d: string) => rows.filter((u) => u.dept === d).length;

  const side = (
    <aside className="w-full shrink-0 lg:w-[248px]">
      <Panel title="组织架构" className="lg:h-full" bodyClass="scroll-thin overflow-auto p-2">
        <button
          onClick={() => setDept(null)}
          className={cn("flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px]", !dept ? "bg-brand-50 font-medium text-brand-700" : "text-ink-800 hover:bg-wash")}
        >
          <Icon icon={Building2} size="md" />
          <span className="flex-1">保山机场</span>
          <span className="num text-xs text-ink-500">{rows.length}</span>
        </button>
        <ul className="ml-[18px] mt-0.5 space-y-0.5 border-l border-line pl-2">
          {DEPT_OPTS.map((d) => (
            <li key={d}>
              <button
                onClick={() => setDept(d)}
                className={cn("flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px]", dept === d ? "bg-brand-50 font-medium text-brand-700" : "text-ink-700 hover:bg-wash")}
              >
                <Icon icon={Users} size="md" className={dept === d ? "" : "text-ink-400"} />
                <span className="flex-1 truncate">{d}</span>
                <span className="num text-xs text-ink-500">{count(d)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    </aside>
  );

  return (
    <ListPage<UserRec>
      data={rows} rowKey={(u) => u.account} columns={columns}
      tabs={[{ key: "all", label: dept ? `${dept} · 全部成员` : "全部成员", match: () => true }, { key: "on", label: "启用", match: (u) => u.status === "启用" }, { key: "off", label: "停用 / 锁定", match: (u) => u.status !== "启用" }]}
      side={side} sidePosition="left" externalFilter={ext} unit="名成员"
      searchPlaceholder="搜索成员姓名、账号…" searchText={(u) => `${u.name} ${u.account} ${u.role}`}
      addLabel="新增成员" {...crud}
      rowActions={actions} renderDetail={userDetail}
    />
  );
}

/* ============================== Roles ============================== */
const ROLE_DESC: Record<string, string> = {
  安全总监: "全局安全责任人，拥有全部业务与审批权限",
  值班指挥员: "负责告警核实、派单与现场指挥",
  场务巡检员: "执行巡检任务，查看并上报告警",
  系统管理员: "负责用户、角色与系统配置",
  审计只读: "只读访问业务数据与系统日志",
};
const granted = (r: number, mi: number, pi: number) =>
  r === 0 ? true : r === 1 ? mi <= 1 || (mi === 2 && pi === 0) : r === 2 ? mi === 2 || (mi === 0 && pi === 0) : r === 3 ? mi >= 3 : pi === 0 || mi === 5;

export function Roles() {
  const { toast } = useApp();
  const [cur, setCur] = useState(0);
  const { rows: users } = useCollection("users");
  const { rows: stored, create: createGrant, update: updateGrant } = useCollection("grants");
  const saved = stored.find((g) => g.id === "matrix")?.value;
  const defaults = useMemo(() => {
    const g: Record<string, boolean> = {};
    ROLES.forEach((_, r) => PERM_GROUPS.forEach(([, ps], mi) => ps.forEach((_p, pi) => (g[`${r}:${mi}:${pi}`] = granted(r, mi, pi)))));
    return g;
  }, []);
  const [grants, setGrants] = useState<Record<string, boolean>>(() => ({ ...defaults, ...(saved ?? {}) }));
  const base = useMemo(() => ({ ...defaults, ...(saved ?? {}) }), [defaults, saved]);
  const dirty = Object.keys(grants).some((k) => k.startsWith(`${cur}:`) && grants[k] !== base[k]);
  const members = users.filter((u) => u.role === ROLES[cur]);
  const total = PERM_GROUPS.reduce((s, [, ps]) => s + ps.length, 0);
  const have = Object.entries(grants).filter(([k, v]) => v && k.startsWith(`${cur}:`)).length;
  const locked = cur === 0;

  return (
    <div className="mx-auto grid max-w-[1760px] gap-4 lg:h-full lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <Panel title="角色" extra={<span className="num">{ROLES.length}</span>} bodyClass="scroll-thin overflow-auto p-2">
        <ul className="space-y-0.5">
          {ROLES.map((r, i) => (
            <li key={r}>
              <button
                onClick={() => setCur(i)}
                className={cn("flex w-full items-center gap-3 rounded-md px-2.5 py-2.5 text-left transition-colors", cur === i ? "bg-brand-50" : "hover:bg-wash")}
              >
                <TypeTile icon={i === 0 ? ShieldCheck : UserRoundCog} tone={cur === i ? "brand" : "mute"} />
                <div className="min-w-0 flex-1 leading-[18px]">
                  <div className={cn("font-medium", cur === i && "text-brand-700")}>{r}</div>
                  <div className="num text-xs text-ink-500">{users.filter((u) => u.role === r).length} 名成员</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title={<span className="flex items-center gap-2">{ROLES[cur]}<Tag tone="mute">{locked ? "内置角色" : "自定义"}</Tag></span>}
        bodyClass="flex flex-col"
        extra={<Button
          variant="primary"
          icon={Save}
          disabled={locked || !dirty}
          onClick={() => {
            const value = { ...base, ...Object.fromEntries(Object.entries(grants).filter(([k]) => k.startsWith(`${cur}:`))) };
            const audit = { action: "保存角色权限", object: ROLES[cur], type: "安全" as const };
            void (saved ? updateGrant({ id: "matrix", value }, audit) : createGrant({ id: "matrix", value }, audit));
            toast(`已保存「${ROLES[cur]}」权限配置`);
          }}
        >
          保存配置
        </Button>}
      >
        <div className="shrink-0 border-b border-line px-4 py-2.5 text-[13px] text-ink-600">
          {ROLE_DESC[ROLES[cur]]} · 已授权 <b className="num text-ink-900">{have}</b> / {total} 项
          {locked && <span className="ml-2 text-ink-400">（内置全权限角色不可编辑）</span>}
          {dirty && <span className="ml-2 text-warn">· 有未保存的修改</span>}
        </div>
        <div className="scroll-thin min-h-0 flex-1 divide-y divide-line overflow-auto">
          {PERM_GROUPS.map(([mod, ps], mi) => {
            const all = ps.every((_, pi) => grants[`${cur}:${mi}:${pi}`]);
            return (
              <div key={mod} className="grid gap-3 px-4 py-3.5 md:grid-cols-[168px_minmax(0,1fr)]">
                <Checkbox
                  label={<span className="font-medium text-ink-900">{mod}</span>}
                  checked={all}
                  disabled={locked}
                  onChange={(v) => setGrants((g) => { const n = { ...g }; ps.forEach((_, pi) => (n[`${cur}:${mi}:${pi}`] = v)); return n; })}
                />
                <div className="flex flex-wrap gap-x-6 gap-y-2.5">
                  {ps.map((p, pi) => (
                    <Checkbox key={p} label={p} disabled={locked} checked={!!grants[`${cur}:${mi}:${pi}`]} onChange={(v) => setGrants((g) => ({ ...g, [`${cur}:${mi}:${pi}`]: v }))} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="shrink-0 border-t border-line px-4 py-3">
          <div className="mb-2 text-xs font-medium text-ink-500">角色成员 · {members.length}</div>
          <div className="flex flex-wrap gap-2">
            {members.length ? members.map((m) => (
              <span key={m.account} className="inline-flex h-7 items-center gap-2 rounded-md border border-line bg-paper-2 pl-1 pr-2.5 text-xs"><Avatar name={m.name} size={20} />{m.name}</span>
            )) : <span className="text-xs text-ink-400">暂无成员</span>}
          </div>
        </div>
      </Panel>
    </div>
  );
}

/* ============================== Permissions ============================== */
const PM_TABS: TabDef<PermRec>[] = [
  { key: "all", label: "全部", match: () => true },
  { key: "menu", label: "菜单权限", match: (p) => p.type === "菜单" },
  { key: "op", label: "操作权限", match: (p) => p.type === "操作" },
  { key: "data", label: "数据权限", match: (p) => p.type === "数据" },
];
const PM_FILTERS: FilterDef<PermRec>[] = [
  { kind: "select", key: "mod", label: "所属模块", options: PERM_GROUPS.map((g) => g[0]), match: (p, v) => p.module === v },
  { kind: "select", key: "type", label: "权限类型", options: ["菜单", "操作", "数据"], match: (p, v) => p.type === v },
];

export function Permissions() {
  const columns: Column<PermRec>[] = useMemo(
    () => [
      { key: "name", title: "权限", width: 230, locked: true, card: "title", render: (p) => <div className="flex items-center gap-3"><TypeTile icon={KeyRound} /><TwoLine title={p.name} sub={p.code} subMono /></div> },
      { key: "module", title: "所属模块", width: 150, render: (p) => p.module },
      { key: "type", title: "类型", width: 104, card: "badge", render: (p) => <Chip>{p.type}权限</Chip> },
      { key: "desc", title: "说明", width: 240, grow: true, optional: true, render: (p) => <span className="text-ink-600">{p.desc}</span> },
      { key: "roles", title: "关联角色", width: 104, align: "right", sort: (a, b) => a.roles - b.roles, render: (p) => <span className="num">{p.roles}</span> },
    ],
    [],
  );
  return (
    <ListPage<PermRec>
      data={PERM_SEED} rowKey={(p) => p.code + p.name} columns={columns} tabs={PM_TABS}
      searchPlaceholder="搜索权限名称、标识…" searchText={(p) => `${p.name} ${p.code} ${p.module}`}
      filters={PM_FILTERS} unit="项权限"
      renderDetail={(p) => ({
        title: p.name, subtitle: <span className="num">{p.code}</span>,
        body: <Desc items={[{ label: "所属模块", value: p.module }, { label: "权限类型", value: `${p.type}权限` }, { label: "说明", value: p.desc, span: 2 }, { label: "关联角色数", value: <Mono>{p.roles}</Mono>, span: 2 }]} />,
      })}
    />
  );
}

/* ============================== Logs ============================== */
const LOG_ICON: Record<string, LucideIcon> = { 登录: LogIn, 操作: ClipboardList, 系统: Cog, 安全: Shield };
const LG_TABS: TabDef<LogRec>[] = [
  { key: "all", label: "全部", match: () => true },
  ...(["登录", "操作", "系统", "安全"] as const).map((t) => ({ key: t, label: `${t}日志`, match: (l: LogRec) => l.type === t })),
];
const LG_FILTERS: FilterDef<LogRec>[] = [
  { kind: "select", key: "res", label: "执行结果", options: ["成功", "失败"], match: (l, v) => l.result === v },
  { kind: "select", key: "user", label: "操作用户", options: ["system", ...USER_SEED.slice(0, 12).map((u) => u.account)], match: (l, v) => l.user === v },
  { kind: "date", key: "time", label: "发生时间", get: (l) => l.time },
  { kind: "check", key: "fail", label: "仅看失败", match: (l) => l.result === "失败" },
];

export function Logs() {
  const { rows } = useCollection("logs");
  const columns: Column<LogRec>[] = useMemo(
    () => [
      { key: "time", title: "时间", width: 164, locked: true, sort: (a, b) => a.time.localeCompare(b.time), render: (l) => <DateTime v={l.time} /> },
      { key: "user", title: "用户", width: 120, render: (l) => <Mono>{l.user}</Mono> },
      { key: "type", title: "类型", width: 100, card: "badge", render: (l) => <Chip icon={LOG_ICON[l.type]}>{l.type}</Chip> },
      { key: "action", title: "动作", width: 160, grow: true, card: "title", render: (l) => <span className="font-medium">{l.action}</span> },
      { key: "object", title: "对象", width: 190, render: (l) => <Mono>{l.object}</Mono> },
      { key: "ip", title: "IP 地址", width: 130, optional: true, render: (l) => <Mono>{l.ip}</Mono> },
      { key: "result", title: "结果", width: 92, render: (l) => <StatusTag s={l.result} /> },
    ],
    [],
  );
  return (
    <ListPage<LogRec>
      data={rows} rowKey={(l) => String(l.id)} columns={columns} tabs={LG_TABS}
      searchPlaceholder="搜索用户、动作、对象、IP…" searchText={(l) => `${l.user} ${l.action} ${l.object} ${l.ip}`}
      filters={LG_FILTERS} unit="条日志"
    />
  );
}
