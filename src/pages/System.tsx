import { useState } from 'react';
import { Ban, Building2, Download, Eye, KeyRound, Pencil, Plus, Power, ScrollText, ShieldCheck } from 'lucide-react';
import { useStore } from '../store';
import { ListPage, type Column } from '../ds/ListPage';
import { Avatar, Button, Checkbox, IconButton, RecordCard, StatusTag, Tag, type Tone } from '../ds/ui';
import { FormModal } from '../ds/forms';
import { InfoDrawer } from '../ds/InfoDrawer';
import { Drawer } from '../ds/overlay';
import { Mono, Two, WithIcon, downloadCsv } from '../ds/cells';
import type { Department, LogEntry, Permission, Role, SysUser } from '../data/types';

/* ═══════════ 用户管理 ═══════════ */
export function UsersPage() {
  const { data, mutate, log, toast } = useStore();
  const [form, setForm] = useState<SysUser | 'new' | null>(null);
  const dept = (id: string) => data.departments.find((d) => d.id === id)?.name ?? '—';
  const role = (u: SysUser) => data.roles.find((r) => r.id === u.roleIds[0])?.name ?? '—';
  const toggle = (u: SysUser) => {
    const s = u.status === '启用' ? '禁用' : '启用';
    mutate((d) => ({ ...d, users: d.users.map((x) => (x.id === u.id ? { ...x, status: s } : x)) })); log('用户管理', `${s}用户`, u.username); toast(`${u.name} 已${s}`);
  };
  const columns: Column<SysUser>[] = [
    { key: 'name', title: '用户', width: 220, render: (u) => <div className="flex items-center gap-3"><Avatar name={u.name} size={32} /><Two a={u.name} b={u.username} mono /></div> },
    { key: 'dept', title: '所属部门', width: 170, render: (u) => dept(u.deptId) },
    { key: 'role', title: '角色', width: 130, render: (u) => <Tag tone="brand">{role(u)}</Tag> },
    { key: 'contact', title: '联系方式', width: 220, render: (u) => <Two a={<Mono>{u.phone}</Mono>} b={u.email} /> },
    { key: 'login', title: '最近登录', width: 180, sort: (a, b) => a.lastLogin.localeCompare(b.lastLogin), render: (u) => <Two a={<Mono>{u.lastLogin}</Mono>} b={u.lastIp} mono /> },
    { key: 'status', title: '状态', width: 90, render: (u) => <StatusTag status={u.status} /> },
  ];
  return (
    <ListPage<SysUser> route="sys-users" description="平台登录账号、所属部门与角色分配"
      primary={{ label: '新增用户', icon: Plus, onClick: () => setForm('new') }}
      kpis={[
        { label: '用户总数', value: data.users.length, unit: '个' }, { label: '已启用', value: data.users.filter((u) => u.status === '启用').length, unit: '个', tone: 'ok', tab: 'on' },
        { label: '已禁用', value: data.users.filter((u) => u.status === '禁用').length, unit: '个', tone: 'warn', tab: 'off' }, { label: '角色数', value: data.roles.length, unit: '个', hint: '含内置角色 4 个' },
      ]}
      tabs={[{ key: 'all', label: '全部用户', filter: () => true }, { key: 'on', label: '已启用', filter: (u) => u.status === '启用' }, { key: 'off', label: '已禁用', filter: (u) => u.status === '禁用' }]}
      rows={data.users} rowKey={(u) => u.id} searchPlaceholder="搜索姓名、账号、手机号…" searchText={(u) => `${u.name}${u.username}${u.phone}${u.email}`}
      filters={[{ key: 'role', label: '全部角色', options: data.roles.map((r) => ({ value: r.id, label: r.name })), match: (u, v) => u.roleIds.includes(v) }, { key: 'dept', label: '全部部门', options: data.departments.map((d) => ({ value: d.id, label: d.name })), match: (u, v) => u.deptId === v }]}
      columns={columns} actionsWidth={90}
      actions={(u) => <><IconButton icon={Pencil} label="编辑" onClick={() => setForm(u)} /><IconButton icon={u.status === '启用' ? Ban : Power} label={u.status === '启用' ? '禁用' : '启用'} tone={u.status === '启用' ? 'bad' : 'ok'} onClick={() => toggle(u)} /></>}
      card={(u) => <RecordCard icon={KeyRound} title={u.name} subtitle={u.username} tag={<StatusTag status={u.status} />} fields={[['部门', dept(u.deptId)], ['角色', role(u)], ['手机', u.phone], ['最近登录', u.lastLogin.slice(5, 16)]]} />}
    >
      {form && (
        <FormModal title={form === 'new' ? '新增用户' : `编辑用户 · ${form.name}`} submitText="保存" onClose={() => setForm(null)}
          initial={form === 'new' ? { status: '启用' } : { name: form.name, username: form.username, deptId: form.deptId, roleId: form.roleIds[0], phone: form.phone, email: form.email, status: form.status }}
          fields={[
            { key: 'name', label: '姓名', required: true }, { key: 'username', label: '登录账号', required: true },
            { key: 'deptId', label: '所属部门', type: 'select', required: true, options: data.departments.map((d) => ({ value: d.id, label: d.name })) },
            { key: 'roleId', label: '角色', type: 'select', required: true, options: data.roles.map((r) => ({ value: r.id, label: r.name })) },
            { key: 'phone', label: '手机号', type: 'tel', required: true }, { key: 'email', label: '邮箱', required: true },
            { key: 'status', label: '状态', type: 'select', required: true, options: ['启用', '禁用'] },
          ]}
          onSubmit={(v) => {
            const base = { name: v.name, username: v.username, deptId: v.deptId, roleIds: [v.roleId], phone: v.phone, email: v.email, status: v.status as SysUser['status'] };
            if (form === 'new') mutate((d) => ({ ...d, users: [...d.users, { id: `usr-${Date.now()}`, lastLogin: '—', lastIp: '—', ...base }] }));
            else mutate((d) => ({ ...d, users: d.users.map((x) => (x.id === form.id ? { ...x, ...base } : x)) }));
            log('用户管理', form === 'new' ? '新增用户' : '编辑用户', v.username); toast(`${v.name} 已保存`);
          }}
        />
      )}
    </ListPage>
  );
}

