import { ResourceLedger } from "./ResourceLedger";
import { Glyph } from "./Glyph";
import { ALERT_GLYPH } from "../engine/sprites";
import { ALERT_TYPE_LABEL, BASE_STATIONS, type AlertItem } from "../../data/mock";
import { fmtDate, PENDING_STATUS } from "../../store";
import { INITIAL_DEVICES } from "../data/baoshanAirport";
import { parseTime, safetyPosture } from "../model";
import { Section } from "./parts";

const DEVICE_KIND: Record<string, string> = { radar: "雷达", eo_ir: "光电", adsb: "ADS-B", acoustic: "声波", perimeter: "周界", weather: "气象" };

export function LeftRail({
  alerts,
  history,
  mode,
  now,
  onStation,
  onDevice,
  onType,
}: {
  alerts: AlertItem[];
  /** 当前监测视图的全部历史告警（用于环比与 24h 趋势） */
  history: AlertItem[];
  mode: "air" | "ground";
  now: Date;
  onStation: (code: string) => void;
  onDevice: (id: string) => void;
  onType: (type: string) => void;
}) {
  const posture = safetyPosture(alerts);
  const pending = alerts.filter((a) => PENDING_STATUS.includes(a.status)).length;
  const prevDay = fmtDate(new Date(now.getTime() - 86400000)).slice(0, 10);
  const yesterday = history.filter((a) => a.time.startsWith(prevDay)).length;
  const change = yesterday ? Math.round(((alerts.length - yesterday) / yesterday) * 100) : null;
  const kinds: [string, string][] = mode === "air" ? [["bird", "鸟类"], ["drone", "无人机"]] : [["person", "人员"], ["vehicle", "车辆"]];
  const [a0, a1] = kinds.map(([t]) => alerts.filter((a) => a.type === t).length);
  const share = a0 + a1 ? Math.round((a0 / (a0 + a1)) * 100) : 0;
  const bars = Array.from({ length: 6 }, (_, i) =>
    history.filter((a) => {
      const age = (now.getTime() - parseTime(a.time)) / 3600_000;
      return age >= (5 - i) * 4 && age < (6 - i) * 4;
    }).length,
  );

  const types = Object.entries(ALERT_TYPE_LABEL)
    .map(([type, label]) => {
      const all = alerts.filter((a) => a.type === type);
      const live = all.filter((a) => !a.closed);
      const byRisk = (["high", "mid", "low"] as const).map((r) => live.filter((a) => a.risk === r).length);
      return { type, label, total: all.length, open: live.length, byRisk };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => b.open - a.open || b.total - a.total)
    .slice(0, 6);
  const maxType = Math.max(1, ...types.map((t) => t.total));

  const online = INITIAL_DEVICES.filter((d) => d.status === "online").length;
  const uptime = INITIAL_DEVICES.reduce((s, d) => s + d.uptimePct, 0) / INITIAL_DEVICES.length;

  return (
    <>
      <Section title="今日告警" en={mode === "air" ? "LOW AIRSPACE" : "SURFACE"} extra="较昨日">
        <div className="ck-index" role="group" aria-label={`今日告警 ${alerts.length} 起`}>
          <b style={{ color: posture.color }}>{alerts.length}</b>
          <div>
            <strong>{change === null ? "—" : `${change > 0 ? "▲" : change < 0 ? "▼" : "■"} ${Math.abs(change)}%`}</strong>
            <small>昨日 {yesterday} 起</small>
          </div>
        </div>
        <a className="ck-kpis" href="#/alerts">
          <span>
            待处置<b>{pending}</b>
          </span>
          {kinds.map(([type, label]) => (
            <span key={type}>
              {label}待处置<b>{alerts.filter((a) => a.type === type && !a.closed).length}</b>
            </span>
          ))}
        </a>
      </Section>

      <Section title={mode === "air" ? "今日空中入侵" : "今日地面入侵"} en="SHARE" extra="起数">
        <div className="ck-donut">
          <svg viewBox="0 0 42 42" role="img" aria-label={`${kinds[0][1]} ${a0} 起，${kinds[1][1]} ${a1} 起`}>
            <circle cx="21" cy="21" r="15.9" fill="none" stroke="#1b2b42" strokeWidth="5" />
            {a0 + a1 > 0 && <circle cx="21" cy="21" r="15.9" fill="none" stroke="#9fd8ea" strokeWidth="5" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset="25" />}
            {a0 + a1 > 0 && <circle cx="21" cy="21" r="15.9" fill="none" stroke="#8a9bb3" strokeWidth="5" strokeDasharray={`${100 - share} ${share}`} strokeDashoffset={25 - share} />}
            <text x="21" y="23.5">{a0 + a1}</text>
          </svg>
          <ul>
            <li><i style={{ background: "#9fd8ea" }} />{kinds[0][1]}<b>{a0}</b></li>
            <li><i style={{ background: "#8a9bb3" }} />{kinds[1][1]}<b>{a1}</b></li>
          </ul>
        </div>
      </Section>

      <Section title="告警趋势" en="近24小时" extra="每 4 小时">
        <div className="ck-bars">
          {bars.map((n, i) => (
            <div key={i} className={i === 5 ? "now" : ""} title={`${i === 5 ? "当前时段" : `${(5 - i) * 4} 小时前`}：${n} 起`}>
              <b>{n}</b>
              <i style={{ height: `${(n / Math.max(1, ...bars)) * 56 + 2}px` }} />
              <small>{i === 5 ? "当前" : `-${(5 - i) * 4}h`}</small>
            </div>
          ))}
        </div>
      </Section>

      <Section title="风险构成" en="THREAT MIX" extra="未闭环 / 累计">
        <div className="ck-types">
          {types.map((t) => (
            <button type="button" key={t.type} onClick={() => onType(t.type)} aria-label={`${t.label}：未闭环 ${t.open}，累计 ${t.total}，其中高风险 ${t.byRisk[0]}`}>
              <Glyph name={ALERT_GLYPH[t.type] ?? "other"} size={15} />
              <span>{t.label}</span>
              {/* 一格 = 一起事件：实色为未闭环（按风险），描边为已闭环 */}
              <div style={{ gridTemplateColumns: `repeat(${maxType}, 1fr)` }}>
                {Array.from({ length: t.total }, (_, i) => (
                  <i key={i} className={i < t.byRisk[0] ? "h" : i < t.byRisk[0] + t.byRisk[1] ? "m" : i < t.open ? "l" : ""} />
                ))}
              </div>
              <b>
                {t.open}
                <em>/{t.total}</em>
              </b>
            </button>
          ))}
        </div>
      </Section>

      <Section title="资源台账" en="RESOURCES" extra="后台同源">
        <ResourceLedger />
      </Section>

      <Section
        title="感知网络"
        en="5G-A"
        className="ck-grow"
        extra={
          <span title="设备状态为模拟值">
            设备在线 <b style={{ color: "var(--text)" }}>{online}/{INITIAL_DEVICES.length}</b> · 均 {uptime.toFixed(1)}%
          </span>
        }
      >
        {BASE_STATIONS.map((b) => (
          <button type="button" key={b.code} className="ck-row" onClick={() => onStation(b.code)}>
            <Glyph name="sensor" size={17} />
            <span className="name">
              {b.name}
              <small>{b.code}</small>
            </span>
            <span className="val">
              {b.targets}
              <small>目标</small>
            </span>
            <span className="val" style={{ width: 40, textAlign: "right" }}>
              {b.latency}
              <small>ms</small>
            </span>
          </button>
        ))}
        <div className="ck-devices">
          {INITIAL_DEVICES.map((d) => (
            <button type="button" key={d.id} onClick={() => onDevice(d.id)} title={`${d.name} · ${d.status === "online" ? "在线" : "降级"}（模拟）`}>
              <span>
                <i className={d.status === "online" ? "" : "warn"} />
                {d.code}
                <em>{DEVICE_KIND[d.type]}</em>
              </span>
              <small>{d.status === "online" ? `${d.uptimePct}%` : `降级 ${d.uptimePct}%`}</small>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}
