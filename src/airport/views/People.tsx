import { useState } from "react";
import { Building2, KeyRound, LogOut, UserCheck, UserMinus, UserPlus, UserRound, Power, UserCog, ChevronRight, Plus } from "lucide-react";
import { ListPage } from "../components/ListPage";
import { FormDialog, MiniTable, secretDialog, type DialogSpec } from "../components/forms";
import { DateTime, Mono, StatusTag, TwoLine } from "../components/cells";
import { Button, Desc, Input, Panel, SectionTitle, Select, Tag, Avatar } from "../components/ui";
import { useApp } from "../store";
import { access, type Dept, type Person, type User } from "@/domain/model";

const t = (s?: string) => (s ? s.replace("T", " ") : "—");
type Secret = { account: string; password: string };
const isSecret = (r: unknown): r is Secret => !!r && typeof r === "object" && "password" in r;

export function Personnel() {
  const { data, op, has, toast, fmtNow } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const edit = has("person-edit");
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const badge = (p: Person) => data.badges.find((b) => b.bind === p.id);
  const user = (p: Person) => data.users.find((u) => u.personId === p.id);
  const depts = data.depts.filter((d) => d.enabled && d.kind === "部门").map((d) => d.name);
  const after = (r: unknown) => {
    if (r === false) return false;
    if (isSecret(r)) setTimeout(() => setDlg(secretDialog(r.account, r.password)));
    else if (r && typeof r === "object" && "notice" in r) toast(String((r as { notice: string }).notice), "info");
    return true;
  };
  const form = (p?: Person): DialogSpec => ({
    title: p ? `编辑人员 ${p.name}` : "新增人员",
    initial: p ?? {},
    fields: [
      { key: "name", label: "姓名", required: true },
      { key: "empNo", label: "工号", required: true },
      { key: "phone", label: "联系电话", required: true },
      { key: "dept", label: "所属部门", type: "select", options: depts, required: true },
      { key: "position", label: "岗位", required: true },
      ...(p ? [] : [{ key: "withAccount", label: "系统账号", type: "check" as const, placeholder: "同时创建系统账号" }, { key: "account", label: "系统用户名", required: true, show: (v: Record<string, unknown>) => !!v.withAccount }]),
      { key: "note", label: "备注", type: "textarea" },
    ],
    onSubmit: async (v) => after(await op("person.save", { isNew: !p, value: { ...v, id: p?.id, account: v.withAccount ? v.account : "" } }, "人员档案已保存")),
  });
  const open = (p: Person) => setDlg({ title: `开通账号 · ${p.name}`, note: "生成一次性初始密码（24 小时有效）。", fields: [{ key: "account", label: "系统用户名", required: true }], onSubmit: async (v) => after(await op("person.account", { id: p.id, account: v.account }, "账号已开通")) });
  const leave = (p: Person) => setDlg({ title: `办理离职 · ${p.name}`, danger: true, note: "将解绑工牌、撤销授权、禁用账号并结束会话。", onSubmit: async () => (await op("person.leave", { id: p.id }, "已办理离职")) !== false });

  return (
    <>
      <ListPage<Person>
        data={data.persons}
        rowKey={(p) => p.id}
        searchPlaceholder="姓名、工号、电话、岗位…"
        searchText={(p) => `${p.name} ${p.empNo} ${p.phone} ${p.position}`}
        addLabel={edit ? "新增人员" : undefined}
        onAdd={() => setDlg(form())}
        columns={[
          { key: "name", title: "姓名", width: 140, grow: true, locked: true, card: "title", render: (p) => <div className="flex items-center gap-2.5"><Avatar name={p.name.slice(0, 1)} /><span className="font-medium">{p.name}</span></div> },
          { key: "no", title: "工号", width: 110, sort: (a, b) => a.empNo.localeCompare(b.empNo), render: (p) => <Mono>{p.empNo}</Mono> },
          { key: "phone", title: "联系电话", width: 120, render: (p) => <Mono>{p.phone}</Mono> },
          { key: "dept", title: "所属部门", width: 130, render: (p) => p.dept },
          { key: "pos", title: "岗位", width: 110, render: (p) => p.position },
          { key: "st", title: "人员状态", width: 90, card: "badge", render: (p) => <StatusTag s={p.status} /> },
          { key: "badge", title: "工牌编号", width: 110, render: (p) => <Mono>{badge(p)?.no ?? "—"}</Mono> },
          { key: "user", title: "系统用户名", width: 110, render: (p) => <Mono>{user(p)?.account ?? "—"}</Mono> },
          { key: "has", title: "账号开通", width: 90, render: (p) => <Tag tone={user(p) ? "ok" : "mute"}>{user(p) ? "已开通" : "未开通"}</Tag> },
          { key: "c", title: "创建时间", width: 150, optional: true, render: (p) => <DateTime v={t(p.created)} minute /> },
        ]}
        tabs={[{ key: "all", label: "全部", match: () => true }, { key: "on", label: "在职", match: (p) => p.status === "在职" }, { key: "off", label: "离职", match: (p) => p.status === "离职" }]}
        filters={[
          { kind: "select", key: "pos", label: "岗位", options: [...new Set(data.persons.map((p) => p.position))], match: (p, v) => p.position === v },
          { kind: "select", key: "b", label: "工牌绑定状态", options: ["已绑定", "未绑定"], match: (p, v) => !!badge(p) === (v === "已绑定") },
          { kind: "select", key: "u", label: "账号开通状态", options: ["已开通", "未开通"], match: (p, v) => !!user(p) === (v === "已开通") },
        ]}
        rowActions={(p) => [
          { key: "acc", icon: UserPlus, label: "创建账号", disabled: !edit || !!user(p) || p.status !== "在职", reason: user(p) ? "已开通账号" : "不可开通", onClick: () => open(p) },
          p.status === "在职"
            ? { key: "lv", icon: UserMinus, label: "办理离职", disabled: !edit, reason: "没有维护权限", onClick: () => leave(p) }
            : { key: "lv", icon: UserCheck, label: "恢复在职", disabled: !edit, reason: "没有维护权限", onClick: () => void op("person.restore", { id: p.id }, "已恢复在职") },
        ]}
        renderDetail={(p, close) => {
          const b = badge(p), u = user(p);
          return {
            title: p.name,
            subtitle: <span className="num">{p.empNo}</span>,
            width: 640,
            body: (
              <>
                <Desc items={[{ label: "联系电话", value: p.phone }, { label: "人员状态", value: <StatusTag s={p.status} /> }, { label: "所属部门", value: p.dept }, { label: "岗位", value: p.position }, { label: "备注", value: p.note || "—", span: 2 }]} />
                <SectionTitle>关联工牌与当前准入</SectionTitle>
                <Desc items={[{ label: "工牌编号", value: b?.no ?? "未绑定" }, { label: "准入状态", value: b ? <StatusTag s={access(b, "badge", data.grants, minute).status} /> : "未准入" }]} />
                <SectionTitle>系统账号</SectionTitle>
                <Desc items={[{ label: "用户名", value: u?.account ?? "未开通" }, { label: "账号状态", value: u ? <StatusTag s={u.enabled ? "启用" : "禁用"} /> : "—" }]} />
                <SectionTitle>工牌记录</SectionTitle>
                <MiniTable head={["时间", "工牌", "动作", "操作人"]} rows={data.bindings.filter((x) => x.kind === "badge" && x.target === p.name).map((x) => [t(x.at), x.no, x.action, x.by])} />
                <SectionTitle>操作日志</SectionTitle>
                <MiniTable head={["时间", "操作", "操作人", "说明"]} rows={data.logs.filter((l) => l.module === "人员" && l.object === p.name).map((l) => [t(l.time), l.action, l.user, l.note || "—"])} />
              </>
            ),
            footer: edit ? (
              <>
                <Button variant="danger" onClick={() => { close(); setDlg({ title: `删除人员 ${p.name}`, danger: true, note: "移出在用档案，历史记录保留。须先解绑工牌并禁用账号。", onSubmit: async () => (await op("person.delete", { id: p.id }, "已删除")) !== false }); }}>删除</Button>
                <Button variant="primary" onClick={() => { close(); setDlg(form(p)); }}>编辑</Button>
              </>
            ) : undefined,
          };
        }}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}

function UserDetail({ u }: { u: User }) {
  const { data } = useApp();
  const [result, setResult] = useState("全部");
  const [date, setDate] = useState("");
  const person = data.persons.find((p) => p.id === u.personId);
  return (
    <>
      <Desc items={[{ label: "用户类型", value: u.type }, { label: "账号状态", value: <StatusTag s={u.enabled ? "启用" : "禁用"} /> }, { label: "联系电话", value: u.phone }, { label: "认证手机号（演示）", value: u.otpPhone }, { label: "关联人员", value: person ? `${person.name} · ${person.dept}` : "独立系统用户" }, { label: "工号 / 岗位", value: person ? `${person.empNo} · ${person.position}` : "—" }, { label: "最后登录", value: t(u.lastLogin) }, { label: "创建时间", value: t(u.created) }, { label: "账号备注", value: u.note || "—", span: 2 }]} />
      <SectionTitle extra={<div className="flex gap-2"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /><Select options={["全部", "成功", "失败"]} value={result} onChange={setResult} /></div>}>登录记录</SectionTitle>
      <MiniTable head={["登录时间", "方式", "来源 IP", "客户端", "结果", "结束时间"]} rows={data.loginLogs.filter((l) => l.account === u.account && (result === "全部" || l.result === result) && (!date || l.time.startsWith(date))).map((l) => [t(l.time), l.method, l.ip, l.client, <StatusTag key="r" s={l.result} />, t(l.ended)])} />
      <SectionTitle>操作日志</SectionTitle>
      <MiniTable head={["时间", "模块", "操作", "对象"]} rows={data.logs.filter((l) => l.object === u.account || l.user === u.name).slice(0, 30).map((l) => [t(l.time), l.module, l.action, l.object])} />
    </>
  );
}

export function UsersPage() {
  const { data, op, has, me } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const manage = has("user-manage");
  const person = (u: User) => data.persons.find((p) => p.id === u.personId);
  const roleNames = (u: User) => u.roles.map((r) => data.roles.find((x) => x.code === r)?.name ?? r).join("、") || "—";
  const reveal = (r: unknown) => {
    if (r === false) return false;
    if (isSecret(r)) setTimeout(() => setDlg(secretDialog(r.account, r.password)));
    return true;
  };
  const form = (u?: User): DialogSpec => ({
    title: u ? `编辑用户 ${u.account}` : "新增用户",
    initial: u ? { ...u, personId: u.personId ?? "" } : { roles: [], personId: "" },
    fields: [
      { key: "account", label: "系统用户名", required: true, disabled: !!u },
      { key: "name", label: "用户姓名", required: true },
      { key: "phone", label: "联系电话", required: true },
      { key: "otpPhone", label: "演示认证手机号" },
      { key: "personId", label: "关联人员（留空为独立系统用户）", type: "select", wide: true, options: data.persons.filter((p) => p.status === "在职" && (p.id === u?.personId || !data.users.some((x) => x.personId === p.id))).map((p) => ({ value: p.id, label: `${p.name} · ${p.empNo}` })) },
      { key: "roles", label: "系统角色", type: "checks", options: data.roles.filter((r) => r.enabled).map((r) => ({ value: r.code, label: r.name })) },
      { key: "note", label: "账号备注", type: "textarea" },
    ],
    note: u ? "变更角色或关联人员后，该账号现有会话将结束。" : "账号默认启用，系统生成一次性初始密码。",
    onSubmit: async (v) => reveal(await op("user.save", { isNew: !u, value: v }, "用户已保存")),
  });
  const confirm = (title: string, note: string, name: string, args: unknown) => setDlg({ title, note, danger: true, onSubmit: async () => reveal(await op(name, args, "操作完成")) });
  return (
    <>
      <ListPage<User>
        data={data.users}
        rowKey={(u) => u.account}
        searchPlaceholder="用户名、姓名、电话、工号…"
        searchText={(u) => `${u.account} ${u.name} ${u.phone} ${person(u)?.empNo ?? ""} ${person(u)?.position ?? ""}`}
        addLabel={manage ? "新增用户" : undefined}
        onAdd={() => setDlg(form())}
        columns={[
          { key: "acc", title: "系统用户名", width: 140, grow: true, locked: true, card: "title", render: (u) => <TwoLine title={u.account} sub={u.name} /> },
          { key: "type", title: "用户类型", width: 90, render: (u) => u.type },
          { key: "emp", title: "工号", width: 90, render: (u) => <Mono>{person(u)?.empNo ?? "—"}</Mono> },
          { key: "phone", title: "联系电话", width: 120, render: (u) => <Mono>{u.phone}</Mono> },
          { key: "dept", title: "所属部门", width: 130, render: (u) => person(u)?.dept ?? "—" },
          { key: "roles", title: "系统角色", width: 200, render: (u) => <span className="block truncate" title={roleNames(u)}>{roleNames(u)}</span> },
          { key: "en", title: "账号状态", width: 90, card: "badge", render: (u) => <StatusTag s={u.enabled ? "启用" : "禁用"} /> },
          { key: "last", title: "最后登录", width: 150, render: (u) => <DateTime v={t(u.lastLogin)} minute /> },
          { key: "c", title: "创建时间", width: 150, optional: true, render: (u) => <DateTime v={t(u.created)} minute /> },
        ]}
        filters={[
          { kind: "select", key: "type", label: "用户类型", options: ["人员关联", "系统用户"], match: (u, v) => u.type === v },
          { kind: "select", key: "role", label: "系统角色", options: data.roles.map((r) => r.name), match: (u, v) => roleNames(u).split("、").includes(v) },
          { kind: "select", key: "en", label: "账号状态", options: ["启用", "禁用"], match: (u, v) => u.enabled === (v === "启用") },
        ]}
        rowActions={(u) => {
          const self = u.account === me?.account || u.account === "admin";
          return [
            { key: "rs", icon: KeyRound, label: "重置密码", disabled: !manage || u.account === me?.account, reason: "不可操作", onClick: () => confirm(`重置密码 ${u.account}`, "原密码和会话失效。", "user.reset", { account: u.account }) },
            { key: "kick", icon: LogOut, label: "撤销会话", disabled: !manage || u.account === me?.account, reason: "不可操作", onClick: () => confirm(`撤销会话 ${u.account}`, "该账号须重新登录。", "user.kick", { account: u.account }) },
            { key: "en", icon: Power, label: u.enabled ? "禁用" : "启用", disabled: !manage || self, reason: "内置或本人账号不可禁用", onClick: () => confirm(`${u.enabled ? "禁用" : "启用"}账号 ${u.account}`, u.enabled ? "现有会话将结束。" : "账号将恢复登录。", "user.enable", { account: u.account, enabled: !u.enabled }) },
          ];
        }}
        renderDetail={(u, close) => ({
          title: u.name,
          subtitle: <span className="num">{u.account}</span>,
          width: 720,
          body: <UserDetail u={u} />,
          footer: manage ? (
            <>
              <Button variant="danger" disabled={u.enabled} title={u.enabled ? "仅已禁用账号可删除" : undefined} onClick={() => { close(); confirm(`删除账号 ${u.account}`, "删除后不可恢复。", "user.delete", { account: u.account }); }}>删除账号</Button>
              <Button variant="primary" icon={UserCog} onClick={() => { close(); setDlg(form(u)); }}>编辑 / 角色分配</Button>
            </>
          ) : undefined,
        })}
      />
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}

export function Departments() {
  const { data, op, has } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("全部状态");
  const [sel, setSel] = useState("BSJC");
  const edit = has("department-edit");
  const kids = (code: string) => data.depts.filter((d) => d.parent === code).sort((a, b) => a.order - b.order);
  const stateOf = (d: Dept): string => {
    if (d.enabled) return "启用";
    return data.depts.find((x) => x.code === d.parent)?.enabled === false ? "随上级停用" : "停用";
  };
  const match = (d: Dept): boolean => ((!q || `${d.name}${d.code}`.includes(q)) && (status === "全部状态" || stateOf(d) === status)) || kids(d.code).some(match);
  const count = (d: Dept) => data.persons.filter((p) => p.dept === d.name).length;
  const rows: { d: Dept; depth: number }[] = [];
  const walk = (parent: string, depth: number) => kids(parent).filter(match).forEach((d) => { rows.push({ d, depth }); if (!closed[d.code] || q) walk(d.code, depth + 1); });
  walk("", 0);
  const d = data.depts.find((x) => x.code === sel);
  const form = (current?: Dept, parent = ""): DialogSpec => ({
    title: current ? `编辑部门 ${current.name}` : parent ? "新增子部门" : "新增部门",
    initial: current ?? { parent, kind: "部门", order: "1" },
    fields: [
      { key: "name", label: "部门名称", required: true },
      { key: "code", label: "部门编码", required: true, disabled: !!current },
      { key: "parent", label: "上级部门", type: "select", options: data.depts.filter((x) => x.code !== current?.code).map((x) => ({ value: x.code, label: x.name })) },
      { key: "kind", label: "节点类型", type: "select", options: ["部门", "组织分组"], required: true },
      { key: "leader", label: "负责人" }, { key: "phone", label: "联系电话" },
      { key: "order", label: "显示顺序", type: "number", required: true },
      { key: "note", label: "备注", type: "textarea" },
    ],
    onSubmit: async (v) => (await op("dept.save", { isNew: !current, value: v }, "部门已保存")) !== false,
  });
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <Panel title="部门树" extra={
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="关键词" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select options={["全部状态", "启用", "停用", "随上级停用"]} value={status} onChange={setStatus} />
          <Button size="sm" onClick={() => setClosed({})}>全部展开</Button>
          <Button size="sm" onClick={() => setClosed(Object.fromEntries(data.depts.map((x) => [x.code, true])))}>全部折叠</Button>
          {edit && <Button size="sm" variant="primary" icon={Plus} onClick={() => setDlg(form())}>新增部门</Button>}
        </div>
      }>
        <div className="scroll-thin overflow-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="bg-thead text-ink-700"><tr>{["部门名称", "部门编码", "节点类型", "负责人", "联系电话", "顺序", "直属人员", "状态", "操作"].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(({ d: x, depth }) => (
                <tr key={x.code} onClick={() => setSel(x.code)} className={`cursor-pointer border-t border-line hover:bg-paper-2 ${sel === x.code ? "bg-[#f3f6fb]" : ""}`}>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-1.5" style={{ paddingLeft: depth * 18 }}>
                      <button type="button" aria-label="展开折叠" className={kids(x.code).length ? "" : "invisible"} onClick={(e) => { e.stopPropagation(); setClosed((c) => ({ ...c, [x.code]: !c[x.code] })); }}><ChevronRight size={14} className={closed[x.code] ? "" : "rotate-90"} /></button>
                      <Building2 size={14} className="text-ink-400" />{x.name}
                    </span>
                  </td>
                  <td className="num px-3">{x.code}</td><td className="px-3">{x.kind}</td><td className="px-3">{x.leader || "—"}</td><td className="num px-3">{x.phone || "—"}</td><td className="num px-3">{x.order}</td><td className="num px-3">{count(x)}</td>
                  <td className="px-3"><StatusTag s={stateOf(x)} /></td>
                  <td className="whitespace-nowrap px-3">
                    {edit ? (
                      <span className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setDlg(form(undefined, x.code))}>子部门</Button>
                        <Button size="sm" variant="ghost" onClick={() => setDlg(form(x))}>编辑</Button>
                        <Button size="sm" variant="ghost" onClick={() => (x.enabled ? setDlg({ title: `停用 ${x.name}`, danger: true, note: "将级联停用全部下级部门。", onSubmit: async () => (await op("dept.enable", { code: x.code, enabled: false }, "已停用")) !== false }) : void op("dept.enable", { code: x.code, enabled: true }, "已启用"))}>{x.enabled ? "停用" : "启用"}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setDlg({ title: `删除 ${x.name}`, danger: true, onSubmit: async () => (await op("dept.delete", { code: x.code }, "已删除")) !== false })}>删除</Button>
                      </span>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="部门详情" bodyClass="p-4">
        {d && (
          <>
            <Desc items={[{ label: "部门名称", value: d.name }, { label: "编码", value: d.code }, { label: "节点类型", value: d.kind }, { label: "状态", value: <StatusTag s={stateOf(d)} /> }, { label: "负责人", value: d.leader || "—" }, { label: "联系电话", value: d.phone || "—" }, { label: "备注", value: d.note || "—", span: 2 }]} />
            <SectionTitle>直属子部门</SectionTitle>
            <div className="flex flex-wrap gap-1.5">{kids(d.code).map((k) => <Tag key={k.code}>{k.name}</Tag>)}{!kids(d.code).length && <span className="text-xs text-ink-400">无</span>}</div>
            <SectionTitle>直属人员</SectionTitle>
            <MiniTable head={["姓名", "岗位", "状态"]} rows={data.persons.filter((p) => p.dept === d.name).map((p) => [<span key="n" className="flex items-center gap-1"><UserRound size={12} />{p.name}</span>, p.position, p.status])} />
            <SectionTitle>关联账号</SectionTitle>
            <MiniTable head={["账号", "姓名"]} empty="暂无记录" rows={data.users.filter((u) => data.persons.find((p) => p.id === u.personId)?.dept === d.name).map((u) => [u.account, u.name])} />
            <SectionTitle>直属车辆</SectionTitle>
            <MiniTable head={["呼号", "类型"]} rows={data.vehicles.filter((v) => v.dept === d.name).map((v) => [v.callSign, v.type])} />
            <SectionTitle>操作记录</SectionTitle>
            <MiniTable head={["时间", "操作", "操作人"]} rows={data.logs.filter((l) => l.module === "部门" && l.object === d.name).map((l) => [t(l.time), l.action, l.user])} />
          </>
        )}
      </Panel>
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </div>
  );
}
