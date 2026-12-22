import React, { useEffect, useMemo, useState } from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import { AppIcon } from '../../design-system/icons';
import { getOperationalStatusMeta } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { useViewMode } from '../../hooks/useViewMode';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Tabs } from '../../components/common/Tabs';
import { FilterToolbar } from '../../components/common/FilterBar';
import { ViewModeSwitch } from '../../components/common/ViewModeSwitch';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { IconActionButton } from '../../components/common/Tooltip';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextInput } from '../../components/common/FormControls';
import { SystemUser } from '../../types/domain';

export const UsersView: React.FC = () => {
  const {
    state,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getDepartmentName,
    saveUser,
    toggleUserStatus,
  } = useAirportStore();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('sys-users', 'list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | '启用' | '禁用'>('all');
  const [selectedUser, setSelectedUser] = useState<SystemUser | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [toggleConfirmUser, setToggleConfirmUser] = useState<SystemUser | null>(null);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [departmentId, setDepartmentId] = useState(state.departments[0]?.id || '');
  const [roleIds, setRoleIds] = useState<string[]>([state.roles[1]?.id || '']);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (entityJump?.route === 'sys-users') {
      const target = state.users.find((u) => u.id === entityJump.entityId);
      if (target) setSelectedUser(target);
      clearEntityJump();
    }
  }, [entityJump, state.users, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${u.username} ${u.displayName} ${getDepartmentName(u.departmentId)} ${u.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.users, statusFilter, search, getDepartmentName]);

  const openCreate = () => {
    setEditingId(undefined);
    setUsername('');
    setDisplayName('');
    setDepartmentId(state.departments[1]?.id || state.departments[0]?.id || '');
    setRoleIds([state.roles[1]?.id || '']);
    setPhone('');
    setEmail('');
    setFormError('');
    setEditOpen(true);
  };

  const openEdit = (u: SystemUser) => {
    setEditingId(u.id);
    setUsername(u.username);
    setDisplayName(u.displayName);
    setDepartmentId(u.departmentId);
    setRoleIds(u.roleIds);
    setPhone(u.phone);
    setEmail(u.email);
    setFormError('');
    setEditOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || roleIds.length === 0) {
      setFormError('请填写登录账号、姓名，并至少分配一个角色');
      return;
    }
    const existing = editingId ? state.users.find((u) => u.id === editingId) : undefined;
    saveUser({
      id: editingId,
      username: username.trim(),
      displayName: displayName.trim(),
      departmentId,
      roleIds,
      phone: phone.trim() || '13887510000',
      email: email.trim() || `${username.trim()}@bsairport-demo.cn`,
      status: existing?.status || '启用',
    });
    setEditOpen(false);
    notify({ title: editingId ? '用户信息已更新' : '已创建系统用户', variant: 'success' });
  };

  const getRoleNames = (ids: string[]) =>
    ids.map((id) => state.roles.find((r) => r.id === id)?.name).filter(Boolean).join('、');

  const columns: TableColumn<SystemUser>[] = [
    {
      key: 'user',
      title: '账号 / 姓名',
      render: (u) => (
        <div>
          <div className="font-semibold text-[#141F33]">{u.displayName}</div>
          <div className="font-mono-data text-[11px] text-[#828B9B]">{u.username}</div>
        </div>
      ),
    },
    {
      key: 'dept',
      title: '所属部门',
      render: (u) => <span className="text-[#141F33]">{getDepartmentName(u.departmentId)}</span>,
    },
    {
      key: 'roles',
      title: '已分配角色',
      render: (u) => <span className="text-[12px] text-[#2457B8] font-medium">{getRoleNames(u.roleIds) || '未分配'}</span>,
    },
    {
      key: 'login',
      title: '最近登录时间 / IP',
      render: (u) => (
        <div className="font-mono-data text-[12px] text-[#5A6578] whitespace-nowrap">
          <div>{u.lastLoginAt}</div>
          <div className="text-[11px] text-[#828B9B]">{u.lastLoginIp}</div>
        </div>
      ),
    },
    {
      key: 'status',
      title: '账号状态',
      render: (u) => <StatusIndicator meta={getOperationalStatusMeta(u.status)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <IconActionButton
            icon="edit"
            label="编辑账号与角色"
            tooltip="编辑账号与角色分配"
            onClick={() => openEdit(u)}
          />
          <IconActionButton
            icon="power"
            label={u.status === '启用' ? '禁用账号' : '启用账号'}
            tooltip={
              u.id === state.currentUserId
                ? '当前登录账号不可禁用'
                : u.status === '启用'
                  ? '禁用系统账号（需确认）'
                  : '启用系统账号（需确认）'
            }
            variant={u.status === '启用' ? 'warning' : 'success'}
            disabled={u.id === state.currentUserId}
            onClick={() => setToggleConfirmUser(u)}
          />
          <IconActionButton
            icon="view"
            label="查看账号详情"
            tooltip="查看账号详情与登录信息"
            onClick={() => setSelectedUser(u)}
          />
        </div>
      ),
    },
  ];

  const liveUser = selectedUser
    ? state.users.find((u) => u.id === selectedUser.id) || selectedUser
    : null;

  const renderUserCard = (u: SystemUser) => (
    <article className="bg-white rounded-[8px] border border-[#E3E0D8] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-[6px] bg-[#EAF0FA] border border-[#C9D9F1] text-[#2457B8] flex items-center justify-center shrink-0">
              <AppIcon name="user" size={14} />
            </span>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => setSelectedUser(u)}
                className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#2457B8] transition-colors truncate max-w-full focus-visible:outline-2 focus-visible:outline-[#2457B8] rounded-[3px]"
              >
                {u.displayName}
              </button>
              <div className="font-mono-data text-[11px] text-[#828B9B] truncate">{u.username}</div>
            </div>
          </div>
          <StatusIndicator meta={getOperationalStatusMeta(u.status)} />
        </div>

        <div className="space-y-1 text-[12px] text-[#414B5E]">
          <div className="flex items-center gap-1.5 truncate">
            <AppIcon name="department" size={14} className="text-[#828B9B]" />
            <span className="truncate">{getDepartmentName(u.departmentId)}</span>
          </div>
          <div className="flex items-center gap-1.5 truncate text-[#2457B8] font-medium">
            <AppIcon name="role" size={14} className="text-[#2457B8]" />
            <span className="truncate">{getRoleNames(u.roleIds) || '未分配'}</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-data text-[11px] text-[#828B9B] truncate">
            <AppIcon name="clock" size={14} />
            <span>
              {u.lastLoginAt} · {u.lastLoginIp}
            </span>
          </div>
        </div>
      </div>

      <div className="pt-2.5 border-t border-[#EBE8E1] flex items-center justify-between gap-2">
        <span className="font-mono-data text-[11px] text-[#828B9B]">{u.phone}</span>
        <div className="flex items-center gap-1 shrink-0">
          <IconActionButton
            icon="edit"
            label={`编辑账号 ${u.username}`}
            tooltip="编辑账号与角色分配"
            onClick={() => openEdit(u)}
          />
          <IconActionButton
            icon="power"
            label={u.status === '启用' ? `禁用账号 ${u.username}` : `启用账号 ${u.username}`}
            tooltip={
              u.id === state.currentUserId
                ? '当前登录账号不可禁用'
                : u.status === '启用'
                  ? '禁用系统账号（需确认）'
                  : '启用系统账号（需确认）'
            }
            variant={u.status === '启用' ? 'warning' : 'success'}
            disabled={u.id === state.currentUserId}
            onClick={() => setToggleConfirmUser(u)}
          />
          <IconActionButton
            icon="view"
            label={`查看账号 ${u.username}`}
            tooltip="查看账号详情与登录信息"
            onClick={() => setSelectedUser(u)}
          />
        </div>
      </div>
    </article>
  );

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="用户管理"
        meta={`账号 ${state.users.length} · 启用 ${state.users.filter((u) => u.status === '启用').length}`}
        actions={
          <Button variant="primary" icon="plus" onClick={openCreate}>
            新增用户账号
          </Button>
        }
      />

      <FilterToolbar
        tabs={
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'all' | '启用' | '禁用')}
            options={[
              { value: 'all', label: '全部账号', count: state.users.length },
              { value: '启用', label: '启用', count: state.users.filter((x) => x.status === '启用').length },
              { value: '禁用', label: '禁用', count: state.users.filter((x) => x.status === '禁用').length },
            ]}
          />
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索账号、姓名、部门或手机号..."
        onReset={() => {
          setSearch('');
        }}
        rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
      >
      </FilterToolbar>

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderUserCard}
        data={filtered}
        rowKey={(u) => u.id}
        onRowClick={(u) => setSelectedUser(u)}
      />

      <DetailDrawer
        open={Boolean(liveUser)}
        onOpenChange={(open) => !open && setSelectedUser(null)}
        title={liveUser ? `用户详情 · ${liveUser.displayName}` : '用户详情'}
        subtitle={liveUser ? `账号：${liveUser.username}` : ''}
        headerMeta={
          liveUser ? (
            <>
              <StatusTag label={liveUser.status} tone={mapStatusToTone(liveUser.status)} />
              <span className="font-mono-data text-[12px] text-[#5A6578]">{liveUser.username}</span>
            </>
          ) : null
        }
        footer={
          liveUser ? (
            <>
              <Button variant="outline" icon="edit" onClick={() => openEdit(liveUser)}>
                编辑账号与角色
              </Button>
              {liveUser.id !== state.currentUserId ? (
                <Button
                  variant={liveUser.status === '启用' ? 'danger' : 'primary'}
                  icon="power"
                  onClick={() => setToggleConfirmUser(liveUser)}
                >
                  {liveUser.status === '启用' ? '禁用账号' : '启用账号'}
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedUser(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveUser ? (
          <>
            <DetailSection title="账号信息与登录审计" icon="user">
              <DetailFieldGrid>
                <DetailField
                  label="联系电话"
                  value={<span className="font-mono-data">{liveUser.phone}</span>}
                />
                <DetailField label="电子邮箱" value={liveUser.email} />
                <DetailField
                  label="最近登录时间"
                  value={<span className="font-mono-data">{liveUser.lastLoginAt}</span>}
                />
                <DetailField
                  label="最近登录 IP"
                  value={<span className="font-mono-data">{liveUser.lastLoginIp}</span>}
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="所属部门与角色权限（点击跳转）" icon="link">
              <div className="space-y-2">
                <EntityLinkButton
                  icon="department"
                  label={`所属部门：${getDepartmentName(liveUser.departmentId)}`}
                  sublabel="前往部门管理查看组织架构与职责范围"
                  onClick={() => {
                    const deptId = liveUser.departmentId;
                    setSelectedUser(null);
                    jumpToEntity('sys-departments', deptId);
                  }}
                />
                {liveUser.roleIds.map((rid) => {
                  const role = state.roles.find((r) => r.id === rid);
                  if (!role) return null;
                  return (
                    <EntityLinkButton
                      key={rid}
                      icon="role"
                      tone="primary"
                      label={`角色：${role.name}`}
                      sublabel={`${role.dataScope} · 已授权 ${role.permissionCodes.length} 项权限`}
                      onClick={() => {
                        setSelectedUser(null);
                        jumpToEntity('sys-roles', role.id);
                      }}
                    />
                  );
                })}
              </div>
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      <FormModal
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setFormError('');
        }}
        title={editingId ? '编辑账号与角色分配' : '新增平台用户'}
        submitLabel="保存账号"
        validationError={formError || null}
        onSubmit={handleSave}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="登录账号" required htmlFor="u-name">
            <TextInput
              id="u-name"
              disabled={Boolean(editingId)}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="显示姓名" required htmlFor="u-disp">
            <TextInput
              id="u-disp"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="所属部门" htmlFor="u-dept">
            <SelectInput
              id="u-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="联系电话" htmlFor="u-phone">
            <TextInput id="u-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </FormField>
        </div>
        <FormField label="分配角色" required>
          <div className="space-y-1.5 rounded-[6px] border border-[#E3E0D8] p-2.5">
            {state.roles.map((r) => {
              const checked = roleIds.includes(r.id);
              return (
                <label key={r.id} className="flex items-center gap-2 text-[13px] cursor-pointer py-1">
                  <Checkbox.Root
                    checked={checked}
                    onCheckedChange={() => {
                      setRoleIds((prev) =>
                        prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                      );
                      if (formError) setFormError('');
                    }}
                    className="w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white"
                  >
                    <Checkbox.Indicator>
                      <AppIcon name="check" size={14} />
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                  <span className="font-medium text-[#141F33]">{r.name}</span>
                  <span className="text-[11px] text-[#828B9B]">({r.dataScope})</span>
                </label>
              );
            })}
          </div>
        </FormField>
      </FormModal>

      <ConfirmModal
        open={Boolean(toggleConfirmUser)}
        onOpenChange={(open) => !open && setToggleConfirmUser(null)}
        title={toggleConfirmUser?.status === '启用' ? '确认禁用系统账号' : '确认启用系统账号'}
        message={
          toggleConfirmUser?.status === '启用'
            ? `确定禁用账号「${toggleConfirmUser.displayName} (${toggleConfirmUser.username})」吗？禁用后该账号将无法登录平台。`
            : `确定重新启用账号「${toggleConfirmUser?.displayName} (${toggleConfirmUser?.username})」吗？`
        }
        confirmLabel={toggleConfirmUser?.status === '启用' ? '确认禁用' : '确认启用'}
        danger={toggleConfirmUser?.status === '启用'}
        onConfirm={() => {
          if (!toggleConfirmUser) return;
          toggleUserStatus(toggleConfirmUser.id);
          notify({ title: `已更新账号 ${toggleConfirmUser.username} 状态`, variant: 'info' });
        }}
      />
    </div>
  );
};
