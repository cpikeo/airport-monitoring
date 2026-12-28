import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export function Panel({
  title,
  en,
  extra,
  children,
  className = "",
  style,
}: {
  title: string;
  en: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <section className={`ck-panel ${className}`} style={style}>
      <header className="ck-panel-head">
        <h2>{title}</h2>
        <span className="ck-en">{en}</span>
        <div className="ck-panel-extra">{extra}</div>
      </header>
      {children}
    </section>
  );
}

/** 数值变化时平滑滚动 */
export function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 700);
      const v = origin + (value - origin) * (1 - Math.pow(1 - p, 3));
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown.toFixed(digits)}</>;
}

/** 态势指数仪表：刻度环 + 进度弧 */
export function Gauge({ score, color }: { score: number; color: string }) {
  const R = 66;
  const SWEEP = 270;
  const C = 2 * Math.PI * R;
  const arc = (SWEEP / 360) * C;
  return (
    <svg viewBox="0 0 168 168" className="ck-gauge" role="img" aria-label={`安全态势指数 ${score}`}>
      <g transform="translate(84 84)">
        {Array.from({ length: 46 }, (_, i) => {
          const a = ((135 + i * 6) * Math.PI) / 180;
          const on = i / 45 <= score / 100;
          return (
            <line
              key={i}
              x1={Math.cos(a) * 75}
              y1={Math.sin(a) * 75}
              x2={Math.cos(a) * (i % 5 === 0 ? 82 : 79)}
              y2={Math.sin(a) * (i % 5 === 0 ? 82 : 79)}
              stroke={on ? color : "#27405f"}
              strokeWidth="1.4"
            />
          );
        })}
        <circle className="ck-spin" r="52" fill="none" stroke="#4cc9ff" strokeOpacity="0.28" strokeDasharray="2 7" />
        <g transform="rotate(135)">
          <circle r={R} fill="none" stroke="#15263f" strokeWidth="7" strokeDasharray={`${arc} ${C}`} />
          <circle
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeDasharray={`${(arc * score) / 100} ${C}`}
            style={{ transition: "stroke-dasharray .8s cubic-bezier(.2,.8,.2,1)", filter: `drop-shadow(0 0 6px ${color})` }}
          />
        </g>
      </g>
      <text x="84" y="96" textAnchor="middle" className="ck-gauge-num">
        {score}
      </text>
      <text x="84" y="118" textAnchor="middle" className="ck-gauge-cap">
        态势指数
      </text>
    </svg>
  );
}

export function TrendBars({ data, now }: { data: { h: string; high: number; mid: number; low: number }[]; now: number }) {
  const max = Math.max(4, ...data.map((d) => d.high + d.mid + d.low));
  const W = 336;
  const H = 96;
  const step = W / 24;
  return (
    <svg viewBox={`0 0 ${W} ${H + 16}`} className="ck-chart" role="img" aria-label="24 小时告警趋势">
      {[0.33, 0.66, 1].map((g) => (
        <line key={g} x1="0" x2={W} y1={H - H * g + 0.5} y2={H - H * g + 0.5} stroke="#1a2f4d" strokeDasharray="2 4" />
      ))}
      {data.map((d, i) => {
        let y = H;
        return (
          <g key={d.h} opacity={i > now ? 0.25 : 1}>
            {i === now && <rect x={i * step} y="0" width={step} height={H} fill="#4cc9ff" opacity="0.1" />}
            {(
              [
                [d.low, "#4cc9ff"],
                [d.mid, "#ffb547"],
                [d.high, "#ff5a5f"],
              ] as const
            ).map(([n, c]) => {
              const h = (n / max) * H;
              y -= h;
              return n ? <rect key={c} x={i * step + 3} y={y} width={step - 6} height={Math.max(h - 1.5, 1)} fill={c} /> : null;
            })}
            <rect x={i * step + 3} y={H} width={step - 6} height="1.5" fill="#2b4970" />
            <title>{`${d.h}:00 · 高 ${d.high} 中 ${d.mid} 低 ${d.low}`}</title>
          </g>
        );
      })}
      {[0, 6, 12, 18, 23].map((i) => (
        <text key={i} x={i * step + step / 2} y={H + 14} textAnchor="middle" className="ck-axis">
          {String(i).padStart(2, "0")}
        </text>
      ))}
    </svg>
  );
}
