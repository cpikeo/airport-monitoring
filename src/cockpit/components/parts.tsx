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
  const peak = Math.max(...data.map((d) => d.high + d.mid + d.low));
  /* 纵轴取偶数上限，保证中间刻度为整数 */
  const max = Math.max(2, Math.ceil(peak / 2) * 2);
  const W = 276, H = 96, L = 18, T = 8;
  const step = (W - L) / 24;
  const y = (n: number) => T + H - (n / max) * H;
  const total = data.reduce((s, d) => s + d.high + d.mid + d.low, 0);
  return (
    <svg viewBox={`0 0 ${W} ${H + T + 17}`} className="ck-chart" role="img" aria-label={`24 小时告警趋势，共 ${total} 条，单小时峰值 ${peak} 条`}>
      {[0, max / 2, max].map((g) => (
        <g key={g}>
          <line x1={L} x2={W} y1={y(g) + 0.5} y2={y(g) + 0.5} stroke="#293a48" strokeDasharray={g ? "2 3" : undefined} />
          <text x={L - 6} y={y(g) + 3.5} textAnchor="end" className="ck-axis">{g}</text>
        </g>
      ))}
      {data.map((d, i) => {
        let base = 0;
        return (
          <g key={d.h} opacity={i > now ? 0.2 : 1}>
            <rect x={L + i * step} y={T} width={step} height={H} fill={i === now ? "rgba(121,197,213,.12)" : "transparent"} />
            {([[d.low, "#8296a8"], [d.mid, "#d8a45c"], [d.high, "#dc6872"]] as const).map(([n, c]) => {
              if (!n) return null;
              base += n;
              return <rect key={c} x={L + i * step + 2} y={y(base)} width={step - 4} height={Math.max((n / max) * H - 1, 1)} fill={c} />;
            })}
            <title>{`${d.h}:00 · 高 ${d.high} 中 ${d.mid} 低 ${d.low}`}</title>
          </g>
        );
      })}
      {[0, 4, 8, 12, 16, 20].map((i) => (
        <text key={i} x={L + i * step + step / 2} y={T + H + 13} textAnchor="middle" className="ck-axis">{String(i).padStart(2, "0")}</text>
      ))}
      <text x={W} y={T + H + 13} textAnchor="end" className="ck-axis">时</text>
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
