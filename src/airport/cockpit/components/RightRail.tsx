import { useState } from "react";
import { Crosshair, Link2, LocateFixed, Route, Search } from "lucide-react";
import { alertTimeline, type AlertItem } from "../../data/mock";
import { useApp } from "../../store";
import { AccessCard } from "./AccessCard";
import { FormDialog, type DialogSpec } from "../../components/forms";
import { disposeDialog } from "../../views/Alerts";
import { CATEGORY_LABELS, INITIAL_TARGETS } from "../data/baoshanAirport";
import { RISK_COLOR, RISK_TEXT, STEPS, disposalActions, nearestTarget, nearbyAlerts, schematicToGeo, sortByUrgency, stepIndex } from "../model";
import type { AirportTarget, TargetCategory } from "../types";
import { formatCoord, interpolateWaypoints } from "../utils/geospatial";
import { chainage, lateral, HALF_RUNWAY } from "../datum";
import type { Glyph } from "../engine/sprites";
import { Emblem } from "./Glyph";
import { AlertMark } from "./ThreatMark";
import { PHASE_LABEL, SEVERITY, phaseOf, severityOf } from "../engine/threat/state";
import { alertDatum } from "./AirspaceSection";

export type RightTab = "alerts" | "targets" | "records";
export type AlertFilter = "open" | "all" | "done" | "false" | `type:${string}`;

const FILTERS: [AlertFilter, string][] = [
  ["all", "全部"],
  ["open", "未处置"],
  ["done", "已处置"],
  ["false", "误报"],
];

const CATEGORY_GLYPH: Record<TargetCategory, Glyph> = { bird: "bird", uav: "drone", aircraft: "aircraft", vehicle: "vehicle", personnel: "person", other: "other" };

/** 跑道位置指示：沿跑道里程与东西侧距，俯视示意（上为西） */
function RunwayLocator({ along, west }: { along: number; west: number }) {
  const x = 26 + Math.min(1.12, Math.max(-0.12, (along + HALF_RUNWAY) / (2 * HALF_RUNWAY))) * 248;
  const y = 19 - Math.max(-600, Math.min(600, west)) / 40;
  return (
    <svg className="ck-locator" viewBox="0 0 300 38" role="img" aria-label={`跑道位置 ${chainage(along)}，侧距 ${lateral(west)}`}>
      <rect x="26" y="16.5" width="248" height="5" />
      {[0.25, 0.5, 0.75].map((k) => (
        <line key={k} x1={26 + k * 248} x2={26 + k * 248} y1="14" y2="24" />
      ))}
      <text x="0" y="22.5">01</text>
      <text x="300" y="22.5" textAnchor="end">19</text>
      <line className="lead" x1={x} x2={x} y1="19" y2={y} />
      <path d={`M${x} ${y - 5}l5 5-5 5-5-5z`} />
    </svg>
  );
}

const targetRisk = (t: AirportTarget) => (t.risk === "high" ? "var(--bad)" : t.risk === "medium" ? "var(--warn)" : "#a3b0c0");

export function RightRail({
  alerts,
  tab,
  onTab,
  filter,
  onFilter,
  selected,
  onSelectAlert,
  targetId,
  onSelectTarget,
  trajMinute,
  following,
  onFollow,
  onTrajectory,
}: {
  alerts: AlertItem[];
  tab: RightTab;
  onTab: (t: RightTab) => void;
  filter: AlertFilter;
  onFilter: (f: AlertFilter) => void;
  selected: AlertItem | null;
  onSelectAlert: (a: AlertItem) => void;
  targetId: string;
  onSelectTarget: (id: string) => void;
  trajMinute: number;
  following: boolean;
  onFollow: () => void;
  onTrajectory: () => void;
}) {
  const open = alerts.filter((a) => !a.closed).length;
  return (
    <>
      <div className="ck-tabs" role="tablist">
        {(
          [
            ["alerts", "实时告警", open],
            ["targets", "目标追踪", INITIAL_TARGETS.length],
            ["records", "处置记录", null],
          ] as const
        ).map(([k, label, n]) => (
          <button type="button" role="tab" aria-selected={tab === k} key={k} onClick={() => onTab(k)}>
            {label}
            {n !== null && <em>{n}</em>}
          </button>
        ))}
      </div>
      {tab === "alerts" && (
        <AlertsTab alerts={alerts} filter={filter} onFilter={onFilter} selected={selected} onSelect={onSelectAlert} trajMinute={trajMinute} onTarget={onSelectTarget} />
      )}
      {tab === "targets" && (
        <TargetsTab
          alerts={alerts}
          targetId={targetId}
          onSelect={onSelectTarget}
          onAlert={onSelectAlert}
          trajMinute={trajMinute}
          following={following}
          onFollow={onFollow}
          onTrajectory={onTrajectory}
        />
      )}
      {tab === "records" && <RecordsTab onSelect={onSelectAlert} />}
    </>
  );
}

