import { cn } from "../utils/cn";

/** Low-saturation, colour-blind-friendly chart palette (stable category mapping) */
export const PALETTE = ["#2b4c7e", "#5b84b8", "#b3965a", "#9e584f", "#6e9683", "#8b96a5"];
export const RISK_COLOR = { high: "#a13328", mid: "#c48b27", low: "#6f93bd" } as const;

export function HBars({
  items,
  max,
  unit = "",
}: {
  items: { label: string; value: number; color?: string }[];
  max?: number;
  unit?: string;
}) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((it, i) => (
        <li key={it.label} className="grid grid-cols-[80px_1fr_48px] items-center gap-3 text-xs">
          <span className="truncate text-ink-600" title={it.label}>{it.label}</span>
          <span className="h-2.5 overflow-hidden rounded-sm bg-wash">
            <span
              className="block h-full rounded-sm transition-[width]"
              style={{ width: `${(it.value / m) * 100}%`, background: it.color ?? PALETTE[i % PALETTE.length] }}
            />
          </span>
          <span className="num text-right font-medium text-ink-900">
            {it.value}
            {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function StackedBars({
  data,
  height = 160,
  highlightFrom,
}: {
  data: { h: string; high: number; mid: number; low: number }[];
  height?: number;
  highlightFrom?: number;
}) {
  const max = Math.max(4, ...data.map((d) => d.high + d.mid + d.low));
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  return (
    <div className="flex gap-2" style={{ height }} role="img" aria-label="分时段堆叠柱状图">
      <div className="flex w-6 flex-col-reverse justify-between pb-5 text-right text-[10px] text-ink-500">
        {ticks.map((t) => (
          <span key={t} className="num leading-none">
            {t}
          </span>
        ))}
      </div>
      <div className="relative flex-1 pb-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
          {[0, 1, 2].map((i) => (
            <span key={i} className={cn("h-px w-full", i === 2 ? "bg-line-strong" : "bg-line")} />
          ))}
        </div>
        <div className="relative flex h-full items-end gap-[3px]">
          {data.map((d, i) => {
            const tot = d.high + d.mid + d.low;
            const future = highlightFrom !== undefined && i > highlightFrom;
            return (
              <div
                key={d.h}
                className="group relative flex h-full flex-1 flex-col-reverse"
                title={`${d.h}:00  严重 ${d.high} / 中 ${d.mid} / 低 ${d.low}`}
              >
                <div className={cn("flex flex-col-reverse overflow-hidden rounded-t-[2px]", future && "opacity-30")} style={{ height: `${(tot / max) * 100}%` }}>
                  <span style={{ height: `${(d.low / (tot || 1)) * 100}%`, background: RISK_COLOR.low }} />
                  <span style={{ height: `${(d.mid / (tot || 1)) * 100}%`, background: RISK_COLOR.mid }} />
                  <span style={{ height: `${(d.high / (tot || 1)) * 100}%`, background: RISK_COLOR.high }} />
                </div>
                {i % 3 === 0 && (
                  <span className="num absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] text-ink-500">{d.h}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Donut({
  items,
  size = 136,
  center,
  label = "分类构成环形图",
  trackColor = "#f0efeb",
}: {
  items: { label: string; value: number; color?: string }[];
  size?: number;
  center?: { value: string | number; label: string };
  label?: string;
  trackColor?: string;
}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 140 140" width={size} height={size} className="shrink-0" role="img" aria-label={label}>
      <circle cx="70" cy="70" r={r} fill="none" stroke={trackColor} strokeWidth="15" />
      {items.map((it, i) => {
        if (it.value <= 0 || total <= 0) return null;
        const len = (it.value / total) * c;
        // Pure derivation of cumulative offset (no render-time variable mutation)
        const before = items.slice(0, i).reduce((s, x) => s + (x.value / total) * c, 0);
        const dash = Math.max(0, len - (len > 3 ? 1.6 : 0));
        return (
          <circle
            key={it.label}
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke={it.color ?? PALETTE[i % PALETTE.length]}
            strokeWidth="15"
            strokeDasharray={`${dash} ${c - dash}`}
            strokeDashoffset={-before}
            transform="rotate(-90 70 70)"
          >
            <title>{`${it.label}: ${it.value} (${Math.round((it.value / total) * 1000) / 10}%)`}</title>
          </circle>
        );
      })}
      {center && (
        <>
          <text x="70" y="68" textAnchor="middle" className="num" fontSize="24" fontWeight="600" fill="#171c24">
            {center.value}
          </text>
          <text x="70" y="86" textAnchor="middle" fontSize="10.5" fill="#5f6978">
            {center.label}
          </text>
        </>
      )}
    </svg>
  );
}

export function Legend({ items }: { items: { label: string; value?: number | string; color: string }[] }) {
  return (
    <ul className="space-y-2.5 text-xs">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: i.color }} aria-hidden />
          <span className="text-ink-600">{i.label}</span>
          {i.value !== undefined && <span className="num ml-auto font-medium text-ink-900">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}
