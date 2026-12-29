import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Radio } from "lucide-react";
import { GeoMap, type Shape } from "./GeoMap";
import { Button, Checkbox, Select } from "./ui";
import { zoneShapes, type TrackPoint } from "../lib/track";

export function Replay({ points, air, marks, height = 320 }: { points: TrackPoint[]; air?: boolean; marks?: boolean; height?: number }) {
  const last = points.length - 1;
  const [i, setI] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState("1x");
  const [layers, setLayers] = useState({ zones: true, target: true, track: true });
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setI((v) => Math.min(last, v + 1)), 300 / Number(rate.replace("x", "")));
    return () => clearInterval(id);
  }, [playing, rate, last]);
  useEffect(() => {
    if (i >= last) setPlaying(false);
  }, [i, last]);
  const p = points[i];
  const shown = points.slice(0, i + 1);
  const shapes: Shape[] = [
    ...(layers.zones ? zoneShapes : []),
    ...(layers.track ? [{ kind: "line" as const, pts: shown.filter((x) => !x.gap).map((x) => [x.lon, x.lat] as [number, number]), color: "#66d1e8" }] : []),
    ...(marks ? ([[0, "起点", "#9fb4c8"], [16, "触发点", "#e8a03a"], [24, "风险升级点", "#d9534f"], [last, "终点", "#72b49a"]] as const).filter(([k]) => k <= i).map(([k, label, color]) => ({ kind: "point" as const, pts: [[points[k].lon, points[k].lat] as [number, number]], color, label })) : []),
    ...(layers.target ? [{ kind: "point" as const, pts: [[p.lon, p.lat] as [number, number]], color: "#ffffff", label: "目标" }] : []),
  ];
  return (
    <div className="space-y-2">
      <GeoMap height={height} shapes={shapes} focus={marks ? [points[16].lon, points[16].lat] : [points[20].lon, points[20].lat]} zoom={16} />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Button size="sm" variant="primary" icon={playing ? Pause : Play} onClick={() => { if (i >= last) setI(0); setPlaying(!playing); }}>{playing ? "暂停" : "播放"}</Button>
        <Button size="sm" icon={RotateCcw} onClick={() => { setI(0); setPlaying(true); }}>重播</Button>
        <Button size="sm" icon={Radio} onClick={() => { setPlaying(false); setI(last); }}>切回最新</Button>
        <Select options={["0.5x", "1x", "2x", "4x"]} value={rate} onChange={setRate} />
        <input aria-label="回放进度" type="range" min={0} max={last} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} className="min-w-32 flex-1" />
        <Checkbox checked={layers.zones} onChange={(v) => setLayers({ ...layers, zones: v })} label="管制区域" />
        <Checkbox checked={layers.target} onChange={(v) => setLayers({ ...layers, target: v })} label="目标位置" />
        <Checkbox checked={layers.track} onChange={(v) => setLayers({ ...layers, track: v })} label="移动轨迹" />
      </div>
      {p.gap && <div role="alert" className="rounded-md bg-warn-bg px-3 py-1 text-xs text-warn">轨迹中断：该时段定位数据 MISSING</div>}
      <div className="num flex flex-wrap gap-x-4 text-xs text-ink-600">
        <span>{p.time}</span><span>{p.lon.toFixed(6)}°E</span><span>{p.lat.toFixed(6)}°N</span><span>{p.speed} m/s</span><span>航向 {p.heading}°</span>{air && <span>高度 {p.alt} m</span>}<span className="text-warn">SIMULATED</span>
      </div>
    </div>
  );
}
