import React, { useEffect, useState } from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import { AppIcon } from '../../design-system/icons';
import { getBusinessModuleIcon } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { PanelToolbar, ToolbarAction } from '../../components/common/ListToolbar';
import { IconActionButton } from '../../components/common/Tooltip';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/common/FormControls';
import { DataScopeType, Role } from '../../types/domain';

export const RolesView: React.FC = () => {
  const { state, entityJump, clearEntityJump, jumpToEntity, saveRole, deleteRole } = useAirportStore();
  const { notify } = useToast();

  const [selectedRoleId, setSelectedRoleId] = useState<string>(state.roles[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [dataScope, setDataScope] = useState<DataScopeType>('本部门及下级');
  const [permissionCodes, setPermissionCodes] = useState<string[]>([]);
  const [formError, setFormError] = useState('');

  const selectedRole = state.roles.find((r) => r.id === selectedRoleId) || state.roles[0];
  const boundUsers = selectedRole
    ? state.users.filter((u) => u.roleIds.includes(selectedRole.id))
    : [];

  useEffect(() => {
    if (entityJump?.route === 'sys-roles') {
      if (state.roles.some((r) => r.id === entityJump.entityId)) {
        setSelectedRoleId(entityJump.entityId);
      }
      clearEntityJump();
    }
  }, [entityJump, state.roles, clearEntityJump]);

  const openCreate = () => {
    setEditingId(undefined);
    setName('');
    setCode(`ROLE_CUSTOM_${state.roles.length + 1}`);
    setDescription('');
    setDataScope('本部门及下级');
    setPermissionCodes(['menu:dashboard']);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (role: Role) => {
    setEditingId(role.id);
    setName(role.name);
    setCode(role.code);
    setDescription(role.description);
    setDataScope(role.dataScope);
    setPermissionCodes(role.permissionCodes);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      setFormError('请填写角色名称和角色编码');
      return;
    }
    saveRole({
      id: editingId,
      name: name.trim(),
      code: code.trim(),
      description: description.trim() || '自定义机场运行角色',
      dataScope,
      permissionCodes,
    });
    setModalOpen(false);
    notify({ title: editingId ? '角色权限配置已保存' : '已创建新角色', variant: 'success' });
  };

  const toggleRolePermissionLive = (permCode: string) => {
    if (!selectedRole) return;
    const next = selectedRole.permissionCodes.includes(permCode)
      ? selectedRole.permissionCodes.filter((c) => c !== permCode)
      : [...selectedRole.permissionCodes, permCode];
    saveRole({
      id: selectedRole.id,
      name: selectedRole.name,
      code: selectedRole.code,
      description: selectedRole.description,
      dataScope: selectedRole.dataScope,
      permissionCodes: next,
    });
    notify({ title: `已更新角色「${selectedRole.name}」权限项`, variant: 'success' });
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="角色管理"
        meta={`角色 ${state.roles.length} · 权限项 ${state.permissions.length}`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Role List */}
        <div className="lg:col-span-4 bg-white rounded-[8px] border border-[#E3E0D8] divide-y divide-[#EBE8E1] overflow-hidden">
          <PanelToolbar
            title="业务角色"
            count={state.roles.length}
            actions={<ToolbarAction variant="primary" icon="plus" label="新建角色" onClick={openCreate} />}
          />
          {state.roles.map((r) => {
            const active = selectedRole?.id === r.id;
            const userCount = state.users.filter((u) => u.roleIds.includes(r.id)).length;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRoleId(r.id)}
                className={`w-full text-left p-4 transition-colors ${
                  active ? 'bg-[#EAF0FA]' : 'bg-white hover:bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-semibold text-[14px] ${active ? 'text-[#2457B8]' : 'text-[#141F33]'}`}>
                    {r.name}
                  </span>
                  <span className="font-mono-data text-[11px] text-[#5A6578]">
                    {userCount} 人
                  </span>
                </div>
                <div className="mt-1 text-[12px] text-[#5A6578] line-clamp-2">{r.description}</div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#828B9B]">
                  <span>数据范围：{r.dataScope}</span>
                  <span>权限项 {r.permissionCodes.length}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Role Permission & Bound Users */}
        {selectedRole ? (
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white rounded-[8px] border border-[#E3E0D8] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EBE8E1]">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-[16px] font-semibold text-[#141F33]">{selectedRole.name}</h2>
                    <span className="text-[12px] font-medium text-[#2457B8]">
                      数据范围：{selectedRole.dataScope}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[#5A6578]">
                    编码：{selectedRole.code} · 最近更新：{selectedRole.updatedAt}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(selectedRole)}>
                    编辑角色信息
                  </Button>
                  {!selectedRole.builtin ? (
                    <IconActionButton
                      icon="trash"
                      label="删除自定义角色"
                      tooltip="删除自定义角色（需确认）"
                      variant="danger"
                      onClick={() => setDeleteTarget(selectedRole)}
                    />
                  ) : null}
                </div>
              </div>

              <div className="pt-4">
                <div className="text-[13px] font-semibold text-[#141F33] mb-2.5">
                  角色权限勾选配置（即时生效并写入审计日志）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {state.permissions.map((perm) => {
                    const checked = selectedRole.permissionCodes.includes(perm.code);
                    return (
                      <label
                        key={perm.id}
                        className={`flex items-start gap-2.5 rounded-[7px] border p-2.5 cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#2457B8]/45 bg-[#F6F9FE]'
                            : 'border-[#E3E0D8] bg-white hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <Checkbox.Root
                          checked={checked}
                          onCheckedChange={() => toggleRolePermissionLive(perm.code)}
                          className="mt-0.5 w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white shrink-0"
                        >
                          <Checkbox.Indicator>
                            <AppIcon name="check" size={14} />
                          </Checkbox.Indicator>
                        </Checkbox.Root>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-[#141F33]">{perm.name}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#828B9B]">
                            <AppIcon
                              name={getBusinessModuleIcon(perm.moduleName)}
                              size={14}
                              className="text-[#4C77A3]"
                            />
                            <span>
                              {perm.moduleName} · {perm.type}
                            </span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-[8px] border border-[#E3E0D8] p-4">
              <div className="text-[13px] font-semibold text-[#141F33] mb-2.5">
                关联账号 ({boundUsers.length}) · 点击可跳转查看账号详情
              </div>
              {boundUsers.length === 0 ? (
                <div className="text-[12px] text-[#5A6578] py-3">暂无账号绑定该角色</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {boundUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => jumpToEntity('sys-users', u.id)}
                      className="rounded-[6px] border border-[#E3E0D8] bg-[#FAF9F6] hover:border-[#2457B8] hover:bg-[#EAF0FA] px-3 py-1.5 text-[12px] text-[#141F33] transition-colors inline-flex items-center gap-1.5"
                    >
                      <AppIcon name="user" size={14} className="text-[#2457B8]" />
                      <span className="font-medium">{u.displayName}</span>
                      <span className="font-mono-data text-[#828B9B]">({u.username})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <FormModal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setFormError('');
        }}
        title={editingId ? '编辑角色基本配置' : '新建业务角色'}
        submitLabel="保存角色"
        validationError={formError || null}
        onSubmit={handleSave}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="角色名称" required htmlFor="r-name">
            <TextInput
              id="r-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="角色编码" required htmlFor="r-code">
            <TextInput
              id="r-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
        </div>
        <FormField label="数据权限范围" htmlFor="r-scope">
          <SelectInput
            id="r-scope"
            value={dataScope}
            onChange={(e) => setDataScope(e.target.value as DataScopeType)}
          >
            <option value="全机场">全机场</option>
            <option value="本部门及下级">本部门及下级</option>
            <option value="仅本人">仅本人</option>
          </SelectInput>
        </FormField>
        <FormField label="角色职责说明" htmlFor="r-desc">
          <TextArea
            id="r-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </FormModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="确认删除角色"
        message={`确认删除角色「${deleteTarget?.name}」？已绑定该角色的用户将自动失去对应权限。`}
        danger
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteRole(deleteTarget.id);
          setSelectedRoleId(state.roles[0]?.id || '');
          notify({ title: `已删除角色 ${deleteTarget.name}`, variant: 'success' });
        }}
      />
    </div>
  );
};