function AlertsTab({
  alerts,
  filter,
  onFilter,
  selected,
  onSelect,
  trajMinute,
  onTarget,
}: {
  alerts: AlertItem[];
  filter: AlertFilter;
  onFilter: (f: AlertFilter) => void;
  selected: AlertItem | null;
  onSelect: (a: AlertItem) => void;
  trajMinute: number;
  onTarget: (id: string) => void;
}) {
  const list = sortByUrgency(alerts).filter((a) =>
    filter === "all" ? true : filter === "open" ? !a.closed : filter === "done" ? a.status === "已关闭" : filter === "false" ? a.status === "误报" : a.type === filter.slice(5),
  );
  return (
    <>
      <div className="ck-chips">
        {FILTERS.map(([k, label]) => (
          <button type="button" key={k} className={filter === k ? "is-on" : ""} onClick={() => onFilter(k)}>
            {label}
          </button>
        ))}
        {filter.startsWith("type:") && (
          <button type="button" className="is-on" onClick={() => onFilter("open")}>
            按类型 ×
          </button>
        )}
        <span>{list.length} 条 · 按紧急度</span>
      </div>
      <div className="ck-scroll ck-list">
        {list.map((a) => (
          <button
            type="button"
            key={a.id}
            className={`ck-item ${selected?.id === a.id ? "is-on" : ""} ${a.closed ? "is-closed" : ""}`}
            style={{ ["--c" as string]: a.closed ? "#66758a" : RISK_COLOR[a.risk] }}
            onClick={() => onSelect(a)}
          >
            <AlertMark alert={a} size={28} />
            <span>
              <b>{a.title}</b>
              <small>
                <em>{RISK_TEXT[a.risk]}</em>
                {chainage(alertDatum(a).along)} · {a.area}
              </small>
            </span>
            <span className="meta">
              <b>{a.time.slice(11, 16)}</b>
              <small>{a.status}</small>
            </span>
          </button>
        ))}
        {!list.length && <div className="ck-empty">当前筛选下暂无告警</div>}
      </div>
      {selected && <AlertDetail a={selected} trajMinute={trajMinute} onTarget={onTarget} />}
    </>
  );
}

