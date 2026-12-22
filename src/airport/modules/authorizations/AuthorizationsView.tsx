import React, { useEffect, useMemo, useState } from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import { AppIcon } from '../../design-system/icons';
import { getAuthTargetTypeMeta, getOperationalStatusMeta } from '../../design-system/iconography';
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
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, Modal } from '../../components/common/Modal';
import { DateInput, FormField, SelectInput, TextArea, TextInput } from '../../components/common/FormControls';
import { AuthStatus, AuthorizationScheme } from '../../types/domain';

export const AuthorizationsView: React.FC = () => {
  const {
    state,
    hasPermission,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getZoneName,
    getPersonnelName,
    getVehicleLabel,
    createAuthorizationScheme,
    handleAuthTransition,
  } = useAirportStore();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('authorizations', 'list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AuthStatus>('all');
  const [selectedScheme, setSelectedScheme] = useState<AuthorizationScheme | null>(null);
  const [approvalRemark, setApprovalRemark] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmTransition, setConfirmTransition] = useState<{
    toStatus: '已驳回' | '已撤销';
    title: string;
    message: string;
    danger?: boolean;
  } | null>(null);

  // Create scheme form
  const [name, setName] = useState('');
  const [zoneIds, setZoneIds] = useState<string[]>(['zone-rwy01']);
  const [personnelIds, setPersonnelIds] = useState<string[]>([state.personnel[0]?.id || '']);
  const [vehicleIds, setVehicleIds] = useState<string[]>([]);
  const [dailyTimeWindow, setDailyTimeWindow] = useState('06:00 - 22:00');
  const [validFrom, setValidFrom] = useState('2026-12-18');
  const [validTo, setValidTo] = useState('2027-01-31');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');

  const canApprove = hasPermission('action:auth-approve');

  useEffect(() => {
    if (entityJump?.route === 'authorizations') {
      const target = state.authorizations.find((s) => s.id === entityJump.entityId);
      if (target) {
        setApprovalRemark('');
        setSelectedScheme(target);
      }
      clearEntityJump();
    }
  }, [entityJump, state.authorizations, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.authorizations.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${s.code} ${s.name} ${s.applicantName} ${s.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.authorizations, statusFilter, search]);

  const liveScheme = selectedScheme
    ? state.authorizations.find((s) => s.id === selectedScheme.id) || selectedScheme
    : null;

  const toggleArr = (arr: string[], id: string, setter: (next: string[]) => void) => {
    setter(arr.includes(id) ? arr.filter((i) => i !== id) : [...arr, id]);
  };

  const handleCreate = (submitForApproval: boolean) => {
    if (!name.trim() || zoneIds.length === 0 || (personnelIds.length === 0 && vehicleIds.length === 0)) {
      setFormError('请填写方案名称，并至少选择一个管控区域及一个授权人员或车辆');
      return;
    }
    const targetType =
      personnelIds.length > 0 && vehicleIds.length > 0
        ? '混合'
        : personnelIds.length > 0
          ? '人员'
          : '车辆';
    createAuthorizationScheme({
      name: name.trim(),
      zoneIds,
      targetType,
      personnelIds,
      vehicleIds,
      dailyTimeWindow,
      validFrom,
      validTo,
      reason: reason.trim() || '飞行区正常作业保障申请',
      submitForApproval,
    });
    setCreateOpen(false);
    setName('');
    setReason('');
    setFormError('');
    notify({
      title: submitForApproval ? '已提交授权方案审批' : '已保存为方案草稿',
      variant: 'success',
    });
  };

  const columns: TableColumn<AuthorizationScheme>[] = [
    {
      key: 'targetType',
      title: '对象',
      align: 'center',
      render: (s) => {
        const meta = getAuthTargetTypeMeta(s.targetType);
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
      key: 'code',
      title: '方案编号 / 名称',
      render: (s) => (
        <div>
          <div className="font-semibold text-[#141F33]">{s.name}</div>
          <div className="font-mono-data text-[11px] text-[#828B9B]">{s.code}</div>
        </div>
      ),
    },
    {
      key: 'zones',
      title: '授权管控区域',
      render: (s) => (
        <div className="text-[12px] text-[#141F33] max-w-[220px]">
          {s.zoneIds.map(getZoneName).join('、')}
        </div>
      ),
    },
    {
      key: 'targets',
      title: '覆盖范围',
      render: (s) => (
        <div className="text-[12px] text-[#5A6578] tabular-nums">
          人员 {s.personnelIds.length} · 车辆 {s.vehicleIds.length}
        </div>
      ),
    },
    {
      key: 'window',
      title: '通行时段与有效期',
      render: (s) => (
        <div className="font-mono-data text-[12px] text-[#5A6578] whitespace-nowrap">
          <div>{s.dailyTimeWindow}</div>
          <div className="text-[11px] text-[#828B9B]">
            {s.validFrom} ~ {s.validTo}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      title: '方案状态',
      render: (s) => <StatusIndicator meta={getOperationalStatusMeta(s.status)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (s) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <IconActionButton
            icon={s.status === '待审批' ? 'authShield' : 'view'}
            label={s.status === '待审批' ? '审批处理授权方案' : '查看详情与审计'}
            tooltip={s.status === '待审批' ? '审批处理授权方案' : '查看详情与审计'}
            variant={s.status === '待审批' ? 'primary' : 'default'}
            onClick={() => {
              setApprovalRemark('');
              setSelectedScheme(s);
            }}
          />
        </div>
      ),
    },
  ];

  const openSchemeDrawer = (s: AuthorizationScheme) => {
    setApprovalRemark('');
    setSelectedScheme(s);
  };

  const renderSchemeCard = (s: AuthorizationScheme) => {
    const targetMeta = getAuthTargetTypeMeta(s.targetType);
    return (
      <article className="bg-white rounded-[8px] border border-[#E3E0D8] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SemanticIcon
                icon={targetMeta.icon}
                label={targetMeta.label}
                description={targetMeta.description}
                toneClass={targetMeta.toneClass}
                surfaceClass={targetMeta.surfaceClass}
                size={14}
              />
              <span className="font-mono-data text-[12px] font-medium text-[#5A6578] truncate">
                {s.code}
              </span>
            </div>
            <StatusIndicator meta={getOperationalStatusMeta(s.status)} />
          </div>

          <div>
            <button
              type="button"
              onClick={() => openSchemeDrawer(s)}
              className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#2457B8] transition-colors line-clamp-1 focus-visible:outline-2 focus-visible:outline-[#2457B8] rounded-[3px]"
            >
              {s.name}
            </button>
            <div className="mt-1.5 flex items-start gap-1.5 text-[12px] text-[#414B5E]">
              <AppIcon name="location" size={14} className="text-[#828B9B] mt-0.5" />
              <span className="line-clamp-2">{s.zoneIds.map(getZoneName).join('、')}</span>
            </div>
          </div>

          <div className="space-y-1 text-[12px] text-[#5A6578] tabular-nums">
            <div className="flex items-center gap-1.5">
              <AppIcon name="layers" size={14} className="text-[#828B9B]" />
              <span>
                人员 {s.personnelIds.length} · 车辆 {s.vehicleIds.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono-data">
              <AppIcon name="clock" size={14} className="text-[#828B9B]" />
              <span className="truncate">
                {s.dailyTimeWindow} · {s.validFrom} ~ {s.validTo}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBE8E1] flex items-center justify-between gap-2">
          <span className="text-[12px] text-[#5A6578] truncate">申请人：{s.applicantName}</span>
          <IconActionButton
            icon={s.status === '待审批' ? 'authShield' : 'view'}
            label={s.status === '待审批' ? `审批处理 ${s.code}` : `查看 ${s.code} 详情`}
            tooltip={s.status === '待审批' ? '审批处理授权方案' : '查看详情与审计'}
            variant={s.status === '待审批' ? 'primary' : 'default'}
            onClick={() => openSchemeDrawer(s)}
          />
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="授权方案管理"
        meta={`已授权 ${state.authorizations.filter((a) => a.status === '已授权').length} · 待审批 ${state.authorizations.filter((a) => a.status === '待审批').length}`}
        actions={
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              setFormError('');
              setCreateOpen(true);
            }}
          >
            新建授权方案
          </Button>
        }
      />

      <section
        aria-label="授权方案状态概览"
        className="bg-white rounded-[8px] border border-[#E3E0D8] grid grid-cols-2 lg:grid-cols-4 divide-x divide-[#EBE8E1] overflow-hidden"
      >
        {(
          [
            { st: '已授权', hint: '当前生效，可通行', color: '#1D7A5C' },
            { st: '待审批', hint: '需安全总监审批', color: '#B97A16' },
            { st: '已过期', hint: '不再具备通行权限', color: '#828B9B' },
            { st: '已驳回', hint: '未获准，不生效', color: '#C13A3A' },
          ] as const
        ).map(({ st, hint, color }) => {
          const count = state.authorizations.filter((a) => a.status === st).length;
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(active ? 'all' : st)}
              className={`relative text-left px-5 py-3 transition-colors hover:bg-[#FAF9F6] ${active ? 'bg-[#EAF0FA]/60' : ''}`}
            >
              {active ? <span aria-hidden="true" className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#2457B8]" /> : null}
              <div className="flex items-center gap-2 text-[12.5px] text-[#5A6578]">
                <span className="w-2 h-2 rounded-full" style={{ background: color }} />
                {st}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="numeral text-[24px] font-semibold leading-none text-[#141F33]">{count}</span>
                <span className="text-[12px] text-[#828B9B] truncate">{hint}</span>
              </div>
            </button>
          );
        })}
      </section>

      <FilterToolbar
        tabs={
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'all' | AuthStatus)}
            options={[
              { value: 'all', label: '全部方案', count: state.authorizations.length },
              { value: '草稿', label: '草稿', count: state.authorizations.filter((x) => x.status === '草稿').length },
              { value: '待审批', label: '待审批', count: state.authorizations.filter((x) => x.status === '待审批').length },
              { value: '已授权', label: '已授权', count: state.authorizations.filter((x) => x.status === '已授权').length },
              { value: '已驳回', label: '已驳回', count: state.authorizations.filter((x) => x.status === '已驳回').length },
              { value: '已撤销', label: '已撤销', count: state.authorizations.filter((x) => x.status === '已撤销').length },
              { value: '已过期', label: '已过期', count: state.authorizations.filter((x) => x.status === '已过期').length },
            ]}
          />
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索方案编号、名称、申请人..."
        onReset={() => {
          setSearch('');
        }}
        rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
      >
      </FilterToolbar>

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderSchemeCard}
        data={filtered}
        rowKey={(s) => s.id}
        onRowClick={openSchemeDrawer}
      />

      {/* Scheme Detail & Audit Drawer */}
      <DetailDrawer
        open={Boolean(liveScheme)}
        onOpenChange={(open) => !open && setSelectedScheme(null)}
        title={liveScheme ? `${liveScheme.code} · ${liveScheme.name}` : '授权方案详情'}
        subtitle={liveScheme ? `申请人：${liveScheme.applicantName}` : ''}
        headerMeta={
          liveScheme ? (
            <>
              <StatusTag label={liveScheme.status} tone={mapStatusToTone(liveScheme.status)} />
              <span className="text-[12px] text-[#5A6578]">对象类型：{liveScheme.targetType}</span>
            </>
          ) : null
        }
        size="lg"
        footer={
          liveScheme ? (
            <>
              {liveScheme.status === '草稿' ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    handleAuthTransition(liveScheme.id, '待审批', approvalRemark || '提交正式审批');
                    notify({ title: '已提交审批', variant: 'info' });
                  }}
                >
                  提交审批
                </Button>
              ) : null}
              {liveScheme.status === '待审批' && canApprove ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setConfirmTransition({
                        toStatus: '已驳回',
                        title: '确认驳回授权方案',
                        message: `确定驳回授权方案「${liveScheme.name} (${liveScheme.code})」吗？`,
                        danger: true,
                      })
                    }
                  >
                    驳回
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      handleAuthTransition(liveScheme.id, '已授权', approvalRemark || '同意授权生效');
                      notify({ title: '授权方案已审批生效', variant: 'success' });
                    }}
                  >
                    审批通过生效
                  </Button>
                </>
              ) : null}
              {liveScheme.status === '已授权' && canApprove ? (
                <Button
                  variant="danger"
                  onClick={() =>
                    setConfirmTransition({
                      toStatus: '已撤销',
                      title: '确认撤销生效授权',
                      message: `确定立即撤销授权方案「${liveScheme.name} (${liveScheme.code})」？撤销后关联人员与车辆将立即失去该区域通行权限。`,
                      danger: true,
                    })
                  }
                >
                  撤销授权
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedScheme(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveScheme ? (
          <>
            <DetailSection title="授权空间与时效范围" icon="authShield">
              <DetailFieldGrid>
                <DetailField
                  label="授权管控区域"
                  value={liveScheme.zoneIds.map(getZoneName).join('、')}
                  spanFull
                />
                <DetailField
                  label="每日允许时段"
                  value={<span className="font-mono-data">{liveScheme.dailyTimeWindow}</span>}
                />
                <DetailField
                  label="方案有效期"
                  value={
                    <span className="font-mono-data">
                      {liveScheme.validFrom} 至 {liveScheme.validTo}
                    </span>
                  }
                />
                <DetailField label="申请依据说明" value={liveScheme.reason} spanFull />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection
              title={`授权人员与车辆 (${liveScheme.personnelIds.length} 人 / ${liveScheme.vehicleIds.length} 车 · 点击跳转档案)`}
              icon="link"
            >
              <div className="space-y-2">
                {liveScheme.personnelIds.map((pid) => (
                  <EntityLinkButton
                    key={pid}
                    icon="personnel"
                    label={`授权人员：${getPersonnelName(pid)}`}
                    sublabel="点击前往人员管理查看在岗与工牌状态"
                    onClick={() => {
                      setSelectedScheme(null);
                      jumpToEntity('personnel', pid);
                    }}
                  />
                ))}
                {liveScheme.vehicleIds.map((vid) => (
                  <EntityLinkButton
                    key={vid}
                    icon="vehicle"
                    label={`授权车辆：${getVehicleLabel(vid)}`}
                    sublabel="点击前往车辆管理查看终端与运行状态"
                    onClick={() => {
                      setSelectedScheme(null);
                      jumpToEntity('vehicles', vid);
                    }}
                  />
                ))}
                {liveScheme.personnelIds.length === 0 && liveScheme.vehicleIds.length === 0 ? (
                  <div className="rounded-[7px] border border-[#E3E0D8] bg-[#FAF9F6] px-3 py-2 text-[12px] text-[#5A6578]">
                    暂未绑定具体人员或车辆
                  </div>
                ) : null}
              </div>
            </DetailSection>

            {(liveScheme.status === '待审批' || liveScheme.status === '已授权') && canApprove ? (
              <FormField label="审批 / 变更备注" htmlFor="auth-remark">
                <TextArea
                  id="auth-remark"
                  rows={2}
                  value={approvalRemark}
                  onChange={(e) => setApprovalRemark(e.target.value)}
                  placeholder="填写审批意见或撤销原因..."
                />
              </FormField>
            ) : null}

            <DetailSection title={`变更与审批审计记录 (${liveScheme.auditTrail.length})`} icon="clock">
              <div className="space-y-2">
                {liveScheme.auditTrail.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[8px] border border-[#EBE8E1] px-3.5 py-2.5 bg-[#FAF9F6]"
                  >
                    <div className="flex justify-between">
                      <span className="font-medium text-[#141F33]">{item.action}</span>
                      <span className="font-mono-data text-[11px] text-[#828B9B]">{item.time}</span>
                    </div>
                    <p className="mt-1 text-[12px] text-[#5A6578]">{item.remark}</p>
                    <div className="mt-0.5 text-[11px] text-[#828B9B]">操作人：{item.operator}</div>
                  </div>
                ))}
              </div>
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      {/* Create Scheme Modal */}
      <Modal
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setFormError('');
        }}
        title="新建区域授权方案"
        widthClass="w-[620px] max-w-[95vw]"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button variant="secondary" onClick={() => handleCreate(false)}>
              保存草稿
            </Button>
            <Button variant="primary" onClick={() => handleCreate(true)}>
              提交审批
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[7px] border border-[#F0C6C0] bg-[#FBEBE8] px-3 py-2 text-[12px] text-[#C13A3A]"
            >
              <AppIcon name="alertTriangle" size={14} />
              <span>{formError}</span>
            </div>
          ) : null}
          <FormField label="授权方案名称" required htmlFor="auth-name">
            <TextInput
              id="auth-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="例如：跑道 19 端驱鸟作业专项授权"
            />
          </FormField>

          <FormField label="授权管控区域" required>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {state.zones.map((z) => {
                const checked = zoneIds.includes(z.id);
                return (
                  <label
                    key={z.id}
                    className={`flex items-center gap-2 rounded-[6px] border px-2.5 py-2 text-[12px] cursor-pointer ${
                      checked
                        ? 'border-[#2457B8] bg-[#EAF0FA] text-[#141F33]'
                        : 'border-[#E3E0D8] bg-white text-[#5A6578]'
                    }`}
                  >
                    <Checkbox.Root
                      checked={checked}
                      onCheckedChange={() => toggleArr(zoneIds, z.id, setZoneIds)}
                      className="w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white shrink-0"
                    >
                      <Checkbox.Indicator>
                        <AppIcon name="check" size={14} />
                      </Checkbox.Indicator>
                    </Checkbox.Root>
                    <span className="truncate">{z.name}</span>
                  </label>
                );
              })}
            </div>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="每日通行时段" htmlFor="auth-win">
              <TextInput
                id="auth-win"
                value={dailyTimeWindow}
                onChange={(e) => setDailyTimeWindow(e.target.value)}
              />
            </FormField>
            <FormField label="生效日期" htmlFor="auth-from">
              <DateInput
                id="auth-from"
                value={validFrom}
                min={undefined} max={validTo || undefined} onChange={(e) => setValidFrom(e.target.value)}
              />
            </FormField>
            <FormField label="失效日期" htmlFor="auth-to">
              <DateInput
                id="auth-to"
                value={validTo}
                min={validFrom || undefined} onChange={(e) => setValidTo(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="授权人员（可多选）">
              <div className="max-h-[130px] overflow-y-auto rounded-[6px] border border-[#E3E0D8] p-2 space-y-1">
                {state.personnel.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-[12px] py-1 cursor-pointer">
                    <Checkbox.Root
                      checked={personnelIds.includes(p.id)}
                      onCheckedChange={() => toggleArr(personnelIds, p.id, setPersonnelIds)}
                      className="w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white"
                    >
                      <Checkbox.Indicator>
                        <AppIcon name="check" size={14} />
                      </Checkbox.Indicator>
                    </Checkbox.Root>
                    <span>
                      {p.name} ({p.post})
                    </span>
                  </label>
                ))}
              </div>
            </FormField>

            <FormField label="授权车辆（可多选）">
              <div className="max-h-[130px] overflow-y-auto rounded-[6px] border border-[#E3E0D8] p-2 space-y-1">
                {state.vehicles.map((v) => (
                  <label key={v.id} className="flex items-center gap-2 text-[12px] py-1 cursor-pointer">
                    <Checkbox.Root
                      checked={vehicleIds.includes(v.id)}
                      onCheckedChange={() => toggleArr(vehicleIds, v.id, setVehicleIds)}
                      className="w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white"
                    >
                      <Checkbox.Indicator>
                        <AppIcon name="check" size={14} />
                      </Checkbox.Indicator>
                    </Checkbox.Root>
                    <span>
                      {v.plateNumber} ({v.vehicleType})
                    </span>
                  </label>
                ))}
              </div>
            </FormField>
          </div>

          <FormField label="申请依据与作业说明" htmlFor="auth-reason">
            <TextArea
              id="auth-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="说明作业任务来源及安全防护要求..."
            />
          </FormField>
        </div>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmTransition)}
        onOpenChange={(open) => !open && setConfirmTransition(null)}
        title={confirmTransition?.title || '确认操作'}
        message={confirmTransition?.message || ''}
        confirmLabel={confirmTransition?.toStatus === '已撤销' ? '确认撤销' : '确认驳回'}
        danger={confirmTransition?.danger}
        onConfirm={() => {
          if (!liveScheme || !confirmTransition) return;
          const fallbackRemark =
            confirmTransition.toStatus === '已撤销' ? '提前终止并撤销授权' : '安全条件未满足';
          handleAuthTransition(liveScheme.id, confirmTransition.toStatus, approvalRemark || fallbackRemark);
          notify({
            title: confirmTransition.toStatus === '已撤销' ? '已撤销该授权方案' : '已驳回该授权方案',
            variant: 'warning',
          });
        }}
      />
    </div>
  );
};
