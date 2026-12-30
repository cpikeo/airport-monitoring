import { Fragment, useMemo, useState } from "react";
import { Check, ChevronDown, Download, FileDown, KeyRound, Lock, Pencil, Power, RefreshCw, RotateCcw, Upload } from "lucide-react";
import { ListPage, type TabDef, type FilterDef } from "../components/ListPage";
import { DataTable, type Column, type SortState } from "../components/DataTable";
import { DEFAULT_PAGE_SIZE, Pagination } from "../components/Pagination";
import { FormDialog, MiniTable, type DialogSpec } from "../components/forms";
import { DateTime, Mono, StatusTag, TwoLine } from "../components/cells";
import { Button, Desc, Drawer, Empty, Input, Modal, PageActions, Popover, SearchInput, SectionTitle, Segmented, Select, Tabs, Tag } from "../components/ui";
import { useApp } from "../store";
import { downloadCsv, parseCsv } from "../lib/csv";
import { PERMISSIONS, grantState, type Holiday, type LoginLog, type Log, type PermDef, type Role } from "@/domain/model";
import { cn } from "../utils/cn";

const t = (s?: string) => (s ? s.replace("T", " ") : "—");
const GROUPS = [...new Set(PERMISSIONS.map((p) => p.group))];

export function Roles() {
  const { data, op, has, refresh, toast } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const manage = has("role-manage");
  const users = (r: Role) => data.users.filter((u) => u.roles.includes(r.code));
  const form = (r?: Role): DialogSpec => ({
    title: r ? `编辑角色 ${r.name}` : "新增角色",
    width: 820,
    initial: r ?? { rights: [], order: "20" },
    fields: [
      { key: "name", label: "角色名称", required: true },
      { key: "code", label: "角色编码", required: true, disabled: !!r },
      { key: "order", label: "显示顺序", type: "number", required: true },
      { key: "note", label: "角色说明", wide: true },
      ...(r?.code === "admin" ? [] : [{ key: "rights", label: "功能权限", type: "checks" as const, hint: "支持按业务域全选或搜索；系统管理员专属权限仅保留给内置管理员角色", options: PERMISSIONS.filter((p) => !p.adminOnly).map((p) => ({ value: p.code, label: `${p.group}·${p.name}` })) }]),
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
          setTimeout(() => setDlg({ title: "确认权限变更", note: <>新增 {added.length} 项：{added.map(name).join("、") || "无"}<br />移除 {removed.length} 项：{removed.map(name).join("、") || "无"}<br />关联账号须重新登录（当前操作账号除外）。</>, onSubmit: save }));
        } else void save().then(resolve);
      }),
  });
  return (
    <>
      <ListPage<Role>
        ariaLabel="角色列表"
        data={data.roles}
        rowKey={(r) => r.code}
        searchPlaceholder="角色名称或编码…"
        searchText={(r) => `${r.name} ${r.code}`}
        addLabel={manage ? "新增角色" : undefined}
        onAdd={() => setDlg(form())}
        onRefresh={async () => { await refresh(true); toast("已刷新角色列表"); }}
        columns={[
          { key: "name", title: "角色名称", width: 180, grow: true, locked: true, card: "title", render: (r) => <TwoLine title={r.name} sub={r.note} /> },
          { key: "code", title: "角色编码", width: 140, render: (r) => <Mono>{r.code}</Mono> },
          { key: "type", title: "类型", width: 84, render: (r) => <Tag tone={r.preset ? "info" : "mute"}>{r.preset ? "预置" : "自定义"}</Tag> },
          { key: "n", title: "权限数", width: 84, align: "right", render: (r) => <Mono>{r.rights.length}</Mono> },
          { key: "u", title: "关联账号", width: 92, align: "right", render: (r) => <Mono>{users(r).length}</Mono> },
          { key: "st", title: "状态", width: 84, card: "badge", render: (r) => <StatusTag s={r.enabled ? "启用" : "停用"} /> },
          { key: "o", title: "显示顺序", width: 92, align: "right", sort: (a, b) => a.order - b.order, render: (r) => <Mono>{r.order}</Mono> },
        ]}
        filters={[
          { kind: "select", key: "p", label: "角色类型", options: ["预置", "自定义"], match: (r, v) => r.preset === (v === "预置") },
          { kind: "select", key: "s", label: "角色状态", options: ["启用", "停用"], match: (r, v) => r.enabled === (v === "启用") },
        ]}
        rowActions={(r) => [
          { key: "en", icon: Power, label: r.enabled ? "停用" : "启用", disabled: !manage || r.code === "admin", reason: "内置管理员不可操作", onClick: () => setDlg({ title: `${r.enabled ? "停用" : "启用"}角色 ${r.name}`, note: "关联账号须重新登录。", onSubmit: async () => (await op("role.enable", { code: r.code, enabled: !r.enabled }, "操作完成")) !== false }) },
        ]}
        renderDetail={(r, close) => ({
          title: r.name,
          subtitle: <span className="num">{r.code}</span>,
          width: 680,
          body: null,
          tabs: [
            {
              key: "rights",
              label: `功能权限（${r.rights.length}）`,
              body: (
                <div className="space-y-3">
                  {GROUPS.map((g) => {
                    const list = PERMISSIONS.filter((p) => p.group === g && r.rights.includes(p.code));
                    return list.length ? (
                      <div key={g} className="rounded-md border border-line p-3">
                        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-700"><span>{g}</span><span className="num font-normal text-ink-500">{list.length} 项</span></div>
                        <div className="flex flex-wrap gap-1.5">{list.map((p) => <Tag key={p.code} title={p.desc}>{p.name}</Tag>)}</div>
                      </div>
                    ) : null;
                  })}
                </div>
              ),
            },
            {
              key: "users",
              label: `关联账号（${users(r).length}）`,
              body: <MiniTable head={["账号", "姓名", "状态"]} rows={users(r).map((u) => [u.account, u.name, u.enabled ? "启用" : "禁用"])} />,
            },
            {
              key: "info",
              label: "角色信息与日志",
              body: (
                <>
                  <Desc items={[{ label: "角色编码", value: <Mono>{r.code}</Mono> }, { label: "类型", value: r.preset ? "预置" : "自定义" }, { label: "状态", value: r.enabled ? "启用" : "停用" }, { label: "显示顺序", value: r.order }, { label: "角色说明", value: r.note || "—", span: 2 }]} />
                  <SectionTitle>操作记录</SectionTitle>
                  <MiniTable head={["时间", "操作", "操作人"]} rows={data.logs.filter((l) => l.module === "角色" && l.object === r.name).map((l) => [t(l.time), l.action, l.user])} />
                </>
              ),
            },
          ],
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
  const { data, op, has, me, refresh, toast } = useApp();
  const [mode, setMode] = useState<"catalog" | "matrix">("catalog");
  const [group, setGroup] = useState("全部");
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const [delta, setDelta] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const canAssign = has("permission-assign");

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
        setTimeout(() => setDlg({ title: "确认保存权限分配", note: <>受影响账号 {affected.length} 个：{affected.map((u) => u.name).join("、") || "无"}。受影响账号须重新登录（当前操作账号除外）。</>, onSubmit: async () => (await op("permission.assign", { code: p.code, roles: v.roles }, "权限已分配")) !== false }));
        return true;
      },
    });

  // ---- 矩阵草稿与差异计算（仅非 admin 角色可编辑，服务端 permission.assign 也保护 admin） ----
  const matrixRoles = useMemo(() => [...data.roles].sort((a, b) => a.order - b.order), [data.roles]);
  const serverRoles = (code: string) => data.roles.filter((r) => r.code !== "admin" && r.rights.includes(code)).map((r) => r.code).sort();
  const effRoles = (code: string) => delta[code] ?? serverRoles(code);
  const changes = PERMISSIONS.filter((p) => !p.adminOnly && delta[p.code] !== undefined && [...delta[p.code]].sort().join() !== serverRoles(p.code).join());
  const effectiveOn = (p: PermDef, r: Role) => (r.code === "admin" ? true : effRoles(p.code).includes(r.code));

  const toggleCell = (p: PermDef, r: Role) => {
    if (!canAssign || p.adminOnly || r.code === "admin") return;
    const cur = effRoles(p.code);
    const next = cur.includes(r.code) ? cur.filter((c) => c !== r.code) : [...cur, r.code];
    setDelta((d) => ({ ...d, [p.code]: next }));
  };

  const affectedAccounts = useMemo(() => {
    const set = new Set<string>();
    for (const p of changes) {
      const before = new Set(serverRoles(p.code));
      const after = new Set(effRoles(p.code));
      for (const u of data.users) {
        if (u.account === me?.account) continue;
        if (u.roles.some((rc) => before.has(rc) !== after.has(rc))) set.add(`${u.account}|${u.name}`);
      }
    }
    return [...set].map((s) => s.split("|"));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delta, data.users, data.roles, me?.account]);

  const saveMatrix = async () => {
    if (saving || !changes.length) return;
    setSaving(true);
    const doneCodes = new Set<string>();
    let ok = 0;
    let fail = 0;
    for (const p of changes) {
      const r = await op("permission.assign", { code: p.code, roles: effRoles(p.code) });
      if (r === false) fail++; else { ok++; doneCodes.add(p.code); }
    }
    await refresh(true);
    setSaving(false);
    setConfirmOpen(false);
    setDelta((d) => Object.fromEntries(Object.entries(d).filter(([code]) => !doneCodes.has(code))));
    toast(fail ? `权限矩阵保存部分完成：成功 ${ok} 项，未生效 ${fail} 项（失败项已保留可重试）` : `权限矩阵已保存：更新 ${ok} 项权限分配`, fail ? "danger" : "ok");
  };

  const nonAdminCols = matrixRoles.filter((r) => r.code !== "admin").length;

  return (
    <>
      <PageActions>
        <Segmented
          label="权限管理视图"
          value={mode}
          onChange={setMode}
          items={[{ key: "catalog", label: "权限目录" }, { key: "matrix", label: "角色权限矩阵" }]}
        />
      </PageActions>

      {mode === "catalog" ? (
        <ListPage<PermDef>
          ariaLabel="权限目录列表"
          data={PERMISSIONS}
          rowKey={(p) => p.code}
          searchPlaceholder="权限名称、编码或说明…"
          searchText={(p) => `${p.name} ${p.code} ${p.desc}`}
          externalFilter={(p) => group === "全部" || p.group === group}
          onRefresh={async () => { await refresh(true); toast("已刷新权限目录"); }}
          side={
            <nav aria-label="按业务域筛选权限" className="w-full shrink-0 rounded-md border border-line bg-white p-2 xl:w-52">
              <div className="px-2 py-1.5 text-xs font-semibold text-ink-700">业务域导航</div>
              <div className="flex flex-wrap gap-1 xl:flex-col xl:gap-0.5">
                {["全部", ...GROUPS].map((g) => {
                  const n = g === "全部" ? PERMISSIONS.length : PERMISSIONS.filter((p) => p.group === g).length;
                  const active = group === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGroup(g)}
                      className={cn(
                        "flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 xl:w-full",
                        active ? "bg-brand-50 font-semibold text-brand-700" : "text-ink-700 hover:bg-wash",
                      )}
                    >
                      <span>{g}</span>
                      <span className="num ml-2 text-ink-500">{n}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          }
          sidePosition="left"
          columns={[
            { key: "name", title: "权限名称", width: 196, grow: true, locked: true, card: "title", render: (p) => <TwoLine title={<span className="inline-flex items-center gap-1.5">{p.name}{p.adminOnly && <Tag tone="warn">专属</Tag>}</span>} sub={p.desc !== p.name ? p.desc : p.implies?.length ? `附带：${p.implies.map((c) => PERMISSIONS.find((x) => x.code === c)?.name ?? c).join("、")}` : undefined} /> },
            { key: "code", title: "权限编码", width: 160, render: (p) => <Mono>{p.code}</Mono> },
            { key: "g", title: "业务分类", width: 104, optional: true, render: (p) => p.group },
            {
              key: "rs", title: "授权角色（已启用）", width: 240, grow: true,
              render: (p) => {
                if (p.adminOnly) return <span className="text-xs font-medium text-warn">仅系统管理员角色固有持有</span>;
                const rs = roles(p);
                if (!rs.length) return <span className="text-xs text-ink-500">暂未分配给启用角色</span>;
                return (
                  <span className="inline-flex max-w-full items-center gap-1.5" title={rs.map((r) => r.name).join("、")}>
                    <span className="truncate text-xs text-ink-800">{rs.slice(0, 2).map((r) => r.name).join("、")}</span>
                    {rs.length > 2 && <Tag tone="mute" className="!px-1">+{rs.length - 2}</Tag>}
                  </span>
                );
              },
            },
            { key: "r", title: "启用角色", width: 84, align: "right", render: (p) => <Mono>{roles(p).length}</Mono> },
            { key: "a", title: "生效账号", width: 84, align: "right", render: (p) => <Mono>{accounts(p).length}</Mono> },
          ]}
          filters={[
            { kind: "select", key: "s", label: "分配范围", options: ["系统管理员专属", "可分配给角色"], match: (p, v) => !!p.adminOnly === (v === "系统管理员专属") },
          ]}
          rowActions={(p) => [{ key: "as", icon: KeyRound, label: "分配权限", disabled: !canAssign || !!p.adminOnly, reason: p.adminOnly ? "管理员专属" : "仅具备权限分配管理员可分配", onClick: () => assign(p) }]}
          renderDetail={(p) => ({
            title: p.name,
            subtitle: <span className="num">{p.code}</span>,
            body: (
              <>
                <Desc items={[{ label: "功能说明", value: p.desc, span: 2 }, { label: "会话自动附带权限", value: p.implies?.map((c) => PERMISSIONS.find((x) => x.code === c)?.name).join("、") || "无" }, { label: "分配范围", value: p.adminOnly ? "系统管理员专属" : "可分配给角色" }]} />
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
      ) : (
        <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="text-xs leading-5 text-ink-600">
              <div>点击单元格切换角色权限（仅非管理员角色可编辑）。<b className="text-ink-900">橙色描边</b>表示待保存变更，服务端仅对发生变化的权限行下发更新。</div>
              {!canAssign && <div className="text-warn">当前账号仅有查询权限，可浏览矩阵但不可修改。</div>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => { setDelta({}); toast("已放弃未保存的矩阵修改", "info"); }} disabled={!Object.keys(delta).length || saving}>放弃更改</Button>
              <Button variant="primary" onClick={() => setConfirmOpen(true)} disabled={!changes.length || saving} loading={saving}>预览并保存变更（{changes.length}）</Button>
            </div>
          </div>

          <div className="scroll-thin max-h-[calc(100dvh-265px)] min-h-[360px] overflow-auto">
            <table className="border-collapse text-left text-xs" aria-label="角色权限矩阵表">
              <thead className="sticky top-0 z-20 bg-thead shadow-[0_1px_0_var(--color-line-strong)]">
                <tr>
                  <th scope="col" className="sticky left-0 z-30 w-[236px] min-w-[236px] max-w-[236px] border-r border-line bg-thead px-3 py-2.5 font-semibold text-ink-700">权限项（共 {PERMISSIONS.length} 项）</th>
                  {matrixRoles.map((r) => (
                    <th key={r.code} scope="col" className={cn("min-w-[88px] max-w-[104px] border-l border-line px-2 py-2 text-center font-medium", r.code === "admin" ? "bg-wash text-ink-500" : "text-ink-800")}>
                      <span className="block truncate" title={r.name}>{r.name}</span>
                      <span className="mt-0.5 block text-[11px] font-normal text-ink-500">{r.code === "admin" ? "内置全权限" : r.enabled ? `${r.rights.length} 项` : "已停用"}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GROUPS.map((g) => (
                  <Fragment key={g}>
                    <tr className="bg-paper-2">
                      <th scope="rowgroup" colSpan={matrixRoles.length + 1} className="border-y border-line bg-paper-2 px-3 py-1.5 text-left text-xs font-semibold text-ink-700">{g}</th>
                    </tr>
                    {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                      <tr key={p.code} className="group hover:bg-paper-2/60">
                        <th scope="row" className="sticky left-0 z-10 border-r border-b border-line bg-white px-3 py-1.5 font-normal group-hover:bg-paper-2">
                          <span className="block font-medium text-ink-900">{p.name}{p.adminOnly && <Lock size={11} className="ml-1.5 inline text-ink-400" aria-label="管理员专属" />}</span>
                          <span className="block truncate text-[11px] text-ink-500" title={p.desc}>{p.desc}</span>
                        </th>
                        {matrixRoles.map((r) => {
                          const on = effectiveOn(p, r);
                          const locked = !canAssign || p.adminOnly || r.code === "admin";
                          const inServer = r.code !== "admin" && r.rights.includes(p.code);
                          const modified = !p.adminOnly && r.code !== "admin" && inServer !== on;
                          return (
                            <td key={r.code} className={cn("border-l border-b border-line px-2 py-1.5 text-center", (p.adminOnly || r.code === "admin") && "bg-wash/60")}>
                              {locked ? (
                                <span
                                  className={cn("inline-grid size-6 place-items-center rounded", on ? "text-ink-500" : "text-ink-300")}
                                  title={p.adminOnly ? "系统管理员专属权限" : r.code === "admin" ? "内置管理员固定拥有全部权限" : "当前账号无权限分配权限"}
                                  aria-label={on ? `${r.name} 拥有 ${p.name}（不可修改）` : `${r.name} 无 ${p.name}（不可修改）`}
                                >
                                  {on ? <Check size={15} /> : "—"}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={on}
                                  aria-label={`${r.name} · ${p.name}`}
                                  onClick={() => toggleCell(p, r)}
                                  title={`${r.name} · ${p.name}（点击${on ? "移除" : "授予"}）`}
                                  className={cn(
                                    "inline-grid size-6 place-items-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1",
                                    modified ? "border-warn-dot ring-2 ring-warn-dot/30" : on ? "border-brand-600" : "border-line-strong bg-white hover:border-brand-400",
                                    on && (modified ? "bg-warn-bg text-brand-700" : "bg-brand-600 text-white"),
                                  )}
                                >
                                  {on && <Check size={14} strokeWidth={2.5} aria-hidden />}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper-2 px-4 py-2 text-xs text-ink-500">
            <span>可分配角色 {nonAdminCols} 个；系统管理员专属权限 {PERMISSIONS.filter((p) => p.adminOnly).length} 项已锁定。隐含附带权限由服务端会话自动计算。</span>
            <span className="num">待保存变更 {changes.length} 项 · 预计影响账号 {affectedAccounts.length} 个</span>
          </div>
        </section>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => { if (!saving) setConfirmOpen(false); }}
        title="确认保存角色权限矩阵变更"
        width={640}
        footer={
          <>
            <Button onClick={() => setConfirmOpen(false)} disabled={saving}>取消</Button>
            <Button variant="primary" onClick={() => void saveMatrix()} loading={saving}>{saving ? "正在保存…" : "确认保存并生效"}</Button>
          </>
        }
      >
        <p className="text-[13px] leading-6 text-ink-700">本次共调整 <b className="num text-ink-900">{changes.length}</b> 项权限的角色分配，将按权限行依次写入服务端并记入操作日志。</p>
        <div className="scroll-thin mt-3 max-h-56 space-y-1.5 overflow-auto rounded-md border border-line p-3 text-xs">
          {changes.map((p) => {
            const before = new Set(serverRoles(p.code));
            const after = effRoles(p.code);
            const added = after.filter((c) => !before.has(c)).map((c) => data.roles.find((r) => r.code === c)?.name ?? c);
            const removed = [...before].filter((c) => !after.includes(c)).map((c) => data.roles.find((r) => r.code === c)?.name ?? c);
            return (
              <div key={p.code} className="leading-5">
                <b className="text-ink-900">{p.name}</b>：
                {added.length > 0 && <span className="text-ok">授予「{added.join("、")}」</span>}
                {added.length > 0 && removed.length > 0 && "；"}
                {removed.length > 0 && <span className="text-danger">移除「{removed.join("、")}」</span>}
              </div>
            );
          })}
        </div>
        <div className="mt-3 rounded-md border border-warn-line bg-warn-bg px-3 py-2 text-xs leading-5 text-ink-800">
          受影响账号约 <b className="num">{affectedAccounts.length}</b> 个{affectedAccounts.length ? `（${affectedAccounts.slice(0, 8).map(([, n]) => n).join("、")}${affectedAccounts.length > 8 ? " 等" : ""}）` : ""}。除当前操作账号外的关联用户会话将被结束并须重新登录。
        </div>
      </Modal>
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}

const MODULES = ["跑道进出管理", "场务巡检管理", "人员", "用户", "部门", "角色", "权限", "工牌", "车载终端", "车辆", "授权方案", "节假日", "告警管理", "系统日志"];
type LogRow = (Log & { logKind: "op" }) | (LoginLog & { logKind: "login" });
const LOG_TABS: TabDef<LogRow>[] = [
  { key: "op", label: "操作日志", match: (l) => l.logKind === "op" },
  { key: "login", label: "登录日志", match: (l) => l.logKind === "login" },
];

export function Logs() {
  const { data, op, refresh, toast } = useApp();
  const [kind, setKind] = useState<"op" | "login">("op");
  const [filtered, setFiltered] = useState<LogRow[]>([]);
  const allLogs = useMemo<LogRow[]>(
    () => [
      ...data.logs.map((l) => ({ ...l, logKind: "op" as const })),
      ...data.loginLogs.map((l) => ({ ...l, logKind: "login" as const })),
    ],
    [data.logs, data.loginLogs],
  );
  const resultCol: Column<LogRow> = { key: "result", title: "结果", width: 88, card: "badge", render: (l) => <StatusTag s={l.result} /> };
  const columns: Column<LogRow>[] = kind === "op"
    ? [
        { key: "action", title: "操作 / 业务对象", width: 210, grow: true, locked: true, card: "title", sort: (a, b) => ((a as Log).action).localeCompare((b as Log).action), render: (l) => <TwoLine title={<span className="font-medium text-ink-900">{(l as Log).action}</span>} sub={(l as Log).object} /> },
        { key: "time", title: "操作时间", width: 158, sort: (a, b) => a.time.localeCompare(b.time), render: (l) => <DateTime v={t(l.time)} minute /> },
        { key: "module", title: "业务模块", width: 124, sort: (a, b) => (l2m(a)).localeCompare(l2m(b)), render: (l) => (l as Log).module },
        { key: "user", title: "操作人", width: 108, render: (l) => (l as Log).user },
        resultCol,
        { key: "note", title: "说明", width: 210, optional: true, render: (l) => <span className="block truncate text-ink-600" title={l.note}>{l.note || "—"}</span> },
      ]
    : [
        { key: "account", title: "账号 / 姓名", width: 180, grow: true, locked: true, card: "title", sort: (a, b) => (a as LoginLog).account.localeCompare((b as LoginLog).account), render: (l) => <TwoLine title={<Mono>{(l as LoginLog).account}</Mono>} sub={(l as LoginLog).name} /> },
        { key: "time", title: "登录时间", width: 158, sort: (a, b) => a.time.localeCompare(b.time), render: (l) => <DateTime v={t(l.time)} minute /> },
        { key: "ended", title: "结束时间", width: 158, optional: true, render: (l) => <DateTime v={t((l as LoginLog).ended)} minute /> },
        { key: "client", title: "客户端", width: 200, render: (l) => <span className="block truncate" title={(l as LoginLog).client}>{(l as LoginLog).client}</span> },
        resultCol,
        { key: "note", title: "说明", width: 180, optional: true, render: (l) => <span className="block truncate text-ink-600" title={l.note}>{l.note || "—"}</span> },
      ];
  const filters: FilterDef<LogRow>[] = kind === "op"
    ? [
        { kind: "select", key: "module", label: "业务模块", options: [...new Set([...MODULES, ...data.logs.map((x) => x.module)])], match: (l, v) => (l as Log).module === v },
        { kind: "select", key: "result", label: "结果", options: ["成功", "失败"], match: (l, v) => l.result === v },
        { kind: "date", key: "day", label: "操作日期", get: (l) => t(l.time) },
      ]
    : [
        { kind: "select", key: "result", label: "结果", options: ["成功", "失败"], match: (l, v) => l.result === v },
        { kind: "date", key: "day", label: "登录日期", get: (l) => t(l.time) },
      ];
  const exportHead = kind === "op" ? ["操作时间", "业务模块", "操作", "操作人", "业务对象", "结果", "说明"] : ["登录时间", "账号", "姓名", "结果", "结束时间", "说明", "客户端"];
  const exportCells = (l: LogRow): string[] => l.logKind === "op"
    ? [t(l.time), l.module, l.action, l.user, l.object, l.result, l.note]
    : [t(l.time), l.account, l.name, l.result, t(l.ended), l.note, l.client];
  return (
    <ListPage<LogRow>
      ariaLabel="系统日志列表"
      data={allLogs}
      rowKey={(l) => l.id}
      columns={columns}
      tabs={LOG_TABS}
      initialTab="op"
      onTabChange={(k) => setKind(k === "login" ? "login" : "op")}
      filters={filters}
      searchPlaceholder={kind === "op" ? "操作、对象、人员、说明…" : "账号、姓名、客户端…"}
      searchText={(l) => `${l.time} ${l.result} ${l.note} ${l.logKind === "op" ? `${l.module} ${l.action} ${l.user} ${l.object}` : `${l.account} ${l.name} ${l.client}`}`}
      onRefresh={async () => { await refresh(true); toast("日志已刷新"); }}
      onFilteredChange={setFiltered}
      headerActions={
        <Button icon={Download} disabled={!filtered.length} onClick={() => { downloadCsv(`${kind === "op" ? "操作" : "登录"}日志.csv`, [exportHead, ...filtered.map(exportCells)]); void op("log.export", { count: filtered.length }); }}>
          导出 CSV（{filtered.length}）
        </Button>
      }
      unit="条日志"
      renderDetail={(l, close) => ({
        title: "日志详情",
        subtitle: `${l.logKind === "op" ? "操作日志" : "登录日志"} · ${t(l.time)}`,
        width: 560,
        footer: <Button onClick={close}>关闭</Button>,
        body: (
          <Desc
            items={l.logKind === "op"
              ? [
                  { label: "操作时间", value: t(l.time) }, { label: "业务模块", value: l.module },
                  { label: "操作", value: l.action }, { label: "操作人", value: l.user },
                  { label: "业务对象", value: l.object }, { label: "结果", value: <StatusTag s={l.result} /> },
                  { label: "说明", value: l.note || "—", span: 2 },
                ]
              : [
                  { label: "登录时间", value: t(l.time) }, { label: "结果", value: <StatusTag s={l.result} /> },
                  { label: "账号", value: <Mono>{l.account}</Mono> }, { label: "姓名", value: l.name },
                  { label: "结束时间", value: t(l.ended) }, { label: "客户端", value: l.client },
                  { label: "说明", value: l.note || "—", span: 2 },
                ]}
          />
        ),
      })}
    />
  );
}
const l2m = (l: LogRow) => (l as Log).module ?? "";

const TYPES = ["国家节假日", "调休补班", "机场自定义"] as const;
const TYPE_STYLE: Record<string, { cell: string; dot: string; legend: string }> = {
  国家节假日: { cell: "bg-[#fbeae8] text-[#a8382d] font-medium", dot: "#c0453a", legend: "text-[#a8382d]" },
  调休补班: { cell: "bg-[#fbf2df] text-[#8a5a12] font-medium", dot: "#c48b27", legend: "text-[#8a5a12]" },
  机场自定义: { cell: "bg-brand-50 text-brand-700 font-medium", dot: "#1f5bb5", legend: "text-brand-700" },
};
const days = (h: Holiday) => Math.round((Date.parse(h.to) - Date.parse(h.from)) / 86400000) + 1;

export function Holidays() {
  const { data, op, has, fmtNow, toast, refresh } = useApp();
  const [year, setYear] = useState(Number(fmtNow.slice(0, 4)));
  const [view, setView] = useState<"cal" | "list" | "versions">("cal");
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
      { key: "from", label: "开始日期", type: "date", required: true, validate: (v, all) => (all.to && v && String(v) > String(all.to) ? "开始日期不能晚于结束日期" : undefined) },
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
  const versions = data.holidayVersions.filter((v) => v.year === year);
  const sortedPicked = [...picked].sort();

  return (
    <>
      <PageActions>
        <Segmented
          label="年度日历视图切换"
          value={view}
          onChange={(v) => setView(v)}
          items={[{ key: "cal", label: "年度日历" }, { key: "list", label: "配置清单" }, { key: "versions", label: `历史版本（${versions.length}）` }]}
        />
        <Popover
          align="right"
          trigger={(open, toggle) => (
            <Button icon={FileDown} onClick={toggle} aria-expanded={open} aria-label="导入导出与模板">
              导入导出 <ChevronDown size={12} aria-hidden className={open ? "rotate-180 transition-transform" : "transition-transform"} />
            </Button>
          )}
        >
          {(close) => (
            <div className="w-52 space-y-0.5 p-1.5" role="group" aria-label="导入导出与模板">
              <button type="button" className="flex h-8 w-full items-center gap-2 rounded-sm px-2.5 text-left text-xs font-medium text-ink-700 hover:bg-wash" onClick={() => { downloadCsv("节假日导入模板.csv", [header]); close(); }}>
                <FileDown size={14} className="text-ink-500" aria-hidden />下载导入模板（CSV）
              </button>
              {edit && (
                <label className="flex h-8 cursor-pointer items-center gap-2 rounded-sm px-2.5 text-xs font-medium text-ink-700 hover:bg-wash focus-within:bg-wash focus-within:outline-none focus-within:ring-2 focus-within:ring-brand-200">
                  <Upload size={14} className="text-ink-500" aria-hidden />批量导入 CSV
                  <input type="file" accept=".csv" aria-label="批量导入节假日 CSV" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; close(); void importFile(f); }} />
                </label>
              )}
              <button type="button" disabled={!items.length} className="flex h-8 w-full items-center gap-2 rounded-sm px-2.5 text-left text-xs font-medium text-ink-700 hover:bg-wash disabled:text-ink-400" onClick={() => { downloadCsv(`${year}节假日.csv`, [header, ...items.map((h) => [h.name, h.type, h.source, h.from, h.to, h.basis, h.note])]); close(); }}>
                <Download size={14} className="text-ink-500" aria-hidden />导出 {year} 年配置
              </button>
            </div>
          )}
        </Popover>
        {edit && <Button onClick={() => setDlg(form(undefined, sortedPicked[0] ?? `${year}-01-01`, sortedPicked[sortedPicked.length - 1] ?? sortedPicked[0] ?? `${year}-01-01`))}>{sortedPicked.length ? `设置所选 ${sortedPicked.length} 天` : "新增特殊日期"}</Button>}
        {has("holiday-publish") && (
          <Button variant="primary" onClick={() => setDlg({ title: `发布 ${year} 年度日历`, note: <>授权影响分析：该年度内有 {impact().length} 条有效/待生效授权（涉及设备 {new Set(impact().map((g) => g.no)).size} 台）。发布不会自动撤销授权。</>, fields: [{ key: "note", label: "发布说明", type: "textarea", required: true }], onSubmit: async (v) => (await op("holiday.publish", { year, note: v.note }, "已发布")) !== false })}>
            发布年度日历
          </Button>
        )}
      </PageActions>

      {view === "list" ? (
        <div className="h-[calc(100dvh-220px)] min-h-[440px]">
          <ListPage<Holiday>
            ariaLabel="节假日配置清单"
            data={items}
            rowKey={(h) => h.id}
            searchPlaceholder="配置名称…"
            searchText={(h) => `${h.name} ${h.basis} ${h.note}`}
            onRefresh={async () => { await refresh(true); toast("已刷新节假日配置"); }}
            toolbar={
              <div className="flex items-center gap-2 pl-1">
                <span className="text-xs text-ink-500">年度</span>
                <div className="w-24"><Select aria-label="选择年度" options={[year - 2, year - 1, year, year + 1, year + 2].map(String)} value={String(year)} onChange={(v) => setYear(Number(v))} /></div>
              </div>
            }
            columns={[
              { key: "name", title: "配置名称", width: 160, grow: true, locked: true, card: "title", render: (h) => h.name },
              { key: "year", title: "年度", width: 70, optional: true, render: (h) => h.year },
              { key: "type", title: "日期类型", width: 116, render: (h) => <span className={cn("inline-flex items-center gap-1.5", TYPE_STYLE[h.type]?.legend)}><span className="size-2 rounded-full" style={{ background: TYPE_STYLE[h.type]?.dot }} />{h.type}</span> },
              { key: "from", title: "开始日期", width: 112, sort: (a, b) => a.from.localeCompare(b.from), render: (h) => <Mono>{h.from}</Mono> },
              { key: "to", title: "结束日期", width: 112, render: (h) => <Mono>{h.to}</Mono> },
              { key: "n", title: "天数", width: 64, render: (h) => <Mono>{days(h)}</Mono> },
              { key: "src", title: "数据来源", width: 124, optional: true, render: (h) => h.source },
              { key: "st", title: "状态", width: 88, card: "badge", render: (h) => <StatusTag s={h.state} /> },
              { key: "by", title: "更新人员", width: 100, optional: true, render: (h) => h.by },
              { key: "at", title: "更新时间", width: 140, optional: true, render: (h) => <Mono>{t(h.at)}</Mono> },
            ]}
            filters={[
              { kind: "select", key: "t", label: "日期类型", options: [...TYPES], match: (h, v) => h.type === v },
              { kind: "select", key: "s", label: "数据来源", options: ["正式放假通知", "机场内部安排", "历史迁移"], match: (h, v) => h.source === v },
              { kind: "select", key: "st", label: "配置状态", options: ["草稿", "已发布"], match: (h, v) => h.state === v },
              { kind: "date", key: "d", label: "日期范围", get: (h) => h.from },
            ]}
            rowActions={(h) => [{ key: "edit", icon: Pencil, label: "编辑配置", primary: true, disabled: !edit, reason: "需节假日维护权限", onClick: () => setDlg(form(h)) }]}
            onDelete={edit ? (h) => setDlg({ title: `删除 ${h.name}`, danger: true, fields: [{ key: "reason", label: "删除原因", type: "textarea", required: true }], onSubmit: async (v) => (await op("holiday.delete", { id: h.id, reason: v.reason }, "已删除")) !== false }) : undefined}
            deleteName={(h) => h.name}
          />
        </div>
      ) : view === "versions" ? (
        <section className="overflow-hidden rounded-md border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold text-ink-900">{year} 年历史发布版本</h2>
              <span className="num text-xs text-ink-500">共 {versions.length} 个版本</span>
            </div>
            <div className="w-28"><Select aria-label="选择版本年度" options={[year - 2, year - 1, year, year + 1, year + 2].map(String)} value={String(year)} onChange={(v) => setYear(Number(v))} /></div>
          </div>
          {versions.length ? (
            <div className="p-3">
              <MiniTable head={["版本", "状态", "发布人员", "发布时间", "发布说明", "同步状态", "与当前差异", "操作"]} rows={versions.map((v) => {
                const sig = (h: Holiday) => `${h.name}|${h.from}|${h.to}|${h.type}`;
                const now = new Set(items.map(sig)), then = new Set(v.items.map(sig));
                return [
                  <Mono key="v">V{v.version}</Mono>, <StatusTag key="s" s={v.state} />, v.by, t(v.at), v.note, "已同步（模拟）",
                  `+${[...now].filter((x) => !then.has(x)).length} / -${[...then].filter((x) => !now.has(x)).length}`,
                  edit ? <Button key="r" size="sm" onClick={() => setDlg({ title: `恢复 V${v.version} 为草稿`, onSubmit: async () => (await op("holiday.restore", { id: v.id }, "已恢复为草稿")) !== false })}>恢复为草稿</Button> : "—",
                ];
              })} />
            </div>
          ) : (
            <Empty title={`${year} 年暂无发布历史`} desc="在「年度日历」视图点击右上角「发布年度日历」后，版本记录将出现在此处。" action={<Button size="sm" onClick={() => setView("cal")}>返回年度日历</Button>} />
          )}
        </section>
      ) : (
        <section className="overflow-hidden rounded-md border border-line bg-white" aria-label={`${year} 年度节假日日历`}>
          {/* 统一摘要与图例条 */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-500">年度</span>
                <div className="w-24"><Select aria-label="日历年度" options={[year - 2, year - 1, year, year + 1, year + 2].map(String)} value={String(year)} onChange={(v) => { setYear(Number(v)); setPicked([]); }} /></div>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-500">
                {[["年度天数", total], ["国家节假日", count(TYPES[0])], ["调休补班", count(TYPES[1])], ["机场自定义", count(TYPES[2])], ["放假调休合计", count(TYPES[0]) + count(TYPES[2])]].map(([l, v]) => <span key={l as string}>{l} <b className="num ml-1 text-[15px] font-semibold text-ink-900">{v}</b></span>)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-700">
              {TYPES.map((ty) => (
                <span key={ty} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-2.5 rounded-[2px]", TYPE_STYLE[ty].cell.split(" ")[0])} aria-hidden />
                  {ty}
                </span>
              ))}
            </div>
          </div>
          {stale && <div role="alert" className="border-b border-warn-line bg-warn-bg px-4 py-2 text-xs text-warn">提示：本年度存在超过 30 天未发布的草稿配置，建议核对后及时发布。</div>}
          {edit && <div className="border-b border-line bg-paper-2 px-4 py-1.5 text-xs text-ink-500">操作提示：点击已有节假日色块可编辑；点击空白日期可多选，并在底部操作条批量设置特殊日期。日期起始为周一。</div>}

          {/* 12 个月合并为一张细线网格板（单面而非 12 张悬浮卡） */}
          <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, m) => {
              // 周一为一周起始
              const first = (new Date(Date.UTC(year, m, 1)).getUTCDay() + 6) % 7;
              const n = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
              const mCount = [...byDay.entries()].filter(([k, h]) => k.startsWith(`${year}-${String(m + 1).padStart(2, "0")}`) && h.type !== "调休补班").length;
              return (
                <div key={m} className="bg-white p-3">
                  <div className="mb-2 flex items-baseline justify-between px-1">
                    <h3 className="text-[13px] font-semibold text-ink-900">{m + 1} 月</h3>
                    {mCount > 0 && <span className="num text-[11px] text-ink-500">节假日 {mCount} 天</span>}
                  </div>
                  <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
                    {"一二三四五六日".split("").map((w, wi) => <span key={w} className={wi >= 5 ? "text-ink-400" : "text-ink-500"}>{w}</span>)}
                    {Array.from({ length: first }, (_, i) => <span key={`e${i}`} aria-hidden />)}
                    {Array.from({ length: n }, (_, i) => {
                      const key = `${year}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                      const h = byDay.get(key);
                      const isPicked = picked.includes(key);
                      const isToday = key === fmtNow.slice(0, 10);
                      const dow = (first + i) % 7 >= 5;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={isPicked}
                          aria-label={`${key}${h ? ` ${h.name}（${h.type}）` : ""}${isToday ? " 今天" : ""}`}
                          title={h ? `${h.name} · ${h.type}（点击编辑）` : `${key}${edit ? " · 点击选择日期" : ""}`}
                          onClick={() => {
                            if (h) { if (edit) setDlg(form(h)); else toast(`${h.name}：${h.from} 至 ${h.to}（${h.type}）`, "info"); }
                            else if (edit) setPicked((p) => (p.includes(key) ? p.filter((x) => x !== key) : [...p, key]));
                          }}
                          className={cn(
                            "num relative h-7 rounded text-xs transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
                            h ? TYPE_STYLE[h.type].cell : dow ? "text-ink-400 hover:bg-wash" : "text-ink-700 hover:bg-wash",
                            !h && edit && "cursor-pointer",
                            isPicked && "ring-2 ring-brand-600 ring-inset",
                            isToday && !h && "font-bold text-brand-700 underline decoration-brand-500 underline-offset-4",
                          )}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {edit && sortedPicked.length > 0 && (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-brand-200 bg-brand-50 px-4 py-2.5 shadow-[0_-4px_12px_-8px_rgba(11,31,58,0.2)]">
              <div className="text-xs text-ink-800">
                已选择 <b className="num text-sm text-brand-700">{sortedPicked.length}</b> 天
                <span className="num ml-2 text-ink-600">（{sortedPicked[0]} 至 {sortedPicked[sortedPicked.length - 1]}）</span>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => setPicked([])}>清空选择</Button>
                <Button size="sm" variant="primary" onClick={() => setDlg(form(undefined, sortedPicked[0], sortedPicked[sortedPicked.length - 1]))}>设置所选 {sortedPicked.length} 天</Button>
              </div>
            </div>
          )}
        </section>
      )}
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </>
  );
}
