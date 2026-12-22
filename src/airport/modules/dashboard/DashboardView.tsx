import React, { useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getBusinessModuleIcon, getOperationalStatusMeta } from '../../design-system/iconography';
import { DESIGN_TOKENS } from '../../design-system/tokens';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { PageHeader } from '../../components/common/PageHeader';
import { Panel, PanelLink } from '../../components/common/Panel';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { EChart } from '../../components/common/EChart';
import { Button } from '../../components/common/Button';
import { AirportSchematicMap } from './AirportSchematicMap';

type TimeRange = '1小时' | '6小时' | '24小时';

const SEVERITY_COLOR: Record<string, string> = {
  严重: '#C13A3A',
  预警: '#B97A16',
  提示: '#4C77A3',
};

const FONT_FAMILY = 'IBM Plex Sans, Noto Sans SC, sans-serif';

/** 态势带中的单个指标单元：整格可点击，进入对应模块 */
const MetricCell: React.FC<{
  label: string;
  onClick: () => void;
  accent?: string;
  children: React.ReactNode;
  foot?: React.ReactNode;
}> = ({ label, onClick, accent, children, foot }) => (
  <button
    type="button"
    onClick={onClick}
    className="group relative text-left px-5 py-3 flex flex-col gap-1.5 hover:bg-[#FAF9F6] transition-colors min-w-0"
  >
    {accent ? <span aria-hidden="true" className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r" style={{ background: accent }} /> : null}
    <div className="flex items-center justify-between gap-2">
      <span className="text-[12.5px] font-medium text-[#5A6578]">{label}</span>
      <AppIcon
        name="chevronRight"
        size={14}
        className="text-[#C7C2B6] group-hover:text-[#2457B8] transition-all group-hover:translate-x-0.5"
      />
    </div>
    <div className="min-w-0">{children}</div>
    {foot ? <div className="text-[12px] text-[#828B9B] tabular-nums leading-snug">{foot}</div> : null}
  </button>
);

const Meter: React.FC<{ value: number; total: number; color?: string; className?: string }> = ({
  value,
  total,
  color = '#2457B8',
  className = '',
}) => (
  <div
    className={`h-1 rounded-full bg-[#EBE8E1] overflow-hidden ${className}`}
    role="meter"
    aria-valuenow={value}
    aria-valuemin={0}
    aria-valuemax={total}
  >
    <div
      className="h-full rounded-full transition-[width] duration-500"
      style={{ width: `${total > 0 ? Math.min(100, (value / total) * 100) : 0}%`, background: color }}
    />
  </div>
);

export const DashboardView: React.FC = () => {
  const { state, metrics, setActiveRoute, jumpToAlert, jumpToEntity, getZoneName, getPersonnelName } =
    useAirportStore();
  const [timeRange, setTimeRange] = useState<TimeRange>('1小时');

  const activeAlerts = useMemo(
    () => state.alerts.filter((a) => a.status === '待确认' || a.status === '处理中'),
    [state.alerts]
  );
  const openAlertCount = useMemo(() => state.alerts.filter((a) => a.status !== '已关闭').length, [state.alerts]);

  const pendingAuthCount = useMemo(
    () => state.authorizations.filter((a) => a.status === '待审批').length,
    [state.authorizations]
  );

  // 人员/车辆 ↔ 工牌/终端 联动统计
  const linkage = useMemo(() => {
    const activePersonnel = state.personnel.filter((p) => p.status !== '停用');
    return {
      activePersonnelCount: activePersonnel.length,
      boundPersonnel: activePersonnel.filter((p) => Boolean(p.badgeId)).length,
      onlineBadges: state.badges.filter((b) => b.onlineStatus === '在线').length,
      totalBadges: state.badges.length,
      activeVehicleCount: state.vehicles.length,
      boundVehicles: state.vehicles.filter((v) => Boolean(v.terminalId)).length,
      onlineTerminals: state.terminals.filter((t) => t.onlineStatus === '在线').length,
      totalTerminals: state.terminals.length,
      onlineStations: state.baseStations.filter((b) => b.online).length,
      totalStations: state.baseStations.length,
    };
  }, [state.personnel, state.badges, state.vehicles, state.terminals, state.baseStations]);

  const prioritizedInspections = useMemo(() => {
    const rank = { 待整改: 0, 待复核: 1, 执行中: 2, 待执行: 3, 已完成: 4 };
    return [...state.inspections].sort((a, b) => rank[a.status] - rank[b.status]).slice(0, 4);
  }, [state.inspections]);

  const sortedQueue = useMemo(() => {
    const rank: Record<string, number> = { 严重: 0, 预警: 1, 提示: 2 };
    return [...activeAlerts].sort(
      (a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9) || b.triggeredAt.localeCompare(a.triggeredAt)
    );
  }, [activeAlerts]);

  // 趋势：演示序列。仅最后一个点取当前演示状态值，其余点为模拟数据，界面上明确标注。
  const trendOption = useMemo(() => {
    const labelsByRange: Record<TimeRange, string[]> = {
      '1小时': ['-60′', '-45′', '-30′', '-15′', '当前'],
      '6小时': ['-6h', '-4.5h', '-3h', '-1.5h', '当前'],
      '24小时': ['-24h', '-18h', '-12h', '-6h', '当前'],
    };
    const is24 = timeRange === '24小时';
    const personnelSeries = is24
      ? [6, 18, 32, metrics.activePersonnelCount + 12, metrics.activePersonnelCount]
      : [3, 4, 5, 4, metrics.activePersonnelCount];
    const vehicleSeries = is24
      ? [3, 10, 19, metrics.activeVehicleCount + 7, metrics.activeVehicleCount]
      : [2, 3, 4, 3, metrics.activeVehicleCount];
    const alertSeries = [0, 1, 1, 2, metrics.activeAlertsCount];

    const line = (name: string, color: string, data: number[], dashed = false) => ({
      name,
      type: 'line',
      smooth: 0.25,
      symbol: 'circle',
      symbolSize: 6,
      showSymbol: false,
      emphasis: { focus: 'series' },
      itemStyle: { color, borderColor: '#fff', borderWidth: 1.5 },
      lineStyle: { width: 2, color, type: dashed ? 'dashed' : 'solid' },
      data,
      markPoint: {
        symbol: 'circle',
        symbolSize: 9,
        silent: true,
        itemStyle: { color, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        data: [{ coord: [4, data[4]] }],
      },
    });

    return {
      textStyle: { fontFamily: FONT_FAMILY },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E3E0D8',
        borderWidth: 1,
        padding: [8, 10],
        textStyle: { color: '#141F33', fontSize: 12, fontFamily: FONT_FAMILY },
        extraCssText: 'box-shadow:0 8px 24px -6px rgba(15,42,71,.18);border-radius:6px;',
      },
      legend: {
        left: 0,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        icon: 'circle',
        itemGap: 18,
        textStyle: { color: '#5A6578', fontSize: 12, fontFamily: FONT_FAMILY },
      },
      grid: { left: 28, right: 12, top: 34, bottom: 22 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: labelsByRange[timeRange],
        axisLine: { lineStyle: { color: '#D6D2C8' } },
        axisTick: { show: false },
        axisLabel: { color: '#828B9B', fontSize: 11, fontFamily: FONT_FAMILY },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitNumber: 4,
        splitLine: { lineStyle: { color: '#EBE8E1' } },
        axisLabel: { color: '#828B9B', fontSize: 11, fontFamily: FONT_FAMILY },
      },
      series: [
        line('在场人员', DESIGN_TOKENS.chartPalette.personnel, personnelSeries),
        line('在场车辆', DESIGN_TOKENS.chartPalette.vehicle, vehicleSeries),
        line('待处理告警', '#C13A3A', alertSeries, true),
      ],
    };
  }, [metrics.activeAlertsCount, metrics.activePersonnelCount, metrics.activeVehicleCount, timeRange]);

  const zoneSummaries = useMemo(
    () =>
      state.zones.map((zone) => {
        const open = activeAlerts.filter((a) => a.zoneId === zone.id);
        const level = open.some((a) => a.severity === '严重')
          ? '严重'
          : open.some((a) => a.severity === '预警')
            ? '预警'
            : open.length > 0
              ? '提示'
              : '正常';
        return {
          id: zone.id,
          name: zone.name,
          count: open.length,
          level,
          color: SEVERITY_COLOR[level] ?? '#1D7A5C',
        };
      }),
    [state.zones, activeAlerts]
  );

  const zoneLevelColor = useMemo(() => {
    const map: Record<string, string> = {};
    zoneSummaries.forEach((z) => {
      map[z.id] = z.level === '严重' ? '#C13A3A' : z.level === '预警' ? '#B97A16' : '#0F2A47';
    });
    return map;
  }, [zoneSummaries]);

  const workflowCounts = useMemo(
    () =>
      (['待确认', '处理中', '已处置', '已关闭'] as const).map((status) => ({
        status,
        count: state.alerts.filter((a) => a.status === status).length,
      })),
    [state.alerts]
  );

  const postureColor =
    metrics.safetyPosture === '正常运行' ? '#1D7A5C' : metrics.safetyPosture === '重点关注' ? '#B97A16' : '#C13A3A';

  const severityTotal = metrics.criticalAlertsCount + metrics.warningAlertsCount + metrics.infoAlertsCount;
  const maxZoneCount = Math.max(1, ...metrics.riskByZone.map((z) => z.count));

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="安全运行总览"
        meta="保山机场 · 01 / 19 跑道防侵入运行态势"
        actions={
          pendingAuthCount > 0 ? (
            <Button variant="outline" size="sm" icon="authShield" onClick={() => setActiveRoute('authorizations')}>
              待审授权 · {pendingAuthCount}
            </Button>
          ) : null
        }
      />

      {/* ① 态势带：同一水平线上的 5 项核心指标，用分隔线而非 5 张卡片 */}
      <section
        aria-label="核心运行指标"
        className="bg-white rounded-[8px] border border-[#E3E0D8] grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 divide-x divide-y xl:divide-y-0 divide-[#EBE8E1] overflow-hidden"
      >
        <MetricCell
          label="机场安全态势"
          accent={postureColor}
          onClick={() => setActiveRoute('terminals')}
          foot={
            <>
              基站 {linkage.onlineStations}/{linkage.totalStations} 在线 · 设备 {metrics.onlineDeviceCount}/
              {metrics.totalDeviceCount}
            </>
          }
        >
          <div className="flex items-center gap-2">
            <span className="text-[22px] font-semibold leading-none tracking-[-0.01em]" style={{ color: postureColor }}>
              {metrics.safetyPosture}
            </span>
          </div>
        </MetricCell>

        <MetricCell
          label="待处置告警"
          accent={metrics.activeAlertsCount > 0 ? '#C13A3A' : undefined}
          onClick={() => setActiveRoute('alerts')}
          foot={
            severityTotal > 0 ? (
              <span className="flex items-center gap-3">
                <span style={{ color: SEVERITY_COLOR['严重'] }}>严重 {metrics.criticalAlertsCount}</span>
                <span style={{ color: SEVERITY_COLOR['预警'] }}>预警 {metrics.warningAlertsCount}</span>
                <span style={{ color: SEVERITY_COLOR['提示'] }}>提示 {metrics.infoAlertsCount}</span>
              </span>
            ) : (
              '当前无未闭环告警'
            )
          }
        >
          <div className="flex items-baseline gap-1.5">
            <span
              className="numeral text-[28px] font-semibold leading-none"
              style={{ color: metrics.activeAlertsCount > 0 ? '#C13A3A' : '#141F33' }}
            >
              {metrics.activeAlertsCount}
            </span>
            <span className="text-[12.5px] text-[#5A6578]">条未闭环</span>
          </div>
        </MetricCell>

        <MetricCell
          label="跑道区域在场"
          onClick={() => setActiveRoute('runway-access')}
          foot={<>今日进出登记 {metrics.todayAccessCount} 次</>}
        >
          <div className="flex items-baseline gap-4">
            <span className="flex items-baseline gap-1.5">
              <span className="numeral text-[28px] font-semibold leading-none text-[#141F33]">
                {metrics.activePersonnelCount}
              </span>
              <span className="text-[12.5px] text-[#5A6578]">人</span>
            </span>
            <span className="flex items-baseline gap-1.5">
              <span className="numeral text-[28px] font-semibold leading-none text-[#141F33]">
                {metrics.activeVehicleCount}
              </span>
              <span className="text-[12.5px] text-[#5A6578]">辆</span>
            </span>
          </div>
        </MetricCell>

        <MetricCell
          label="设备在线率"
          onClick={() => setActiveRoute('terminals')}
          foot={
            <>
              {metrics.onlineDeviceCount} / {metrics.totalDeviceCount} 台在线
            </>
          }
        >
          <div className="flex items-baseline gap-1">
            <span className="numeral text-[28px] font-semibold leading-none text-[#141F33]">
              {metrics.deviceOnlineRate}
            </span>
            <span className="text-[14px] text-[#5A6578]">%</span>
          </div>
          <Meter
            value={metrics.onlineDeviceCount}
            total={metrics.totalDeviceCount}
            color={metrics.deviceOnlineRate >= 95 ? '#1D7A5C' : '#B97A16'}
            className="mt-2"
          />
        </MetricCell>

        <MetricCell
          label="巡检完成率"
          onClick={() => setActiveRoute('inspections')}
          foot={
            metrics.pendingRectificationCount > 0 ? (
              <span className="text-[#8E5B0B] font-medium">待整改/复核 {metrics.pendingRectificationCount} 项</span>
            ) : (
              <>
                已完成 {metrics.completedInspectionCount} / {metrics.totalInspectionCount} 项
              </>
            )
          }
        >
          <div className="flex items-baseline gap-1">
            <span className="numeral text-[28px] font-semibold leading-none text-[#141F33]">
              {metrics.inspectionCompletionRate}
            </span>
            <span className="text-[14px] text-[#5A6578]">%</span>
          </div>
          <Meter
            value={metrics.completedInspectionCount}
            total={metrics.totalInspectionCount}
            color="#2457B8"
            className="mt-2"
          />
        </MetricCell>
      </section>

      {/* ② 主工作区：地图随视口伸展，告警队列保持稳定阅读宽度 */}
      <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_440px] gap-3 items-stretch xl:h-[clamp(430px,calc(100vh-508px),780px)]">
        <Panel
          title="跑道防侵入态势示意"
          icon="location"
          subtitle={
            <span className="hidden md:inline tabular-nums">
              管控区 {state.zones.length} · 工牌在线 {linkage.onlineBadges} · 终端在线 {linkage.onlineTerminals}
            </span>
          }
          className="min-h-0"
          bodyClassName="p-3 flex flex-col gap-3 min-h-0"
        >
          <AirportSchematicMap />
          <ul
            aria-label="管控区风险状态"
            style={{ ['--zn' as string]: Math.max(1, zoneSummaries.length) }}
            className="mt-auto shrink-0 grid grid-cols-2 md:[grid-template-columns:repeat(var(--zn),minmax(0,1fr))] gap-px rounded-[6px] border border-[#E3E0D8] bg-[#E3E0D8] overflow-hidden [&>li:last-child:nth-child(odd)]:col-span-2 md:[&>li:last-child:nth-child(odd)]:col-span-1"
          >
            {zoneSummaries.map((z) => (
              <li key={z.id} className="bg-white px-3 py-2 min-w-0">
                <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#141F33] truncate">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: z.color }} />
                  <span className="truncate">{z.name}</span>
                </div>
                <div className="mt-0.5 text-[12px] text-[#5A6578] tabular-nums">
                  {z.count > 0 ? (
                    <>
                      <span style={{ color: z.color }} className="font-medium">
                        {z.level}
                      </span>{' '}
                      · {z.count} 条未闭环
                    </>
                  ) : (
                    '无未闭环告警'
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title="告警优先队列"
          icon="alerts"
          subtitle={<span className="font-mono-data">{sortedQueue.length}</span>}
          action={<PanelLink onClick={() => setActiveRoute('alerts')}>全部告警</PanelLink>}
          className="min-h-0"
          bodyClassName="flex flex-col min-h-0"
        >
          {sortedQueue.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 py-14 px-6 text-center">
              <AppIcon name="checkCircle" size={24} className="text-[#1D7A5C]" />
              <p className="text-[13px] text-[#5A6578]">当前无待处置告警，各管控区运行平稳。</p>
            </div>
          ) : (
            <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#EBE8E1]">
              {sortedQueue.slice(0, 5).map((alert) => (
                <li key={alert.id}>
                  <button
                    type="button"
                    onClick={() => jumpToAlert(alert.id)}
                    className="group relative w-full text-left pl-5 pr-4 py-3 hover:bg-[#FAF9F6] transition-colors flex flex-col gap-1.5"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r"
                      style={{ background: SEVERITY_COLOR[alert.severity] ?? '#C7C2B6' }}
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <StatusTag label={alert.severity} tone={mapStatusToTone(alert.severity)} />
                        <span className="text-[13px] font-semibold text-[#141F33] truncate">{alert.title}</span>
                      </div>
                      <span className="font-mono-data text-[11.5px] text-[#828B9B] shrink-0 pt-0.5">
                        {alert.triggeredAt.slice(11)}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#5A6578] line-clamp-2 leading-snug">{alert.description}</p>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="inline-flex items-center gap-1 text-[#828B9B]">
                        <AppIcon name="location" size={14} />
                        {getZoneName(alert.zoneId)} · {alert.status}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-medium text-[#2457B8] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                        核查处置
                        <AppIcon name="chevronRight" size={14} />
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto shrink-0 border-t border-[#EBE8E1] px-4 py-2.5 bg-[#FAF9F6] rounded-b-[8px]">
            <div className="text-[11.5px] font-medium text-[#828B9B] mb-1.5">处置闭环 · 全部告警</div>
            <ol className="flex items-center gap-1.5">
              {workflowCounts.map((w, i) => (
                <li key={w.status} className="flex items-center gap-1.5 flex-1 min-w-0">
                  <span className="flex-1 min-w-0 rounded-[5px] bg-white border border-[#E3E0D8] px-2 py-1.5">
                    <span className="block text-[11.5px] text-[#5A6578] truncate">{w.status}</span>
                    <span className="numeral block text-[16px] font-semibold text-[#141F33] leading-tight">{w.count}</span>
                  </span>
                  {i < workflowCounts.length - 1 ? <AppIcon name="chevronRight" size={14} className="text-[#C7C2B6] shrink-0" /> : null}
                </li>
              ))}
            </ol>
          </div>
        </Panel>
      </section>

      {/* ③ 分析带：趋势 / 区域风险 / 巡检整改 */}
      <section className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,3.2fr)_minmax(0,4fr)] gap-3 xl:h-[256px]">
        <Panel
          title="在场与告警趋势"
          icon="runwayRadar"
          className="lg:col-span-2 xl:col-span-1 min-h-0"
          action={
            <div role="group" aria-label="趋势窗口" className="inline-flex items-center gap-0.5 p-0.5 rounded-[6px] bg-[#F3F2EE] border border-[#E3E0D8]">
              {(['1小时', '6小时', '24小时'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={timeRange === t}
                  onClick={() => setTimeRange(t)}
                  className={`px-2.5 h-6 rounded-[4px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                    timeRange === t ? 'bg-white text-[#2457B8] shadow-xs' : 'text-[#5A6578] hover:text-[#141F33]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          }
          bodyClassName="px-4 pt-2 pb-2 flex flex-col min-h-0"
        >
          <EChart option={trendOption} height={152} />
          <p className="text-[11.5px] text-[#828B9B] leading-snug truncate">
            演示序列：历史点为模拟数据，仅「当前」点取自当前演示状态，不代表真实运行统计。
          </p>
        </Panel>

        <Panel
          title="区域风险分布"
          icon="location"
          subtitle={<span className="tabular-nums">未关闭 {openAlertCount} 起</span>}
          className="min-h-0"
          bodyClassName="px-4 py-2.5 flex flex-col gap-2.5 min-h-0 overflow-y-auto"
        >
          {metrics.riskByZone.length === 0 ? (
            <p className="text-[13px] text-[#5A6578] py-8 text-center">暂无未闭环告警，各区域无风险聚集。</p>
          ) : (
            <ul className="space-y-2.5">
              {metrics.riskByZone.map((item) => (
                <li key={item.zoneId}>
                  <div className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="text-[#141F33] font-medium truncate">{item.zoneName}</span>
                    <span className="font-mono-data text-[12px] text-[#5A6578] shrink-0">
                      <span className="text-[#141F33] font-semibold">{item.count}</span> 起 · {item.percentage}%
                    </span>
                  </div>
                  <Meter
                    value={item.count}
                    total={maxZoneCount}
                    color={zoneLevelColor[item.zoneId] ?? '#0F2A47'}
                    className="mt-1.5 !h-[6px]"
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto pt-2.5 border-t border-[#EBE8E1] flex items-center gap-4 text-[12px] text-[#5A6578]">
            {(['严重', '预警', '提示'] as const).map((sev) => (
              <span key={sev} className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ background: SEVERITY_COLOR[sev] }} />
                {sev}
                <span className="font-mono-data text-[#141F33] font-semibold">
                  {sev === '严重'
                    ? metrics.criticalAlertsCount
                    : sev === '预警'
                      ? metrics.warningAlertsCount
                      : metrics.infoAlertsCount}
                </span>
              </span>
            ))}
          </div>
        </Panel>

        <Panel
          title="巡检进度与整改"
          icon="inspection"
          action={<PanelLink onClick={() => setActiveRoute('inspections')}>全部任务</PanelLink>}
          className="min-h-0"
          bodyClassName="overflow-y-auto"
        >
          <ul className="divide-y divide-[#EBE8E1]">
            {prioritizedInspections.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => jumpToEntity('inspections', task.id)}
                  className="w-full text-left px-4 py-2 hover:bg-[#FAF9F6] transition-colors flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#141F33] truncate">{task.title}</span>
                    <StatusIndicator meta={getOperationalStatusMeta(task.status)} />
                  </div>
                  <div className="flex items-center gap-3 text-[12px] text-[#5A6578]">
                    <span className="truncate flex-1 min-w-0">
                      {getPersonnelName(task.assigneeId)} · {task.routeName}
                    </span>
                    <span className="font-mono-data text-[#141F33] shrink-0">{task.progress}%</span>
                  </div>
                  <Meter
                    value={task.progress}
                    total={100}
                    color={task.status === '待整改' ? '#B97A16' : task.status === '已完成' ? '#1D7A5C' : '#2457B8'}
                  />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </section>

      {/* ④ 联动与审计 */}
      <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] gap-3">
        <Panel title="人车与 5G-A 设备联动" icon="link" subtitle="点击条目进入对应台账">
          <ul className="divide-y divide-[#EBE8E1]">
            {[
              {
                key: 'personnel' as const,
                icon: 'badgeContact' as const,
                title: '人员 ↔ 定位工牌',
                bound: linkage.boundPersonnel,
                total: linkage.activePersonnelCount,
                boundLabel: '在岗人员已绑定工牌',
                online: linkage.onlineBadges,
                onlineTotal: linkage.totalBadges,
                onlineLabel: '工牌在线',
                route: 'badges' as const,
              },
              {
                key: 'vehicle' as const,
                icon: 'terminalTower' as const,
                title: '车辆 ↔ 车载终端',
                bound: linkage.boundVehicles,
                total: linkage.activeVehicleCount,
                boundLabel: '保障车已装配终端',
                online: linkage.onlineTerminals,
                onlineTotal: linkage.totalTerminals,
                onlineLabel: '终端在线',
                route: 'terminals' as const,
              },
              {
                key: 'station' as const,
                icon: 'runwayRadar' as const,
                title: '5G-A 感知基站',
                bound: linkage.onlineStations,
                total: linkage.totalStations,
                boundLabel: '基站在线，覆盖跑道管控区',
                online: linkage.onlineStations,
                onlineTotal: linkage.totalStations,
                onlineLabel: '基站在线',
                route: 'terminals' as const,
              },
            ].map((row) => {
              const abnormal = row.onlineTotal - row.online;
              return (
                <li key={row.key}>
                  <button
                    type="button"
                    onClick={() => setActiveRoute(row.route)}
                    className="w-full text-left px-4 py-3.5 hover:bg-[#FAF9F6] transition-colors grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-4 gap-y-2"
                  >
                    <span className="w-9 h-9 rounded-[6px] bg-[#F3F2EE] border border-[#E3E0D8] text-[#0F2A47] flex items-center justify-center">
                      <AppIcon name={row.icon} size={18} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-[#141F33]">{row.title}</span>
                      <span className="block text-[12px] text-[#5A6578] tabular-nums mt-0.5">
                        <span className="font-mono-data text-[#141F33]">
                          {row.bound}/{row.total}
                        </span>{' '}
                        {row.boundLabel}
                      </span>
                    </span>
                    <span className="col-span-2 sm:col-span-1 min-w-0">
                      <span className="flex items-center justify-between text-[12px] tabular-nums mb-1.5">
                        <span className="text-[#5A6578]">
                          {row.onlineLabel}{' '}
                          <span className="font-mono-data text-[#141F33]">
                            {row.online}/{row.onlineTotal}
                          </span>
                        </span>
                        {abnormal > 0 ? (
                          <span className="text-[#8E5B0B] font-medium">离线/异常 {abnormal}</span>
                        ) : (
                          <span className="text-[#1D7A5C] font-medium">全部在线</span>
                        )}
                      </span>
                      <Meter
                        value={row.online}
                        total={row.onlineTotal}
                        color={abnormal > 0 ? '#B97A16' : '#1D7A5C'}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel
          title="最近操作与审计"
          icon="logsScroll"
          action={<PanelLink onClick={() => setActiveRoute('sys-logs')}>全部日志</PanelLink>}
        >
          <ul className="divide-y divide-[#EBE8E1]">
            {state.logs.slice(0, 4).map((log) => (
              <li key={log.id}>
                <button
                  type="button"
                  onClick={() => jumpToEntity('sys-logs', log.id)}
                  className="w-full text-left px-4 py-2.5 hover:bg-[#FAF9F6] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-[5px] bg-[#F3F2EE] border border-[#E3E0D8] text-[#3F6590] flex items-center justify-center shrink-0">
                      <AppIcon name={getBusinessModuleIcon(log.module)} size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-[13px]">
                        <span className="font-semibold text-[#141F33] whitespace-nowrap">{log.actor}</span>
                        <span className="text-[#5A6578] truncate">{log.action}</span>
                      </span>
                      <span className="block text-[12px] text-[#828B9B] truncate mt-0.5">
                        {log.module} · {log.target}
                      </span>
                    </span>
                  </div>
                  <span className="font-mono-data text-[11.5px] text-[#828B9B] shrink-0">
                    {log.timestamp.slice(11)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </section>
    </div>
  );
};
