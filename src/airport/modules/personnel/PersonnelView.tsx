import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getOperationalStatusMeta, getPersonTypeMeta } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { useViewMode } from '../../hooks/useViewMode';
import { Button } from '../../components/common/Button';
import { FilterField, ListToolbar, ToolbarAction } from '../../components/common/ListToolbar';
import { Select } from '../../components/common/Select';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { getCredentialValidity } from '../../services/domainLogic';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextInput } from '../../components/common/FormControls';
import { Personnel } from '../../types/domain';

export const PersonnelView: React.FC = () => {
  const {
    state,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getDepartmentName,
    getBadgeCode,
    getZoneName,
    savePersonnel,
    togglePersonnelStatus,
    hasPermission,
  } = useAirportStore();
  const canEdit = hasPermission('action:archive-edit');
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('personnel', 'list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | Personnel['personType']>('all');
  const [selectedPerson, setSelectedPerson] = useState<Personnel | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [toggleConfirmPerson, setToggleConfirmPerson] = useState<Personnel | null>(null);

  const [name, setName] = useState('');
  const [empNo, setEmpNo] = useState('');
  const [departmentId, setDepartmentId] = useState(state.departments[1]?.id || '');
  const [post, setPost] = useState('');
  const [personType, setPersonType] = useState<Personnel['personType']>('机场正式员工');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');

  const getActiveAuthSchemes = (personId: string) =>
    state.authorizations.filter(
      (a) => a.status === '已授权' && a.personnelIds.includes(personId)
    );

  useEffect(() => {
    if (entityJump?.route === 'personnel') {
      const target = state.personnel.find((p) => p.id === entityJump.entityId);
      if (target) setSelectedPerson(target);
      clearEntityJump();
    }
  }, [entityJump, state.personnel, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.personnel.filter((p) => {
      if (deptFilter !== 'all' && p.departmentId !== deptFilter) return false;
      if (typeFilter !== 'all' && p.personType !== typeFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${p.name} ${p.empNo} ${p.post} ${getDepartmentName(p.departmentId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.personnel, deptFilter, typeFilter, search, getDepartmentName, statusFilter]);

  const openCreate = () => {
    setEditingId(undefined);
    setName('');
    setEmpNo(`BS-${1100 + state.personnel.length}`);
    setDepartmentId(state.departments[1]?.id || '');
    setPost('');
    setPersonType('机场正式员工');
    setPhone('');
    setFormError('');
    setEditOpen(true);
  };

  const openEdit = (p: Personnel) => {
    setEditingId(p.id);
    setName(p.name);
    setEmpNo(p.empNo);
    setDepartmentId(p.departmentId);
    setPost(p.post);
    setPersonType(p.personType);
    setPhone(p.phone);
    setFormError('');
    setEditOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !empNo.trim() || !post.trim()) {
      setFormError('请填写姓名、工号和岗位名称');
      return;
    }
    const existing = editingId ? state.personnel.find((p) => p.id === editingId) : undefined;
    savePersonnel({
      id: editingId,
      empNo: empNo.trim(),
      name: name.trim(),
      departmentId,
      post: post.trim(),
      personType,
      phone: phone.trim() || '13887510000',
      badgeId: existing?.badgeId ?? null,
      status: existing?.status || '在岗',
      safetyTrainingValidUntil: existing?.safetyTrainingValidUntil || '2027-12-31',
    });
    setEditOpen(false);
    notify({ title: editingId ? '人员档案已更新' : '已新增人员档案', variant: 'success' });
  };

  const columns: TableColumn<Personnel>[] = [
    {
      key: 'personType',
      title: '类别',
      align: 'center',
      render: (p) => {
        const meta = getPersonTypeMeta(p.personType);
        return (
          <div className="flex justify-center">
            <SemanticIcon
              icon={meta.icon}
              label={meta.label}
              description={meta.description}
              toneClass={meta.toneClass}
              surfaceClass={meta.surfaceClass}
              size={14}
            />
          </div>
        );
      },
    },
    {
      key: 'name',
      title: '姓名 / 工号',
      render: (p) => (
        <div>
          <div className="font-semibold text-[#141F33]">{p.name}</div>
          <div className="font-mono-data text-[11px] text-[#828B9B]">{p.empNo}</div>
        </div>
      ),
    },
    {
      key: 'dept',
      title: '所属部门与岗位',
      render: (p) => (
        <div>
          <div className="text-[#141F33]">{getDepartmentName(p.departmentId)}</div>
          <div className="text-[12px] text-[#5A6578]">{p.post}</div>
        </div>
      ),
    },
    {
      key: 'badge',
      title: '工牌绑定',
      render: (p) => (
        <span
          className={`inline-flex items-center gap-1.5 font-mono-data text-[12px] ${
            p.badgeId ? 'text-[#1A5FD0]' : 'text-[#828B9B]'
          }`}
        >
          <AppIcon name="badgeContact" size={14} />
          <span>{getBadgeCode(p.badgeId)}</span>
        </span>
      ),
    },
    {
      key: 'auth',
      title: '授权状态',
      render: (p) => {
        const schemes = getActiveAuthSchemes(p.id);
        return (
          <StatusIndicator
            meta={getOperationalStatusMeta(
              schemes.length > 0 ? '已授权' : '未授权',
              schemes.length > 0
                ? `已关联 ${schemes.length} 项有效授权方案`
                : '当前未匹配生效授权方案'
            )}
            labelOverride={schemes.length > 0 ? `已授权 (${schemes.length})` : '未授权'}
          />
        );
      },
    },
    {
      key: 'status',
      title: '在岗状态',
      render: (p) => <StatusIndicator meta={getOperationalStatusMeta(p.status)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (p) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <IconActionButton
            icon="edit" disabled={!canEdit}
            label="编辑人员档案"
            tooltip="编辑人员档案"
            onClick={() => openEdit(p)}
          />
          <IconActionButton
            icon="power" disabled={!canEdit}
            label={p.status === '停用' ? '启用人员' : '停用人员'}
            tooltip={p.status === '停用' ? '恢复在岗启用（需确认）' : '停用人员通行权限（需确认）'}
            variant={p.status === '停用' ? 'success' : 'warning'}
            onClick={() => setToggleConfirmPerson(p)}
          />
          <IconActionButton
            icon="view"
            label="查看人员档案"
            tooltip="查看人员档案与通行记录"
            onClick={() => setSelectedPerson(p)}
          />
        </div>
      ),
    },
  ];

  const livePerson = selectedPerson
    ? state.personnel.find((p) => p.id === selectedPerson.id) || selectedPerson
    : null;
  const personAccessLogs = livePerson
    ? state.runwayAccessRecords.filter(
        (r) => r.targetType === 'personnel' && r.targetId === livePerson.id
      )
    : [];

  const renderPersonCard = (p: Personnel) => {
    const typeMeta = getPersonTypeMeta(p.personType);
    const schemes = getActiveAuthSchemes(p.id);
    const boundBadge = p.badgeId ? state.badges.find((b) => b.id === p.badgeId) : null;

    return (
      <article className="bg-white rounded-[10px] border border-[#E3E8F0] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SemanticIcon
                icon={typeMeta.icon}
                label={typeMeta.label}
                description={typeMeta.description}
                toneClass={typeMeta.toneClass}
                surfaceClass={typeMeta.surfaceClass}
                size={14}
              />
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedPerson(p)}
                  className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#1A5FD0] transition-colors truncate max-w-full focus-visible:outline-2 focus-visible:outline-[#1A5FD0] rounded-[3px]"
                >
                  {p.name}
                </button>
                <div className="font-mono-data text-[11px] text-[#828B9B] truncate">{p.empNo}</div>
              </div>
            </div>
            <StatusIndicator meta={getOperationalStatusMeta(p.status)} />
          </div>

          <div className="space-y-1.5 text-[12px] text-[#414B5E]">
            <div className="flex items-center gap-1.5 truncate">
              <AppIcon name="department" size={14} className="text-[#828B9B]" />
              <span className="truncate">
                {getDepartmentName(p.departmentId)} · {p.post}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 font-mono-data text-[12px] ${
                  p.badgeId ? 'text-[#1A5FD0]' : 'text-[#828B9B]'
                }`}
              >
                <AppIcon name="badgeContact" size={14} />
                <span>{getBadgeCode(p.badgeId)}</span>
              </span>
              {boundBadge ? (
                <StatusIndicator
                  meta={getOperationalStatusMeta(
                    boundBadge.onlineStatus,
                    `绑定工牌 ${boundBadge.code} 当前状态：${boundBadge.onlineStatus}`
                  )}
                />
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2">
              <StatusIndicator
                meta={getOperationalStatusMeta(
                  schemes.length > 0 ? '已授权' : '未授权',
                  schemes.length > 0
                    ? `已关联 ${schemes.length} 项有效授权方案`
                    : '当前未匹配生效授权方案'
                )}
                labelOverride={schemes.length > 0 ? `已授权 (${schemes.length})` : '未授权'}
              />
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBEFF5] flex items-center justify-between gap-2">
          <span
            className={`font-mono-data text-[11px] truncate ${
              getCredentialValidity(p.safetyTrainingValidUntil) === 'expired' ? 'text-[#C13A3A] font-medium' : 'text-[#828B9B]'
            }`}
          >
            培训至 {p.safetyTrainingValidUntil}
            {getCredentialValidity(p.safetyTrainingValidUntil) === 'expired' ? ' · 已过期' : ''}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <IconActionButton
              icon="edit" disabled={!canEdit}
              label={`编辑人员 ${p.name}`}
              tooltip="编辑人员档案"
              onClick={() => openEdit(p)}
            />
            <IconActionButton
              icon="power" disabled={!canEdit}
              label={p.status === '停用' ? `启用人员 ${p.name}` : `停用人员 ${p.name}`}
              tooltip={p.status === '停用' ? '恢复在岗启用（需确认）' : '停用人员通行权限（需确认）'}
              variant={p.status === '停用' ? 'success' : 'warning'}
              onClick={() => setToggleConfirmPerson(p)}
            />
            <IconActionButton
              icon="view"
              label={`查看人员 ${p.name}`}
              tooltip="查看人员档案与通行记录"
              onClick={() => setSelectedPerson(p)}
            />
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3">
      <ListToolbar
        tabs={{
          value: typeFilter,
          onChange: (v) => setTypeFilter(v as 'all' | Personnel['personType']),
          options: [
            { value: 'all', label: '全部人员', count: state.personnel.length },
            ...(['机场正式员工', '外包保障人员', '监管检查人员', '航司协作人员'] as const).map((st) => ({
              value: st,
              label: st,
              count: state.personnel.filter((x) => x.personType === st).length,
            })),
          ],
        }}
        search={{ value: search, onChange: setSearch, placeholder: '搜索姓名、工号、岗位或部门...' }}
        activeFilterCount={(deptFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)}
        onResetFilters={() => { setDeptFilter('all'); setStatusFilter('all'); }}
        resultCount={filtered.length}
        filters={<>
          <FilterField label="所属部门">
            <Select className="w-full" aria-label="按所属部门筛选" placeholder="全部" value={deptFilter} onChange={setDeptFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...state.departments.map((d) => ({ value: d.id, label: d.name }))]} />
          </FilterField>
          <FilterField label="在岗状态">
            <Select className="w-full" aria-label="按在岗状态筛选" placeholder="全部" value={statusFilter} onChange={setStatusFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...['在岗', '休假', '停用'].map((v) => ({ value: v, label: v }))]} />
          </FilterField>
        </>}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        actions={
          <ToolbarAction
            variant="primary"
            icon="plus"
            label="新增人员档案"
            disabled={!canEdit}
            disabledReason="当前账号无档案维护权限"
            onClick={openCreate}
          />
        }
      />

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderPersonCard}
        data={filtered}
        rowKey={(p) => p.id}
        onRowClick={(p) => setSelectedPerson(p)}
      />

      <DetailDrawer
        open={Boolean(livePerson)}
        onOpenChange={(open) => !open && setSelectedPerson(null)}
        title={livePerson ? `人员档案 · ${livePerson.name}` : '人员详情'}
        subtitle={livePerson ? `${livePerson.empNo} · ${livePerson.post}` : ''}
        headerMeta={
          livePerson ? (
            <>
              <StatusTag label={livePerson.status} tone={mapStatusToTone(livePerson.status)} />
              <span className="text-[12px] text-[#5A6578]">{livePerson.personType}</span>
            </>
          ) : null
        }
        footer={
          livePerson ? (
            <>
              <Button variant="outline" icon="edit" disabled={!canEdit} onClick={() => openEdit(livePerson)}>
                编辑档案
              </Button>
              <Button
                variant={livePerson.status === '停用' ? 'primary' : 'danger'}
                icon="power" disabled={!canEdit}
                onClick={() => setToggleConfirmPerson(livePerson)}
              >
                {livePerson.status === '停用' ? '恢复在岗' : '停用权限'}
              </Button>
              <Button variant="outline" onClick={() => setSelectedPerson(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {livePerson ? (
          <>
            <DetailSection title="人员基础信息" icon="personnel">
              <DetailFieldGrid>
                <DetailField
                  label="工号"
                  value={<span className="font-mono-data">{livePerson.empNo}</span>}
                />
                <DetailField
                  label="联系电话"
                  value={<span className="font-mono-data">{livePerson.phone}</span>}
                />
                <DetailField label="岗位名称" value={livePerson.post} />
                <DetailField
                  label="飞行区安全培训有效期"
                  value={
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono-data">{livePerson.safetyTrainingValidUntil}</span>
                      {getCredentialValidity(livePerson.safetyTrainingValidUntil) === 'expired' ? (
                        <StatusTag label="已过期" tone="danger" />
                      ) : null}
                    </span>
                  }
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="所属部门与绑定工牌（点击跳转）" icon="link">
              <div className="space-y-2">
                <EntityLinkButton
                  icon="department"
                  label={`所属部门：${getDepartmentName(livePerson.departmentId)}`}
                  sublabel="前往部门管理查看组织架构与成员"
                  onClick={() => {
                    const deptId = livePerson.departmentId;
                    setSelectedPerson(null);
                    jumpToEntity('sys-departments', deptId);
                  }}
                />
                {livePerson.badgeId ? (
                  <EntityLinkButton
                    icon="badgeContact"
                    tone="primary"
                    label={`绑定智能工牌：${getBadgeCode(livePerson.badgeId)}`}
                    sublabel="前往工牌管理查看电量、基站信号与异常记录"
                    onClick={() => {
                      const bdgId = livePerson.badgeId!;
                      setSelectedPerson(null);
                      jumpToEntity('badges', bdgId);
                    }}
                  />
                ) : (
                  <div className="rounded-[7px] border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#5A6578]">
                    暂未绑定发放 5G-A 智能定位工牌
                  </div>
                )}
              </div>
            </DetailSection>

            <DetailSection
              title={`已生效授权方案 (${getActiveAuthSchemes(livePerson.id).length})`}
              icon="authShield"
            >
              {getActiveAuthSchemes(livePerson.id).length === 0 ? (
                <div className="rounded-[8px] border border-[#EBEFF5] bg-[#F8FAFC] p-3 text-[#5A6578]">
                  当前无已授权方案
                </div>
              ) : (
                <div className="space-y-2">
                  {getActiveAuthSchemes(livePerson.id).map((s) => (
                    <EntityLinkButton
                      key={s.id}
                      icon="authShield"
                      label={s.name}
                      sublabel={`区域：${s.zoneIds.map(getZoneName).join('、')} · 时段：${s.dailyTimeWindow}`}
                      onClick={() => {
                        setSelectedPerson(null);
                        jumpToEntity('authorizations', s.id);
                      }}
                    />
                  ))}
                </div>
              )}
            </DetailSection>

            <DetailSection title={`跑道进出历史 (${personAccessLogs.length})`} icon="runwayPlane">
              {personAccessLogs.length === 0 ? (
                <div className="rounded-[8px] border border-[#EBEFF5] bg-[#F8FAFC] p-3 text-[#5A6578]">
                  暂无跑道进出记录
                </div>
              ) : (
                <div className="space-y-2">
                  {personAccessLogs.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setSelectedPerson(null);
                        jumpToEntity('runway-access', acc.id);
                      }}
                      className="w-full text-left rounded-[10px] border border-[#E3E8F0] hover:border-[#B9CCF0] hover:bg-[#F3F7FE] p-3 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#141F33]">
                          {getZoneName(acc.zoneId)} · {acc.enterTime}
                        </div>
                        <div className="text-[12px] text-[#5A6578] truncate">{acc.purpose}</div>
                      </div>
                      <StatusTag
                        label={acc.validationResult}
                        tone={mapStatusToTone(acc.validationResult)}
                      />
                    </button>
                  ))}
                </div>
              )}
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
        title={editingId ? '编辑人员档案' : '新增人员档案'}
        submitLabel="保存档案"
        validationError={formError || null}
        onSubmit={handleSave}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="姓名" required htmlFor="per-name">
            <TextInput
              id="per-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="工号" required htmlFor="per-emp">
            <TextInput
              id="per-emp"
              value={empNo}
              onChange={(e) => {
                setEmpNo(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="所属部门" htmlFor="per-dept">
            <SelectInput
              id="per-dept"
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
          <FormField label="人员类型" htmlFor="per-type">
            <SelectInput
              id="per-type"
              value={personType}
              onChange={(e) => setPersonType(e.target.value as Personnel['personType'])}
            >
              <option value="机场正式员工">机场正式员工</option>
              <option value="外包保障人员">外包保障人员</option>
              <option value="监管检查人员">监管检查人员</option>
              <option value="航司协作人员">航司协作人员</option>
            </SelectInput>
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="岗位名称" required htmlFor="per-post">
            <TextInput
              id="per-post"
              value={post}
              onChange={(e) => {
                setPost(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="联系电话" htmlFor="per-phone">
            <TextInput
              id="per-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </FormField>
        </div>
      </FormModal>

      <ConfirmModal
        open={Boolean(toggleConfirmPerson)}
        onOpenChange={(open) => !open && setToggleConfirmPerson(null)}
        title={toggleConfirmPerson?.status === '停用' ? '确认恢复人员在岗状态' : '确认停用人员通行状态'}
        message={
          toggleConfirmPerson?.status === '停用'
            ? `确定将「${toggleConfirmPerson.name} (${toggleConfirmPerson.empNo})」恢复为在岗启用状态吗？`
            : `确定将「${toggleConfirmPerson?.name} (${toggleConfirmPerson?.empNo})」设为停用状态？停用期间其跑道准入校验将被拦截。`
        }
        confirmLabel={toggleConfirmPerson?.status === '停用' ? '确认启用' : '确认停用'}
        danger={toggleConfirmPerson?.status !== '停用'}
        onConfirm={() => {
          if (!toggleConfirmPerson) return;
          togglePersonnelStatus(toggleConfirmPerson.id);
          notify({ title: `已切换 ${toggleConfirmPerson.name} 的在岗状态`, variant: 'info' });
        }}
      />
    </div>
  );
};
