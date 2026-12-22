import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useViewMode } from '../../hooks/useViewMode';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { FilterToolbar } from '../../components/common/FilterBar';
import { ViewModeSwitch } from '../../components/common/ViewModeSwitch';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { SegmentedTabs } from '../../components/common/Tabs';
import { StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { Modal } from '../../components/common/Modal';
import { Panel } from '../../components/common/Panel';
import { EChart } from '../../components/common/EChart';
import { DateInput } from '../../components/common/FormControls';
import { Select, type SelectOption } from '../../components/common/Select';
import {
  ALERT_ALL_STATUSES,
  ALERT_SOURCES,
  ALERT_STATUS_FLOW,
  AIRSPACE_TYPES,
  CATEGORY_META,
  DOMAIN_META,
  GROUND_TYPES,
  RISK_CONFIG,
  compareAlertPriority,
  isAlertClosed,
} from '../../services/alertRules';
import type { AlertActionKey, AlertCategory, AlertEvent, AlertStatus, RiskLevel } from '../../types/domain';
import { AlertDetailDrawer } from './AlertDetailDrawer';
import { AlertActionDialog } from './AlertActionDialog';
import { CategoryIcon, DemoNotice, DomainChip, RISK_COLOR, RiskBadge } from './alertUi';

type Tab = 'all' | 'ground' | 'airspace' | 'analytics';
type KpiKey = 'total' | 'pending' | 'handling' | 'review' | 'done' | 'highrisk';

const same = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));
const QUICK_LABEL: Record<AlertStatus, string> = { 待核实: '核实', 已确认: '派发', 处置中: '处置', 待复核: '复核', 已完成: '查看', 误报: '查看', 已排除: '查看' };

