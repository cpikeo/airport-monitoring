import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getEntityKindMeta, getOperationalStatusMeta, getVehicleTypeMeta } from '../../design-system/iconography';
import { DESIGN_TOKENS } from '../../design-system/tokens';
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
import { ConfirmModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextArea } from '../../components/common/FormControls';
import { EChart } from '../../components/common/EChart';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { AlertEvent, AlertSeverity, AlertStatus } from '../../types/domain';

export const AlertsView: React.FC = () => {
  const {
    state,
    hasPermission,
    selectedAlertIdForJump,
    clearAlertJump,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getZoneName,
    getPersonnelName,
    getVehicleLabel,
    getBadgeCode,
    getTerminalCode,
    handleAlertTransition,
  } = useAirportStore();
  const { notify } = useToast();

  const [tab, setTab] = useState('workbench');
  const [viewMode, setViewMode] = useViewMode('alerts', 'list');
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [selectedAlert, setSelectedAlert] = useState<AlertEvent | null>(null);
  const [pendingStep, setPendingStep] = useState<AlertStatus | null>(null);

  const [assigneeInput, setAssigneeInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  const canHandle = hasPermission('action:alert-handle');

  useEffect(() => {
    const targetId =
      selectedAlertIdForJump || (entityJump?.route === 'alerts' ? entityJump.entityId : null);
    if (targetId) {
      const target = state.alerts.find((a) => a.id === targetId);
      if (target) {
        setTab('workbench');
        setSelectedAlert(target);
        setAssigneeInput(target.assigneeId || state.personnel[0]?.id || '');
        setNoteInput('');
      }
      if (selectedAlertIdForJump) clearAlertJump();
      if (entityJump?.route === 'alerts') clearEntityJump();
    }
  }, [
    selectedAlertIdForJump,
    entityJump,
    state.alerts,
    state.personnel,
    clearAlertJump,
    clearEntityJump,
  ]);

  const filtered = useMemo(() => {
    return state.alerts.filter((a) => {
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${a.alertNo} ${a.title} ${a.description} ${getZoneName(a.zoneId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.alerts, severityFilter, statusFilter, search, getZoneName]);

  const liveAlert = selectedAlert
    ? state.alerts.find((a) => a.id === selectedAlert.id) || selectedAlert
    : null;

  const openDrawer = (alert: AlertEvent) => {
    setSelectedAlert(alert);
    setAssigneeInput(alert.assigneeId || state.personnel[0]?.id || '');
    setNoteInput('');
  };

  const requestStep = (toStatus: AlertStatus) => {
    if (!liveAlert) return;
    if ((toStatus === '已处置' || toStatus === '已关闭') && !noteInput.trim()) {
      notify({ title: '请填写现场处置或复核关闭说明', variant: 'warning' });
      return;
    }
    setPendingStep(toStatus);
  };

  const executeStep = (toStatus: AlertStatus) => {
    if (!liveAlert) return;
    handleAlertTransition({
      alertId: liveAlert.id,
      toStatus,
      note: noteInput.trim() || `状态更新为「${toStatus}」`,
      assigneeId: assigneeInput || liveAlert.assigneeId,
    });
    setNoteInput('');
    notify({ title: `告警 ${liveAlert.alertNo} 已流转至「${toStatus}」`, variant: 'success' });
  };

  const trendOption = useMemo(() => {
    const countsBySeverity = {
      严重: state.alerts.filter((a) => a.severity === '严重').length,
      预警: state.alerts.filter((a) => a.severity === '预警').length,
      提示: state.alerts.filter((a) => a.severity === '提示').length,
    };
    return {
      tooltip: { trigger: 'axis', backgroundColor: '#FFFFFF', borderColor: '#E3E0D8', borderWidth: 1 },
      grid: { left: 42, right: 20, top: 24, bottom: 28 },
      xAxis: {
        type: 'category',
        data: ['严重告警', '预警事件', '设备/操作提示'],
        axisLabel: { color: '#5A6578', fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: '#EBE8E1', type: 'dashed' } },
      },
      series: [
        {
          type: 'bar',
          barWidth: 42,
          data: [
            { value: countsBySeverity.严重, itemStyle: { color: DESIGN_TOKENS.chartPalette.danger } },
            { value: countsBySeverity.预警, itemStyle: { color: DESIGN_TOKENS.chartPalette.alert } },
            { value: countsBySeverity.提示, itemStyle: { color: DESIGN_TOKENS.chartPalette.slate } },
          ],
        },
      ],
    };
  }, [state.alerts]);

  const columns: TableColumn<AlertEvent>[] = [
    {
      key: 'alertNo',
      title: '告警编号',
      render: (a) => (
        <span className="font-mono-data text-[12px] font-medium whitespace-nowrap">{a.alertNo}</span>
      ),
    },
    {
      key: 'severity',
      title: '等级 / 分类',
      render: (a) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <StatusTag label={a.severity} tone={mapStatusToTone(a.severity)} />
          <span className="text-[12px] text-[#5A6578]">{a.category}</span>
        </div>
      ),
    },
    {
      key: 'title',
      title: '告警事件描述',
      render: (a) => (
        <div className="max-w-[340px]">
          <div className="font-medium text-[#141F33] truncate">{a.title}</div>
          <div className="text-[12px] text-[#5A6578] truncate">{a.description}</div>
        </div>
      ),
    },
    {
      key: 'target',
      title: '关联对象与区域',
      render: (a) => {
        const vehicle = a.targetType === 'vehicle' ? state.vehicles.find((v) => v.id === a.targetId) : null;
        const kindMeta = vehicle
          ? getVehicleTypeMeta(vehicle.vehicleType)
          : getEntityKindMeta(a.targetType);
        return (
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <SemanticIcon
              icon={kindMeta.icon}
              label={kindMeta.label}
              description={kindMeta.description}
              toneClass={kindMeta.toneClass}
              surfaceClass={kindMeta.surfaceClass}
              size={14}
            />
            <div>
              <div className="text-[#141F33] font-medium">
                {a.targetType === 'personnel'
                  ? getPersonnelName(a.targetId)
                  : vehicle
                    ? vehicle.plateNumber
                    : a.targetType === 'vehicle'
                      ? getVehicleLabel(a.targetId)
                      : '设备异常'}
              </div>
              <div className="text-[11px] text-[#828B9B]">{getZoneName(a.zoneId)}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'triggeredAt',
      title: '触发时间',
      sortable: true,
      sortValue: (a) => a.triggeredAt,
      render: (a) => (
        <span className="font-mono-data text-[12px] text-[#5A6578] whitespace-nowrap">
          {a.triggeredAt}
        </span>
      ),
    },
    {
      key: 'status',
      title: '处置状态',
      render: (a) => <StatusIndicator meta={getOperationalStatusMeta(a.status)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      width: '76px',
      render: (a) => (
        <IconActionButton
          icon={a.status === '待确认' ? 'authShield' : 'view'}
          label={a.status === '待确认' ? `确认处置 ${a.alertNo}` : `查看 ${a.alertNo} 详情`}
          tooltip={a.status === '待确认' ? '确认接单并处置告警' : '查看处置详情与追溯'}
          variant={a.status === '待确认' ? 'primary' : 'default'}
          onClick={() => openDrawer(a)}
        />
      ),
    },
  ];

  const relatedAccess = liveAlert?.relatedAccessId
    ? state.runwayAccessRecords.find((r) => r.id === liveAlert.relatedAccessId)
    : null;

  const tabsNode = (
    <SegmentedTabs
      value={tab}
      onValueChange={setTab}
      options={[
        { value: 'workbench', label: '实时告警处置台', count: state.alerts.length },
        { value: 'analytics', label: '告警分布与统计' },
      ]}
    />
  );

  const renderAlertCard = (a: AlertEvent) => {
    const vehicle = a.targetType === 'vehicle' ? state.vehicles.find((v) => v.id === a.targetId) : null;
    const kindMeta = vehicle ? getVehicleTypeMeta(vehicle.vehicleType) : getEntityKindMeta(a.targetType);
    const targetName =
      a.targetType === 'personnel'
        ? getPersonnelName(a.targetId)
        : vehicle
          ? vehicle.plateNumber
          : a.targetType === 'vehicle'
            ? getVehicleLabel(a.targetId)
            : '感知设备异常';
    const deviceCode =
      a.targetType === 'personnel'
        ? getBadgeCode(a.deviceId)
        : a.targetType === 'vehicle'
          ? getTerminalCode(a.deviceId)
          : a.deviceId;

    return (
      <article className="bg-white rounded-[8px] border border-[#E3E0D8] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <StatusTag label={a.severity} tone={mapStatusToTone(a.severity)} />
              <span className="text-[12px] text-[#5A6578] truncate">{a.category}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-data text-[11px] text-[#828B9B]">{a.alertNo}</span>
              <SemanticIcon
                icon={kindMeta.icon}
                label={kindMeta.label}
                description={kindMeta.description}
                toneClass={kindMeta.toneClass}
                surfaceClass={kindMeta.surfaceClass}
                size={14}
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => openDrawer(a)}
              className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#2457B8] transition-colors line-clamp-1 focus-visible:outline-2 focus-visible:outline-[#2457B8] rounded-[3px]"
            >
              {a.title}
            </button>
            <p className="mt-1 text-[12px] text-[#5A6578] leading-relaxed line-clamp-2">
              {a.description}
            </p>
          </div>

          <div className="space-y-1 text-[12px] text-[#414B5E]">
            <div className="flex items-center gap-1.5 min-w-0">
              <AppIcon
                name={a.targetType === 'personnel' ? 'badgeContact' : 'terminalTower'}
                size={14}
                className="text-[#828B9B]"
              />
              <span className="font-medium text-[#141F33] truncate">{targetName}</span>
              <span className="text-[#C7C2B6]">·</span>
              <span className="font-mono-data text-[11px] text-[#5A6578] truncate">{deviceCode}</span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <AppIcon name="location" size={14} className="text-[#828B9B]" />
              <span className="truncate">{getZoneName(a.zoneId)}</span>
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBE8E1] flex items-center justify-between gap-2">
          <StatusIndicator meta={getOperationalStatusMeta(a.status)} />
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-data text-[11px] text-[#828B9B]">{a.triggeredAt}</span>
            <IconActionButton
              icon={a.status === '待确认' ? 'authShield' : 'view'}
              label={a.status === '待确认' ? `确认处置 ${a.alertNo}` : `查看 ${a.alertNo} 详情`}
              tooltip={a.status === '待确认' ? '确认接单并处置告警' : '查看处置详情与追溯'}
              variant={a.status === '待确认' ? 'primary' : 'default'}
              onClick={() => openDrawer(a)}
            />
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="告警管理"
        meta={`待处置 ${state.alerts.filter((a) => a.status === '待确认' || a.status === '处理中').length} · 严重 ${state.alerts.filter((a) => a.severity === '严重').length}`}
      />

      {tab === 'workbench' ? (
        <>
          <section
            aria-label="告警处置闭环概览"
            className="bg-white rounded-[8px] border border-[#E3E0D8] grid grid-cols-2 lg:grid-cols-4 divide-x divide-[#EBE8E1] overflow-hidden"
          >
            {(['待确认', '处理中', '已处置', '已关闭'] as const).map((st, idx) => {
              const count = state.alerts.filter((a) => a.status === st).length;
              const critical = state.alerts.filter((a) => a.status === st && a.severity === '严重').length;
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(active ? 'all' : st)}
                  className={`relative text-left px-5 py-3 transition-colors hover:bg-[#FAF9F6] ${
                    active ? 'bg-[#EAF0FA]/60' : ''
                  }`}
                >
                  {active ? <span aria-hidden="true" className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#2457B8]" /> : null}
                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-[#5A6578]">
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono-data text-[11px] text-[#828B9B]">0{idx + 1}</span>
                      {st}
                    </span>
                    {critical > 0 ? <span className="text-[#C13A3A] font-medium">含严重 {critical}</span> : null}
                  </div>
                  <div className="numeral mt-1 text-[24px] font-semibold leading-none text-[#141F33]">{count}</div>
                </button>
              );
            })}
          </section>
          <FilterToolbar
            topTabs={tabsNode}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="搜索告警编号、事件标题、区域..."
            onReset={() => {
              setSearch('');
              setSeverityFilter('all');
              setStatusFilter('all');
            }}
            rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
          >
            <SelectInput
              aria-label="按告警等级筛选"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertSeverity)}
            >
              <option value="all">全部等级</option>
              <option value="严重">严重</option>
              <option value="预警">预警</option>
              <option value="提示">提示</option>
            </SelectInput>
            <SelectInput
              aria-label="按处置状态筛选"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AlertStatus)}
            >
              <option value="all">全部状态</option>
              <option value="待确认">待确认</option>
              <option value="处理中">处理中</option>
              <option value="已处置">已处置</option>
              <option value="已关闭">已关闭</option>
            </SelectInput>
          </FilterToolbar>

          <DataView
            viewMode={viewMode}
            columns={columns}
            renderCard={renderAlertCard}
            data={filtered}
            rowKey={(a) => a.id}
            onRowClick={openDrawer}
            emptyTitle="暂无匹配的告警事件"
            emptyDescription="当前筛选条件下未检出异常事件，可重置筛选条件查看全部告警。"
          />
        </>
      ) : (
        <>
          <div className="bg-white rounded-[8px] border border-[#E3E0D8] px-4 py-2 bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2">
            {tabsNode}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white rounded-[8px] border border-[#E3E0D8] p-4">
            <h2 className="text-[14px] font-semibold text-[#141F33] mb-2">告警等级统计分布</h2>
            <EChart option={trendOption} height={260} />
          </div>
          <div className="lg:col-span-5 bg-white rounded-[8px] border border-[#E3E0D8] p-4 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#141F33]">闭环处置效率概览</h2>
            {(['待确认', '处理中', '已处置', '已关闭'] as AlertStatus[]).map((st) => {
              const cnt = state.alerts.filter((a) => a.status === st).length;
              return (
                <div
                  key={st}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-[8px] border border-[#EBE8E1] bg-[#FAF9F6]"
                >
                  <StatusTag label={st} tone={mapStatusToTone(st)} />
                  <span className="font-mono-data text-[15px] font-semibold text-[#141F33]">
                    {cnt} 条
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        </>
      )}

      {/* Alert Event Workflow Drawer */}
      <DetailDrawer
        open={Boolean(liveAlert)}
        onOpenChange={(open) => !open && setSelectedAlert(null)}
        title={liveAlert ? `${liveAlert.alertNo} · 告警事件处置` : '告警详情'}
        subtitle={liveAlert ? `${liveAlert.category} · 触发时间 ${liveAlert.triggeredAt}` : ''}
        headerMeta={
          liveAlert ? (
            <>
              <StatusTag label={liveAlert.severity} tone={mapStatusToTone(liveAlert.severity)} />
              <StatusTag label={liveAlert.status} tone={mapStatusToTone(liveAlert.status)} />
              <span className="text-[12px] text-[#5A6578]">{getZoneName(liveAlert.zoneId)}</span>
            </>
          ) : null
        }
        size="lg"
        footer={
          liveAlert ? (
            <>
              {canHandle && liveAlert.status === '待确认' ? (
                <Button variant="primary" icon="authShield" onClick={() => requestStep('处理中')}>
                  确认并接单处理
                </Button>
              ) : null}
              {canHandle && liveAlert.status === '处理中' ? (
                <Button variant="primary" icon="checkCircle" onClick={() => requestStep('已处置')}>
                  提交现场处置结果
                </Button>
              ) : null}
              {canHandle && liveAlert.status === '已处置' ? (
                <Button variant="primary" icon="checkCircle" onClick={() => requestStep('已关闭')}>
                  复核并关闭告警
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedAlert(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveAlert ? (
          <>
            <DetailSection title="告警摘要与位置上下文" icon="alerts">
              <DetailFieldGrid>
                <DetailField label="事件标题" value={liveAlert.title} spanFull />
                <DetailField label="详情说明" value={liveAlert.description} spanFull />
                <DetailField label="触发区域" value={getZoneName(liveAlert.zoneId)} />
                <DetailField
                  label="当前指派责任人"
                  value={liveAlert.assigneeId ? getPersonnelName(liveAlert.assigneeId) : '待指派'}
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="关联业务对象追溯（点击跳转详情）" icon="link">
              <div className="space-y-2">
                {liveAlert.targetType === 'personnel' ? (
                  <EntityLinkButton
                    icon="personnel"
                    tone="primary"
                    label={`涉事人员：${getPersonnelName(liveAlert.targetId)}`}
                    sublabel="点击前往人员管理并打开该人员档案"
                    onClick={() => {
                      const targetId = liveAlert.targetId;
                      setSelectedAlert(null);
                      jumpToEntity('personnel', targetId);
                    }}
                  />
                ) : liveAlert.targetType === 'vehicle' ? (
                  <EntityLinkButton
                    icon="vehicle"
                    tone="primary"
                    label={`涉事车辆：${getVehicleLabel(liveAlert.targetId)}`}
                    sublabel="点击前往车辆管理并打开该车辆档案"
                    onClick={() => {
                      const targetId = liveAlert.targetId;
                      setSelectedAlert(null);
                      jumpToEntity('vehicles', targetId);
                    }}
                  />
                ) : null}

                {liveAlert.deviceId && state.badges.some((b) => b.id === liveAlert.deviceId) ? (
                  <EntityLinkButton
                    icon="badgeContact"
                    label={`感知工牌：${getBadgeCode(liveAlert.deviceId)}`}
                    sublabel="前往工牌管理查看设备信号与电量遥测"
                    onClick={() => {
                      const deviceId = liveAlert.deviceId;
                      if (!deviceId) return;
                      setSelectedAlert(null);
                      jumpToEntity('badges', deviceId);
                    }}
                  />
                ) : liveAlert.deviceId && state.terminals.some((t) => t.id === liveAlert.deviceId) ? (
                  <EntityLinkButton
                    icon="terminalTower"
                    label={`车载终端：${getTerminalCode(liveAlert.deviceId)}`}
                    sublabel="前往车载终端管理查看心跳与故障日志"
                    onClick={() => {
                      const deviceId = liveAlert.deviceId;
                      if (!deviceId) return;
                      setSelectedAlert(null);
                      jumpToEntity('terminals', deviceId);
                    }}
                  />
                ) : null}

                {relatedAccess ? (
                  <EntityLinkButton
                    icon="runwayPlane"
                    label={`关联进出单：${relatedAccess.recordNo}`}
                    sublabel={`${getZoneName(relatedAccess.zoneId)} · ${relatedAccess.validationResult}`}
                    onClick={() => {
                      setSelectedAlert(null);
                      jumpToEntity('runway-access', relatedAccess.id);
                    }}
                  />
                ) : null}
              </div>
            </DetailSection>

            {/* Disposition Form when not closed */}
            {liveAlert.status !== '已关闭' && canHandle ? (
              <DetailSection title={`现场处置流转（当前：${liveAlert.status}）`} icon="edit">
                <div className="rounded-[8px] border border-[#C9D9F1] bg-[#F6F9FE] p-4 space-y-3">
                  <FormField label="指派处置责任人" htmlFor="alert-assignee">
                    <SelectInput
                      id="alert-assignee"
                      value={assigneeInput}
                      onChange={(e) => setAssigneeInput(e.target.value)}
                    >
                      {state.personnel.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {p.post}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                  <FormField
                    label="处置/复核记录说明"
                    required={liveAlert.status !== '待确认'}
                    htmlFor="alert-note"
                  >
                    <TextArea
                      id="alert-note"
                      rows={2}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="填写核实情况、现场驱离或设备更换措施..."
                    />
                  </FormField>
                </div>
              </DetailSection>
            ) : null}

            {/* Disposition Timeline */}
            <DetailSection title={`处置过程与操作记录 (${liveAlert.timeline.length})`} icon="clock">
              <div className="space-y-2.5">
                {liveAlert.timeline.map((step) => (
                  <div
                    key={step.id}
                    className="rounded-[8px] border border-[#EBE8E1] px-3.5 py-2.5 bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#141F33]">{step.action}</span>
                        <StatusTag label={step.toStatus} tone={mapStatusToTone(step.toStatus)} />
                      </div>
                      <span className="font-mono-data text-[11px] text-[#828B9B]">{step.time}</span>
                    </div>
                    <p className="mt-1 text-[12px] text-[#5A6578]">{step.note}</p>
                    <div className="mt-1 text-[11px] text-[#828B9B]">操作人：{step.operator}</div>
                  </div>
                ))}
              </div>
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      <ConfirmModal
        open={Boolean(pendingStep)}
        onOpenChange={(open) => !open && setPendingStep(null)}
        title={
          pendingStep === '处理中'
            ? '确认接单并派发处置'
            : pendingStep === '已处置'
              ? '确认提交现场处置结果'
              : '确认复核并关闭告警'
        }
        message={
          liveAlert && pendingStep
            ? `确认将告警「${liveAlert.alertNo}（${liveAlert.title}）」状态流转至「${pendingStep}」吗？该操作将写入平台安全审计日志。`
            : ''
        }
        confirmLabel="确认提交"
        onConfirm={() => {
          if (!pendingStep) return;
          executeStep(pendingStep);
        }}
      />
    </div>
  );
};
