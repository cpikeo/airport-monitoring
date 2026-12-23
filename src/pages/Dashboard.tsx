import { useMemo } from 'react';
import { Activity, BarChart3, ClipboardCheck, Link2, MapPinned, MonitorPlay, ScrollText, ShieldAlert, Download } from 'lucide-react';
import { useStore } from '../store';
import { KpiStrip, PageHeader } from '../ds/ListPage';
import { Panel, PanelLink, Progress, RiskTag, StatusTag, Tag, Avatar } from '../ds/ui';
import { AirportMap } from '../ds/AirportMap';
import { C, Columns, Donut, HBars, Legend } from '../ds/charts';
import { useMapObjects } from '../lib/mapObjects';
import { isClosed, sortAlerts } from '../data/alertRules';
import { agoText, cn } from '../lib/util';
import { CAT_ICON } from './Alerts';
import { IconChip, downloadCsv } from '../ds/cells';
import type { RouteKey } from '../data/types';

export default function Dashboard() {
  const { data, navigate, toast } = useStore();
  const { objects, zoneRisk } = useMapObjects(data);
  const open = data.alerts.filter((a) => !isClosed(a.status));
  const queue = sortAlerts(open).slice(0, 6);
  const inZone = data.access.filter((r) => !r.exit && (r.status === '在场' || r.status === '异常告警'));
  const devices = [...data.badges.filter((b) => b.issue === '已发放'), ...data.terminals.filter((t) => t.vehicleId)];
  const devOnline = devices.filter((d) => d.online === '在线').length;
  const insDone = data.inspections.filter((i) => i.status === '已完成').length;

  const hours = Array.from({ length: 12 }, (_, i) => i + 7).map((h) => ({
    label: String(h).padStart(2, '0'), value: data.alerts.filter((a) => Number(a.at.slice(11, 13)) === h).length,
    sub: data.alerts.filter((a) => Number(a.at.slice(11, 13)) === h && a.risk === '高').length,
  }));
  const risk = (['高', '中', '低'] as const).map((r) => ({ label: `${r}风险`, value: open.filter((a) => a.risk === r).length, color: r === '高' ? C.bad : r === '中' ? C.warn : C.ok }));
  const byZone = useMemo(() => data.zones.map((z) => ({ label: z.name, value: open.filter((a) => a.zoneId === z.id).length, color: z.level === '一级禁区' ? C.bad : z.level === '二级管控区' ? C.warn : C.brand })), [data.zones, open]);
  const link = (k: RouteKey) => () => navigate(k);

  return (
    <div className="anim-page mx-auto flex w-full max-w-[1680px] flex-col gap-4 px-6 pb-6 pt-5">
      <PageHeader route="dashboard" description="飞行区防侵入态势、告警闭环与设备运行状况的一屏总览"
        secondary={[{ label: '导出运行日报', icon: Download, onClick: () => { downloadCsv('daily-report.csv', ['指标', '数值'], [['未闭环告警', open.length], ['高风险未闭环', open.filter((a) => a.risk === '高').length], ['在场人车', inZone.length], ['设备在线率', `${Math.round((devOnline / devices.length) * 100)}%`], ['巡检完成率', `${Math.round((insDone / data.inspections.length) * 100)}%`]]); toast('已导出运行日报', 'info'); } }]}
        primary={{ label: '进入指挥中心', icon: MonitorPlay, onClick: link('command' as RouteKey) }} />

      <KpiStrip items={[
        { label: '未闭环告警', value: open.length, unit: '条', tone: 'bad', hint: `其中高风险 ${open.filter((a) => a.risk === '高').length} 条，需优先处置` },
        { label: '管控区域在场', value: inZone.length, unit: '人/车', tone: 'brand', hint: `人员 ${inZone.filter((r) => r.targetType === 'person').length} · 车辆 ${inZone.filter((r) => r.targetType === 'vehicle').length}` },
        { label: '设备在线率', value: `${Math.round((devOnline / devices.length) * 100)}%`, tone: 'ok', hint: `${devOnline}/${devices.length} 台在线 · 基站 ${data.stations.filter((s) => s.online).length}/${data.stations.length}` },
        { label: '巡检任务完成率', value: `${Math.round((insDone / data.inspections.length) * 100)}%`, hint: `待整改 ${data.inspections.filter((i) => i.status === '待整改').length} · 待复核 ${data.inspections.filter((i) => i.status === '待复核').length}` },
      ]} />

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="跑道防侵入态势示意" icon={MapPinned} className="xl:col-span-2" bodyClass="p-0"
          subtitle={<Tag tone="warn">示意图 · 非 GIS 测绘</Tag>} action={<PanelLink onClick={link('command' as RouteKey)}>指挥中心</PanelLink>}>
          <div className="relative aspect-[1000/520] w-full overflow-hidden rounded-b-card">
            <AirportMap zones={data.zones} stations={data.stations} objects={objects} zoneRisk={zoneRisk} />
            <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface/90 px-3 py-1.5 text-[11.5px] text-ink-2 backdrop-blur">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-brand-500" />人员</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-ok-600" />车辆</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rotate-45 bg-warn-600" />空中/异物</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-bad-600" />高风险</span>
            </div>
          </div>
        </Panel>

        <Panel title="告警优先队列" icon={ShieldAlert} subtitle={<span className="num">{open.length}</span>} action={<PanelLink onClick={link('alerts')}>全部告警</PanelLink>} bodyClass="p-0">
          <ul className="divide-y divide-line-soft">
            {queue.map((a) => (
              <li key={a.id}>
                <button onClick={() => navigate('alerts', a.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover">
                  <IconChip icon={CAT_ICON[a.category]} tone={a.risk === '高' ? 'bad' : a.risk === '中' ? 'warn' : 'ok'} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[13px] font-medium text-ink">{a.title}<span className="truncate font-normal text-ink-3">{a.target}</span></span>
                    <span className="block truncate text-[12px] text-ink-3">{a.targetSub}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1"><RiskTag level={a.risk} /><span className="text-[11.5px] text-ink-3">{agoText(a.at)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="事件时段分布" icon={BarChart3} subtitle="今日 07–18 时" action={<span className="flex items-center gap-1.5 text-[11.5px] text-ink-3"><i className="h-2 w-2 rounded-sm bg-bad-600" />高风险</span>}><Columns data={hours} height={150} /></Panel>
        <Panel title="区域风险分布" icon={Activity} subtitle={<span className="num">未闭环 {open.length} 起</span>}>
          <div className="mb-4 flex items-center gap-5"><Donut size={104} segments={risk} center={<span className="num text-[22px] font-semibold">{open.length}</span>} /><Legend items={risk} /></div>
          <HBars items={byZone} max={Math.max(3, ...byZone.map((z) => z.value))} />
        </Panel>
        <Panel title="巡检进度与整改" icon={ClipboardCheck} action={<PanelLink onClick={link('inspections')}>全部任务</PanelLink>}>
          <ul className="flex flex-col gap-3.5">
            {data.inspections.map((i) => (
              <li key={i.id}>
                <div className="mb-1 flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-[13px] text-ink">{i.title}</span><StatusTag status={i.status} /></div>
                <Progress value={i.progress} tone={i.status === '已完成' ? 'ok' : i.status === '待整改' || i.status === '待复核' ? 'warn' : 'brand'} label={false} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="人车与 5G-A 设备联动" icon={Link2} subtitle="点击进入对应台账" className="lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { k: 'badges' as const, title: '人员 ↔ 定位工牌', a: data.people.filter((p) => p.badgeId).length, b: data.people.length, sub: `工牌在线 ${data.badges.filter((x) => x.online === '在线').length} 枚`, tone: 'brand' as const },
              { k: 'terminals' as const, title: '车辆 ↔ 车载终端', a: data.vehicles.filter((v) => v.terminalId).length, b: data.vehicles.length, sub: `终端在线 ${data.terminals.filter((x) => x.online === '在线').length} 台`, tone: 'ok' as const },
              { k: 'terminals' as const, title: '5G-A 感知基站', a: data.stations.filter((s) => s.online).length, b: data.stations.length, sub: `平均覆盖 ${(data.stations.reduce((s, x) => s + x.coverage, 0) / data.stations.length).toFixed(1)}%`, tone: 'info' as const },
            ].map((t) => (
              <button key={t.title} onClick={link(t.k)} className="rounded-lg border border-line p-4 text-left transition-all hover:border-brand-200 hover:shadow-card">
                <div className="text-[12.5px] text-ink-3">{t.title}</div>
                <div className="mt-1 flex items-baseline gap-1"><span className="num text-[26px] font-semibold">{t.a}</span><span className="num text-[13px] text-ink-3">/ {t.b}</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={cn('h-full rounded-full', t.tone === 'brand' ? 'bg-brand-600' : t.tone === 'ok' ? 'bg-ok-600' : 'bg-info-600')} style={{ width: `${(t.a / t.b) * 100}%` }} /></div>
                <div className="mt-2 text-[12px] text-ink-3">{t.sub}</div>
              </button>
            ))}
          </div>
        </Panel>
        <Panel title="最近操作与审计" icon={ScrollText} action={<PanelLink onClick={link('sys-logs')}>全部日志</PanelLink>} bodyClass="p-0">
          <ul className="divide-y divide-line-soft">
            {data.logs.slice(0, 5).map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={l.operator} size={26} tone={l.operator === '系统' ? 'neutral' : 'brand'} />
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="font-medium text-ink">{l.operator}</b> <span className="text-ink-2">{l.action}</span><span className="num block truncate text-[11.5px] text-ink-3">{l.target}</span></span>
                <span className="num text-[11.5px] text-ink-3">{l.time.slice(11, 16)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
