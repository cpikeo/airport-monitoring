import React from 'react';
import { AlertTriangle, Plane, ShieldCheck, Sun } from 'lucide-react';
import { SIMULATION_START_HOUR } from '../data/baoshanAirport';
import { formatSimTime } from '../utils/geospatial';

interface TopBarProps {
  simMinute: number;
  activeAlertCount: number;
  deviceOnlinePct: number;
  flightGuaranteePct: number;
  onAlertClick: () => void;
  onBrandClick: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  simMinute,
  activeAlertCount,
  deviceOnlinePct,
  flightGuaranteePct,
  onAlertClick,
  onBrandClick,
}) => {
  const clockStr = formatSimTime(SIMULATION_START_HOUR, simMinute);

  return (
    <header className="titanium-header h-14 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
      {/* Left: Brand Lockup */}
      <button
        type="button"
        onClick={onBrandClick}
        className="flex items-center gap-3 text-left shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 rounded"
        aria-label="重置至保山云瑞机场全景视角"
      >
        <svg
          width="30"
          height="24"
          viewBox="0 0 36 28"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path d="M2 24L18 3L23 11L13 24H2Z" fill="#38bdf8" />
          <path d="M16 24L24 12L34 24H25L21 19L19 24H16Z" fill="#cbd5e1" fillOpacity="0.9" />
          <path d="M6 24H30" stroke="#7dd3fc" strokeWidth="1.2" strokeOpacity="0.6" />
        </svg>
        <div className="leading-tight whitespace-nowrap">
          <div className="font-display text-[15px] font-bold tracking-[0.12em] text-[#eef6ff]">
            BAOSHAN AIRPORT
          </div>
          <div className="text-[10px] tracking-[0.22em] text-[#8cb4d8] uppercase">
            Digital Twin · ZPBS
          </div>
        </div>
      </button>

      {/* Subtle Divider + Subtitle (wide viewports) */}
      <div className="hidden xl:flex items-center gap-4 shrink-0">
        <div className="h-7 w-px bg-sky-200/15" />
        <div className="leading-tight whitespace-nowrap">
          <div className="font-display text-[13px] font-semibold tracking-[0.18em] text-[#d6e6f5]">
            AERONAUTICAL ATLAS
          </div>
          <div className="text-[9px] tracking-[0.24em] text-[#7f95b0]">
            OBSERVE · UNDERSTAND · COMMAND
          </div>
        </div>
      </div>

      {/* Center: Core KPI Triad */}
      <div className="flex items-center gap-4 lg:gap-7 shrink-0">
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <Plane className="w-4 h-4 text-[#38bdf8] shrink-0" aria-hidden="true" />
          <div className="leading-none">
            <div className="text-[10px] text-[#8aa4c2] mb-1">航班保障率</div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono tabular-nums text-[16px] lg:text-[18px] font-semibold text-[#f1f6fc]">
                {flightGuaranteePct.toFixed(1)}%
              </span>
              <span className="hidden sm:inline font-mono tabular-nums text-[10px] text-[#34d399]">
                +0.1%
              </span>
            </div>
          </div>
        </div>

        <div className="h-6 w-px bg-sky-200/15" />

        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <ShieldCheck className="w-4 h-4 text-[#7dd3fc] shrink-0" aria-hidden="true" />
          <div className="leading-none">
            <div className="text-[10px] text-[#8aa4c2] mb-1">设备在线率</div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono tabular-nums text-[16px] lg:text-[18px] font-semibold text-[#f1f6fc]">
                {deviceOnlinePct.toFixed(1)}%
              </span>
              <span className="hidden sm:inline font-mono tabular-nums text-[10px] text-[#34d399]">
                +0.2%
              </span>
            </div>
          </div>
        </div>

        <div className="h-6 w-px bg-sky-200/15" />

        <button
          type="button"
          onClick={onAlertClick}
          className="flex items-center gap-2.5 whitespace-nowrap rounded px-1.5 py-1 hover:bg-red-500/10 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-400"
          aria-label={`查看当前 ${activeAlertCount} 条告警`}
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 ${activeAlertCount > 0 ? 'text-[#ef4444]' : 'text-[#34d399]'}`}
            aria-hidden="true"
          />
          <div className="leading-none text-left">
            <div className="text-[10px] text-[#8aa4c2] mb-1">当前告警</div>
            <div className="font-mono tabular-nums text-[16px] lg:text-[18px] font-semibold text-[#fca5a5]">
              {activeAlertCount}
            </div>
          </div>
        </button>
      </div>

      {/* Right: Date, Simulation Clock & Weather */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="text-right leading-tight whitespace-nowrap">
          <div className="text-[10px] text-[#8aa4c2] tracking-wide">2026-12-24 周四</div>
          <div
            className="font-mono tabular-nums text-[16px] font-semibold text-[#f1f6fc] tracking-wider"
            data-testid="sim-clock"
          >
            {clockStr}
          </div>
        </div>
        <div className="hidden md:flex items-center gap-2 pl-3 border-l border-sky-200/15 whitespace-nowrap">
          <Sun className="w-5 h-5 text-[#f59e0b]" aria-hidden="true" />
          <div className="leading-tight">
            <div className="font-mono tabular-nums text-[13px] font-medium text-[#e6eef8]">
              18°C
            </div>
            <div className="text-[10px] text-[#8aa4c2]">晴 · 4.2m/s</div>
          </div>
        </div>
      </div>
    </header>
  );
};
