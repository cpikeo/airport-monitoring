import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Layers, Maximize2, Minimize2, ShieldAlert, Target, X } from 'lucide-react';
import { useStore } from '../store';
import { AirportMap, ALL_LAYERS, type MapLayers } from '../ds/AirportMap';
import { Area, C } from '../ds/charts';
import { Ico } from '../ds/ui';
import { ModeSwitch, NotifyBell, UserMenu } from '../layout/AppShell';
import { isClosed, sortAlerts } from '../data/alertRules';
import { useMapObjects } from '../lib/mapObjects';
import { agoText, cn } from '../lib/util';

const RISK_DOT = { 高: 'bg-[#e5483f]', 中: 'bg-[#e19a1f]', 低: 'bg-[#2aa37a]' } as const;
const RANGES = [{ k: '1h', label: '近 1 小时', n: 12 }, { k: 'today', label: '今日', n: 24 }, { k: '7d', label: '近 7 日', n: 14 }];
function series(seed: number, n: number, base: number, amp: number) {
  return Array.from({ length: n }, (_, i) => Math.max(0, Math.round(base + Math.sin(i * 0.9 + seed) * amp + ((i * 7 + seed * 13) % 5) * 0.4)));
}

export default function CommandCenter() {
  const { data, navigate, stamp } = useStore();
  const [tick, setTick] = useState(0);
  const [intv, setIntv] = useState(2);
  const [layers, setLayers] = useState<MapLayers>(ALL_LAYERS);
  const [sel, setSel] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);
  const [range, setRange] = useState('today');
  const [tab, setTab] = useState<'events' | 'targets'>('events');
  const [clock, setClock] = useState(stamp());

  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), intv * 1000); return () => clearInterval(i); }, [intv]);
  useEffect(() => { const i = setInterval(() => setClock(stamp()), 1000); return () => clearInterval(i); }, [stamp]);

  const { objects, zoneRisk } = useMapObjects(data, tick);
  const open = sortAlerts(data.alerts.filter((a) => !isClosed(a.status)));
  const inZone = data.access.filter((r) => !r.exit && (r.status === '在场' || r.status === '异常告警'));
  const devices = [...data.badges.filter((b) => b.issue === '已发放'), ...data.terminals.filter((t) => t.vehicleId)];
  const rg = RANGES.find((r) => r.k === range)!;

  const metrics = [
    { label: '未闭环告警', value: open.length, sub: `高风险 ${open.filter((a) => a.risk === '高').length}`, color: C.bad, s: series(1, rg.n, 3, 2) },
    { label: '在场人员', value: inZone.filter((r) => r.targetType === 'person').length, sub: '管控区域内', color: '#6f9bf0', s: series(2, rg.n, 4, 2) },
    { label: '在场车辆', value: inZone.filter((r) => r.targetType === 'vehicle').length, sub: '管控区域内', color: '#2fc79a', s: series(3, rg.n, 3, 1.5) },
    { label: '设备在线率', value: `${Math.round((devices.filter((d) => d.online === '在线').length / devices.length) * 100)}%`, sub: `${devices.filter((d) => d.online !== '在线').length} 台离线/异常`, color: '#e5b92e', s: series(4, rg.n, 12, 1.5) },
  ];

  const detail = useMemo(() => {
    if (!sel) return null;
    const [k, id] = [sel.slice(0, 1), sel.slice(2)];
    if (k === 'b') {
      const b = data.badges.find((x) => x.id === id)!; const p = data.people.find((x) => x.id === b.holderId);
      return { title: p?.name ?? b.code, sub: `人员 · 工牌 ${b.code}`, rows: [['在线状态', b.online], ['电量', `${b.battery}%`], ['信号', `${b.signal} dBm`], ['最近上报', b.lastReport.slice(11)]], go: () => navigate('badges'), goLabel: '工牌管理' };
    }
    if (k === 't') {
      const t = data.terminals.find((x) => x.id === id)!; const v = data.vehicles.find((x) => x.id === t.vehicleId);
      return { title: v?.plate ?? t.code, sub: `车辆 · 终端 ${t.code}`, rows: [['车型', v?.type ?? '—'], ['在线状态', t.online], ['信号', `${t.quality} ${t.rssi} dBm`], ['最近心跳', t.heartbeat.slice(11)]], go: () => navigate('terminals'), goLabel: '终端管理' };
    }
    const a = data.alerts.find((x) => x.id === id)!;
    return { title: `${a.title} · ${a.target}`, sub: a.no, rows: [['风险', `${a.risk}风险`], ['状态', a.status], ['区域', a.targetSub], ['发现', a.at.slice(11)]], go: () => navigate('alerts', a.id), goLabel: '进入告警处置' };
  }, [sel, data, navigate]);

  const panel = 'rounded-xl border border-white/10 bg-navy-900/85 backdrop-blur';
  const layerDefs: [keyof MapLayers, string][] = [['zones', '管控区'], ['stations', '5G-A 基站'], ['people', '人员'], ['vehicles', '车辆'], ['airspace', '空中目标']];

  return (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-white/10 bg-navy-900 px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/95"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 3.5v7M8.3 3.5v7M11.7 3.5v7M15 3.5v7M18.3 3.5v7" stroke="#0b1b33" strokeWidth="1.7" strokeLinecap="round" /><path d="M12 14v2.6M12 19.4v1.8" stroke="#2457b8" strokeWidth="2.2" strokeLinecap="round" /></svg></span>
        <div className="leading-tight"><div className="text-[15px] font-semibold">保山机场 · 防侵入指挥中心</div><div className="text-[11.5px] text-white/50">5G-A 通感一体 · 飞行区实时态势</div></div>
        <div className="ml-4 hidden items-center gap-2 text-[12.5px] lg:flex">
          <span className="flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 py-1 text-amber-300"><i className="h-1.5 w-1.5 rounded-full bg-amber-300" />演示数据</span>
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-emerald-300"><i className="relative h-1.5 w-1.5 rounded-full bg-emerald-300"><i className="absolute inset-0 rounded-full bg-emerald-300" style={{ animation: 'pulse-ring 1.6s infinite' }} /></i>实时</span>
        </div>
        <span className="num ml-auto text-[18px] font-medium tracking-wide text-white/90">{clock.slice(11)}<span className="ml-2 text-[12px] text-white/50">{clock.slice(0, 10)}</span></span>
        <ModeSwitch /><NotifyBell dark /><UserMenu dark />
      </header>

      <div className="relative flex min-h-0 flex-1 gap-3 p-3">
        {/* 左 · 运行数据 */}
        {!immersive && (
          <aside className={cn(panel, 'flex w-[300px] shrink-0 flex-col')}>
            <div className="flex h-12 items-center justify-between border-b border-white/10 px-4"><b className="text-[14px] font-semibold">运行数据</b>
              <div className="flex gap-1">{RANGES.map((r) => <button key={r.k} onClick={() => setRange(r.k)} className={cn('h-6 rounded px-2 text-[11.5px]', range === r.k ? 'bg-brand-600 text-white' : 'text-white/60 hover:bg-white/10')}>{r.label}</button>)}</div></div>
            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {metrics.map((m) => (
                <div key={m.label} className="rounded-lg bg-white/[0.04] p-3.5">
                  <div className="flex items-baseline justify-between"><span className="text-[12.5px] text-white/60">{m.label}</span><span className="text-[11.5px] text-white/45">{m.sub}</span></div>
                  <div className="num mt-0.5 text-[30px] font-semibold leading-9" style={{ color: m.color }}>{m.value}</div>
                  <Area values={m.s} height={36} color={m.color} dark />
                </div>
              ))}
              <div className="rounded-lg bg-white/[0.04] p-3.5">
                <div className="mb-2 text-[12.5px] text-white/60">5G-A 基站状态</div>
                {data.stations.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 py-1 text-[12px]"><i className={cn('h-1.5 w-1.5 rounded-full', s.online ? 'bg-emerald-400' : 'bg-white/30')} /><span className="num flex-1 text-white/80">{s.code}</span><span className="num text-white/50">{s.latencyMs} ms</span><span className="num w-12 text-right text-white/70">{s.coverage}%</span></div>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* 中 · 地图 */}
        <section className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-white/10 bg-navy-950">
          <AirportMap dark zones={data.zones} stations={data.stations} objects={objects} zoneRisk={zoneRisk} layers={layers} selectedId={sel} onSelect={setSel} sweep />
          <div className="absolute left-3 top-3 flex items-center gap-2">
            <div className={cn(panel, 'flex items-center gap-1 p-1')}>
              <span className="flex items-center gap-1.5 px-2 text-[12px] text-white/60"><Ico icon={Layers} size={14} />图层</span>
              {layerDefs.map(([k, l]) => (
                <button key={k} onClick={() => setLayers({ ...layers, [k]: !layers[k] })} className={cn('flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] transition-colors', layers[k] ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70')}>
                  <Ico icon={layers[k] ? Eye : EyeOff} size={12} />{l}
                </button>
              ))}
            </div>
          </div>
          <div className="absolute right-3 top-3 flex items-center gap-2">
            <div className={cn(panel, 'flex items-center gap-1 p-1 text-[12px]')}>
              <span className="px-2 text-white/60">刷新</span>
              {[2, 5, 10].map((s) => <button key={s} onClick={() => setIntv(s)} className={cn('num h-7 rounded-md px-2', intv === s ? 'bg-brand-600 text-white' : 'text-white/60 hover:bg-white/10')}>{s}s</button>)}
            </div>
            <button onClick={() => setImmersive(!immersive)} className={cn(panel, 'flex h-9 items-center gap-1.5 px-3 text-[12.5px] text-white/80 hover:bg-white/10')}><Ico icon={immersive ? Minimize2 : Maximize2} size={14} />{immersive ? '退出沉浸' : '沉浸'}</button>
          </div>
          <div className="absolute bottom-3 right-3 rounded-md bg-black/30 px-2 py-1 text-[11px] text-white/50">示意平面图（演示数据，非真实 GIS 测绘边界）</div>
          {detail && (
            <div className={cn(panel, 'anim-pop absolute bottom-3 left-3 w-[300px] p-4')}>
              <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><div className="truncate text-[15px] font-semibold">{detail.title}</div><div className="num text-[12px] text-white/50">{detail.sub}</div></div>
                <button onClick={() => setSel(null)} className="text-white/50 hover:text-white"><Ico icon={X} size={16} /></button></div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">{detail.rows.map(([k, v]) => <div key={k}><dt className="text-[11.5px] text-white/45">{k}</dt><dd className="num truncate text-[13px]">{v}</dd></div>)}</dl>
              <button onClick={detail.go} className="mt-3 h-8 w-full rounded-md bg-brand-600 text-[12.5px] font-medium hover:bg-brand-500">{detail.goLabel} →</button>
            </div>
          )}
        </section>

        {/* 右 · 事件与目标 */}
        {!immersive && (
          <aside className={cn(panel, 'flex w-[340px] shrink-0 flex-col')}>
            <div className="flex h-12 items-center gap-5 border-b border-white/10 px-4">
              {([['events', `实时事件 ${open.length}`], ['targets', '在场目标']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setTab(k)} className={cn('relative h-full text-[13px] font-medium', tab === k ? 'text-white' : 'text-white/50 hover:text-white/80')}>{l}{tab === k && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-brand-500" />}</button>
              ))}
            </div>
            <ul className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
              {tab === 'events' && open.map((a) => (
                <li key={a.id}>
                  <button onClick={() => setSel(`a:${a.id}`)} className={cn('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-white/[0.05]', sel === `a:${a.id}` && 'bg-white/[0.07]')}>
                    <i className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', RISK_DOT[a.risk])} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[13px] font-medium">{a.title}<span className="rounded bg-white/10 px-1.5 text-[11px] font-normal text-white/70">{a.status}</span></span>
                      <span className="block truncate text-[12px] text-white/55">{a.target} · {a.targetSub}</span>
                    </span>
                    <span className="text-[11.5px] text-white/40">{agoText(a.at)}</span>
                  </button>
                </li>
              ))}
              {tab === 'targets' && objects.filter((o) => o.kind === 'person' || o.kind === 'vehicle').map((o) => (
                <li key={o.id}>
                  <button onClick={() => setSel(o.id)} className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/[0.05]', sel === o.id && 'bg-white/[0.07]')}>
                    <i className={cn('h-2 w-2 shrink-0 rounded-full', o.risk ? RISK_DOT[o.risk] : o.kind === 'person' ? 'bg-brand-500' : 'bg-emerald-400')} />
                    <span className="flex-1 text-[13px]">{o.label}</span>
                    <span className="text-[11.5px] text-white/45">{o.kind === 'person' ? '人员' : '车辆'}</span>
                    <Ico icon={Target} size={14} className="text-white/30" />
                  </button>
                </li>
              ))}
            </ul>
            <button onClick={() => navigate('alerts')} className="flex h-11 items-center justify-center gap-2 border-t border-white/10 text-[12.5px] text-white/70 hover:bg-white/5 hover:text-white"><Ico icon={ShieldAlert} size={14} />进入告警管理</button>
          </aside>
        )}
      </div>
    </div>
  );
}
