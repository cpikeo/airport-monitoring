import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import {
  getAccessDirectionMeta,
  getAccessStatusMeta,
  getAccessValidationMeta,
  getEntityKindMeta,
  getVehicleTypeMeta,
} from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { useViewMode } from '../../hooks/useViewMode';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { FilterToolbar } from '../../components/common/FilterBar';
import { ViewModeSwitch } from '../../components/common/ViewModeSwitch';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { SegmentedTabs } from '../../components/common/Tabs';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/common/FormControls';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { RunwayAccessRecord } from '../../types/domain';
import { getCredentialValidity, validateAccessAuthorization } from '../../services/domainLogic';

export const RunwayAccessView: React.FC = () => {
  const {
    state,
    hasPermission,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getZoneName,
    getPersonnelName,
    getVehicleLabel,
    getBadgeCode,
    getTerminalCode,
    createRunwayAccessRequest,
    approveOrRejectAccess,
    markAccessExited,
  } = useAirportStore();
  const { notify } = useToast();

  const [tab, setTab] = useState('all');
  const [viewMode, setViewMode] = useViewMode('runway-access', 'list');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'personnel' | 'vehicle'>('all');
  const [selectedRecord, setSelectedRecord] = useState<RunwayAccessRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: 'approve' | 'reject' | 'exit';
    record: RunwayAccessRecord;
  } | null>(null);

  // Create form state
  const [formType, setFormType] = useState<'personnel' | 'vehicle'>('personnel');
  const [formTargetId, setFormTargetId] = useState(state.personnel[0]?.id || '');
  const [formZoneId, setFormZoneId] = useState(state.zones[0]?.id || '');
  const [formDuration, setFormDuration] = useState('45');
  const [formPurpose, setFormPurpose] = useState('');
  const [formError, setFormError] = useState('');

  const canApprove = hasPermission('action:runway-approve');

  useEffect(() => {
    if (entityJump?.route === 'runway-access') {
      const target = state.runwayAccessRecords.find((r) => r.id === entityJump.entityId);
      if (target) {
        setTab('all');
        setSelectedRecord(target);
      }
      clearEntityJump();
    }
  }, [entityJump, state.runwayAccessRecords, clearEntityJump]);

  const counts = useMemo(() => {
    const records = state.runwayAccessRecords;
    return {
      all: records.length,
      active: records.filter((r) => r.status === '在场').length,
      pending: records.filter((r) => r.status === '待审批').length,
      anomaly: records.filter(
        (r) => r.status === '异常告警' || r.validationResult !== '已授权合规'
      ).length,
    };
  }, [state.runwayAccessRecords]);

  const filtered = useMemo(() => {
    return state.runwayAccessRecords.filter((r) => {
      if (tab === 'active' && r.status !== '在场') return false;
      if (tab === 'pending' && r.status !== '待审批') return false;
      if (tab === 'anomaly' && r.status !== '异常告警' && r.validationResult === '已授权合规')
        return false;
      if (zoneFilter !== 'all' && r.zoneId !== zoneFilter) return false;
      if (typeFilter !== 'all' && r.targetType !== typeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const targetLabel =
          r.targetType === 'personnel' ? getPersonnelName(r.targetId) : getVehicleLabel(r.targetId);
        const hay = `${r.recordNo} ${targetLabel} ${r.purpose} ${getZoneName(r.zoneId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    state.runwayAccessRecords,
    tab,
    zoneFilter,
    typeFilter,
    search,
    getPersonnelName,
    getVehicleLabel,
    getZoneName,
  ]);

  const liveAuthPreview = useMemo(() => {
    if (!formTargetId || !formZoneId) return null;
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return validateAccessAuthorization({
      targetType: formType,
      targetId: formTargetId,
      zoneId: formZoneId,
      timeHHMM: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      dateYYYYMMDD: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      schemes: state.authorizations,
    });
  }, [formTargetId, formType, formZoneId, state.authorizations]);

  /** 申请对象的证照是否已过期（培训 / 年检）。是否据此禁止放行属运行制度范畴，待机场运行部门确认，此处仅提示。 */
  const credentialWarning = useMemo(() => {
    if (!formTargetId) return null;
    if (formType === 'personnel') {
      const p = state.personnel.find((x) => x.id === formTargetId);
      return p && getCredentialValidity(p.safetyTrainingValidUntil) === 'expired'
        ? `飞行区安全培训已于 ${p.safetyTrainingValidUntil} 到期`
        : null;
    }
    const v = state.vehicles.find((x) => x.id === formTargetId);
    return v && getCredentialValidity(v.inspectionValidUntil) === 'expired' ? `车辆年检已于 ${v.inspectionValidUntil} 到期` : null;
  }, [formTargetId, formType, state.personnel, state.vehicles]);

  const handleExportCsv = () => {
    const header = ['记录编号', '对象类型', '对象名称', '管控区域', '进入时间', '离开时间', '校验结果', '当前状态', '事由'];
    const rows = filtered.map((r) => [
      r.recordNo,
      r.targetType === 'personnel' ? '人员' : '车辆',
      r.targetType === 'personnel' ? getPersonnelName(r.targetId) : getVehicleLabel(r.targetId),
      getZoneName(r.zoneId),
      r.enterTime,
      r.exitTime || '-',
      r.validationResult,
      r.status,
      r.purpose.replace(/,/g, ' '),
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `跑道进出记录_演示_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify({ title: `已导出 ${filtered.length} 条跑道进出记录`, variant: 'success' });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTargetId || !formZoneId || !formPurpose.trim()) {
      setFormError('请完整选择申请对象、目标区域并填写作业事由');
      return;
    }
    const created = createRunwayAccessRequest({
      targetType: formType,
      targetId: formTargetId,
      zoneId: formZoneId,
      purpose: formPurpose.trim(),
      expectedDurationMin: Math.max(5, Number(formDuration) || 30),
    });
    setCreateOpen(false);
    setFormPurpose('');
    setFormError('');
    setTab('pending');
    notify({
      title: `已提交进出申请 ${created.recordNo}`,
      description: '申请已进入待审批队列，并完成授权规则预校验。',
      variant: 'success',
    });
  };

  const columns: TableColumn<RunwayAccessRecord>[] = [
    {
      key: 'recordNo',
      title: '记录编号',
      sortable: true,
      sortValue: (r) => r.recordNo,
      render: (r) => (
        <span className="font-mono-data text-[12px] font-medium whitespace-nowrap text-[#141F33]">
          {r.recordNo}
        </span>
      ),
    },
    {
      key: 'kindDirection',
      title: '类型 / 方向',
      align: 'center',
      width: '108px',
      render: (r) => {
        const vehicle = r.targetType === 'vehicle' ? state.vehicles.find((v) => v.id === r.targetId) : null;
        const kindMeta = vehicle
          ? getVehicleTypeMeta(vehicle.vehicleType)
          : getEntityKindMeta(r.targetType);
        const dirMeta = getAccessDirectionMeta(r.status);
        return (
          <div className="inline-flex items-center justify-center gap-1.5">
            <SemanticIcon
              icon={kindMeta.icon}
              label={kindMeta.label}
              description={kindMeta.description}
              toneClass={kindMeta.toneClass}
              surfaceClass={kindMeta.surfaceClass}
              size={14}
            />
            <SemanticIcon
              icon={dirMeta.icon}
              label={dirMeta.label}
              description={dirMeta.description}
              toneClass={dirMeta.toneClass}
              surfaceClass={dirMeta.surfaceClass}
              size={14}
            />
          </div>
        );
      },
    },
    {
      key: 'target',
      title: '进出对象与感知终端',
      render: (r) => {
        const vehicle = r.targetType === 'vehicle' ? state.vehicles.find((v) => v.id === r.targetId) : null;
        return (
          <div>
            <div className="font-medium text-[#141F33] whitespace-nowrap">
              {r.targetType === 'personnel'
                ? getPersonnelName(r.targetId)
                : vehicle
                  ? vehicle.plateNumber
                  : getVehicleLabel(r.targetId)}
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#828B9B] font-mono-data">
              <AppIcon
                name={r.targetType === 'personnel' ? 'badgeContact' : 'terminalTower'}
                size={14}
                className="text-[#828B9B]"
              />
              <span>
                {r.targetType === 'personnel'
                  ? getBadgeCode(r.deviceId)
                  : getTerminalCode(r.deviceId)}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'zone',
      title: '管控区域',
      render: (r) => (
        <span className="text-[#141F33] whitespace-nowrap">{getZoneName(r.zoneId)}</span>
      ),
    },
    {
      key: 'enterTime',
      title: '进入 / 离场时间',
      sortable: true,
      sortValue: (r) => r.enterTime,
      render: (r) => (
        <div className="font-mono-data text-[12px] text-[#5A6578] whitespace-nowrap">
          <div>{r.enterTime}</div>
          {r.exitTime ? <div className="text-[11px] text-[#828B9B]">离 {r.exitTime}</div> : null}
        </div>
      ),
    },
    {
      key: 'validation',
      title: '授权校验',
      render: (r) => <StatusIndicator meta={getAccessValidationMeta(r.validationResult)} />,
    },
    {
      key: 'status',
      title: '当前状态',
      render: (r) => <StatusIndicator meta={getAccessStatusMeta(r.status)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      width: '124px',
      render: (r) => (
        <div
          className="inline-flex items-center justify-end gap-1 whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          {r.status === '待审批' && canApprove ? (
            <>
              <IconActionButton
                icon="checkCircle"
                label={`审批通过 ${r.recordNo}`}
                tooltip="审批通过放行（需确认）"
                variant="success"
                onClick={() => setPendingAction({ type: 'approve', record: r })}
              />
              <IconActionButton
                icon="xCircle"
                label={`驳回申请 ${r.recordNo}`}
                tooltip="驳回申请（需确认）"
                variant="danger"
                onClick={() => setPendingAction({ type: 'reject', record: r })}
              />
            </>
          ) : null}
          {r.status === '在场' ? (
            <IconActionButton
              icon="logOut"
              label={`登记 ${r.recordNo} 离场`}
              tooltip="登记离场清空（需确认）"
              variant="primary"
              onClick={() => setPendingAction({ type: 'exit', record: r })}
            />
          ) : null}
          <IconActionButton
            icon="view"
            label={`查看 ${r.recordNo} 详情`}
            tooltip="查看进出详情与核验链路"
            onClick={() => setSelectedRecord(r)}
          />
        </div>
      ),
    },
  ];

  const liveSelectedRecord = selectedRecord
    ? state.runwayAccessRecords.find((r) => r.id === selectedRecord.id) || selectedRecord
    : null;

  const renderAccessCard = (r: RunwayAccessRecord) => {
    const vehicle = r.targetType === 'vehicle' ? state.vehicles.find((v) => v.id === r.targetId) : null;
    const kindMeta = vehicle ? getVehicleTypeMeta(vehicle.vehicleType) : getEntityKindMeta(r.targetType);
    const dirMeta = getAccessDirectionMeta(r.status);
    const targetName =
      r.targetType === 'personnel'
        ? getPersonnelName(r.targetId)
        : vehicle
          ? vehicle.plateNumber
          : getVehicleLabel(r.targetId);
    const deviceCode = r.targetType === 'personnel' ? getBadgeCode(r.deviceId) : getTerminalCode(r.deviceId);

    return (
      <article className="bg-white rounded-[8px] border border-[#E3E0D8] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <SemanticIcon
                icon={kindMeta.icon}
                label={kindMeta.label}
                description={kindMeta.description}
                toneClass={kindMeta.toneClass}
                surfaceClass={kindMeta.surfaceClass}
                size={14}
              />
              <SemanticIcon
                icon={dirMeta.icon}
                label={dirMeta.label}
                description={dirMeta.description}
                toneClass={dirMeta.toneClass}
                surfaceClass={dirMeta.surfaceClass}
                size={14}
              />
              <span className="font-mono-data text-[12px] font-medium text-[#5A6578] truncate">
                {r.recordNo}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {r.status === '待审批' && canApprove ? (
                <>
                  <IconActionButton
                    icon="checkCircle"
                    label={`审批通过 ${r.recordNo}`}
                    tooltip="审批通过放行（需确认）"
                    variant="success"
                    onClick={() => setPendingAction({ type: 'approve', record: r })}
                  />
                  <IconActionButton
                    icon="xCircle"
                    label={`驳回申请 ${r.recordNo}`}
                    tooltip="驳回申请（需确认）"
                    variant="danger"
                    onClick={() => setPendingAction({ type: 'reject', record: r })}
                  />
                </>
              ) : null}
              {r.status === '在场' ? (
                <IconActionButton
                  icon="logOut"
                  label={`登记 ${r.recordNo} 离场`}
                  tooltip="登记离场清空（需确认）"
                  variant="primary"
                  onClick={() => setPendingAction({ type: 'exit', record: r })}
                />
              ) : null}
              <IconActionButton
                icon="view"
                label={`查看 ${r.recordNo} 详情`}
                tooltip="查看进出详情与核验链路"
                onClick={() => setSelectedRecord(r)}
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setSelectedRecord(r)}
              className="text-left text-[15px] font-semibold text-[#141F33] hover:text-[#2457B8] transition-colors truncate max-w-full focus-visible:outline-2 focus-visible:outline-[#2457B8] rounded-[3px]"
            >
              {targetName}
            </button>
            <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#5A6578] font-mono-data">
              <AppIcon
                name={r.targetType === 'personnel' ? 'badgeContact' : 'terminalTower'}
                size={14}
                className="text-[#828B9B]"
              />
              <span>{deviceCode}</span>
            </div>
          </div>

          <div className="space-y-1 text-[12px] text-[#414B5E]">
            <div className="flex items-center gap-1.5">
              <AppIcon name="location" size={14} className="text-[#828B9B]" />
              <span className="font-medium text-[#141F33] truncate">{getZoneName(r.zoneId)}</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono-data text-[#5A6578]">
              <AppIcon name="clock" size={14} className="text-[#828B9B]" />
              <span>
                {r.enterTime}
                {r.exitTime ? ` → 离 ${r.exitTime}` : ''}
              </span>
            </div>
            <p className="text-[12px] text-[#5A6578] line-clamp-1">{r.purpose}</p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBE8E1] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#828B9B]">校验</span>
            <StatusIndicator meta={getAccessValidationMeta(r.validationResult)} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#828B9B]">状态</span>
            <StatusIndicator meta={getAccessStatusMeta(r.status)} />
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="跑道进出管理"
        meta={`在场 ${counts.active} · 待审批 ${counts.pending} · 异常 ${counts.anomaly}`}
        actions={
          <>
            <Button variant="outline" icon="exportSheet" onClick={handleExportCsv}>
              导出记录
            </Button>
            <Button
              variant="primary"
              icon="plus"
              onClick={() => {
                setFormType('personnel');
                setFormTargetId(state.personnel[0]?.id || '');
                setFormZoneId(state.zones[0]?.id || '');
                setFormError('');
                setCreateOpen(true);
              }}
            >
              新建进出申请
            </Button>
          </>
        }
      />

      <FilterToolbar
        topTabs={
          <SegmentedTabs
            value={tab}
            onValueChange={setTab}
            options={[
              { value: 'all', label: '全部进出记录', count: counts.all },
              { value: 'active', label: '实时在场', count: counts.active },
              { value: 'pending', label: '待审批申请', count: counts.pending },
              { value: 'anomaly', label: '越界与异常', count: counts.anomaly },
            ]}
          />
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索编号、人员、车牌或作业事由..."
        onReset={() => {
          setSearch('');
          setZoneFilter('all');
          setTypeFilter('all');
        }}
        rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
      >
        <SelectInput
          aria-label="按管控区域筛选"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
        >
          <option value="all">全部管控区域</option>
          {state.zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </SelectInput>
        <SelectInput
          aria-label="按对象类型筛选"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | 'personnel' | 'vehicle')}
        >
          <option value="all">人员与车辆</option>
          <option value="personnel">仅人员</option>
          <option value="vehicle">仅车辆</option>
        </SelectInput>
      </FilterToolbar>

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderAccessCard}
        data={filtered}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelectedRecord(r)}
        emptyTitle="暂无匹配的跑道进出记录"
        emptyActionLabel="新建进出申请"
        onEmptyAction={() => setCreateOpen(true)}
      />

      {/* Detail Drawer */}
      <DetailDrawer
        open={Boolean(liveSelectedRecord)}
        onOpenChange={(open) => !open && setSelectedRecord(null)}
        title={liveSelectedRecord ? `进出详情 · ${liveSelectedRecord.recordNo}` : '进出详情'}
        subtitle="关联身份档案、定位设备遥测与授权方案实时核验信息"
        headerMeta={
          liveSelectedRecord ? (
            <>
              <StatusTag
                label={liveSelectedRecord.status}
                tone={mapStatusToTone(liveSelectedRecord.status)}
              />
              <StatusTag
                label={liveSelectedRecord.validationResult}
                tone={mapStatusToTone(liveSelectedRecord.validationResult)}
              />
            </>
          ) : null
        }
        footer={
          liveSelectedRecord ? (
            <>
              {liveSelectedRecord.status === '待审批' && canApprove ? (
                <>
                  <Button
                    variant="outline"
                    icon="xCircle"
                    onClick={() => setPendingAction({ type: 'reject', record: liveSelectedRecord })}
                  >
                    驳回申请
                  </Button>
                  <Button
                    variant="primary"
                    icon="checkCircle"
                    onClick={() => setPendingAction({ type: 'approve', record: liveSelectedRecord })}
                  >
                    审批通过放行
                  </Button>
                </>
              ) : null}
              {liveSelectedRecord.status === '在场' ? (
                <Button
                  variant="primary"
                  icon="logOut"
                  onClick={() => setPendingAction({ type: 'exit', record: liveSelectedRecord })}
                >
                  确认离场清空
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedRecord(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveSelectedRecord ? (
          <>
            <DetailSection title="进出基础信息与作业时间" icon="runwayPlane">
              <DetailFieldGrid>
                <DetailField label="管控区域" value={getZoneName(liveSelectedRecord.zoneId)} />
                <DetailField
                  label="预计作业时长"
                  value={`${liveSelectedRecord.expectedDurationMin} 分钟`}
                />
                <DetailField
                  label="进入 / 申请时间"
                  value={<span className="font-mono-data">{liveSelectedRecord.enterTime}</span>}
                />
                <DetailField
                  label="离场出清时间"
                  value={
                    <span className="font-mono-data">
                      {liveSelectedRecord.exitTime || '尚未离场'}
                    </span>
                  }
                />
                <DetailField
                  label="申请人 / 审批人"
                  value={`${liveSelectedRecord.applicantName} / ${liveSelectedRecord.approverName || '待审批'}`}
                  spanFull
                />
                <DetailField label="作业事由说明" value={liveSelectedRecord.purpose} spanFull />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="关联主体、终端与授权方案（点击跳转）" icon="link">
              <div className="space-y-2">
                {liveSelectedRecord.targetType === 'personnel' ? (
                  <EntityLinkButton
                    icon="personnel"
                    tone="primary"
                    label={`进出人员：${getPersonnelName(liveSelectedRecord.targetId)}`}
                    sublabel="查看人员资质与安全培训有效期"
                    onClick={() => {
                      const targetId = liveSelectedRecord.targetId;
                      setSelectedRecord(null);
                      jumpToEntity('personnel', targetId);
                    }}
                  />
                ) : (
                  <EntityLinkButton
                    icon="vehicle"
                    tone="primary"
                    label={`进出车辆：${getVehicleLabel(liveSelectedRecord.targetId)}`}
                    sublabel="查看车辆档案与历史通行记录"
                    onClick={() => {
                      const targetId = liveSelectedRecord.targetId;
                      setSelectedRecord(null);
                      jumpToEntity('vehicles', targetId);
                    }}
                  />
                )}

                {liveSelectedRecord.deviceId ? (
                  <EntityLinkButton
                    icon={liveSelectedRecord.targetType === 'personnel' ? 'badgeContact' : 'terminalTower'}
                    label={
                      liveSelectedRecord.targetType === 'personnel'
                        ? `关联工牌：${getBadgeCode(liveSelectedRecord.deviceId)}`
                        : `车载终端：${getTerminalCode(liveSelectedRecord.deviceId)}`
                    }
                    sublabel="查看 5G-A 设备在线状态与定位信号"
                    onClick={() => {
                      const deviceId = liveSelectedRecord.deviceId!;
                      const route = liveSelectedRecord.targetType === 'personnel' ? 'badges' : 'terminals';
                      setSelectedRecord(null);
                      jumpToEntity(route, deviceId);
                    }}
                  />
                ) : null}

                {(() => {
                  const matchedAuth = state.authorizations.find(
                    (a) => a.id === liveSelectedRecord.authorizationId
                  );
                  return matchedAuth ? (
                    <EntityLinkButton
                      icon="authShield"
                      label={`匹配授权方案：${matchedAuth.name}`}
                      sublabel={`${matchedAuth.code} · 时段 ${matchedAuth.dailyTimeWindow}`}
                      onClick={() => {
                        setSelectedRecord(null);
                        jumpToEntity('authorizations', matchedAuth.id);
                      }}
                    />
                  ) : (
                    <div className="rounded-[7px] border border-[#E3E0D8] bg-[#FAF9F6] px-3 py-2 text-[12px] text-[#5A6578]">
                      无有效匹配授权方案（{liveSelectedRecord.validationResult}）
                    </div>
                  );
                })()}
              </div>
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      {/* Secondary Confirmation for Approve / Reject / Exit */}
      <ConfirmModal
        open={Boolean(pendingAction)}
        onOpenChange={(open) => !open && setPendingAction(null)}
        title={
          pendingAction?.type === 'approve'
            ? '确认审批放行'
            : pendingAction?.type === 'reject'
              ? '确认驳回进出申请'
              : '确认登记离场清空'
        }
        message={
          pendingAction
            ? pendingAction.type === 'approve'
              ? `确认批准申请单「${pendingAction.record.recordNo}」进入「${getZoneName(pendingAction.record.zoneId)}」并标记为实时在场吗？`
              : pendingAction.type === 'reject'
                ? `确认驳回申请单「${pendingAction.record.recordNo}」的跑道进出请求吗？`
                : `确认记录「${pendingAction.record.recordNo}」已完成作业并离场出清吗？`
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'approve'
            ? '确认放行'
            : pendingAction?.type === 'reject'
              ? '确认驳回'
              : '确认离场'
        }
        danger={pendingAction?.type === 'reject'}
        onConfirm={() => {
          if (!pendingAction) return;
          if (pendingAction.type === 'approve') {
            approveOrRejectAccess(pendingAction.record.id, 'approve');
            notify({ title: `已批准 ${pendingAction.record.recordNo} 进入区域`, variant: 'success' });
          } else if (pendingAction.type === 'reject') {
            approveOrRejectAccess(pendingAction.record.id, 'reject');
            notify({ title: `已驳回申请 ${pendingAction.record.recordNo}`, variant: 'warning' });
          } else {
            markAccessExited(pendingAction.record.id);
            notify({ title: `已登记 ${pendingAction.record.recordNo} 离场清空`, variant: 'success' });
          }
        }}
      />

      {/* Create Request FormModal */}
      <FormModal
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setFormError('');
        }}
        title="新建跑道及飞行区进出申请"
        description="系统将自动比对当前已生效授权方案，并记录完整的审批与校验日志。"
        submitLabel="提交进出申请"
        validationError={formError || null}
        onSubmit={handleCreateSubmit}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="申请对象类型" required htmlFor="acc-type">
            <SelectInput
              id="acc-type"
              value={formType}
              onChange={(e) => {
                const nextType = e.target.value as 'personnel' | 'vehicle';
                setFormType(nextType);
                setFormTargetId(
                  nextType === 'personnel'
                    ? state.personnel[0]?.id || ''
                    : state.vehicles[0]?.id || ''
                );
              }}
            >
              <option value="personnel">场内人员</option>
              <option value="vehicle">保障车辆</option>
            </SelectInput>
          </FormField>

          <FormField label={formType === 'personnel' ? '选择人员' : '选择车辆'} required htmlFor="acc-target">
            <SelectInput
              id="acc-target"
              value={formTargetId}
              onChange={(e) => setFormTargetId(e.target.value)}
            >
              {formType === 'personnel'
                ? state.personnel.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.empNo})
                    </option>
                  ))
                : state.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} · {v.vehicleType}
                    </option>
                  ))}
            </SelectInput>
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="目标管控区域" required htmlFor="acc-zone">
            <SelectInput
              id="acc-zone"
              value={formZoneId}
              onChange={(e) => setFormZoneId(e.target.value)}
            >
              {state.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.level})
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="预计作业时长（分钟）" required htmlFor="acc-duration">
            <TextInput
              id="acc-duration"
              type="number"
              min={5}
              max={480}
              value={formDuration}
              onChange={(e) => setFormDuration(e.target.value)}
            />
          </FormField>
        </div>

        {liveAuthPreview ? (
          <div
            className={`rounded-[8px] border px-3.5 py-2.5 text-[12px] ${
              liveAuthPreview.authorized
                ? 'border-[#C4E0D3] bg-[#E7F2ED] text-[#1D7A5C]'
                : 'border-[#EBD3A3] bg-[#FAF1DF] text-[#8E5B0B]'
            }`}
          >
            <div className="font-semibold">
              实时授权预校验：{liveAuthPreview.authorized ? '已具备有效授权' : '无直接匹配授权'}
            </div>
            <div className="mt-0.5">{liveAuthPreview.reason}</div>
          </div>
        ) : null}

        {credentialWarning ? (
          <div className="rounded-[8px] border border-[#F0C6C0] bg-[#FBEBE8] px-3.5 py-2.5 text-[12px] text-[#B02E2E]">
            <div className="font-semibold">证照提示：{credentialWarning}</div>
            <div className="mt-0.5">该情形是否允许放行需按机场运行制度确认，审批人请重点核验。</div>
          </div>
        ) : null}

        <FormField label="作业事由说明" required htmlFor="acc-purpose">
          <TextArea
            id="acc-purpose"
            rows={3}
            value={formPurpose}
            onChange={(e) => {
              setFormPurpose(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="例如：跑道 01 端边灯清洁及道面外来物复检"
          />
        </FormField>
      </FormModal>
    </div>
  );
};
