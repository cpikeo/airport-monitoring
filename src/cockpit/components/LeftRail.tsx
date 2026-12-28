import { RadioTower } from "lucide-react";
import { ALERT_TYPE_LABEL, BASE_STATIONS, buildHourly, type AlertItem } from "../../data/mock";
import { PENDING_STATUS } from "../../store";
import { INITIAL_DEVICES } from "../data/baoshanAirport";
import { safetyPosture } from "../model";
import { CountUp, Gauge, Panel, TrendBars } from "./parts";

export function LeftRail({
  alerts,
  now,
  compact,
  onStation,
  onDevice,
  onType,
}: {
  alerts: AlertItem[];
  now: Date;
  compact: boolean;
  onStation: (code: string) => void;
  onDevice: (id: string) => void;
  onType: (type: string) => void;
}) {
  const posture = safetyPosture(alerts);
  const pending = alerts.filter((a) => PENDING_STATUS.includes(a.status)).length;
  const closedRate = alerts.length ? ((alerts.length - posture.open.length) / alerts.length) * 100 : 100;

  const types = Object.entries(ALERT_TYPE_LABEL)
    .map(([type, label]) => {
      const all = alerts.filter((a) => a.type === type);
      return { type, label, total: all.length, open: all.filter((a) => !a.closed).length };
    })
    .filter((t) => t.total)
    .sort((a, b) => b.open - a.open || b.total - a.total)
    .slice(0, 6);
  const maxType = Math.max(1, ...types.map((t) => t.total));

  return (
    <>
      <Panel
        title="安全态势"
        en="SAFETY POSTURE"
        extra={<span title="按未闭环告警加权扣分：高 5 / 中 2 / 低 1">加权指数 ⓘ</span>}
      >
        <div className="ck-posture">
          <Gauge score={posture.score} color={posture.color} />
          <div className="ck-risklist">
            {(
              [
                ["高风险", posture.high, "#ff5a5f"],
                ["中风险", posture.mid, "#ffb547"],
                ["低风险", posture.low, "#4cc9ff"],
              ] as const
            ).map(([label, n, color]) => (
              <div key={label}>
                <i style={{ background: color }} />
                <span>{label}未闭环</span>
                <b style={{ color }}>{n}</b>
              </div>
            ))}
          </div>
        </div>
        <a className="ck-kpis" href="#/alerts">
          <div>
            <b className="is-warn">
              <CountUp value={pending} />
            </b>
            <span>待处置</span>
          </div>
          <div>
            <b>
              <CountUp value={alerts.length} />
            </b>
            <span>累计告警</span>
          </div>
          <div>
            <b className="is-ok">
              <CountUp value={closedRate} />
              <em>%</em>
            </b>
            <span>闭环率</span>
          </div>
        </a>
      </Panel>

      <Panel
        title="告警趋势"
        en="24H TREND"
        extra={
          <span className="ck-legend">
            <i style={{ background: "#ff5a5f" }} />高<i style={{ background: "#ffb547" }} />中<i style={{ background: "#4cc9ff" }} />低
          </span>
        }
      >
        <TrendBars data={buildHourly(alerts)} now={now.getHours()} />
      </Panel>

      {!compact && (
        <Panel title="风险构成" en="THREAT MIX" extra={<span>未闭环 / 总数</span>}>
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
        </Panel>
      )}

      <Panel title="感知网络" en="5G-A SENSING" className="ck-grow" extra={<span className="ck-ok">● {BASE_STATIONS.length}/{BASE_STATIONS.length} 在线</span>}>
        <div className="ck-scroll">
          {BASE_STATIONS.map((b) => (
            <button type="button" key={b.code} className="ck-station" onClick={() => onStation(b.code)}>
              <span className="ck-station-icon">
                <RadioTower size={16} />
              </span>
              <span className="ck-station-name">
                <b>{b.name}</b>
                <small>{b.code}</small>
              </span>
              <span className="ck-station-stat">
                <b>{b.targets}</b>
                <small>目标</small>
              </span>
              <span className="ck-station-stat">
                <b>{b.latency}</b>
                <small>ms</small>
              </span>
            </button>
          ))}
          <div className="ck-devices">
            {INITIAL_DEVICES.map((d) => (
              <button
                type="button"
                key={d.id}
                onClick={() => onDevice(d.id)}
                title={`${d.name} · 在线率 ${d.uptimePct}%（模拟）`}
              >
                <i className={d.status === "online" ? "" : "warn"} />
                {d.code}
              </button>
            ))}
          </div>
        </div>
      </Panel>
    </>
  );
}