function AlertDetail({ a, trajMinute, onTarget }: { a: AlertItem; trajMinute: number; onTarget: (id: string) => void }) {
  const { updateAlert, op, has } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const step = stepIndex(a);
  const geo = schematicToGeo(a.pos);
  const near = nearestTarget(a, trajMinute);
  const at = alertDatum(a);
  return (
    <div className="ck-detail" key={a.id} style={{ ["--c" as string]: a.closed ? "#72b49a" : RISK_COLOR[a.risk] }}>
      <div className="ck-kicker">
        <b>{a.closed ? "已解除 · 已闭环" : `${SEVERITY[severityOf(a.risk)].code} ${RISK_TEXT[a.risk]}风险 · ${a.status}`}</b>
        <code>{a.id}</code>
      </div>
      <h3>{a.title}</h3>
      <p>{a.desc}</p>
      <ul className="ck-trust" aria-label="空间状态与数据可信度">
        <li><small>瞄点状态</small>{PHASE_LABEL[phaseOf(a)]}</li>
        <li><small>事件</small>SIMULATED</li>
        <li><small>坐标</small>PROVISIONAL</li>
        <li className={a.kind === "air" && !a.altitude ? "miss" : ""}><small>高度</small>{a.altitude ? "台账值" : a.kind === "air" ? "MISSING" : "贴地"}</li>
        <li className="miss"><small>影响范围</small>MISSING</li>
      </ul>
      <RunwayLocator along={at.along} west={at.west} />
      <dl>
        <div>
          <dt>目标</dt>
          <dd>{a.target}</dd>
        </div>
        <div>
          <dt>高度</dt>
          <dd>{a.altitude ? `${a.altitude} m` : a.kind === "air" ? "未提供" : "地面"}</dd>
        </div>
        <div>
          <dt>责任人</dt>
          <dd>{a.owner}</dd>
        </div>
        <div className="wide">
          <dt>
            {a.area} · {a.sourceCode}
          </dt>
          <dd className="num" title="由态势示意图坐标换算，待核验">
            {formatCoord(geo.lon, geo.lat)}
          </dd>
        </div>
        <div className="wide">
          <dt>跑道基准</dt>
          <dd className="num">
            {chainage(at.along)} · 侧距 {lateral(at.west)}
          </dd>
        </div>
      </dl>
      <a className="ck-link ck-admin-link" href="#/alerts">
        进入后台告警管理处置
        <small>原有流程 →</small>
      </a>
      {near && (
        <button type="button" className="ck-link" onClick={() => onTarget(near.target.id)}>
          <Link2 size={14} strokeWidth={1.5} />
          邻近目标 <b>{near.target.callsign}</b>
          <small>约 {near.distance} m · 空间推算</small>
        </button>
      )}
      <ol className="ck-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step || a.closed ? "done" : i === step ? "now" : ""}>
            {s}
          </li>
        ))}
      </ol>
      <ul className="ck-events">
        {alertTimeline(a)
          .slice(-2)
          .map((e) => (
            <li key={e.text}>
              <time>{e.time.slice(11, 16)}</time>
              <span>{e.text}</span>
            </li>
          ))}
      </ul>
      <AccessCard a={a} />
      {has("security-operator") ? (
        <div className="ck-actions">
          {!a.closed && disposalActions(a).map((x) => (
            <button type="button" key={x.label} className={x.tone} onClick={() => (x.patch.status === "已关闭" ? setDlg(disposeDialog(a, op, false)) : updateAlert(a.id, x.patch))}>
              {x.label}
            </button>
          ))}
          {!a.closed && (
            <button type="button" className="ghost" onClick={() => setDlg(disposeDialog(a, op, true))}>
              标记误报
            </button>
          )}
        </div>
      ) : (
        <p className="ck-note">当前账号仅可查看；处置需「告警处置」权限。</p>
      )}
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </div>
  );
}

