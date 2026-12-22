import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getOperationalStatusMeta, getVehicleTypeMeta } from '../../design-system/iconography';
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
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/common/FormControls';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { InspectionStatus, InspectionTask } from '../../types/domain';

export const InspectionsView: React.FC = () => {
  const {
    state,
    metrics,
    hasPermission,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getPersonnelName,
    getVehicleLabel,
    getZoneName,
    createInspectionTask,
    toggleInspectionChecklistItem,
    handleInspectionTransition,
  } = useAirportStore();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('inspections', 'list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InspectionStatus>('all');
  const [selectedTask, setSelectedTask] = useState<InspectionTask | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingTransition, setPendingTransition] = useState<{
    toStatus: InspectionStatus;
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    rectificationNote?: string;
  } | null>(null);

  // Action input states inside drawer
  const [issueInput, setIssueInput] = useState('');
  const [rectInput, setRectInput] = useState('');

  // Create form
  const [title, setTitle] = useState('');
  const [routeName, setRouteName] = useState('01-19 主跑道全线环线');
  const [zoneId, setZoneId] = useState(state.zones[0]?.id || '');
  const [assigneeId, setAssigneeId] = useState(state.personnel[0]?.id || '');
  const [vehicleId, setVehicleId] = useState(state.vehicles[0]?.id || '');
  const [timeSlot, setTimeSlot] = useState('15:00 - 16:30');
  const [formError, setFormError] = useState('');

  const canReview = hasPermission('action:inspection-review');

  useEffect(() => {
    if (entityJump?.route === 'inspections') {
      const target = state.inspections.find((t) => t.id === entityJump.entityId);
      if (target) {
        setIssueInput(target.reportedIssue || '');
        setRectInput(target.rectificationNote || '');
        setSelectedTask(target);
      }
      clearEntityJump();
    }
  }, [entityJump, state.inspections, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.inspections.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${t.taskNo} ${t.title} ${t.routeName} ${getPersonnelName(t.assigneeId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.inspections, statusFilter, search, getPersonnelName]);

  const liveTask = selectedTask
    ? state.inspections.find((t) => t.id === selectedTask.id) || selectedTask
    : null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !routeName.trim()) {
      setFormError('请填写巡检任务标题和巡检路线');
      return;
    }
    createInspectionTask({
      title: title.trim(),
      routeName: routeName.trim(),
      zoneIds: zoneId ? [zoneId] : [],
      planDate: new Date().toISOString().slice(0, 10),
      timeSlot,
      assigneeId,
      vehicleId: vehicleId || null,
      checklistLabels: [
        '道面平整度及外来物 (FOD) 巡查',
        '助航灯光及标志牌完好性检查',
        '围界及 5G-A 感知边界状态核验',
      ],
    });
    setCreateOpen(false);
    setTitle('');
    setFormError('');
    notify({ title: '已下发新的场务巡检任务', variant: 'success' });
  };

  const columns: TableColumn<InspectionTask>[] = [
    {
      key: 'taskNo',
      title: '任务编号',
      render: (t) => (
        <span className="font-mono-data text-[12px] font-medium whitespace-nowrap">
          {t.taskNo}
        </span>
      ),
    },
    {
      key: 'title',
      title: '巡检任务与路线',
      render: (t) => (
        <div>
          <div className="font-medium text-[#141F33]">{t.title}</div>
          <div className="text-[12px] text-[#5A6578]">{t.routeName}</div>
        </div>
      ),
    },
    {
      key: 'mode',
      title: '巡检方式',
      align: 'center',
      width: '84px',
      render: (t) => {
        const vehicle = t.vehicleId ? state.vehicles.find((v) => v.id === t.vehicleId) : null;
        if (vehicle) {
          const meta = getVehicleTypeMeta(vehicle.vehicleType);
          return (
            <SemanticIcon
              icon={meta.icon}
              label={`车载巡检 · ${vehicle.plateNumber}`}
              description={`${vehicle.vehicleType}配属执行`}
              toneClass={meta.toneClass}
              surfaceClass={meta.surfaceClass}
              size={14}
            />
          );
        }
        return (
          <SemanticIcon
            icon="footprints"
            label="徒步巡检"
            description="人工步巡道面与围界"
            toneClass="text-[#3F6590]"
            surfaceClass="bg-[#EBF0F6] border-[#CFDCE9]"
            size={14}
          />
        );
      },
    },
    {
      key: 'assignee',
      title: '执行人 / 配属车辆',
      render: (t) => {
        const vehicle = t.vehicleId ? state.vehicles.find((v) => v.id === t.vehicleId) : null;
        return (
          <div className="whitespace-nowrap">
            <div className="font-medium text-[#141F33]">{getPersonnelName(t.assigneeId)}</div>
            <div className="text-[11px] text-[#828B9B]">
              {vehicle ? vehicle.plateNumber : '徒步巡检'}
            </div>
          </div>
        );
      },
    },
    {
      key: 'time',
      title: '计划时段',
      render: (t) => (
        <div className="font-mono-data text-[12px] text-[#5A6578] whitespace-nowrap">
          <div>{t.planDate}</div>
          <div className="text-[11px] text-[#828B9B]">{t.timeSlot}</div>
        </div>
      ),
    },
    {
      key: 'progress',
      title: '执行进度',
      render: (t) => (
        <div className="w-[108px]">
          <div className="flex justify-between text-[11px] font-mono-data text-[#5A6578] mb-1">
            <span>{t.progress}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#EBE8E1] overflow-hidden">
            <div
              className={`h-full rounded-full ${
                t.status === '已完成'
                  ? 'bg-[#1D7A5C]'
                  : t.status === '待整改'
                    ? 'bg-[#B97A16]'
                    : 'bg-[#2457B8]'
              }`}
              style={{ width: `${t.progress}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      title: '任务状态',
      render: (t) => <StatusIndicator meta={getOperationalStatusMeta(t.status)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      width: '76px',
      render: (t) => (
        <IconActionButton
          icon={t.status === '已完成' ? 'view' : 'inspection'}
          label={t.status === '已完成' ? `查看 ${t.taskNo} 记录` : `执行或处置 ${t.taskNo}`}
          tooltip={t.status === '已完成' ? '查看巡检归档记录' : '打开检查项与整改工作台'}
          variant={t.status === '已完成' ? 'default' : 'primary'}
          onClick={() => {
            setIssueInput(t.reportedIssue || '');
            setRectInput(t.rectificationNote || '');
            setSelectedTask(t);
          }}
        />
      ),
    },
  ];

  const openTaskDrawer = (t: InspectionTask) => {
    setIssueInput(t.reportedIssue || '');
    setRectInput(t.rectificationNote || '');
    setSelectedTask(t);
  };

  const renderInspectionCard = (t: InspectionTask) => {
    const vehicle = t.vehicleId ? state.vehicles.find((v) => v.id === t.vehicleId) : null;
    const vehicleMeta = vehicle ? getVehicleTypeMeta(vehicle.vehicleType) : null;
    const abnormalCount = t.checklist.filter((c) => c.result === '异常').length;

    return (
      <article className="bg-white rounded-[8px] border border-[#E3E0D8] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {vehicleMeta && vehicle ? (
                <SemanticIcon
                  icon={vehicleMeta.icon}
                  label={`车载巡检 · ${vehicle.plateNumber}`}
                  description={`${vehicle.vehicleType}配属执行`}
                  toneClass={vehicleMeta.toneClass}
                  surfaceClass={vehicleMeta.surfaceClass}
                  size={14}
                />
              ) : (
                <SemanticIcon
                  icon="footprints"
                  label="徒步巡检"
                  description="人工步巡道面与围界"
                  toneClass="text-[#3F6590]"
                  surfaceClass="bg-[#EBF0F6] border-[#CFDCE9]"
                  size={14}
                />
              )}
              <span className="font-mono-data text-[12px] font-medium text-[#5A6578] truncate">
                {t.taskNo}
              </span>
            </div>
            <StatusIndicator meta={getOperationalStatusMeta(t.status)} />
          </div>

          <div>
            <button
              type="button"
              onClick={() => openTaskDrawer(t)}
              className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#2457B8] transition-colors line-clamp-1 focus-visible:outline-2 focus-visible:outline-[#2457B8] rounded-[3px]"
            >
              {t.title}
            </button>
            <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#5A6578]">
              <AppIcon name="route" size={14} className="text-[#828B9B]" />
              <span className="truncate">{t.routeName}</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-mono-data text-[#5A6578]">执行进度 {t.progress}%</span>
              {abnormalCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-medium text-[#B02E2E]">
                  <AppIcon name="alertCircle" size={14} />
                  <span>{abnormalCount} 项异常</span>
                </span>
              ) : (
                <span className="text-[#828B9B]">检查项 {t.checklist.length} 项</span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#EBE8E1] overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  t.status === '已完成'
                    ? 'bg-[#1D7A5C]'
                    : t.status === '待整改'
                      ? 'bg-[#B97A16]'
                      : 'bg-[#2457B8]'
                }`}
                style={{ width: `${t.progress}%` }}
              />
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBE8E1] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-[#141F33] truncate">
              {getPersonnelName(t.assigneeId)}
              <span className="text-[#828B9B] font-normal">
                {' '}
                · {vehicle ? vehicle.plateNumber : '徒步巡检'}
              </span>
            </div>
            <div className="font-mono-data text-[11px] text-[#828B9B]">
              {t.planDate} {t.timeSlot}
            </div>
          </div>
          <IconActionButton
            icon={t.status === '已完成' ? 'view' : 'inspection'}
            label={t.status === '已完成' ? `查看 ${t.taskNo} 记录` : `执行或处置 ${t.taskNo}`}
            tooltip={t.status === '已完成' ? '查看巡检归档记录' : '打开检查项与整改工作台'}
            variant={t.status === '已完成' ? 'default' : 'primary'}
            onClick={() => openTaskDrawer(t)}
          />
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="场务巡检管理"
        meta={`计划 ${metrics.totalInspectionCount} · 完成率 ${metrics.inspectionCompletionRate}% · 待整改 ${metrics.pendingRectificationCount}`}
        actions={
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              setFormError('');
              setCreateOpen(true);
            }}
          >
            下发巡检任务
          </Button>
        }
      />

      {/* Single-Surface 4-Column Inspection Summary Strip */}
      <div className="bg-white rounded-[8px] border border-[#E3E0D8] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EBE8E1]">
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] text-[#5A6578]">巡检计划总数</div>
            <div className="mt-0.5 text-[20px] font-semibold text-[#141F33] tabular-nums">
              {metrics.totalInspectionCount} <span className="text-[12px] font-normal text-[#828B9B]">项</span>
            </div>
          </div>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] text-[#5A6578]">任务完成率</div>
            <div className="mt-0.5 text-[20px] font-semibold text-[#1D7A5C] tabular-nums">
              {metrics.inspectionCompletionRate}%
            </div>
          </div>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] text-[#5A6578]">执行中任务</div>
            <div className="mt-0.5 text-[20px] font-semibold text-[#2457B8] tabular-nums">
              {state.inspections.filter((i) => i.status === '执行中').length}{' '}
              <span className="text-[12px] font-normal text-[#828B9B]">项</span>
            </div>
          </div>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] text-[#5A6578]">待整改 / 待复核</div>
            <div className="mt-0.5 text-[20px] font-semibold text-[#B97A16] tabular-nums">
              {metrics.pendingRectificationCount}{' '}
              <span className="text-[12px] font-normal text-[#828B9B]">项</span>
            </div>
          </div>
        </div>
      </div>

      <FilterToolbar
        tabs={
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'all' | InspectionStatus)}
            options={[
              { value: 'all', label: '全部任务', count: state.inspections.length },
              { value: '待执行', label: '待执行', count: state.inspections.filter((x) => x.status === '待执行').length },
              { value: '执行中', label: '执行中', count: state.inspections.filter((x) => x.status === '执行中').length },
              { value: '待整改', label: '待整改', count: state.inspections.filter((x) => x.status === '待整改').length },
              { value: '待复核', label: '待复核', count: state.inspections.filter((x) => x.status === '待复核').length },
              { value: '已完成', label: '已完成', count: state.inspections.filter((x) => x.status === '已完成').length },
            ]}
          />
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索任务编号、名称、路线或执行人..."
        onReset={() => {
          setSearch('');
        }}
        rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
      >
      </FilterToolbar>

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderInspectionCard}
        data={filtered}
        rowKey={(t) => t.id}
        onRowClick={openTaskDrawer}
      />

      {/* Inspection Execution & Rectification Drawer */}
      <DetailDrawer
        open={Boolean(liveTask)}
        onOpenChange={(open) => !open && setSelectedTask(null)}
        title={liveTask ? `${liveTask.taskNo} · ${liveTask.title}` : '巡检任务详情'}
        subtitle={liveTask ? `路线：${liveTask.routeName} · 计划时段：${liveTask.planDate} ${liveTask.timeSlot}` : ''}
        headerMeta={
          liveTask ? (
            <>
              <StatusTag label={liveTask.status} tone={mapStatusToTone(liveTask.status)} />
              <span className="font-mono-data text-[12px] text-[#5A6578]">
                执行进度 {liveTask.progress}% · 更新于 {liveTask.updatedAt}
              </span>
            </>
          ) : null
        }
        size="lg"
        footer={
          liveTask ? (
            <>
              {liveTask.status === '待执行' ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    handleInspectionTransition({ taskId: liveTask.id, toStatus: '执行中' });
                    notify({ title: '已开始执行巡检任务', variant: 'info' });
                  }}
                >
                  开始执行巡检
                </Button>
              ) : null}
              {liveTask.status === '执行中' ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!issueInput.trim()) {
                        notify({ title: '请先填写异常问题描述', variant: 'warning' });
                        return;
                      }
                      handleInspectionTransition({
                        taskId: liveTask.id,
                        toStatus: '待整改',
                        reportedIssue: issueInput.trim(),
                      });
                      notify({ title: '已上报异常并转入整改流程', variant: 'warning' });
                    }}
                  >
                    上报异常待整改
                  </Button>
                  <Button
                    variant="primary"
                    icon="checkCircle"
                    onClick={() =>
                      setPendingTransition({
                        toStatus: '已完成',
                        title: '确认巡检无异常完成',
                        message: `确认巡检任务「${liveTask.taskNo} · ${liveTask.title}」全部检查项无异常并归档完成吗？`,
                        confirmLabel: '确认完成归档',
                      })
                    }
                  >
                    确认无异常完成
                  </Button>
                </>
              ) : null}
              {liveTask.status === '待整改' ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    if (!rectInput.trim()) {
                      notify({ title: '请填写整改措施与结果说明', variant: 'warning' });
                      return;
                    }
                    handleInspectionTransition({
                      taskId: liveTask.id,
                      toStatus: '待复核',
                      rectificationNote: rectInput.trim(),
                    });
                    notify({ title: '已提交整改结果，等待复核', variant: 'success' });
                  }}
                >
                  提交整改待复核
                </Button>
              ) : null}
              {liveTask.status === '待复核' && canReview ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setPendingTransition({
                        toStatus: '待整改',
                        title: '确认退回继续整改',
                        message: `确定退回巡检任务「${liveTask.taskNo}」要求现场补充整改佐证吗？`,
                        confirmLabel: '确认退回',
                        danger: true,
                        rectificationNote: '复核未通过，需补充现场佐证',
                      })
                    }
                  >
                    退回整改
                  </Button>
                  <Button
                    variant="primary"
                    icon="checkCircle"
                    onClick={() =>
                      setPendingTransition({
                        toStatus: '已完成',
                        title: '确认复核通过完成',
                        message: `确认巡检任务「${liveTask.taskNo}」整改措施落实到位并闭环归档吗？`,
                        confirmLabel: '复核通过',
                      })
                    }
                  >
                    复核通过完成
                  </Button>
                </>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedTask(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveTask ? (
          <>
            <DetailSection title="巡检覆盖与责任配置" icon="inspection">
              <DetailFieldGrid>
                <DetailField
                  label="覆盖管控区域"
                  value={liveTask.zoneIds.map((zid) => getZoneName(zid)).join('、')}
                  spanFull
                />
                <DetailField label="计划巡检日期" value={liveTask.planDate} />
                <DetailField label="作业时段" value={liveTask.timeSlot} />
                {liveTask.reviewerName ? (
                  <DetailField label="复核人员" value={liveTask.reviewerName} spanFull />
                ) : null}
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="执行人员与配属车辆（点击跳转档案）" icon="link">
              <div className="space-y-2">
                <EntityLinkButton
                  icon="personnel"
                  tone="primary"
                  label={`巡检执行人：${getPersonnelName(liveTask.assigneeId)}`}
                  sublabel="前往人员管理查看在岗资质与工牌状态"
                  onClick={() => {
                    const targetId = liveTask.assigneeId;
                    setSelectedTask(null);
                    jumpToEntity('personnel', targetId);
                  }}
                />
                {liveTask.vehicleId ? (
                  <EntityLinkButton
                    icon="vehicle"
                    label={`配属保障车：${getVehicleLabel(liveTask.vehicleId)}`}
                    sublabel="前往车辆管理查看车载终端与通行记录"
                    onClick={() => {
                      const targetId = liveTask.vehicleId!;
                      setSelectedTask(null);
                      jumpToEntity('vehicles', targetId);
                    }}
                  />
                ) : (
                  <div className="rounded-[7px] border border-[#E3E0D8] bg-[#FAF9F6] px-3 py-2 text-[12px] text-[#5A6578]">
                    本任务为徒步巡检方式执行，无配属巡检车辆
                  </div>
                )}
              </div>
            </DetailSection>

            {/* Interactive Inspection Checklist */}
            <DetailSection title={`现场巡检检查项 (${liveTask.checklist.length})`} icon="checkCircle">
              <div className="space-y-2">
                {liveTask.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[8px] border border-[#E3E0D8] p-3 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#141F33]">{item.label}</div>
                      {item.note ? (
                        <div className="text-[12px] text-[#B97A16] mt-0.5">{item.note}</div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(['正常', '异常'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={liveTask.status === '已完成'}
                          onClick={() => toggleInspectionChecklistItem(liveTask.id, item.id, r)}
                          className={`px-2.5 py-1 rounded-[5px] text-[12px] font-medium border transition-colors ${
                            item.result === r
                              ? r === '正常'
                                ? 'bg-[#E7F2ED] text-[#1D7A5C] border-[#C4E0D3]'
                                : 'bg-[#FBEBE8] text-[#C13A3A] border-[#F0C6C0]'
                              : 'bg-white text-[#5A6578] border-[#E3E0D8] hover:bg-[#FAF9F6]'
                          } disabled:opacity-60`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </DetailSection>

            {/* Issue / Rectification Inputs */}
            {liveTask.status === '执行中' || liveTask.reportedIssue ? (
              <FormField label="异常问题上报记录" htmlFor="ins-issue">
                <TextArea
                  id="ins-issue"
                  rows={2}
                  disabled={liveTask.status !== '执行中'}
                  value={liveTask.status === '执行中' ? issueInput : liveTask.reportedIssue || ''}
                  onChange={(e) => setIssueInput(e.target.value)}
                  placeholder="若发现道面异物、灯光故障或围界破损，请详细描述位置及情况..."
                />
              </FormField>
            ) : null}

            {liveTask.status === '待整改' || liveTask.rectificationNote ? (
              <FormField label="整改落实说明" htmlFor="ins-rect">
                <TextArea
                  id="ins-rect"
                  rows={2}
                  disabled={liveTask.status !== '待整改'}
                  value={
                    liveTask.status === '待整改' ? rectInput : liveTask.rectificationNote || ''
                  }
                  onChange={(e) => setRectInput(e.target.value)}
                  placeholder="填写现场整改处理措施、更换备件型号及自检结果..."
                />
              </FormField>
            ) : null}
          </>
        ) : null}
      </DetailDrawer>

      <ConfirmModal
        open={Boolean(pendingTransition)}
        onOpenChange={(open) => !open && setPendingTransition(null)}
        title={pendingTransition?.title || '确认操作'}
        message={pendingTransition?.message || ''}
        confirmLabel={pendingTransition?.confirmLabel || '确认执行'}
        danger={pendingTransition?.danger}
        onConfirm={() => {
          if (!liveTask || !pendingTransition) return;
          handleInspectionTransition({
            taskId: liveTask.id,
            toStatus: pendingTransition.toStatus,
            rectificationNote: pendingTransition.rectificationNote,
          });
          notify({
            title:
              pendingTransition.toStatus === '已完成'
                ? '巡检任务已确认归档完成'
                : '已退回继续整改',
            variant: pendingTransition.toStatus === '已完成' ? 'success' : 'warning',
          });
        }}
      />

      {/* Create Inspection Task FormModal */}
      <FormModal
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setFormError('');
        }}
        title="下发场务巡检任务"
        submitLabel="下发任务"
        validationError={formError || null}
        onSubmit={handleCreate}
      >
        <FormField label="任务名称" required htmlFor="ins-title">
          <TextInput
            id="ins-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="例如：午后跑道及滑行道 A FOD 专项巡检"
          />
        </FormField>
        <FormField label="巡检路线" required htmlFor="ins-route">
          <TextInput
            id="ins-route"
            value={routeName}
            onChange={(e) => {
              setRouteName(e.target.value);
              if (formError) setFormError('');
            }}
          />
        </FormField>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="主巡检区域" htmlFor="ins-zone">
            <SelectInput
              id="ins-zone"
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
            >
              {state.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="计划时段" htmlFor="ins-slot">
            <TextInput
              id="ins-slot"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="指派执行人" htmlFor="ins-assignee">
            <SelectInput
              id="ins-assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
            >
              {state.personnel.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.post}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="配属巡检车辆" htmlFor="ins-veh">
            <SelectInput
              id="ins-veh"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
            >
              <option value="">徒步巡检（无需车辆）</option>
              {state.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber} ({v.vehicleType})
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>
      </FormModal>
    </div>
  );
};