/* ═══════════ 部门管理 ═══════════ */
export function DepartmentsPage() {
  const { data, mutate, log, toast } = useStore();
  const [form, setForm] = useState<Department | 'new' | null>(null);
  const count = (id: string) => data.people.filter((p) => p.deptId === id).length;
  const columns: Column<Department>[] = [
    { key: 'name', title: '部门', width: 280, render: (d) => <div className={d.parentId ? 'pl-6' : ''}><WithIcon icon={Building2} tone={d.parentId ? 'info' : 'brand'} a={d.name} b={d.description} /></div> },
    { key: 'code', title: '部门编码', width: 130, render: (d) => <Mono strong>{d.code}</Mono> },
    { key: 'leader', title: '负责人', width: 150, render: (d) => <Two a={d.leader} b={d.phone} mono /> },
    { key: 'n', title: '在册人员', width: 100, render: (d) => <Mono>{count(d.id)} 人</Mono> },
    { key: 'status', title: '状态', width: 90, render: (d) => <StatusTag status={d.status} /> },
  ];
  return (
    <ListPage<Department> route="sys-departments" description="机场组织架构与责任部门维护"
      primary={{ label: '新增部门', icon: Plus, onClick: () => setForm('new') }}
      kpis={[{ label: '部门总数', value: data.departments.length, unit: '个' }, { label: '启用中', value: data.departments.filter((d) => d.status === '启用').length, unit: '个', tone: 'ok', tab: 'on' }, { label: '已停用', value: data.departments.filter((d) => d.status === '停用').length, unit: '个' }, { label: '在册人员', value: data.people.length, unit: '人', hint: '含外包与协作' }]}
      tabs={[{ key: 'all', label: '全部部门', filter: () => true }, { key: 'on', label: '启用', filter: (d) => d.status === '启用' }, { key: 'off', label: '停用', filter: (d) => d.status === '停用' }]}
      rows={data.departments} rowKey={(d) => d.id} searchPlaceholder="搜索部门名称、编码、负责人…" searchText={(d) => `${d.name}${d.code}${d.leader}`}
      columns={columns} actionsWidth={60} actions={(d) => <IconButton icon={Pencil} label="编辑" onClick={() => setForm(d)} />}
      card={(d) => <RecordCard icon={Building2} title={d.name} subtitle={d.code} tag={<StatusTag status={d.status} />} fields={[['负责人', d.leader], ['电话', d.phone], ['人员', `${count(d.id)} 人`], ['上级', data.departments.find((x) => x.id === d.parentId)?.name ?? '—']]} />}
    >
      {form && (
        <FormModal title={form === 'new' ? '新增部门' : `编辑部门 · ${form.name}`} submitText="保存" onClose={() => setForm(null)}
          initial={form === 'new' ? { parentId: 'dept-root', status: '启用' } : { name: form.name, code: form.code, parentId: form.parentId ?? '', leader: form.leader, phone: form.phone, description: form.description, status: form.status }}
          fields={[
            { key: 'name', label: '部门名称', required: true }, { key: 'code', label: '部门编码', required: true },
            { key: 'parentId', label: '上级部门', type: 'select', options: data.departments.filter((d) => form === 'new' || d.id !== form.id).map((d) => ({ value: d.id, label: d.name })) },
            { key: 'leader', label: '负责人', required: true }, { key: 'phone', label: '联系电话', type: 'tel', required: true },
            { key: 'status', label: '状态', type: 'select', required: true, options: ['启用', '停用'] },
            { key: 'description', label: '职责说明', type: 'textarea' },
          ]}
          onSubmit={(v) => {
            const base = { ...v, parentId: v.parentId || null } as unknown as Department;
            if (form === 'new') mutate((d) => ({ ...d, departments: [...d.departments, { ...base, id: `dept-${Date.now()}` }] }));
            else mutate((d) => ({ ...d, departments: d.departments.map((x) => (x.id === form.id ? { ...x, ...base } : x)) }));
            log('部门管理', form === 'new' ? '新增部门' : '编辑部门', v.code); toast(`${v.name} 已保存`);
          }}
        />
      )}
    </ListPage>
  );
}