function TargetsTab({
  alerts,
  targetId,
  onSelect,
  onAlert,
  trajMinute,
  following,
  onFollow,
  onTrajectory,
}: {
  alerts: AlertItem[];
  targetId: string;
  onSelect: (id: string) => void;
  onAlert: (a: AlertItem) => void;
  trajMinute: number;
  following: boolean;
  onFollow: () => void;
  onTrajectory: () => void;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<TargetCategory | null>(null);
  const t: AirportTarget = INITIAL_TARGETS.find((x) => x.id === targetId) ?? INITIAL_TARGETS[0];
  const live = interpolateWaypoints(t.waypoints, trajMinute, t.headingDeg);
  const cats = [...new Set(INITIAL_TARGETS.map((x) => x.category))];
  const query = q.trim().toLowerCase();
  const list = INITIAL_TARGETS.filter((x) => (!cat || x.category === cat) && (!query || `${x.callsign}${x.name}${x.zone}`.toLowerCase().includes(query)));
  const related = nearbyAlerts(t, alerts, trajMinute);
  return (
    <>
      <div className="ck-search">
        <Search size={14} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="呼号 / 名称 / 区域" aria-label="搜索目标" />
      </div>
      <div className="ck-chips">
        {cats.map((c) => (
          <button type="button" key={c} className={cat === c ? "is-on" : ""} onClick={() => setCat(cat === c ? null : c)}>
            {CATEGORY_LABELS[c]} {INITIAL_TARGETS.filter((x) => x.category === c).length}
          </button>
        ))}
      </div>
      <div className="ck-scroll ck-list">
        {list.map((x) => (
          <button type="button" key={x.id} className={`ck-item ${x.id === t.id ? "is-on" : ""}`} style={{ ["--c" as string]: targetRisk(x) }} onClick={() => onSelect(x.id)}>
            <Emblem name={CATEGORY_GLYPH[x.category]} color="var(--c)" shape="square" />
            <span>
              <b>{x.callsign}</b>
              <small>{x.name}</small>
            </span>
            <span className="meta">
              <b>{x.altitudeLabel}</b>
              <small>{x.status}</small>
            </span>
          </button>
        ))}
        {!list.length && <div className="ck-empty">没有匹配的目标</div>}
      </div>
      <div className="ck-detail" style={{ ["--c" as string]: targetRisk(t) }}>
        <div className="ck-kicker">
          <b>{CATEGORY_LABELS[t.category]}</b>
          <code>SIMULATED · {t.source}</code>
        </div>
        <h3>{t.callsign}</h3>
        <p>{t.description}</p>
        <dl>
          <div>
            <dt>高度</dt>
            <dd>{Math.round(live.alt)} m</dd>
          </div>
          <div>
            <dt>速度</dt>
            <dd>{Math.round(live.speedMps)} m/s</dd>
          </div>
          <div>
            <dt>航向</dt>
            <dd>{Math.round(live.headingDeg)}°</dd>
          </div>
          <div className="wide">
            <dt>{t.zone}</dt>
            <dd className="num">{formatCoord(live.geo.lon, live.geo.lat)}</dd>
          </div>
        </dl>
        {related.length ? (
          related.slice(0, 2).map(({ alert, distance }) => (
            <button type="button" className="ck-link" key={alert.id} onClick={() => onAlert(alert)}>
              <Link2 size={14} strokeWidth={1.5} />
              {alert.title} · {alert.status}
              <small>约 {distance} m</small>
            </button>
          ))
        ) : (
          <div className="ck-link">
            <small style={{ margin: 0 }}>600 m 范围内暂无未闭环告警</small>
          </div>
        )}
        <div className="ck-actions">
          <button type="button" onClick={() => onSelect(t.id)}>
            <LocateFixed size={14} />
            定位
          </button>
          <button type="button" onClick={onTrajectory}>
            <Route size={14} />
            历史轨迹
          </button>
          <button type="button" className="primary" onClick={onFollow}>
            <Crosshair size={14} />
            {following ? "取消跟随" : "锁定跟随"}
          </button>
        </div>
      </div>
    </>
  );
}

function RecordsTab({ onSelect }: { onSelect: (a: AlertItem) => void }) {
  const { data, alerts } = useApp();
  const logs = data.logs.slice(0, 40);
  return (
    <>
      <div className="ck-chips">
        <span style={{ marginLeft: 0 }}>最近 {logs.length} 条操作与系统记录</span>
        <a href="#/logs">全部日志</a>
      </div>
      <div className="ck-scroll ck-list ck-logs">
        {logs.map((l) => {
          const hit = alerts.find((a) => a.id === l.object);
          return (
            <button type="button" key={l.id} disabled={!hit} className={l.result === "失败" ? "fail" : ""} onClick={() => hit && onSelect(hit)}>
              <time>{l.time.slice(11, 16)}</time>
              <span>
                <b>{l.action}</b>
                <small>{l.object}</small>
              </span>
              <em>{l.user}</em>
            </button>
          );
        })}
      </div>
    </>
  );
}
