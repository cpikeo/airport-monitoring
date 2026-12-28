import { RadioTower } from "lucide-react";
import { ALERT_TYPE_LABEL, BASE_STATIONS, buildHourly, type AlertItem } from "../../data/mock";
import { PENDING_STATUS } from "../../store";
import { INITIAL_DEVICES } from "../data/baoshanAirport";
import { safetyPosture } from "../model";
import { Section, TrendBars } from "./parts";

export function LeftRail({
  alerts,
  now,
  onStation,
  onDevice,
  onType,
}: {
  alerts: AlertItem[];
  now: Date;
  onStation: (code: string) => void;
  onDevice: (id: string) => void;
  onType: (type: string) => void;
}) {
  const posture = safetyPosture(alerts);
  const pending = alerts.filter((a) => PENDING_STATUS.includes(a.status)).length;
  const closedRate = alerts.length ? Math.round(((alerts.length - posture.open.length) / alerts.length) * 100) : 100;

  const types = Object.entries(ALERT_TYPE_LABEL)
    .map(([type, label]) => {
      const all = alerts.filter((a) => a.type === type);
      return { type, label, total: all.length, open: all.filter((a) => !a.closed).length };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => b.open - a.open || b.total - a.total)
    .slice(0, 6);
  const maxType = Math.max(1, ...types.map((t) => t.total));

  const online = INITIAL_DEVICES.filter((d) => d.status === "online").length;
  const uptime = INITIAL_DEVICES.reduce((s, d) => s + d.uptimePct, 0) / INITIAL_DEVICES.length;

  return (
    <>
      <Section title="安全态势" en="SAFETY POSTURE" extra={<span title="100 − 未闭环告警扣分（高 5 / 中 2 / 低 1）">加权指数 ⓘ</span>}>
        <div className="ck-index" role="img" aria-label={`安全指数 ${posture.score}，${posture.level}`}>
          <b style={{ color: posture.color }}>{posture.score}</b>
          <div>
            <strong style={{ color: posture.color }}>{posture.level}</strong>
            <small>安全指数 / 100</small>
          </div>
        </div>
        <div className="ck-scale">
          <i style={{ width: `${posture.score}%`, background: posture.color }} />
          {[25, 50, 75].map((x) => (
            <s key={x} style={{ left: `${x}%` }} />
          ))}
        </div>
        <div className="ck-risks">
          {(
            [
              ["高风险", posture.high, "var(--bad)"],
              ["中风险", posture.mid, "var(--warn)"],
              ["低风险", posture.low, "var(--ti)"],
            ] as const
          ).map(([label, n, color]) => (
            <div key={label}>
              <b style={{ color: n ? color : "var(--text-3)" }}>{n}</b>
              <span>{label}未闭环</span>
            </div>
          ))}
        </div>
        <a className="ck-kpis" href="#/alerts">
          <span>
            待处置<b>{pending}</b>
          </span>
          <span>
            累计告警<b>{alerts.length}</b>
          </span>
          <span>
            闭环率<b>{closedRate}%</b>
          </span>
        </a>
      </Section>

      <Section
        title="告警趋势"
        en="24H"
        extra={
          <span className="ck-legend" title="00–10 时含模拟历史基线">
            <i style={{ background: "#f0525c" }} />高<i style={{ background: "#f0a23b" }} />中<i style={{ background: "#7f93aa" }} />低
          </span>
        }
      >
        <TrendBars data={buildHourly(alerts)} now={now.getHours()} />
      </Section>

      <Section title="风险构成" en="THREAT MIX" extra="未闭环 / 总数">
        <div className="ck-types">
          {types.map((t) => (
            <button type="button" key={t.type} onClick={() => onType(t.type)}>
              <span>{t.label}</span>
              <div>
                <i style={{ width: `${(t.total / maxType) * 100}%` }} />
                <i className="on" style={{ width: `${(t.open / maxType) * 100}%` }} />
              </div>
              <b>
                {t.open}
                <em>/{t.total}</em>
              </b>
            </button>
          ))}
        </div>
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
            <RadioTower size={15} strokeWidth={1.5} />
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
              </span>
              <small>{d.status === "online" ? `${d.uptimePct}%` : `降级 ${d.uptimePct}%`}</small>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}
