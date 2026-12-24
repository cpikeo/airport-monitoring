"use client";

import { useMemo } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useApp } from "@/store";
import { parseLocal } from "@/spatial/sim";
import { actions, useCmd } from "./store";
import { REPLAY_SPAN_MS, bizNowMs } from "./useFeed";
import { fmtFull, fmtHMS } from "./format";
import { cn } from "@/utils/cn";

const riskColor = (r: string) => (r === "high" ? "var(--cc-red)" : r === "mid" ? "var(--cc-amber)" : "var(--cc-ice)");

export function Timeline() {
  const { alerts, now } = useApp();
  const mode = useCmd((s) => s.timeMode);
  const replayT = useCmd((s) => s.replayT);
  const playing = useCmd((s) => s.playing);
  const speed = useCmd((s) => s.speed);
  const end = bizNowMs(now);
  const start = end - REPLAY_SPAN_MS;
  const t = mode === "live" ? end : Math.min(Math.max(replayT, start), end);
  const events = useMemo(() => alerts.map((a) => ({ a, t: parseLocal(a.time) })).filter((e) => e.t >= start && e.t <= end).sort((x, y) => x.t - y.t), [alerts, start, end]);
  const jump = (dir: 1 | -1) => {
    const cand = dir === 1 ? events.find((e) => e.t > t + 500) : [...events].reverse().find((e) => e.t < t - 500);
    if (cand) { actions.enterReplay(cand.t); actions.selectAlert(cand.a.id, false); }
  };
  const pct = (x: number) => `${((x - start) / REPLAY_SPAN_MS) * 100}%`;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <footer className="col-span-3 flex min-w-0 items-center gap-4 overflow-hidden border-t border-[var(--cc-line)] bg-[var(--cc-navy)] px-3">
      <div className="flex shrink-0 items-center gap-1.5">
        <button className="cc-btn" aria-pressed={mode === "live"} onClick={actions.goLive} title="回到实时（演示时钟）"><span className={cn("cc-dot", mode === "live" && "!bg-[var(--cc-ok)]")} />实时</button>
        <button className="cc-btn !px-2" onClick={() => jump(-1)} title="上一个告警事件" aria-label="上一个事件"><SkipBack size={15} strokeWidth={1.75} /></button>
        <button className="cc-btn !px-2.5" onClick={() => (mode === "live" ? actions.enterReplay(Math.max(start, end - 600000)) : actions.play(!playing))} aria-label={playing ? "暂停" : "播放"} title={playing ? "暂停" : mode === "live" ? "从 10 分钟前开始回放" : "从当前回放时间播放"}>
          {playing ? <Pause size={15} strokeWidth={1.75} /> : <Play size={15} strokeWidth={1.75} />}
        </button>
        <button className="cc-btn !px-2" onClick={() => jump(1)} title="下一个告警事件" aria-label="下一个事件"><SkipForward size={15} strokeWidth={1.75} /></button>
        <div className="ml-1 flex" role="group" aria-label="回放速度">
          {[1, 4, 16, 60].map((v) => <button key={v} className="cc-btn !rounded-none !px-2 first:!rounded-l-[6px] last:!rounded-r-[6px]" data-active={speed === v} aria-pressed={speed === v} onClick={() => actions.setSpeed(v)}>{v}×</button>)}
        </div>
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-[2px] h-3">
          {events.map(({ a, t: et }) => (
            <span key={a.id} className="absolute top-0 h-3 w-[3px] -translate-x-1/2 rounded-sm" title={`${a.title} · ${a.time.slice(11)}`} style={{ left: pct(et), background: riskColor(a.risk), opacity: a.closed ? 0.4 : 0.95 }} />
          ))}
        </div>
        <input type="range" className="cc-range mt-3" min={start} max={end} step={1000} value={t} aria-label="时间轴" onChange={(e) => actions.scrub(Number(e.target.value))} />
        <div className="relative h-3 text-[10.5px] text-[var(--cc-mute)]">
          {ticks.map((k, i) => <span key={k} className="cc-num absolute whitespace-nowrap" style={{ left: `${k * 100}%`, transform: i === 0 ? "none" : i === ticks.length - 1 ? "translateX(-100%)" : "translateX(-50%)" }}>{fmtHMS(start + REPLAY_SPAN_MS * k)}</span>)}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end leading-tight">
        <span className={cn("cc-num text-[13px]", mode === "replay" ? "text-[var(--cc-amber)]" : "text-[var(--cc-soft)]")}>{mode === "live" ? "LIVE 演示时钟" : "回放"} {fmtHMS(t)}</span>
        <span className="cc-lbl text-[10.5px] text-[var(--cc-dim)]" title={fmtFull(t)}>近 6 h · 告警事件 {events.length}</span>
      </div>
    </footer>
  );
}
