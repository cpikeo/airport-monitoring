import { Pause, Play } from "lucide-react";
import type { AlertItem } from "../../data/mock";
import { severityOf } from "../engine/threat/state";
import { RISK_COLOR, WINDOW_MS, hm, parseTime } from "../model";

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
        {playing ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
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
              data-sev={severityOf(a.risk)}
              className={`ck-marker ${selectedId === a.id ? "is-on" : ""}`}
              style={{
                left: `${pos(t)}%`,
                height: a.risk === "high" ? 24 : a.risk === "mid" ? 17 : 11,
                color: a.closed ? "#66758a" : RISK_COLOR[a.risk],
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
        <i />
        实时
      </button>
    </div>
  );
}
