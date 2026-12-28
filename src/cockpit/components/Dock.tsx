import { Pause, Play, Radio } from "lucide-react";
import type { AlertItem } from "../../data/mock";
import { useApp } from "../../store";
import { RISK_COLOR, WINDOW_MS, hm, parseTime } from "../model";

/** 空地资源总览：全部取自后台业务台账，点击直达对应管理页 */
export function ResourceStrip() {
  const { data } = useApp();
  const occupying = data.runway.filter((r) => r.status !== "已离开");
  const illegal = occupying.filter((r) => r.status !== "进行中").length;
  const items = [
    {
      href: "#/runway",
      label: "跑道侵入态势",
      value: occupying.length,
      total: "占用",
      note: illegal ? `${illegal} 项异常` : "授权作业",
      bad: illegal > 0,
    },
    {
      href: "#/vehicles",
      label: "场务车辆",
      value: data.vehicles.filter((v) => v.status !== "离线").length,
      total: `/${data.vehicles.length}`,
      note: `${data.vehicles.filter((v) => v.status === "告警").length} 告警`,
      bad: data.vehicles.some((v) => v.status === "告警"),
    },
    {
      href: "#/personnel",
      label: "在岗人员",
      value: data.persons.filter((p) => p.status === "在岗").length,
      total: `/${data.persons.length}`,
      note: `${data.persons.filter((p) => p.status === "授权到期").length} 授权到期`,
      bad: data.persons.some((p) => p.status === "授权到期"),
    },
    {
      href: "#/terminals",
      label: "车载终端",
      value: data.terminals.filter((t) => t.status === "在线").length,
      total: `/${data.terminals.length}`,
      note: `${data.terminals.filter((t) => t.status === "异常").length} 异常`,
      bad: data.terminals.some((t) => t.status === "异常"),
    },
    {
      href: "#/patrol",
      label: "场务巡检",
      value: data.patrol.filter((p) => p.status === "已完成").length,
      total: `/${data.patrol.length}`,
      note: `${data.patrol.filter((p) => p.status === "执行中").length} 执行中`,
      bad: false,
    },
    {
      href: "#/auth-plans",
      label: "生效授权",
      value: data.authPlans.filter((p) => p.status === "生效中").length,
      total: "项",
      note: `${data.authPlans.filter((p) => p.status === "待生效").length} 待生效`,
      bad: false,
    },
  ];
  return (
    <nav className="ck-strip" aria-label="空地资源总览">
      {items.map((i) => (
        <a key={i.label} href={i.href}>
          <span>{i.label}</span>
          <b>
            {i.value}
            <em>{i.total}</em>
          </b>
          <small className={i.bad ? "bad" : ""}>{i.note}</small>
        </a>
      ))}
    </nav>
  );
}

export function Timeline({
  start,
  nowMs,
  cursor,
  playing,
  speed,
  alerts,
  selectedId,
  onPlay,
  onLive,
  onScrub,
  onSpeed,
  onMarker,
}: {
  start: number;
  nowMs: number;
  cursor: number | null;
  playing: boolean;
  speed: number;
  alerts: AlertItem[];
  selectedId: string | null;
  onPlay: () => void;
  onLive: () => void;
  onScrub: (ms: number) => void;
  onSpeed: () => void;
  onMarker: (a: AlertItem) => void;
}) {
  const pos = (ms: number) => Math.max(0, Math.min(100, ((ms - start) / WINDOW_MS) * 100));
  const at = cursor ?? nowMs;
  return (
    <div className="ck-timeline">
      <button type="button" className="ck-play" onClick={onPlay} aria-label={playing ? "暂停回放" : "开始回放"}>
        {playing ? <Pause size={17} /> : <Play size={17} style={{ marginLeft: 2 }} />}
      </button>
      <div className="ck-time-read">
        <b data-testid="sim-clock">{hm(at)}</b>
        <small>{cursor === null ? "实时" : "回放中"}</small>
      </div>
      <div className="ck-track">
        <div className="ck-rail">
          <i style={{ width: `${pos(at)}%` }} />
        </div>
        {alerts.map((a) => {
          const t = parseTime(a.time);
          if (t < start || t > start + WINDOW_MS) return null;
          return (
            <button
              type="button"
              key={a.id}
              className={`ck-marker ${selectedId === a.id ? "is-on" : ""}`}
              style={{
                left: `${pos(t)}%`,
                height: a.risk === "high" ? 24 : a.risk === "mid" ? 17 : 11,
                color: a.closed ? "#5d7496" : RISK_COLOR[a.risk],
                opacity: t > at ? 0.3 : 1,
              }}
              onClick={() => onMarker(a)}
              title={`${a.time.slice(11, 16)} ${a.title} · ${a.status}`}
              aria-label={`定位告警 ${a.title} ${a.time.slice(11, 16)}`}
            />
          );
        })}
        <span className="ck-cursor" style={{ left: `${pos(at)}%` }} />
        <input
          type="range"
          min={start}
          max={start + WINDOW_MS}
          step={30000}
          value={at}
          onChange={(e) => onScrub(Number(e.target.value))}
          aria-label="态势回放时间轴"
        />
        <div className="ck-ticks">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>{hm(start + i * 3600_000)}</span>
          ))}
        </div>
      </div>
      <button type="button" className="ck-speed" onClick={onSpeed} aria-label={`回放倍速 ${speed}x`}>
        {speed}×
      </button>
      <button type="button" className={`ck-live ${cursor === null ? "is-on" : ""}`} onClick={onLive}>
        <Radio size={14} />
        实时
      </button>
    </div>
  );
}
