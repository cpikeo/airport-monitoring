import { useState } from "react";
import { Check, Crosshair, LocateFixed, Route, Search } from "lucide-react";
import { alertTimeline, type AlertItem } from "../../data/mock";
import { useApp } from "../../store";
import { CATEGORY_LABELS, INITIAL_TARGETS } from "../data/baoshanAirport";
import { RISK_COLOR, RISK_TEXT, STEPS, disposalActions, schematicToGeo, sortByUrgency, stepIndex } from "../model";
import type { AirportTarget, TargetCategory } from "../types";
import { formatCoord, interpolateWaypoints } from "../utils/geospatial";

export type RightTab = "alerts" | "targets" | "records";
export type AlertFilter = "open" | "all" | "air" | "ground" | `type:${string}`;

const FILTERS: [AlertFilter, string][] = [
  ["open", "未闭环"],
  ["all", "全部"],
  ["air", "空中"],
  ["ground", "地面"],
];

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
    <section className="ck-panel ck-right">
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
        <AlertsTab alerts={alerts} filter={filter} onFilter={onFilter} selected={selected} onSelect={onSelectAlert} />
      )}
      {tab === "targets" && (
        <TargetsTab
          targetId={targetId}
          onSelect={onSelectTarget}
          trajMinute={trajMinute}
          following={following}
          onFollow={onFollow}
          onTrajectory={onTrajectory}
        />
      )}
      {tab === "records" && <RecordsTab onSelect={onSelectAlert} />}
    </section>
  );
}

function AlertsTab({
  alerts,
  filter,
  onFilter,
  selected,
  onSelect,
}: {
  alerts: AlertItem[];
  filter: AlertFilter;
  onFilter: (f: AlertFilter) => void;
  selected: AlertItem | null;
  onSelect: (a: AlertItem) => void;
}) {
  const list = sortByUrgency(alerts).filter((a) =>
    filter === "all"
      ? true
      : filter === "open"
        ? !a.closed
        : filter.startsWith("type:")
          ? a.type === filter.slice(5)
          : a.kind === filter,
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
        <span>{list.length} 条</span>
      </div>
      <div className="ck-scroll ck-alerts">
        {list.map((a) => (
          <button
            type="button"
            key={a.id}
            className={`ck-alert ${selected?.id === a.id ? "is-on" : ""} ${a.closed ? "is-closed" : ""}`}
            style={{ ["--c" as string]: a.closed ? "#5d7496" : RISK_COLOR[a.risk] }}
            onClick={() => onSelect(a)}
          >
            <span className="ck-alert-risk">{RISK_TEXT[a.risk]}</span>
            <span className="ck-alert-main">
              <b>{a.title}</b>
              <small>{a.area}</small>
            </span>
            <span className="ck-alert-meta">
              <b>{a.time.slice(11, 16)}</b>
              <small>{a.status}</small>
            </span>
          </button>
        ))}
        {!list.length && <div className="ck-empty">当前筛选下暂无告警</div>}
      </div>
      {selected && <AlertDetail a={selected} />}
    </>
  );
}

function AlertDetail({ a }: { a: AlertItem }) {
  const { updateAlert, toast } = useApp();
  const step = stepIndex(a);
  const geo = schematicToGeo(a.pos);
  const last = alertTimeline(a).at(-1)!;
  return (
    <div className="ck-detail" key={a.id} style={{ ["--c" as string]: a.closed ? "#3ee6a8" : RISK_COLOR[a.risk] }}>
      <div className="ck-detail-head">
        <h3>{a.title}</h3>
        <code>{a.id}</code>
      </div>
      <p>{a.desc}</p>
      <dl>
        <div>
          <dt>目标</dt>
          <dd>{a.target}</dd>
        </div>
        <div>
          <dt>高度</dt>
          <dd>{a.altitude ? `${a.altitude} m` : "地面"}</dd>
        </div>
        <div>
          <dt>来源</dt>
          <dd>{a.sourceCode}</dd>
        </div>
        <div>
          <dt>负责人</dt>
          <dd>{a.owner}</dd>
        </div>
        <div className="wide">
          <dt>坐标</dt>
          <dd>{formatCoord(geo.lon, geo.lat)}</dd>
        </div>
      </dl>
      <ol className="ck-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step || a.closed ? "done" : i === step ? "now" : ""}>
            <i>{i < step || a.closed ? <Check size={11} strokeWidth={3} /> : i + 1}</i>
            {s}
          </li>
        ))}
      </ol>
      <div className="ck-last">
        {last.time.slice(11, 16)} · {last.text}
      </div>
      <div className="ck-actions">
        {disposalActions(a).map((x) => (
          <button
            type="button"
            key={x.label}
            className={x.tone}
            onClick={() => {
              updateAlert(a.id, x.patch, { action: x.action, object: a.id });
              toast(x.msg(a.id));
            }}
          >
            {x.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TargetsTab({
  targetId,
  onSelect,
  trajMinute,
  following,
  onFollow,
  onTrajectory,
}: {
  targetId: string;
  onSelect: (id: string) => void;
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
  const list = INITIAL_TARGETS.filter(
    (x) => (!cat || x.category === cat) && (!query || `${x.callsign}${x.name}${x.zone}`.toLowerCase().includes(query)),
  );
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
      <div className="ck-scroll ck-alerts">
        {list.map((x) => (
          <button
            type="button"
            key={x.id}
            className={`ck-alert ${x.id === t.id ? "is-on" : ""}`}
            style={{ ["--c" as string]: RISK_COLOR[x.risk === "medium" ? "mid" : x.risk] }}
            onClick={() => onSelect(x.id)}
          >
            <span className="ck-alert-risk">{CATEGORY_LABELS[x.category].slice(0, 1)}</span>
            <span className="ck-alert-main">
              <b>{x.callsign}</b>
              <small>{x.name}</small>
            </span>
            <span className="ck-alert-meta">
              <b>{x.altitudeLabel}</b>
              <small>{x.status}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="ck-detail" style={{ ["--c" as string]: "#4cc9ff" }}>
        <div className="ck-detail-head">
          <h3>{t.callsign}</h3>
          <code>模拟轨迹</code>
        </div>
        <p>{t.description}</p>
        <dl>
          <div>
            <dt>实时高度</dt>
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
          <div>
            <dt>传感器</dt>
            <dd>{t.source}</dd>
          </div>
          <div className="wide">
            <dt>坐标</dt>
            <dd>{formatCoord(live.geo.lon, live.geo.lat)}</dd>
          </div>
        </dl>
        <div className="ck-actions">
          <button type="button" className="ghost" onClick={() => onSelect(t.id)}>
            <LocateFixed size={14} />
            定位
          </button>
          <button type="button" className="ghost" onClick={onTrajectory}>
            <Route size={14} />
            轨迹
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
        <span style={{ marginLeft: 0 }}>与后台「系统日志」实时同步</span>
        <a href="#/logs">全部日志 →</a>
      </div>
      <div className="ck-scroll ck-logs">
        {logs.map((l) => {
          const a = alerts.find((x) => x.id === l.object);
          return (
            <button type="button" key={l.id} disabled={!a} onClick={() => a && onSelect(a)} className={l.result === "失败" ? "fail" : ""}>
              <time>{l.time.slice(11, 16)}</time>
              <span>
                <b>{l.action}</b>
                <small>
                  {l.user} · {l.object}
                </small>
              </span>
              <em>{l.type}</em>
            </button>
          );
        })}
      </div>
    </>
  );
}