/* ═══════════ 角色管理 ═══════════ */
export function RolesPage() {
  const { data, mutate, log, toast } = useStore();
  const [form, setForm] = useState<Role | 'new' | null>(null);
  const [cfg, setCfg] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const users = (r: Role) => data.users.filter((u) => u.roleIds.includes(r.id)).length;
  const cur = data.roles.find((r) => r.id === cfg) ?? null;
  const open = (r: Role) => { setDraft(r.perms); setCfg(r.id); };
  const columns: Column<Role>[] = [
    { key: 'name', title: '角色', width: 280, render: (r) => <WithIcon icon={ShieldCheck} tone={r.builtin ? 'brand' : 'neutral'} a={<span className="flex items-center gap-1.5">{r.name}{r.builtin && <Tag>内置</Tag>}</span>} b={r.description} /> },
    { key: 'code', title: '角色编码', width: 190, render: (r) => <Mono strong>{r.code}</Mono> },
    { key: 'scope', title: '数据范围', width: 130, render: (r) => <Tag tone="info">{r.scope}</Tag> },
    { key: 'perms', title: '权限点', width: 90, render: (r) => <Mono>{r.perms.length} 项</Mono> },
    { key: 'users', title: '关联用户', width: 90, render: (r) => <Mono>{users(r)} 人</Mono> },
    { key: 'upd', title: '最近更新', width: 160, render: (r) => <Mono>{r.updatedAt}</Mono> },
  ];
  return (
    <ListPage<Role> route="sys-roles" description="角色、数据范围与权限点配置，权限变更全程留痕"
      primary={{ label: '新增角色', icon: Plus, onClick: () => setForm('new') }}
      kpis={[{ label: '角色总数', value: data.roles.length, unit: '个' }, { label: '内置角色', value: data.roles.filter((r) => r.builtin).length, unit: '个', tab: 'builtin' }, { label: '自定义角色', value: data.roles.filter((r) => !r.builtin).length, unit: '个', tab: 'custom' }, { label: '权限点总数', value: data.permissions.length, unit: '项' }]}
      tabs={[{ key: 'all', label: '全部角色', filter: () => true }, { key: 'builtin', label: '内置角色', filter: (r) => r.builtin }, { key: 'custom', label: '自定义角色', filter: (r) => !r.builtin }]}
      rows={data.roles} rowKey={(r) => r.id} searchPlaceholder="搜索角色名称、编码…" searchText={(r) => `${r.name}${r.code}${r.description}`}
      filters={[{ key: 'scope', label: '全部数据范围', options: ['全机场', '本部门及下级', '仅本人'], match: (r, v) => r.scope === v }]}
      columns={columns} onRowClick={open} actionsWidth={90}
      actions={(r) => <><IconButton icon={KeyRound} label="配置权限" tone="brand" onClick={() => open(r)} /><IconButton icon={Pencil} label="编辑" onClick={() => setForm(r)} /></>}
      card={(r) => <RecordCard icon={ShieldCheck} title={r.name} subtitle={r.code} tag={r.builtin ? <Tag>内置</Tag> : undefined} onClick={() => open(r)} fields={[['数据范围', r.scope], ['权限点', `${r.perms.length} 项`], ['关联用户', `${users(r)} 人`], ['更新', r.updatedAt.slice(5, 10)]]} />}
    >
      {form && (
        <FormModal title={form === 'new' ? '新增角色' : `编辑角色 · ${form.name}`} submitText="保存" onClose={() => setForm(null)}
          initial={form === 'new' ? { scope: '本部门及下级' } : { name: form.name, code: form.code, scope: form.scope, description: form.description }}
          fields={[{ key: 'name', label: '角色名称', required: true }, { key: 'code', label: '角色编码', required: true }, { key: 'scope', label: '数据范围', type: 'select', required: true, options: ['全机场', '本部门及下级', '仅本人'] }, { key: 'description', label: '角色说明', type: 'textarea', required: true }]}
          onSubmit={(v) => {
            if (form === 'new') mutate((d) => ({ ...d, roles: [...d.roles, { id: `role-${Date.now()}`, builtin: false, perms: ['menu:dashboard'], updatedAt: '2026-12-18 14:30:00', ...v } as Role] }));
            else mutate((d) => ({ ...d, roles: d.roles.map((x) => (x.id === form.id ? { ...x, ...v } as Role : x)) }));
            log('角色管理', form === 'new' ? '新增角色' : '编辑角色', v.code); toast(`${v.name} 已保存`);
          }}
        />
      )}
      {cur && (
        <Drawer size="md" eyebrow={cur.code} title={`配置权限 · ${cur.name}`} description={`已选 ${draft.length} / ${data.permissions.length} 项权限点`} onClose={() => setCfg(null)}
          footer={<><Button onClick={() => setCfg(null)}>取消</Button><Button variant="primary" onClick={() => { mutate((d) => ({ ...d, roles: d.roles.map((r) => (r.id === cur.id ? { ...r, perms: draft, updatedAt: '2026-12-18 14:30:00' } : r)) })); log('角色管理', '修改角色权限', cur.name); toast(`${cur.name} 权限已更新`); setCfg(null); }}>保存权限</Button></>}>
          {(['菜单权限', '操作权限', '数据权限'] as const).map((type) => {
            const list = data.permissions.filter((p) => p.type === type);
            const all = list.every((p) => draft.includes(p.code));
            return (
              <section key={type} className="border-b border-line-soft px-6 py-5">
                <div className="mb-3 flex items-center justify-between"><h4 className="text-[13px] font-semibold">{type}</h4>
                  <Checkbox checked={all} onChange={(v) => setDraft(v ? [...new Set([...draft, ...list.map((p) => p.code)])] : draft.filter((c) => !list.some((p) => p.code === c)))} label="全选" /></div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                  {list.map((p) => <Checkbox key={p.code} checked={draft.includes(p.code)} onChange={(v) => setDraft(v ? [...draft, p.code] : draft.filter((c) => c !== p.code))} label={p.name} />)}
                </div>
              </section>
            );
          })}
        </Drawer>
      )}
    </ListPage>
  );
}

