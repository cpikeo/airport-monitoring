import React from 'react';
import { AlertTriangle, Pause, Play, Repeat } from 'lucide-react';
import { SIMULATION_DURATION_MIN, SIMULATION_START_HOUR } from '../data/baoshanAirport';
import type { AlertItem } from '../types/airport';
import { formatSimTime } from '../utils/geospatial';

interface TimelineBarProps {
  simMinute: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  alerts: AlertItem[];
  onTogglePlay: () => void;
  onScrub: (minute: number) => void;
  onCycleSpeed: () => void;
  onToggleLoop: () => void;
  onClickMarker: (alert: AlertItem) => void;
}

const TICK_LABELS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00'];

export const TimelineBar: React.FC<TimelineBarProps> = ({
  simMinute,
  playing,
  speed,
  loop,
  alerts,
  onTogglePlay,
  onScrub,
  onCycleSpeed,
  onToggleLoop,
  onClickMarker,
}) => {
  const pct = Math.max(0, Math.min(100, (simMinute / SIMULATION_DURATION_MIN) * 100));
  const nearestAlert = alerts.reduce<AlertItem | null>((best, a) => {
    if (!best) return a;
    return Math.abs(a.minute - simMinute) < Math.abs(best.minute - simMinute) ? a : best;
  }, null);

  return (
    <div className="titanium-panel rounded-lg px-3.5 py-2 flex items-center gap-3 shrink-0 z-20 relative">
      {/* Floating current event marker pill right above scrubber */}
      {nearestAlert && Math.abs(nearestAlert.minute - simMinute) < 18 && (
        <button
          type="button"
          onClick={() => onClickMarker(nearestAlert)}
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#07111e]/95 border border-red-400/55 text-[10px] text-[#fecaca] shadow-lg absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap hover:border-red-300 transition-colors"
        >
          <AlertTriangle className="w-3 h-3 text-[#ef4444]" aria-hidden="true" />
          <span className="font-mono tabular-nums text-[#f1f6fc]">
            {formatSimTime(SIMULATION_START_HOUR, simMinute)}
          </span>
          <span>{nearestAlert.title}</span>
        </button>
      )}

      {/* Play / Pause Button */}
      <button
        type="button"
        onClick={onTogglePlay}
        className="w-9 h-9 rounded-full bg-[#0ea5e9]/20 border border-sky-400/55 text-[#e0f2fe] flex items-center justify-center hover:bg-[#0ea5e9]/35 transition-colors shrink-0"
        aria-label={playing ? '暂停态势回放' : '开始态势回放'}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      {/* Scrubber Track & Incident Markers */}
      <div className="flex-1 min-w-0 pt-1">
        <div className="relative h-5 flex items-center">
          {/* Progress highlight bar */}
          <div className="absolute inset-x-0 h-[3px] rounded-full bg-slate-700/60 pointer-events-none">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0ea5e9] to-[#7dd3fc]"
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Clickable event pins */}
          {alerts.map((alert) => {
            const left = (alert.minute / SIMULATION_DURATION_MIN) * 100;
            const color =
              alert.risk === 'high'
                ? 'bg-[#ef4444] ring-red-400/40'
                : alert.risk === 'medium'
                ? 'bg-[#f59e0b] ring-amber-400/40'
                : 'bg-[#38bdf8] ring-sky-400/40';
            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => onClickMarker(alert)}
                title={`${alert.timestamp} ${alert.title}`}
                aria-label={`跳转至事件 ${alert.title} (${alert.timestamp})`}
                className={`w-2.5 h-2.5 rounded-full absolute -translate-x-1/2 z-10 ring-2 hover:scale-125 transition-transform ${color}`}
                style={{ left: `${left}%` }}
              />
            );
          })}

          <input
            type="range"
            min={0}
            max={SIMULATION_DURATION_MIN}
            step={0.2}
            value={simMinute}
            onChange={(e) => onScrub(Number(e.target.value))}
            aria-label="态势回放时间轴"
            className="aerospace-range relative z-20 w-full h-5 opacity-90"
          />
        </div>

        {/* Tick labels */}
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7f95b0] mt-0.5">
          {TICK_LABELS.map((lbl) => (
            <span key={lbl}>{lbl}</span>
          ))}
        </div>
      </div>

      {/* Speed & Loop */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onCycleSpeed}
          className="px-2.5 py-1.5 rounded bg-slate-900/70 border border-sky-200/18 font-mono tabular-nums text-[11px] text-[#dbeafe] hover:border-sky-400/55 transition-colors"
          aria-label={`切换回放速度，当前 ${speed}x`}
        >
          {speed}x
        </button>
        <button
          type="button"
          onClick={onToggleLoop}
          className={`p-1.5 rounded border transition-colors ${
            loop
              ? 'bg-[#0ea5e9]/20 border-sky-400/55 text-[#7dd3fc]'
              : 'bg-slate-900/70 border-sky-200/18 text-[#7f95b0] hover:text-[#d6e6f5]'
          }`}
          aria-label={loop ? '关闭循环回放' : '开启循环回放'}
        >
          <Repeat className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
