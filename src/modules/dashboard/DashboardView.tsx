import React, { useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getBusinessModuleIcon, getOperationalStatusMeta } from '../../design-system/iconography';
import { DESIGN_TOKENS } from '../../design-system/tokens';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { EChart } from '../../components/common/EChart';
import { Button } from '../../components/common/Button';
import { AirportSchematicMap } from './AirportSchematicMap';

export const DashboardView: React.FC = () => {
  const {
    state,
    metrics,
    setActiveRoute,
    jumpToAlert,
    jumpToEntity,
    getZoneName,
    getPersonnelName,
  } = useAirportStore();
  const [timeRange, setTimeRange] = useState<'实时' | '1小时' | '6小时' | '24小时'>('实时');

  const activeAlerts = useMemo(
    () => state.alerts.filter((a) => a.status === '待确认' || a.status === '处理中'),
    [state.alerts]
  );

  const pendingAccessCount = useMemo(
    () => state.runwayAccessRecords.filter((r) => r.status === '待审批').length,
    [state.runwayAccessRecords]
  );

  const pendingAuthCount = useMemo(
    () => state.authorizations.filter((a) => a.status === '待审批').length,
    [state.authorizations]
  );

  // Personnel / Vehicle ↔ Badge / Terminal linkage telemetry
  const linkageSummary = useMemo(() => {
    const activePersonnel = state.personnel.filter((p) => p.status !== '停用');
    const boundPersonnel = activePersonnel.filter((p) => Boolean(p.badgeId)).length;
    const onlineBadges = state.badges.filter((b) => b.onlineStatus === '在线').length;
    const abnormalBadges = state.badges.filter((b) => b.onlineStatus !== '在线').length;

    const activeVehicles = state.vehicles;
    const boundVehicles = activeVehicles.filter((v) => Boolean(v.terminalId)).length;
    const onlineTerminals = state.terminals.filter((t) => t.onlineStatus === '在线').length;
    const abnormalTerminals = state.terminals.filter((t) => t.onlineStatus !== '在线').length;

    const onlineStations = state.baseStations.filter((b) => b.online).length;

    return {
      activePersonnelCount: activePersonnel.length,
      boundPersonnel,
      onlineBadges,
      totalBadges: state.badges.length,
      abnormalBadges,
      activeVehicleCount: activeVehicles.length,
      boundVehicles,
      onlineTerminals,
      totalTerminals: state.terminals.length,
      abnormalTerminals,
      onlineStations,
      totalStations: state.baseStations.length,
    };
  }, [state.personnel, state.badges, state.vehicles, state.terminals, state.baseStations]);

  const prioritizedInspections = useMemo(() => {
    const rank = { 待整改: 0, 待复核: 1, 执行中: 2, 待执行: 3, 已完成: 4 };
    return [...state.inspections]
      .sort((a, b) => rank[a.status] - rank[b.status])
      .slice(0, 4);
  }, [state.inspections]);

  const trendOption = useMemo(() => {
    const labelsByRange: Record<typeof timeRange, string[]> = {
      实时: ['13:30', '13:45', '14:00', '14:15', '14:30'],
      '1小时': ['13:40', '13:55', '14:10', '14:20', '14:32'],
      '6小时': ['09:00', '10:30', '12:00', '13:30', '14:30'],
      '24小时': ['00:00', '06:00', '10:00', '14:00', '18:00'],
    };
    const personnelSeries =
      timeRange === '24小时'
        ? [6, 18, 32, metrics.activePersonnelCount + 12, metrics.activePersonnelCount]
        : [3, 4, 5, 4, metrics.activePersonnelCount];
    const vehicleSeries =
      timeRange === '24小时'
        ? [3, 10, 19, metrics.activeVehicleCount + 7, metrics.activeVehicleCount]
        : [2, 3, 4, 3, metrics.activeVehicleCount];
    const alertSeries =
      timeRange === '24小时'
        ? [0, 1, 1, 2, metrics.activeAlertsCount]
        : [0, 1, 1, 2, metrics.activeAlertsCount];

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E6EAF0',
        borderWidth: 1,
        textStyle: { color: '#202938', fontSize: 12 },
      },
      legend: {
        right: 8,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#667085', fontSize: 12 },
      },
      grid: { left: 36, right: 16, top: 34, bottom: 26 },
      xAxis: {
        type: 'category',
        data: labelsByRange[timeRange],
        axisLine: { lineStyle: { color: '#E6EAF0' } },
        axisLabel: { color: '#667085', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: '#EDF0F4', type: 'dashed' } },
        axisLabel: { color: '#667085', fontSize: 11 },
      },
      series: [
        {
          name: '在场人员',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: DESIGN_TOKENS.chartPalette.personnel },
          lineStyle: { width: 2 },
          data: personnelSeries,
        },
        {
          name: '在场车辆',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: DESIGN_TOKENS.chartPalette.vehicle },
          lineStyle: { width: 2 },
          data: vehicleSeries,
        },
        {
          name: '待处理告警',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: DESIGN_TOKENS.chartPalette.alert },
          lineStyle: { width: 2 },
          data: alertSeries,
        },
      ],
    };
  }, [metrics.activeAlertsCount, metrics.activePersonnelCount, metrics.activeVehicleCount, timeRange]);

  const riskDonutOption = useMemo(() => {
    const palette = ['#3867C9', '#C68D32', '#5682AD', '#23866B'];
    const data =
      metrics.riskByZone.length > 0
        ? metrics.riskByZone.map((item, idx) => ({
            name: item.zoneName,
            value: item.count,
            itemStyle: { color: palette[idx % palette.length] },
          }))
        : [{ name: '暂无未闭环告警', value: 1, itemStyle: { color: '#E6EAF0' } }];

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: '#FFFFFF',
        borderColor: '#E6EAF0',
        borderWidth: 1,
        textStyle: { color: '#202938', fontSize: 12 },
      },
      series: [
        {
          type: 'pie',
          radius: ['58%', '80%'],
          center: ['50%', '50%'],
          label: { show: false },
          data,
        },
      ],
    };
  }, [metrics.riskByZone]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="安全运行总览"
        meta="保山机场双跑道 01 / 19 防侵入指挥工作台"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {pendingAuthCount > 0 ? (
              <Button
                variant="outline"
                size="sm"
                icon="authShield"
                onClick={() => setActiveRoute('authorizations')}
              >
                待审授权 ({pendingAuthCount})
              </Button>
            ) : null}
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[7px] bg-[#F4F6F8] border border-[#E6EAF0]">
              {(['实时', '1小时', '6小时', '24小时'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTimeRange(t)}
                  className={`px-2.5 py-1 rounded-[5px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                    timeRange === t
                      ? 'bg-[#3867C9] text-white'
                      : 'text-[#667085] hover:text-[#202938]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {/* Row 1: 4 Non-Redundant Operations Entry KPIs */}
      <section aria-label="核心运行指标" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveRoute('terminals')}
          className="text-left bg-white rounded-[10px] border border-[#E6EAF0] hover:border-[#3867C9]/45 p-4 flex items-center gap-3.5 transition-colors"
        >
          <div
            className={`w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0 ${
              metrics.safetyPosture === '正常运行'
                ? 'bg-[#EBF6F2] text-[#23866B]'
                : metrics.safetyPosture === '重点关注'
                  ? 'bg-[#FBF4E8] text-[#C68D32]'
                  : 'bg-[#FCEEEE] text-[#D14B4B]'
            }`}
          >
            <AppIcon name="authShield" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-[#667085]">机场安全态势</span>
              <span className="text-[11px] font-mono-data text-[#3867C9]">
                在线 {metrics.deviceOnlineRate}%
              </span>
            </div>
            <div
              className={`mt-0.5 text-[18px] font-semibold leading-tight ${
                metrics.safetyPosture === '正常运行'
                  ? 'text-[#23866B]'
                  : metrics.safetyPosture === '重点关注'
                    ? 'text-[#C68D32]'
                    : 'text-[#D14B4B]'
              }`}
            >
              {metrics.safetyPosture}
            </div>
            <div className="mt-1 text-[11px] text-[#8A94A6] tabular-nums truncate">
              基站在线 {linkageSummary.onlineStations}/{linkageSummary.totalStations} · 设备 {metrics.onlineDeviceCount}/{metrics.totalDeviceCount} 台
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('runway-access')}
          className="text-left bg-white rounded-[10px] border border-[#E6EAF0] hover:border-[#3867C9]/45 p-4 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-[8px] bg-[#EEF3FC] text-[#3867C9] flex items-center justify-center shrink-0">
            <AppIcon name="runwayPlane" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-[#667085]">跑道进出与在场</span>
              {pendingAccessCount > 0 ? (
                <span className="text-[11px] font-medium text-[#A8721D] tabular-nums">
                  待审批 {pendingAccessCount}
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 text-[18px] font-semibold text-[#202938] tabular-nums leading-tight">
              {metrics.todayAccessCount} <span className="text-[12px] font-normal text-[#667085]">次进出</span>
            </div>
            <div className="mt-1 text-[11px] text-[#8A94A6] tabular-nums truncate">
              当前在场：人员 {metrics.activePersonnelCount} 人 · 车辆 {metrics.activeVehicleCount} 辆
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('alerts')}
          className="text-left bg-white rounded-[10px] border border-[#E6EAF0] hover:border-[#D14B4B]/50 p-4 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-[8px] bg-[#FCEEEE] text-[#D14B4B] flex items-center justify-center shrink-0">
            <AppIcon name="alerts" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] text-[#667085]">实时待处置告警</div>
            <div className="mt-0.5 text-[18px] font-semibold text-[#D14B4B] tabular-nums leading-tight">
              {metrics.activeAlertsCount} <span className="text-[12px] font-normal text-[#667085]">条未闭环</span>
            </div>
            <div className="mt-1 text-[11px] text-[#667085] tabular-nums">
              严重 {metrics.criticalAlertsCount} · 预警 {metrics.warningAlertsCount} · 提示 {metrics.infoAlertsCount}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveRoute('inspections')}
          className="text-left bg-white rounded-[10px] border border-[#E6EAF0] hover:border-[#3867C9]/45 p-4 flex items-center gap-3.5 transition-colors"
        >
          <div className="w-10 h-10 rounded-[8px] bg-[#EBF6F2] text-[#23866B] flex items-center justify-center shrink-0">
            <AppIcon name="inspection" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-[#667085]">场务巡检执行进度</span>
              {metrics.pendingRectificationCount > 0 ? (
                <span className="text-[11px] font-medium text-[#A8721D] tabular-nums">
                  整改/复核 {metrics.pendingRectificationCount}
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 text-[18px] font-semibold text-[#202938] tabular-nums leading-tight">
              {metrics.inspectionCompletionRate}%{' '}
              <span className="text-[12px] font-normal text-[#667085]">完成率</span>
            </div>
            <div className="mt-1 text-[11px] text-[#8A94A6] tabular-nums">
              已完成 {metrics.completedInspectionCount} / {metrics.totalInspectionCount} 项巡检任务
            </div>
          </div>
        </button>
      </section>

      {/* Row 2: Airfield Schematic Map (8 cols) + Priority Alert Triage Queue (4 cols) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 bg-white rounded-[10px] border border-[#E6EAF0] p-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <AppIcon name="location" size={18} className="text-[#3867C9]" />
              <h2 className="text-[15px] font-semibold text-[#202938]">
                跑道防侵入态势示意
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#667085] tabular-nums">
              <span>管控区 {state.zones.length} 处</span>
              <span>·</span>
              <span>在线定位工牌 {linkageSummary.onlineBadges} 台</span>
              <span>·</span>
              <span>在线车载终端 {linkageSummary.onlineTerminals} 台</span>
            </div>
          </div>
          <div className="flex-1">
            <AirportSchematicMap />
          </div>
        </div>

        <div className="xl:col-span-4 bg-white rounded-[10px] border border-[#E6EAF0] p-4 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EDF0F4]">
            <div className="flex items-center gap-2">
              <AppIcon name="alerts" size={18} className="text-[#D14B4B]" />
              <h2 className="text-[15px] font-semibold text-[#202938]">实时告警优先队列</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('alerts')}
              className="text-[12px] font-medium text-[#3867C9] hover:underline whitespace-nowrap"
            >
              查看全部 →
            </button>
          </div>

          <div className="flex-1 divide-y divide-[#EDF0F4] my-1">
            {activeAlerts.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[#667085]">
                当前无待处置告警，全部跑道及管控区运行平稳。
              </div>
            ) : (
              activeAlerts.slice(0, 4).map((alert) => (
                <div key={alert.id} className="py-3 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <StatusTag label={alert.severity} tone={mapStatusToTone(alert.severity)} />
                      <span className="text-[13px] font-semibold text-[#202938] truncate">
                        {alert.title}
                      </span>
                    </div>
                    <span className="font-mono-data text-[11px] text-[#8A94A6] shrink-0">
                      {alert.triggeredAt.slice(11)}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#667085] line-clamp-2">{alert.description}</p>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#8A94A6]">
                      <AppIcon name="location" size={14} />
                      <span>
                        {getZoneName(alert.zoneId)} · {alert.status}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToAlert(alert.id)}
                      className="text-[12px] font-medium text-[#3867C9] hover:underline whitespace-nowrap"
                    >
                      核查处置 →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-2 border-t border-[#EDF0F4]">
            <Button
              variant="outline"
              className="w-full justify-center"
              onClick={() => setActiveRoute('alerts')}
            >
              进入告警处置中心
            </Button>
          </div>
        </div>
      </section>

      {/* Row 3: Trend Analysis + Zone Risk Distribution + Inspection Progress & Rectification */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white rounded-[10px] border border-[#E6EAF0] p-4">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-[14px] font-semibold text-[#202938]">安全运行与告警趋势</h2>
            <span className="text-[11px] text-[#8A94A6]">统计区间：{timeRange}</span>
          </div>
          <EChart option={trendOption} height={210} />
        </div>

        <div className="lg:col-span-3 bg-white rounded-[10px] border border-[#E6EAF0] p-4 flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-[14px] font-semibold text-[#202938]">区域风险分布</h2>
            <span className="text-[11px] text-[#8A94A6] tabular-nums">
              未闭环 {state.alerts.filter((a) => a.status !== '已关闭').length} 起
            </span>
          </div>
          <div className="relative flex items-center justify-center">
            <EChart option={riskDonutOption} height={124} />
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[18px] font-semibold text-[#202938] tabular-nums">
                {state.alerts.filter((a) => a.status !== '已关闭').length}
              </span>
              <span className="text-[11px] text-[#8A94A6]">未关闭告警</span>
            </div>
          </div>
          <div className="mt-1.5 space-y-1 text-[12px]">
            {metrics.riskByZone.map((item, idx) => {
              const colors = ['bg-[#3867C9]', 'bg-[#C68D32]', 'bg-[#5682AD]', 'bg-[#23866B]'];
              return (
                <div key={item.zoneId} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#667085] truncate">
                    <span className={`w-2 h-2 rounded-full ${colors[idx % colors.length]}`} />
                    {item.zoneName}
                  </span>
                  <span className="font-mono-data text-[#202938]">
                    {item.count} 起 ({item.percentage}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-[10px] border border-[#E6EAF0] p-4 flex flex-col">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EDF0F4]">
            <div className="flex items-center gap-2">
              <AppIcon name="inspection" size={16} className="text-[#3867C9]" />
              <h2 className="text-[14px] font-semibold text-[#202938]">巡检进度与异常整改</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('inspections')}
              className="text-[12px] font-medium text-[#3867C9] hover:underline whitespace-nowrap"
            >
              全部任务 →
            </button>
          </div>
          <div className="divide-y divide-[#EDF0F4] flex-1">
            {prioritizedInspections.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => jumpToEntity('inspections', task.id)}
                className="w-full text-left py-2.5 hover:bg-[#FAFBFD] transition-colors flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[#202938] truncate">
                    {task.title}
                  </span>
                  <StatusIndicator meta={getOperationalStatusMeta(task.status)} />
                </div>
                <div className="flex items-center justify-between gap-3 text-[11px] text-[#667085]">
                  <span className="truncate">
                    {getPersonnelName(task.assigneeId)} · {task.routeName}
                  </span>
                  <span className="font-mono-data text-[#202938] shrink-0">{task.progress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#EDF0F4] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      task.status === '待整改'
                        ? 'bg-[#C68D32]'
                        : task.status === '已完成'
                          ? 'bg-[#23866B]'
                          : 'bg-[#3867C9]'
                    }`}
                    style={{ width: `${task.progress}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Row 4: Personnel/Vehicle ↔ Device Linkage Health + Recent Audit Operations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white rounded-[10px] border border-[#E6EAF0] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EDF0F4]">
            <div className="flex items-center gap-2">
              <AppIcon name="link" size={16} className="text-[#3867C9]" />
              <h2 className="text-[14px] font-semibold text-[#202938]">人车与 5G-A 设备联动状态</h2>
            </div>
            <span className="text-[11px] text-[#8A94A6]">点击条目进入对应台账</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setActiveRoute('badges')}
              className="text-left rounded-[8px] border border-[#E6EAF0] hover:border-[#3867C9]/45 bg-[#FAFBFD] p-3 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475467]">
                  <AppIcon name="badgeContact" size={16} className="text-[#3867C9]" />
                  <span>人员与工牌联动</span>
                </span>
                <span className="text-[11px] text-[#3867C9]">工牌台账 →</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className="text-[18px] font-semibold text-[#202938]">
                  {linkageSummary.boundPersonnel}/{linkageSummary.activePersonnelCount}
                </span>
                <span className="text-[12px] text-[#667085]">在岗人员已持牌</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#667085] tabular-nums">
                <span>在线工牌 {linkageSummary.onlineBadges}/{linkageSummary.totalBadges}</span>
                {linkageSummary.abnormalBadges > 0 ? (
                  <span className="text-[#C68D32] font-medium">
                    离线/异常 {linkageSummary.abnormalBadges} 台
                  </span>
                ) : (
                  <span className="text-[#23866B]">全部在线</span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveRoute('terminals')}
              className="text-left rounded-[8px] border border-[#E6EAF0] hover:border-[#3867C9]/45 bg-[#FAFBFD] p-3 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475467]">
                  <AppIcon name="terminalTower" size={16} className="text-[#23866B]" />
                  <span>车辆与车载终端联动</span>
                </span>
                <span className="text-[11px] text-[#3867C9]">终端台账 →</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className="text-[18px] font-semibold text-[#202938]">
                  {linkageSummary.boundVehicles}/{linkageSummary.activeVehicleCount}
                </span>
                <span className="text-[12px] text-[#667085]">保障车已装配终端</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#667085] tabular-nums">
                <span>在线终端 {linkageSummary.onlineTerminals}/{linkageSummary.totalTerminals}</span>
                {linkageSummary.abnormalTerminals > 0 ? (
                  <span className="text-[#C68D32] font-medium">
                    离线/异常 {linkageSummary.abnormalTerminals} 台
                  </span>
                ) : (
                  <span className="text-[#23866B]">全部在线</span>
                )}
              </div>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-[10px] border border-[#E6EAF0] p-4 flex flex-col">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#EDF0F4]">
            <div className="flex items-center gap-2">
              <AppIcon name="logsScroll" size={16} className="text-[#3867C9]" />
              <h2 className="text-[14px] font-semibold text-[#202938]">最近操作与审计记录</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('sys-logs')}
              className="text-[12px] font-medium text-[#3867C9] hover:underline whitespace-nowrap"
            >
              全部日志 →
            </button>
          </div>
          <div className="divide-y divide-[#EDF0F4] flex-1">
            {state.logs.slice(0, 4).map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => jumpToEntity('sys-logs', log.id)}
                className="w-full text-left py-2.5 hover:bg-[#FAFBFD] transition-colors flex items-center justify-between gap-3 text-[12px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-[6px] bg-[#F4F6F8] border border-[#E6EAF0] text-[#456D96] flex items-center justify-center shrink-0">
                    <AppIcon name={getBusinessModuleIcon(log.module)} size={14} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#202938] whitespace-nowrap">{log.actor}</span>
                      <span className="text-[#667085] truncate">{log.action}</span>
                    </div>
                    <div className="text-[11px] text-[#8A94A6] truncate mt-0.5">
                      {log.module} · {log.target}
                    </div>
                  </div>
                </div>
                <span className="font-mono-data text-[11px] text-[#8A94A6] shrink-0">
                  {log.timestamp.slice(11)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