/* ═══════════ 权限管理 ═══════════ */
export function PermissionsPage() {
  const { data } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const roles = (p: Permission) => data.roles.filter((r) => r.perms.includes(p.code));
  const cur = data.permissions.find((p) => p.id === sel) ?? null;
  const tone: Record<string, Tone> = { 菜单权限: 'brand', 页面权限: 'info', 操作权限: 'warn', 数据权限: 'violet' };
  const columns: Column<Permission>[] = [
    { key: 'name', title: '权限名称', width: 220, render: (p) => <Two a={p.name} b={p.description} /> },
    { key: 'code', title: '权限编码', width: 200, render: (p) => <Mono strong>{p.code}</Mono> },
    { key: 'type', title: '类型', width: 110, render: (p) => <Tag tone={tone[p.type]}>{p.type}</Tag> },
    { key: 'module', title: '所属模块', width: 140, render: (p) => p.module },
    { key: 'roles', title: '已授予角色', render: (p) => <div className="flex flex-wrap gap-1">{roles(p).map((r) => <Tag key={r.id}>{r.name}</Tag>)}</div> },
  ];
  return (
    <ListPage<Permission> route="sys-permissions" description="菜单、操作与数据权限点清单（只读，由系统版本定义）"
      kpis={[{ label: '权限点总数', value: data.permissions.length, unit: '项' }, { label: '菜单权限', value: data.permissions.filter((p) => p.type === '菜单权限').length, unit: '项', tab: 'menu' }, { label: '操作权限', value: data.permissions.filter((p) => p.type === '操作权限').length, unit: '项', tab: 'op' }, { label: '数据权限', value: data.permissions.filter((p) => p.type === '数据权限').length, unit: '项' }]}
      tabs={[{ key: 'all', label: '全部权限', filter: () => true }, { key: 'menu', label: '菜单权限', filter: (p) => p.type === '菜单权限' }, { key: 'op', label: '操作权限', filter: (p) => p.type === '操作权限' }, { key: 'data', label: '数据权限', filter: (p) => p.type === '数据权限' }]}
      rows={data.permissions} rowKey={(p) => p.id} searchPlaceholder="搜索权限名称、编码、模块…" searchText={(p) => `${p.name}${p.code}${p.module}`}
      filters={[{ key: 'module', label: '全部模块', options: [...new Set(data.permissions.map((p) => p.module))], match: (p, v) => p.module === v }]}
      columns={columns} onRowClick={(p) => setSel(p.id)} selectedKey={sel} actionsWidth={60} actions={(p) => <IconButton icon={Eye} label="详情" onClick={() => setSel(p.id)} />}
      card={(p) => <RecordCard icon={KeyRound} title={p.name} subtitle={p.code} tag={<Tag tone={tone[p.type]}>{p.type}</Tag>} onClick={() => setSel(p.id)} fields={[['模块', p.module], ['授予角色', `${roles(p).length} 个`]]} />}
    >
      {cur && <InfoDrawer eyebrow={cur.code} title={cur.name} status={<Tag tone={tone[cur.type]}>{cur.type}</Tag>} description={cur.description} onClose={() => setSel(null)}
        sections={[{ title: '权限定义', items: [['所属模块', cur.module], ['类型', cur.type]] }, { title: '已授予角色', content: <div className="flex flex-wrap gap-2">{roles(cur).map((r) => <Tag key={r.id} tone="brand">{r.name}</Tag>)}</div> }]} />}
    </ListPage>
  );
}

