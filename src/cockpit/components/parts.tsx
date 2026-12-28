import { useEffect, type ReactNode } from "react";

export function Section({ title, en, extra, children, className = "" }: { title: string; en: string; extra?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ck-section ${className}`}>
      <header className="ck-head">
        <h2>{title}</h2>
        <span>{en}</span>
        <div>{extra}</div>
      </header>
      {children}
    </section>
  );
}

export function TrendBars({ data, now }: { data: { h: string; high: number; mid: number; low: number }[]; now: number }) {
  const max = Math.max(4, ...data.map((d) => d.high + d.mid + d.low));
  const W = 300;
  const H = 98;
  const step = W / 24;
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} className="ck-chart" role="img" aria-label="24 小时告警趋势">
      {[0.5, 1].map((g) => (
        <line key={g} x1="0" x2={W} y1={H - H * g + 0.5} y2={H - H * g + 0.5} stroke="rgba(196,210,228,.09)" />
      ))}
      <line x1="0" x2={W} y1={H + 0.5} y2={H + 0.5} stroke="rgba(196,210,228,.22)" />
      {data.map((d, i) => {
        let y = H;
        return (
          <g key={d.h} opacity={i > now ? 0.2 : 1}>
            <rect x={i * step} y="0" width={step} height={H} fill={i === now ? "rgba(196,210,228,.09)" : "transparent"} />
            {(
              [
                [d.low, "#7f93aa"],
                [d.mid, "#f0a23b"],
                [d.high, "#f0525c"],
              ] as const
            ).map(([n, c]) => {
              const h = (n / max) * H;
              y -= h;
              return n ? <rect key={c} x={i * step + 3} y={y} width={step - 6} height={Math.max(h - 1, 1)} fill={c} /> : null;
            })}
            <title>{`${d.h}:00 · 高 ${d.high} 中 ${d.mid} 低 ${d.low}`}</title>
          </g>
        );
      })}
      {[0, 6, 12, 18, 23].map((i) => (
        <text key={i} x={i * step + step / 2} y={H + 12} textAnchor="middle" className="ck-axis">
          {String(i).padStart(2, "0")}
        </text>
      ))}
    </svg>
  );
}

/** 弹层：点击外部或按 Esc 关闭。返回值挂到弹层与其触发按钮的共同判定上 */
export function useDismiss(id: string, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(`[data-pop="${id}"]`)) close();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key);
    };
  }, [id, open, close]);
}
