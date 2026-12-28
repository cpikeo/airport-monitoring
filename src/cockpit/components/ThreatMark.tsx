import { PATHS, ALERT_GLYPH } from "../engine/sprites";
import { SHAPE } from "../engine/threat/ThreatSystem";
import { PHASE_LABEL, SEVERITY, airfieldState, colorOf, phaseOf, severityOf, type Severity } from "../engine/threat/state";
import type { AlertItem } from "../../data/mock";

/** 与三维瞄点同源的等级徽记：菱形 = 高危，三角 = 预警，六角 = 提示 */
export function ThreatMark({ severity, type, color, size = 24 }: { severity: Severity; type?: string; color?: string; size?: number }) {
  const dy = severity === "warning" ? 4 : 0;
  return (
    <svg className="tx-mark" viewBox="0 0 32 32" width={size} height={size} style={{ ["--c" as string]: color ?? SEVERITY[severity].color }} role="img" aria-label={SEVERITY[severity].label}>
      <path className="s" d={SHAPE[severity]} />
      {type && <path className="g" d={PATHS[ALERT_GLYPH[type] ?? "other"]} transform={`translate(9 ${9 + dy}) scale(.583)`} />}
    </svg>
  );
}

export const AlertMark = ({ alert, size }: { alert: AlertItem; size?: number }) => (
  <ThreatMark severity={severityOf(alert.risk)} type={alert.type} color={colorOf(alert)} size={size} />
);

/** 场景内态势图例：同时是优先队列入口（点击定位该等级最紧急事件） */
export function ThreatLegend({ alerts, onPick }: { alerts: AlertItem[]; onPick: (s: Severity) => void }) {
  const s = airfieldState(alerts);
  return (
    <div className="ck-threats" aria-label="空间告警态势">
      {s.open === 0 ? (
        <span className="calm">NORMAL · 当前无未闭环告警</span>
      ) : (
        (["critical", "warning", "notice"] as const).map((k) => (
          <button type="button" key={k} disabled={!s[k]} onClick={() => onPick(k)} title={`定位最紧急的${SEVERITY[k].label}告警`}>
            <ThreatMark severity={k} size={14} />
            {SEVERITY[k].label}
            <b>{s[k]}</b>
          </button>
        ))
      )}
      <span className="rule">
        <i className="open" />
        待确认 <b>{s.pending}</b>
      </span>
      <span className="rule">
        <i />
        已受理 <b>{s.handled}</b>
      </span>
      <em>事件数据 SIMULATED</em>
    </div>
  );
}

const PHASES = ["pending", "ack", "responding", "resolved"] as const;

/** 态势矩阵：行 = 风险等级，列 = 处置状态；两个维度分别计数 */
export function StateMatrix({ alerts }: { alerts: AlertItem[] }) {
  return (
    <table className="ck-matrix">
      <caption>告警状态矩阵：风险等级 × 处置状态</caption>
      <thead>
        <tr>
          <th scope="col">等级</th>
          {PHASES.map((p) => (
            <th scope="col" key={p}>{PHASE_LABEL[p]}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(["critical", "warning", "notice"] as const).map((k) => (
          <tr key={k} style={{ ["--c" as string]: SEVERITY[k].color }}>
            <th scope="row">
              <ThreatMark severity={k} size={11} />
              {SEVERITY[k].label}
            </th>
            {PHASES.map((p) => {
              const n = alerts.filter((a) => severityOf(a.risk) === k && phaseOf(a) === p).length;
              return (
                <td key={p} className={n ? (p === "resolved" ? "done" : p === "pending" ? "hot" : "on") : ""}>
                  {n}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
