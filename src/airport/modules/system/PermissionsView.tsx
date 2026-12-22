import React, { useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getBusinessModuleIcon } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { PageHeader } from '../../components/common/PageHeader';
import { Tabs } from '../../components/common/Tabs';
import { FilterBar } from '../../components/common/FilterBar';
import { DataTable, TableColumn } from '../../components/common/DataTable';
import { SelectInput } from '../../components/common/FormControls';
import { StatusTag, SemanticTone } from '../../components/common/StatusTag';
import { AppTooltip, IconActionButton } from '../../components/common/Tooltip';
import {
  DetailDrawer,
  DetailField,
  DetailFieldGrid,
  DetailSection,
  EntityLinkButton,
} from '../../components/common/Drawer';
import { PermissionItem } from '../../types/domain';

function getPermissionTone(type: PermissionItem['type']): SemanticTone {
  switch (type) {
    case '操作权限':
      return 'warning';
    case '数据权限':
      return 'info';
    case '页面权限':
      return 'primary';
    default:
      return 'neutral';
  }
}

export const PermissionsView: React.FC = () => {
  const { state, currentUser, effectivePermissions, jumpToEntity } = useAirportStore();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PermissionItem['type']>('all');
  const [selectedPerm, setSelectedPerm] = useState<PermissionItem | null>(null);

  const filtered = useMemo(() => {
    return state.permissions.filter((p) => {
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${p.name} ${p.code} ${p.moduleName} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.permissions, typeFilter, search]);

  const columns: TableColumn<PermissionItem>[] = useMemo(
    () => [
      {
        key: 'name',
        title: '权限项与标识码',
        sortable: true,
        sortValue: (p) => p.code,
        render: (perm) => (
          <div>
            <div className="font-medium text-[#141F33]">{perm.name}</div>
            <div className="font-mono-data text-[11px] text-[#828B9B]">{perm.code}</div>
          </div>
        ),
      },
      {
        key: 'moduleName',
        title: '所属模块',
        sortable: true,
        sortValue: (p) => p.moduleName,
        render: (perm) => (
          <span className="inline-flex items-center gap-2 text-[#141F33] whitespace-nowrap">
            <AppIcon
              name={getBusinessModuleIcon(perm.moduleName)}
              size={14}
              className="text-[#3F6590]"
            />
            <span>{perm.moduleName}</span>
          </span>
        ),
      },
      {
        key: 'type',
        title: '权限层级',
        sortable: true,
        sortValue: (p) => p.type,
        render: (perm) => (
          <span
            className={`text-[12px] font-medium whitespace-nowrap ${
              perm.type === '操作权限'
                ? 'text-[#8E5B0B]'
                : perm.type === '数据权限'
                  ? 'text-[#3F6590]'
                  : 'text-[#1B4698]'
            }`}
          >
            {perm.type}
          </span>
        ),
      },
      ...state.roles.map((role) => ({
        key: `role_${role.id}`,
        title: role.name,
        align: 'center' as const,
        render: (perm: PermissionItem) => {
          const granted = role.permissionCodes.includes(perm.code);
          return (
            <div className="flex justify-center">
              <AppTooltip
                content={
                  granted
                    ? `${role.name}（${role.dataScope}）：已授权「${perm.name}」`
                    : `${role.name}（${role.dataScope}）：未授权「${perm.name}」`
                }
              >
                <span
                  tabIndex={0}
                  role="img"
                  aria-label={`${role.name} ${granted ? '已授权' : '未授权'} ${perm.name}`}
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full focus-visible:outline-2 focus-visible:outline-[#2457B8] ${
                    granted ? 'bg-[#E7F2ED] text-[#1D7A5C]' : 'text-[#C7C2B6]'
                  }`}
                >
                  {granted ? <AppIcon name="check" size={14} /> : '—'}
                </span>
              </AppTooltip>
            </div>
          );
        },
      })),
      {
        key: 'actions',
        title: '操作',
        align: 'right',
        render: (perm) => (
          <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
            <IconActionButton
              icon="view"
              label={`查看权限 ${perm.name}`}
              tooltip="查看权限定义与授权角色"
              onClick={() => setSelectedPerm(perm)}
            />
          </div>
        ),
      },
    ],
    [state.roles]
  );

  const grantedRolesForSelected = useMemo(() => {
    if (!selectedPerm) return [];
    return state.roles.filter((r) => r.permissionCodes.includes(selectedPerm.code));
  }, [selectedPerm, state.roles]);

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="权限管理"
        meta={`当前生效 ${effectivePermissions.size} / ${state.permissions.length}`}
      />

      {/* Current User Effective Summary */}
      <div className="bg-white rounded-[8px] border border-[#E3E0D8] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-[7px] bg-[#EAF0FA] text-[#2457B8] flex items-center justify-center">
            <AppIcon name="permissionShield" size={16} />
          </div>
          <div>
            <div className="text-[13px] font-semibold text-[#141F33]">
              当前账号生效权限：{currentUser.displayName}
            </div>
            <div className="text-[12px] text-[#5A6578]">
              已继承 {effectivePermissions.size} / {state.permissions.length} 项权限（可在右上角账号菜单切换演示视角）
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#5A6578] tabular-nums">
          {(['菜单权限', '页面权限', '操作权限', '数据权限'] as const).map((t, idx) => (
            <React.Fragment key={t}>
              {idx > 0 ? <span className="text-[#D6D2C8]">·</span> : null}
              <span>
                {t}{' '}
                <strong className="font-semibold text-[#141F33]">
                  {state.permissions.filter((p) => p.type === t).length}
                </strong>
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>

      <FilterBar
        tabs={
          <Tabs
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as 'all' | PermissionItem['type'])}
            options={[
              { value: 'all', label: '全部权限', count: state.permissions.length },
              { value: '菜单权限', label: '菜单权限', count: state.permissions.filter((x) => x.type === '菜单权限').length },
              { value: '页面权限', label: '页面权限', count: state.permissions.filter((x) => x.type === '页面权限').length },
              { value: '操作权限', label: '操作权限', count: state.permissions.filter((x) => x.type === '操作权限').length },
              { value: '数据权限', label: '数据权限', count: state.permissions.filter((x) => x.type === '数据权限').length },
            ]}
          />
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索权限名称、标识码或所属模块..."
        onReset={() => {
          setSearch('');
        }}
      >
      </FilterBar>

      <DataTable
        columns={columns}
        data={filtered}
        rowKey={(p) => p.id}
        onRowClick={(p) => setSelectedPerm(p)}
        emptyTitle="未找到匹配的权限项"
        emptyDescription="请尝试调整搜索关键词或重置筛选条件"
        onEmptyAction={() => {
          setSearch('');
          setTypeFilter('all');
        }}
      />

      <DetailDrawer
        open={Boolean(selectedPerm)}
        onOpenChange={(open) => !open && setSelectedPerm(null)}
        title={selectedPerm?.name || '权限项详情'}
        subtitle={selectedPerm ? `${selectedPerm.moduleName} · ${selectedPerm.code}` : ''}
        headerMeta={
          selectedPerm ? (
            <>
              <StatusTag label={selectedPerm.type} tone={getPermissionTone(selectedPerm.type)} />
              <StatusTag
                label={effectivePermissions.has(selectedPerm.code) ? '当前账号已生效' : '当前账号未授权'}
                tone={effectivePermissions.has(selectedPerm.code) ? 'success' : 'neutral'}
              />
            </>
          ) : null
        }
      >
        {selectedPerm ? (
          <div className="space-y-5">
            <DetailSection title="权限定义与作用域" icon="permissionShield">
              <DetailFieldGrid>
                <DetailField label="权限名称" value={selectedPerm.name} />
                <DetailField
                  label="权限标识码"
                  value={<span className="font-mono-data">{selectedPerm.code}</span>}
                />
                <DetailField label="所属模块" value={selectedPerm.moduleName} />
                <DetailField label="权限层级" value={selectedPerm.type} />
                <DetailField
                  label="职责说明"
                  value={selectedPerm.description}
                  spanFull
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection
              title={`已授权角色（${grantedRolesForSelected.length}）`}
              icon="roleKey"
            >
              {grantedRolesForSelected.length === 0 ? (
                <div className="rounded-[8px] border border-[#E3E0D8] bg-[#FAF9F6] px-3.5 py-3 text-[12px] text-[#5A6578]">
                  暂无角色勾选该权限项
                </div>
              ) : (
                <div className="space-y-2">
                  {grantedRolesForSelected.map((role) => (
                    <EntityLinkButton
                      key={role.id}
                      icon="roleKey"
                      label={role.name}
                      sublabel={`${role.dataScope} · 共 ${role.permissionCodes.length} 项权限`}
                      onClick={() => {
                        setSelectedPerm(null);
                        jumpToEntity('sys-roles', role.id);
                      }}
                    />
                  ))}
                </div>
              )}
            </DetailSection>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};

