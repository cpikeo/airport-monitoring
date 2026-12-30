/* 轻量真实坐标地图（Web 墨卡托，WGS84）：矢量场道 / Esri 卫星影像双底图，支持缩放、平移、叠加与绘制。
   不使用示意图坐标，所有叠加层均以经纬度给出。 */
import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import { RUNWAY_ENDS } from "../cockpit/data/baoshanSurvey";
import { cn } from "../utils/cn";

export type LL = [number, number];
export interface Shape { kind: "line" | "area" | "point"; pts: LL[]; color: string; label?: string; dashed?: boolean; fill?: number }
const HOME: LL = [99.1682, 25.0533];
const T = 256;
const project = ([lon, lat]: LL, z: number): [number, number] => {
  const s = Math.sin((lat * Math.PI) / 180);
  const n = T * 2 ** z;
  return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
};
const unproject = (x: number, y: number, z: number): LL => {
  const n = T * 2 ** z;
  return [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI];
};
export const RUNWAY_LINE: LL[] = [RUNWAY_ENDS[1] as LL, RUNWAY_ENDS[0] as LL]; // 01 端（南）→ 19 端（北）

export function GeoMap({ shapes, focus, height = 320, onDraw, className, zoom = 15 }: { shapes: Shape[]; focus?: LL; height?: number | string; onDraw?: (p: LL) => void; className?: string; zoom?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 320 });
  const [z, setZ] = useState(zoom);
  const [pan, setPan] = useState<{ center: LL; from: LL } | null>(null);
  const [base, setBase] = useState<"satellite" | "plan">("satellite");
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ x: number; y: number; c: [number, number]; moved: boolean } | null>(null);

  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [fx, fy] = focus ?? [0, 0];
  // 外部 focus 改变时回到目标点；用户拖拽期间保持手动平移位置
  const center: LL = pan && pan.from[0] === fx && pan.from[1] === fy ? pan.center : fx ? [fx, fy] : HOME;
  const setCenter = (next: LL | ((prev: LL) => LL)) => {
    setPan((prev) => {
      const cur: LL = prev && prev.from[0] === fx && prev.from[1] === fy ? prev.center : fx ? [fx, fy] : HOME;
      return { center: typeof next === "function" ? next(cur) : next, from: [fx, fy] };
    });
  };

  const c = project(center, z);
  const origin: [number, number] = [c[0] - size.w / 2, c[1] - size.h / 2];
  const xy = (p: LL) => {
    const q = project(p, z);
    return [q[0] - origin[0], q[1] - origin[1]];
  };
  const tiles: { x: number; y: number }[] = [];
  for (let x = Math.floor(origin[0] / T); x <= Math.floor((origin[0] + size.w) / T); x++)
    for (let y = Math.floor(origin[1] / T); y <= Math.floor((origin[1] + size.h) / T); y++) tiles.push({ x, y });

  const down = (e: RPE) => {
    drag.current = { x: e.clientX, y: e.clientY, c, moved: false };
    ref.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: RPE) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (d.moved) setCenter(unproject(d.c[0] - dx, d.c[1] - dy, z));
  };
  const up = (e: RPE) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved && onDraw) {
      const r = ref.current!.getBoundingClientRect();
      onDraw(unproject(origin[0] + e.clientX - r.left, origin[1] + e.clientY - r.top, z));
    }
  };
  const runway = RUNWAY_LINE.map(xy);

  return (
    <div className={cn("relative overflow-hidden rounded-md border border-line bg-[#dfe3dc]", className)} style={{ height }}>
      <div ref={ref} className={cn("absolute inset-0 touch-none select-none", onDraw ? "cursor-crosshair" : "cursor-grab")} onPointerDown={down} onPointerMove={move} onPointerUp={up}>
        {base === "satellite" &&
          tiles.map((t) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${z}/${t.x}/${t.y}`} alt="" draggable={false} onError={() => setFailed(true)} className="absolute max-w-none" style={{ left: t.x * T - origin[0], top: t.y * T - origin[1], width: T, height: T }} src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${t.y}/${t.x}`} />
          ))}
        <svg width={size.w} height={size.h} className="absolute inset-0">
          {(base === "plan" || failed) && (
            <>
              <line x1={runway[0][0]} y1={runway[0][1]} x2={runway[1][0]} y2={runway[1][1]} stroke="#8b94a3" strokeWidth={Math.max(3, 45 / (156543 * Math.cos(0.437) / 2 ** z))} />
              <line x1={runway[0][0]} y1={runway[0][1]} x2={runway[1][0]} y2={runway[1][1]} stroke="#fff" strokeDasharray="10 8" />
            </>
          )}
          <text x={runway[0][0] + 6} y={runway[0][1]} className="num" fontSize="11" fill={base === "plan" ? "#3b4452" : "#fff"}>01</text>
          <text x={runway[1][0] + 6} y={runway[1][1]} className="num" fontSize="11" fill={base === "plan" ? "#3b4452" : "#fff"}>19</text>
          {shapes.map((s, i) => {
            const pts = s.pts.map(xy);
            if (!pts.length) return null;
            const str = pts.map((p) => p.join(",")).join(" ");
            const last = pts[pts.length - 1];
            return (
              <g key={i}>
                {s.kind === "area" && pts.length > 2 && <polygon points={str} fill={s.color} fillOpacity={s.fill ?? 0.2} stroke={s.color} strokeWidth="1.5" />}
                {(s.kind === "line" || (s.kind === "area" && pts.length < 3)) && <polyline points={str} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "6 5" : undefined} />}
                {(s.kind === "point" || (s.kind !== "line" && onDraw)) && pts.map((p, j) => <circle key={j} cx={p[0]} cy={p[1]} r={s.kind === "point" ? 6 : 3.5} fill={s.color} stroke="#fff" strokeWidth="1.5" />)}
                {s.label && (
                  <text x={last[0] + 9} y={last[1] - 6} fontSize="11" fill="#fff" stroke="#0b1f3a" strokeWidth="3" paintOrder="stroke">{s.label}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        {([["放大", Plus, () => setZ((v) => Math.min(18, v + 1))], ["缩小", Minus, () => setZ((v) => Math.max(12, v - 1))], ["定位目标", Crosshair, () => setCenter(focus ?? HOME)], ["复位", RotateCcw, () => { setZ(zoom); setCenter(HOME); }]] as const).map(([label, I, run]) => (
          <button key={label} type="button" aria-label={label} title={label} onClick={run} className="grid size-7 place-items-center rounded-md border border-line-strong bg-white text-ink-700 hover:bg-wash">
            <I size={14} />
          </button>
        ))}
      </div>
      <div className="absolute left-2 top-2 flex overflow-hidden rounded-md border border-line-strong bg-white text-xs">
        {(["satellite", "plan"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setBase(k)} className={cn("px-2.5 py-1", base === k ? "bg-navy-900 text-white" : "text-ink-700")}>{k === "satellite" ? "卫星" : "平面"}</button>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-1 right-2 rounded bg-black/55 px-1.5 text-[10px] leading-4 text-white">
        {failed && base === "satellite" ? "影像离线 · 矢量降级" : base === "satellite" ? "© Esri · 非实时影像" : "示意矢量"} · WGS84
      </div>
    </div>
  );
}