export const AlertsView: React.FC = () => {
  const { state, selectedAlertIdForJump, clearAlertJump, entityJump, clearEntityJump, getZoneName, getPersonnelName, getVehicleLabel } = useAirportStore();

  const [tab, setTab] = useState<Tab>('all');
  const [viewMode, setViewMode] = useViewMode('alerts', 'list');
  const [search, setSearch] = useState('');
  const [types, setTypes] = useState<string[]>([]);
  const [risks, setRisks] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [zoneIds, setZoneIds] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [action, setAction] = useState<AlertActionKey | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  // 来自首页 / 全局的跳转
  useEffect(() => {
    const targetId = selectedAlertIdForJump || (entityJump?.route === 'alerts' ? entityJump.entityId : null);
    if (!targetId) return;
    if (state.alerts.some((a) => a.id === targetId)) {
      setTab('all');
      setDrawerId(targetId);
    }
    if (selectedAlertIdForJump) clearAlertJump();
    if (entityJump?.route === 'alerts') clearEntityJump();
  }, [selectedAlertIdForJump, entityJump, state.alerts, clearAlertJump, clearEntityJump]);

  const domainFilter = tab === 'ground' || tab === 'airspace' ? tab : null;
  const scoped = useMemo(() => (domainFilter ? state.alerts.filter((a) => a.domain === domainFilter) : state.alerts), [state.alerts, domainFilter]);

  const targetLabel = (a: AlertEvent): string => {
    if (a.ground) {
      if (a.ground.targetKind === 'personnel') return getPersonnelName(a.ground.targetId);
      if (a.ground.targetKind === 'vehicle') return getVehicleLabel(a.ground.targetId);
      return a.ground.objectDesc || '身份不明目标';
    }
    if (a.airspace) return `${a.airspace.targetClass}${a.airspace.groupSize && a.airspace.groupSize > 1 ? ` ×${a.airspace.groupSize}` : ''}`;
    return '—';
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped
      .filter((a) => {
        if (types.length && !types.includes(a.category)) return false;
        if (risks.length && !risks.includes(a.risk.level)) return false;
        if (statuses.length && !statuses.includes(a.status)) return false;
        if (zoneIds.length && !zoneIds.includes(a.zoneId)) return false;
        if (sources.length && !sources.includes(a.source)) return false;
        if (onlyOpen && isAlertClosed(a.status)) return false;
        const day = a.triggeredAt.slice(0, 10);
        if (dateFrom && day < dateFrom) return false;
        if (dateTo && day > dateTo) return false;
        if (q) {
          const hay = `${a.alertNo} ${a.title} ${a.category} ${targetLabel(a)} ${a.locationDetail} ${a.sourceDevice} ${getZoneName(a.zoneId)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(compareAlertPriority);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoped, types, risks, statuses, zoneIds, sources, onlyOpen, dateFrom, dateTo, search, state.personnel, state.vehicles]);

  /* ───────── KPI ───────── */
  const count = (fn: (a: AlertEvent) => boolean) => scoped.filter(fn).length;
  const kpis: Array<{ key: KpiKey; label: string; value: number; sub?: React.ReactNode; accent?: boolean }> = [
    { key: 'total', label: '告警总量', value: scoped.length, sub: `未闭环 ${count((a) => !isAlertClosed(a.status))}` },
    { key: 'pending', label: '待处理', value: count((a) => a.status === '待核实' || a.status === '已确认'), sub: `待核实 ${count((a) => a.status === '待核实')} · 待派发 ${count((a) => a.status === '已确认')}` },
    { key: 'handling', label: '处置中', value: count((a) => a.status === '处置中') },
    { key: 'review', label: '待复核', value: count((a) => a.status === '待复核') },
    { key: 'done', label: '已完成', value: count((a) => a.status === '已完成'), sub: `误报 ${count((a) => a.status === '误报')} · 排除 ${count((a) => a.status === '已排除')}` },
    { key: 'highrisk', label: '高风险未闭环', value: count((a) => a.risk.level === '高' && !isAlertClosed(a.status)), accent: true, sub: '需优先处理' },
  ];
  const kpiActive = (k: KpiKey) => {
    switch (k) {
      case 'total':
        return statuses.length === 0 && risks.length === 0 && !onlyOpen;
      case 'pending':
        return same(statuses, ['待核实', '已确认']) && risks.length === 0;
      case 'handling':
        return same(statuses, ['处置中']) && risks.length === 0;
      case 'review':
        return same(statuses, ['待复核']) && risks.length === 0;
      case 'done':
        return same(statuses, ['已完成']) && risks.length === 0;
      case 'highrisk':
        return same(risks, ['高']) && onlyOpen;
    }
  };
  const applyKpi = (k: KpiKey) => {
    const on = kpiActive(k) && k !== 'total';
    setRisks([]);
    setOnlyOpen(false);
    setStatuses([]);
    if (on) return;
    if (k === 'pending') setStatuses(['待核实', '已确认']);
    if (k === 'handling') setStatuses(['处置中']);
    if (k === 'review') setStatuses(['待复核']);
    if (k === 'done') setStatuses(['已完成']);
    if (k === 'highrisk') {
      setRisks(['高']);
      setOnlyOpen(true);
    }
  };

  /* ───────── 筛选选项 ───────── */
  const typeOptions = useMemo<SelectOption[]>(() => {
    const list: AlertCategory[] = domainFilter === 'ground' ? GROUND_TYPES : domainFilter === 'airspace' ? AIRSPACE_TYPES : [...GROUND_TYPES, ...AIRSPACE_TYPES];
    return list.map((c) => ({
      value: c,
      label: c,
      icon: CATEGORY_META[c].icon,
      description: CATEGORY_META[c].description,
      group: DOMAIN_META[CATEGORY_META[c].domain].label,
      meta: scoped.filter((a) => a.category === c).length || undefined,
    }));
  }, [domainFilter, scoped]);
  const riskOptions: SelectOption[] = (['高', '中', '低'] as RiskLevel[]).map((l) => ({
    value: l,
    label: `${l}风险`,
    icon: l === '高' ? 'alertTriangle' : l === '中' ? 'alertCircle' : 'info',
    meta: scoped.filter((a) => a.risk.level === l).length,
  }));
  const statusOptions: SelectOption[] = ALERT_ALL_STATUSES.map((s) => ({
    value: s,
    label: s,
    group: ALERT_STATUS_FLOW.includes(s) ? '处置流程' : '核实结果（流程提前结束）',
    meta: scoped.filter((a) => a.status === s).length,
  }));
  const zoneOptions: SelectOption[] = state.zones.map((z) => ({ value: z.id, label: z.name, description: `${z.code} · ${z.level}`, icon: 'mapPin' }));
  const sourceOptions: SelectOption[] = ALERT_SOURCES.map((s) => ({ value: s.value, label: s.value, description: s.description, icon: s.icon }));

  const moreCount = [zoneIds.length > 0, sources.length > 0, !!dateFrom || !!dateTo].filter(Boolean).length;
  const anyFilter = !!search || types.length + risks.length + statuses.length + zoneIds.length + sources.length > 0 || onlyOpen || !!dateFrom || !!dateTo;
  const resetAll = () => {
    setSearch('');
    setTypes([]);
    setRisks([]);
    setStatuses([]);
    setZoneIds([]);
    setSources([]);
    setDateFrom('');
    setDateTo('');
    setOnlyOpen(false);
  };

  const changeTab = (v: string) => {
    setTab(v as Tab);
    setTypes([]); // 类型集合随体系变化
  };

  const liveAlert = drawerId ? (state.alerts.find((a) => a.id === drawerId) ?? null) : null;

  /* ───────── 表格列：地面 / 空中 / 全部 三套 ───────── */
  const riskCol: TableColumn<AlertEvent> = {
    key: 'risk',
    title: '风险',
    width: '88px',
    sortable: true,
    sortValue: (a) => (a.risk.level === '高' ? 3 : a.risk.level === '中' ? 2 : 1),
    render: (a) => <RiskBadge level={a.risk.level} />,
  };
  const eventCol: TableColumn<AlertEvent> = {
    key: 'event',
    title: '事件',
    render: (a) => (
      <div className="flex min-w-[230px] max-w-[360px] items-center gap-2.5">
        <CategoryIcon category={a.category} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium text-[#141F33]">{a.category}</span>
            {tab === 'all' ? <DomainChip domain={a.domain} /> : null}
          </div>
          <div className="truncate text-[12px] text-[#5A6578]">{a.title}</div>
          <div className="font-mono-data text-[11px] text-[#828B9B]">{a.alertNo}</div>
        </div>
      </div>
    ),
  };
  const timeCol: TableColumn<AlertEvent> = {
    key: 'triggeredAt',
    title: '发现时间',
    sortable: true,
    sortValue: (a) => a.triggeredAt,
    render: (a) => <span className="font-mono-data whitespace-nowrap text-[12px] text-[#5A6578]">{a.triggeredAt}</span>,
  };
  const sourceCol: TableColumn<AlertEvent> = {
    key: 'source',
    title: '来源',
    render: (a) => (
      <div className="whitespace-nowrap">
        <div className="text-[12.5px] text-[#141F33]">{a.source}</div>
        <div className="font-mono-data text-[11px] text-[#828B9B]">{a.sourceDevice.split(' · ')[0]}</div>
      </div>
    ),
  };
  const statusCol: TableColumn<AlertEvent> = {
    key: 'status',
    title: '处置状态',
    render: (a) => <StatusTag label={a.status} tone={mapStatusToTone(a.status)} />,
  };
  const assigneeCol: TableColumn<AlertEvent> = {
    key: 'assignee',
    title: '负责人',
    render: (a) =>
      a.assigneeId ? (
        <span className="whitespace-nowrap text-[13px] text-[#141F33]">{getPersonnelName(a.assigneeId)}</span>
      ) : (
        <span className="text-[12px] text-[#B5B0A3]">{isAlertClosed(a.status) ? '—' : '未指派'}</span>
      ),
  };
  const actionCol: TableColumn<AlertEvent> = {
    key: 'actions',
    title: '操作',
    align: 'right',
    width: '84px',
    render: (a) => {
      const urgent = a.status === '待核实' || a.status === '待复核' || a.status === '已确认';
      return (
        <Button
          size="sm"
          variant={urgent ? 'primary' : 'outline'}
          aria-label={`${QUICK_LABEL[a.status]} ${a.alertNo}`}
          onClick={(e) => {
            e.stopPropagation();
            setDrawerId(a.id);
          }}
        >
          {QUICK_LABEL[a.status]}
        </Button>
      );
    },
  };

  const groundColumns: TableColumn<AlertEvent>[] = [
    riskCol,
    eventCol,
    {
      key: 'target',
      title: '目标',
      render: (a) => (
        <div className="whitespace-nowrap">
          <div className="text-[13px] font-medium text-[#141F33]">{targetLabel(a)}</div>
          <div className="text-[11.5px] text-[#828B9B]">
            {a.ground?.targetKind === 'personnel' ? '人员' : a.ground?.targetKind === 'vehicle' ? '车辆' : a.ground?.targetKind === 'object' ? '异物' : '未识别'}
            {a.ground && a.ground.authorization !== '不适用' ? ` · ${a.ground.authorization}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'location',
      title: '区域 · 位置',
      render: (a) => (
        <div className="max-w-[230px]">
          <div className="truncate text-[13px] text-[#141F33]">{getZoneName(a.zoneId)}</div>
          <div className="truncate text-[11.5px] text-[#828B9B]">
            {a.ground?.surface} · {a.locationDetail}
          </div>
        </div>
      ),
    },
    timeCol,
    sourceCol,
    statusCol,
    assigneeCol,
    actionCol,
  ];

  const airColumns: TableColumn<AlertEvent>[] = [
    riskCol,
    eventCol,
    {
      key: 'target',
      title: '目标分类',
      render: (a) => (
        <div className="whitespace-nowrap">
          <div className="text-[13px] font-medium text-[#141F33]">{targetLabel(a)}</div>
          <div className="text-[11.5px] text-[#828B9B]">{a.airspace?.confidence != null ? `置信度 ${Math.round(a.airspace.confidence * 100)}%` : '未提供置信度'}</div>
        </div>
      ),
    },
    {
      key: 'airspace',
      title: '空域 · 运动',
      render: (a) => (
        <div className="whitespace-nowrap">
          <div className="text-[13px] text-[#141F33]">{a.airspace?.protectionArea}</div>
          <div className="font-mono-data text-[11.5px] text-[#828B9B]">
            高 {a.airspace?.altitudeM} m · 距跑道 {a.airspace?.distanceToRunwayM} m · {a.airspace?.motion}
          </div>
        </div>
      ),
    },
    timeCol,
    sourceCol,
    statusCol,
    assigneeCol,
    actionCol,
  ];

  const allColumns: TableColumn<AlertEvent>[] = [
    riskCol,
    eventCol,
    {
      key: 'target',
      title: '目标 / 区域',
      render: (a) => (
        <div className="max-w-[240px]">
          <div className="truncate text-[13px] font-medium text-[#141F33]">{targetLabel(a)}</div>
          <div className="truncate text-[11.5px] text-[#828B9B]">{a.domain === 'ground' ? `${getZoneName(a.zoneId)} · ${a.ground?.surface}` : `${a.airspace?.protectionArea} · 高 ${a.airspace?.altitudeM} m`}</div>
        </div>
      ),
    },
    timeCol,
    sourceCol,
    statusCol,
    assigneeCol,
    actionCol,
  ];

  const columns = tab === 'ground' ? groundColumns : tab === 'airspace' ? airColumns : allColumns;

  const renderCard = (a: AlertEvent) => (
    <button
      type="button"
      onClick={() => setDrawerId(a.id)}
      className="relative flex w-full flex-col gap-2 overflow-hidden rounded-[8px] border border-[#E3E0D8] bg-white p-4 pl-5 text-left transition-colors hover:border-[#B9CCF0] hover:bg-[#FAFBFE] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
    >
      <span aria-hidden className="absolute bottom-0 left-0 top-0 w-[3px]" style={{ background: isAlertClosed(a.status) ? '#D6D2C8' : RISK_COLOR[a.risk.level] }} />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <CategoryIcon category={a.category} size="sm" />
          <span className="text-[13px] font-semibold text-[#141F33]">{a.category}</span>
          <DomainChip domain={a.domain} />
        </span>
        <RiskBadge level={a.risk.level} />
      </div>
      <p className="line-clamp-2 text-[13px] leading-snug text-[#141F33]">{a.title}</p>
      <div className="flex items-center justify-between gap-2 text-[12px] text-[#5A6578]">
        <span className="truncate">
          {getZoneName(a.zoneId)} · {targetLabel(a)}
        </span>
        <StatusTag label={a.status} tone={mapStatusToTone(a.status)} />
      </div>
      <div className="flex items-center justify-between text-[11.5px] text-[#828B9B]">
        <span className="font-mono-data">{a.alertNo}</span>
        <span className="font-mono-data">{a.triggeredAt}</span>
      </div>
    </button>
  );

  const openCount = state.alerts.filter((a) => !isAlertClosed(a.status)).length;

  return (
    <div className="flex flex-1 flex-col gap-3.5">
      <PageHeader
        title="告警管理"
        meta={
          <span className="inline-flex flex-wrap items-center gap-2">
            共 {state.alerts.length} 条 · 未闭环 {openCount} 条
            <DemoNotice />
          </span>
        }
        actions={
          <Button variant="outline" icon="sliders" onClick={() => setRulesOpen(true)}>
            风险研判规则
          </Button>
        }
      />

      {/* 域切换 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onValueChange={changeTab}
          options={[
            { value: 'all', label: '全部事件', count: state.alerts.length },
            { value: 'ground', label: '地面事件', count: state.alerts.filter((a) => a.domain === 'ground').length },
            { value: 'airspace', label: '空中事件', count: state.alerts.filter((a) => a.domain === 'airspace').length },
            { value: 'analytics', label: '分布统计' },
          ]}
        />
        {domainFilter ? (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#5A6578]">
            <AppIcon name={DOMAIN_META[domainFilter].icon} size={14} />
            {DOMAIN_META[domainFilter].description}
          </span>
        ) : null}
      </div>

      {tab === 'analytics' ? (
        <Analytics alerts={state.alerts} zoneName={getZoneName} />
      ) : (
        <>
          {/* 概览 */}
          <section aria-label="告警概览" className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[8px] border border-[#E3E0D8] bg-white md:grid-cols-3 xl:grid-cols-6 [&>*]:border-[#EBE8E1] xl:[&>*:not(:first-child)]:border-l">
            {kpis.map((k, i) => {
              const active = kpiActive(k.key) && k.key !== 'total';
              return (
                <button
                  key={k.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyKpi(k.key)}
                  className={`relative px-4 py-3 text-left transition-colors hover:bg-[#FAF9F6] focus-visible:outline-2 focus-visible:outline-[#2457B8] ${i > 0 ? 'max-xl:border-l' : ''} ${i >= 2 ? 'max-md:border-t' : ''} ${active ? 'bg-[#EAF0FA]/60' : ''}`}
                >
                  {active ? <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2457B8]" /> : null}
                  <div className="flex items-center gap-1.5 text-[12.5px] text-[#5A6578]">
                    {k.accent ? <span aria-hidden className="h-2 w-2 rounded-full bg-[#C13A3A]" /> : null}
                    {k.label}
                  </div>
                  <div className={`numeral mt-1 text-[26px] font-semibold leading-none ${k.accent && k.value > 0 ? 'text-[#C13A3A]' : 'text-[#141F33]'}`}>{k.value}</div>
                  <div className="mt-1.5 h-[16px] truncate text-[11.5px] text-[#828B9B]">{k.sub}</div>
                </button>
              );
            })}
          </section>

          <FilterToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="搜索事件编号、目标、区域、设备…"
            onReset={anyFilter ? resetAll : undefined}
            rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
          >
            <Select multiple className="w-[168px]" aria-label="按事件类型筛选" placeholder="事件类型" leadingIcon="layers" options={typeOptions} value={types} onChange={setTypes} panelMinWidth={300} searchable={false} />
            <Select multiple className="w-[132px]" aria-label="按风险等级筛选" placeholder="风险等级" options={riskOptions} value={risks} onChange={setRisks} searchable={false} />
            <Select multiple className="w-[132px]" aria-label="按处置状态筛选" placeholder="处置状态" options={statusOptions} value={statuses} onChange={setStatuses} searchable={false} panelMinWidth={220} />
            <Button variant={moreOpen || moreCount ? 'secondary' : 'outline'} size="md" icon="filter" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
              更多筛选{moreCount ? `（${moreCount}）` : ''}
            </Button>
            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-[#5A6578]">
              <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} className="h-4 w-4 rounded-[4px] accent-[#2457B8]" />
              仅看未闭环
            </label>
          </FilterToolbar>

          {moreOpen ? (
            <div className="-mt-1.5 grid shrink-0 grid-cols-1 gap-3 rounded-[8px] border border-[#E3E0D8] bg-white p-3 sm:grid-cols-2 xl:grid-cols-4 anim-fade">
              <div>
                <div className="mb-1 text-[12px] font-medium text-[#5A6578]">发生区域</div>
                <Select multiple aria-label="按区域筛选" placeholder="全部区域" options={zoneOptions} value={zoneIds} onChange={setZoneIds} searchable={false} clearable />
              </div>
              <div>
                <div className="mb-1 text-[12px] font-medium text-[#5A6578]">告警来源</div>
                <Select multiple aria-label="按来源筛选" placeholder="全部来源" options={sourceOptions} value={sources} onChange={setSources} searchable={false} clearable panelMinWidth={280} />
              </div>
              <div className="sm:col-span-2">
                <div className="mb-1 text-[12px] font-medium text-[#5A6578]">发现日期</div>
                <div className="flex items-center gap-2">
                  <DateInput aria-label="起始日期" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} className="flex-1" />
                  <span className="text-[#828B9B]">至</span>
                  <DateInput aria-label="截止日期" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} className="flex-1" />
                  {dateFrom || dateTo ? (
                    <Button variant="ghost" size="sm" onClick={() => (setDateFrom(''), setDateTo(''))}>
                      清除
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <DataView
            key={tab}
            viewMode={viewMode}
            columns={columns}
            renderCard={renderCard}
            data={filtered}
            rowKey={(a) => a.id}
            onRowClick={(a) => setDrawerId(a.id)}
            emptyTitle="暂无匹配的告警事件"
            emptyDescription={anyFilter ? '当前筛选条件下没有事件，可重置筛选条件后重试。' : '当前没有告警事件。'}
            emptyActionLabel={anyFilter ? '重置筛选' : undefined}
            onEmptyAction={anyFilter ? resetAll : undefined}
          />
        </>
      )}

      <AlertDetailDrawer alert={liveAlert} onClose={() => (setDrawerId(null), setAction(null))} onAction={setAction} />
      {liveAlert && action ? <AlertActionDialog alert={liveAlert} action={action} onClose={() => setAction(null)} onDone={() => undefined} /> : null}

      <Modal
        open={rulesOpen}
        onOpenChange={setRulesOpen}
        title="风险研判规则"
        description={`规则版本 ${RISK_CONFIG.version} · ${RISK_CONFIG.confirmed ? '已确认' : '演示默认配置，待机场运行部门确认'}`}
        size="lg"
        footer={<Button variant="outline" onClick={() => setRulesOpen(false)}>关闭</Button>}
      >
        <RulesBody />
      </Modal>
    </div>
  );
};

const RulesBody: React.FC = () => {
  const lv = (l: RiskLevel) => <StatusTag label={`${l}风险`} tone={l === '高' ? 'danger' : l === '中' ? 'warning' : 'info'} />;
  const unset = <span className="text-[#828B9B]">未配置（不参与研判）</span>;
  return (
    <div className="space-y-5 text-[13px]">
      <div className="flex items-start gap-2 rounded-[6px] border border-[#EBD3A3] bg-[#FAF1DF] px-3 py-2 text-[12.5px] text-[#8E5B0B]">
        <AppIcon name="alertCircle" size={16} className="mt-0.5" />
        <span>以下为产品演示用的默认矩阵，并非机场正式运行规则。风险等级由「后果等级 × 异常性」查表得出，值班人员在确认时可人工调整并留痕。</span>
      </div>
      <div>
        <h4 className="mb-2 font-semibold text-[#141F33]">风险矩阵（行：后果等级；列：目标异常性）</h4>
        <table className="w-full border-collapse overflow-hidden rounded-[6px] border border-[#E3E0D8] text-[12.5px]">
          <thead>
            <tr className="bg-[#F7F6F2] text-[#5A6578]">
              <th className="px-3 py-2 text-left font-medium">后果等级（区域 / 空域）</th>
              <th className="px-3 py-2 text-left font-medium">低异常 1</th>
              <th className="px-3 py-2 text-left font-medium">中异常 2</th>
              <th className="px-3 py-2 text-left font-medium">高异常 3</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBE8E1]">
            {([3, 2, 1] as const).map((c) => (
              <tr key={c}>
                <th scope="row" className="px-3 py-2 text-left font-medium text-[#141F33]">
                  {c === 3 ? '3 · 一级禁区 / 净空保护区' : c === 2 ? '2 · 二级管控区 / 低空管控区' : '1 · 三级工作区 / 周边空域'}
                </th>
                {([1, 2, 3] as const).map((a) => (
                  <td key={a} className="px-3 py-2">{lv(RISK_CONFIG.matrix[c][a])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h4 className="mb-2 font-semibold text-[#141F33]">异常性判定</h4>
        <ul className="list-disc space-y-1 pl-5 text-[#5A6578]">
          <li>地面：异物 / 身份不明目标、无有效授权 = 3；授权范围不符 = 2；有有效授权但异常（如超时）= 1。</li>
          <li>空中：未获取身份的无人机、不明目标 = 3；已获取身份的无人机、鸟群 = 2；单只鸟类 = 1。</li>
        </ul>
      </div>
      <div>
        <h4 className="mb-2 font-semibold text-[#141F33]">升级阈值（需运行部门提供制度依据后配置）</h4>
        <table className="w-full border-collapse overflow-hidden rounded-[6px] border border-[#E3E0D8] text-[12.5px]">
          <tbody className="divide-y divide-[#EBE8E1]">
            <tr><th className="w-[40%] px-3 py-2 text-left font-medium text-[#5A6578]">地面目标停留时长</th><td className="px-3 py-2">{RISK_CONFIG.groundDwellEscalateSec ?? unset}</td></tr>
            <tr><th className="px-3 py-2 text-left font-medium text-[#5A6578]">空中目标距跑道距离</th><td className="px-3 py-2">{RISK_CONFIG.airspaceDistanceEscalateM ?? unset}</td></tr>
            <tr><th className="px-3 py-2 text-left font-medium text-[#5A6578]">鸟群规模</th><td className="px-3 py-2">{RISK_CONFIG.birdFlockEscalateCount ?? unset}</td></tr>
            <tr><th className="px-3 py-2 text-left font-medium text-[#5A6578]">航空器运行状态</th><td className="px-3 py-2"><span className="text-[#828B9B]">无数据接口（不参与研判）</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

const Analytics: React.FC<{ alerts: AlertEvent[]; zoneName: (id: string | null) => string }> = ({ alerts, zoneName }) => {
  const cats = [...GROUND_TYPES, ...AIRSPACE_TYPES];
  const catOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#fff', borderColor: '#E3E0D8', borderWidth: 1, textStyle: { color: '#141F33' } },
      grid: { left: 110, right: 24, top: 8, bottom: 24 },
      xAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#EBE8E1', type: 'dashed' } }, axisLabel: { color: '#828B9B' } },
      yAxis: { type: 'category', inverse: true, data: cats, axisLabel: { color: '#5A6578', fontSize: 12 }, axisLine: { lineStyle: { color: '#D6D2C8' } }, axisTick: { show: false } },
      series: [
        {
          type: 'bar',
          barWidth: 14,
          data: cats.map((c) => ({
            value: alerts.filter((a) => a.category === c).length,
            itemStyle: { color: CATEGORY_META[c].domain === 'ground' ? '#2457B8' : '#4C77A3', borderRadius: [0, 3, 3, 0] },
          })),
        },
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alerts],
  );
  const zones = Array.from(new Set(alerts.map((a) => a.zoneId)));
  const zoneOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#fff', borderColor: '#E3E0D8', borderWidth: 1, textStyle: { color: '#141F33' } },
      legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: '#5A6578' } },
      grid: { left: 40, right: 16, top: 12, bottom: 40 },
      xAxis: { type: 'category', data: zones.map((z) => zoneName(z)), axisLabel: { color: '#5A6578', fontSize: 11, interval: 0 }, axisLine: { lineStyle: { color: '#D6D2C8' } } },
      yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#EBE8E1', type: 'dashed' } }, axisLabel: { color: '#828B9B' } },
      series: (['高', '中', '低'] as RiskLevel[]).map((l) => ({
        name: `${l}风险`,
        type: 'bar',
        stack: 'risk',
        barWidth: 28,
        itemStyle: { color: RISK_COLOR[l] },
        data: zones.map((z) => alerts.filter((a) => a.zoneId === z && a.risk.level === l).length),
      })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alerts],
  );
  const total = alerts.length;
  const falsePos = alerts.filter((a) => a.status === '误报').length;
  const closed = alerts.filter((a) => a.status === '已完成').length;
  return (
    <div className="grid min-h-0 grid-cols-1 gap-3.5 xl:grid-cols-2">
      <Panel title="事件类型分布" subtitle="地面（深蓝） / 空中（灰蓝）" icon="layers">
        <div className="px-3 py-3"><EChart option={catOption} height={300} /></div>
      </Panel>
      <Panel title="区域 × 风险等级" icon="mapPin">
        <div className="px-3 py-3"><EChart option={zoneOption} height={300} /></div>
      </Panel>
      <Panel title="处置质量" icon="checklist" className="xl:col-span-2">
        <div className="grid grid-cols-2 divide-x divide-[#EBE8E1] md:grid-cols-4">
          {[
            { l: '告警总量', v: total },
            { l: '已完成闭环', v: closed, s: total ? `${Math.round((closed / total) * 100)}%` : '—' },
            { l: '误报', v: falsePos, s: total ? `占 ${Math.round((falsePos / total) * 100)}%` : '—' },
            { l: '已排除', v: alerts.filter((a) => a.status === '已排除').length },
          ].map((m) => (
            <div key={m.l} className="px-5 py-4">
              <div className="text-[12.5px] text-[#5A6578]">{m.l}</div>
              <div className="numeral mt-1 text-[26px] font-semibold leading-none text-[#141F33]">{m.v}</div>
              <div className="mt-1.5 h-4 text-[11.5px] text-[#828B9B]">{m.s}</div>
            </div>
          ))}
        </div>
        <p className="border-t border-[#EBE8E1] px-5 py-2.5 text-[11.5px] text-[#828B9B]">统计基于当前演示数据；平均响应/处置时长等指标需运行部门确认口径与时限后再展示。</p>
      </Panel>
    </div>
  );
};