/* ═══════════ 系统日志 ═══════════ */
export function LogsPage() {
  const { data, toast } = useStore();
  const columns: Column<LogEntry>[] = [
    { key: 'time', title: '时间', width: 170, sort: (a, b) => a.time.localeCompare(b.time), render: (l) => <Mono>{l.time}</Mono> },
    { key: 'op', title: '操作人', width: 120, render: (l) => <span className="flex items-center gap-2"><Avatar name={l.operator} size={22} tone={l.operator === '系统' ? 'neutral' : 'brand'} />{l.operator}</span> },
    { key: 'module', title: '模块', width: 140, render: (l) => l.module },
    { key: 'action', title: '操作', width: 160, render: (l) => <span className="font-medium">{l.action}</span> },
    { key: 'target', title: '操作对象', width: 190, render: (l) => <Mono>{l.target}</Mono> },
    { key: 'level', title: '级别', width: 90, render: (l) => <StatusTag status={l.level} dot={false} /> },
    { key: 'result', title: '结果', width: 90, render: (l) => <StatusTag status={l.result} /> },
    { key: 'ip', title: 'IP 地址', width: 130, render: (l) => <Mono>{l.ip}</Mono> },
  ];
  return (
    <ListPage<LogEntry> route="sys-logs" description="全平台操作、登录与处置动作的不可篡改审计记录"
      secondary={[{ label: '导出日志', icon: Download, onClick: () => { downloadCsv('system-logs.csv', ['时间', '操作人', '模块', '操作', '对象', '级别', '结果', 'IP'], data.logs.map((l) => [l.time, l.operator, l.module, l.action, l.target, l.level, l.result, l.ip])); toast('已导出系统日志', 'info'); } }]}
      kpis={[{ label: '日志总量', value: data.logs.length, unit: '条' }, { label: '审计事件', value: data.logs.filter((l) => l.level === '审计').length, unit: '条', tone: 'brand', tab: 'audit' }, { label: '警示事件', value: data.logs.filter((l) => l.level === '警示').length, unit: '条', tone: 'warn', tab: 'warn' }, { label: '失败操作', value: data.logs.filter((l) => l.result === '失败').length, unit: '条', tone: 'bad' }]}
      tabs={[{ key: 'all', label: '全部日志', filter: () => true }, { key: 'audit', label: '审计', filter: (l) => l.level === '审计' }, { key: 'warn', label: '警示', filter: (l) => l.level === '警示' }, { key: 'info', label: '信息', filter: (l) => l.level === '信息' }]}
      rows={data.logs} rowKey={(l) => l.id} searchPlaceholder="搜索操作人、操作、对象、IP…" searchText={(l) => `${l.operator}${l.action}${l.target}${l.ip}${l.module}`}
      filters={[{ key: 'module', label: '全部模块', options: [...new Set(data.logs.map((l) => l.module))], match: (l, v) => l.module === v }, { key: 'result', label: '全部结果', options: ['成功', '失败'], match: (l, v) => l.result === v }]}
      columns={columns} defaultSort={{ key: 'time', dir: 'desc' }}
      card={(l) => <RecordCard icon={ScrollText} tone={l.level === '警示' ? 'warn' : l.level === '审计' ? 'info' : 'neutral'} title={`${l.operator} · ${l.action}`} subtitle={l.time} tag={<StatusTag status={l.result} />} fields={[['模块', l.module], ['对象', l.target], ['级别', l.level], ['IP', l.ip]]} />}
    />
  );
}
