import { useCallback, useState } from "react";
import { useDismiss } from "./parts";
import {
  Activity,
  Bird,
  Boxes,
  Car,
  CloudFog,
  Compass,
  Layers,
  Map as MapIcon,
  Minus,
  Plane,
  Plus,
  RadioTower,
  Rocket,
  Route,
  Shield,
  TriangleAlert,
  Users,
} from "lucide-react";
import { INITIAL_TARGETS, LAYER_META } from "../data/baoshanAirport";
import type { CameraPresetKey, ImageryMode, LayerKey, SceneViewMode } from "../types";

const PRESETS: [CameraPresetKey, string][] = [
  ["overview", "指挥全景"],
  ["airport", "机场俯瞰"],
  ["runway", "跑道巡检"],
  ["terminal", "航站楼"],
  ["airspace", "低空监测"],
  ["incident", "告警追踪"],
  ["birds", "鸟情"],
  ["regional", "保山坝"],
  ["global", "全球"],
];

export function ViewBar({ active, onPreset, onTour, onAssets }: { active: CameraPresetKey | null; onPreset: (p: CameraPresetKey) => void; onTour: () => void; onAssets: () => void }) {
  return (
    <div className="ck-bar ck-views" role="group" aria-label="视角切换">
      {PRESETS.map(([k, label]) => (
        <button type="button" key={k} className={active === k ? "is-on" : ""} onClick={() => onPreset(k)}>
          {label}
        </button>
      ))}
      <button type="button" onClick={onTour} title="地球 → 保山 → 机场 连续飞行" aria-label="连续飞行巡览">
        <Rocket size={15} strokeWidth={1.5} />
      </button>
      <button type="button" onClick={onAssets} title="三维资产库" aria-label="三维资产库">
        <Boxes size={15} strokeWidth={1.5} />
      </button>
    </div>
  );
}

const count = (...c: string[]) => INITIAL_TARGETS.filter((t) => c.includes(t.category)).length;

/** 空间对象图例兼筛选器 */
export function ObjectBar({ layers, onToggle, openAlerts }: { layers: Record<LayerKey, boolean>; onToggle: (k: LayerKey) => void; openAlerts: number }) {
  const items = [
    ["alerts", "告警", openAlerts, TriangleAlert],
    ["aircraft", "航空器·无人机", count("aircraft", "uav"), Plane],
    ["birds", "鸟类", count("bird"), Bird],
    ["vehicles", "车辆", count("vehicle"), Car],
    ["personnel", "人员", count("personnel"), Users],
    ["riskZones", "监测区域", null, Shield],
    ["trajectories", "航迹", null, Route],
    ["sensors", "感知", null, RadioTower],
  ] as const;
  return (
    <div className="ck-bar ck-objects" role="group" aria-label="空间对象筛选">
      {items.map(([key, label, n, Icon]) => (
        <button type="button" key={key} className={layers[key] ? "" : "is-off"} aria-pressed={layers[key]} onClick={() => onToggle(key)}>
          <Icon size={14} strokeWidth={1.5} />
          {label}
          {n !== null && <em className="num">{n}</em>}
        </button>
      ))}
    </div>
  );
}

export function SceneDock({
  sceneMode,
  onSceneMode,
  layers,
  onToggleLayer,
  onLayerPreset,
  imagery,
  onImagery,
  atmosphere,
  onAtmosphere,
  heading,
  onNorth,
  onZoom,
}: {
  sceneMode: SceneViewMode;
  onSceneMode: (m: SceneViewMode) => void;
  layers: Record<LayerKey, boolean>;
  onToggleLayer: (k: LayerKey) => void;
  onLayerPreset: (p: "all" | "birds" | "minimal") => void;
  imagery: ImageryMode;
  onImagery: (m: ImageryMode) => void;
  atmosphere: boolean;
  onAtmosphere: () => void;
  heading: number;
  onNorth: () => void;
  onZoom: (d: 1 | -1) => void;
}) {
  const [pop, setPop] = useState<"layers" | "imagery" | null>(null);
  const close = useCallback(() => setPop(null), []);
  useDismiss("scene", pop !== null, close);
  return (
    <>
      <div className="ck-bar ck-modes" role="group" aria-label="二三维切换">
        {(["3D", "2.5D", "2D"] as SceneViewMode[]).map((m) => (
          <button type="button" key={m} className={`num ${sceneMode === m ? "is-on" : ""}`} aria-pressed={sceneMode === m} onClick={() => onSceneMode(m)}>
            {m}
          </button>
        ))}
      </div>
      <div data-pop="scene" className="ck-bar ck-stack" role="group" aria-label="场景设置">
        <button type="button" onClick={() => onZoom(1)} title="放大" aria-label="放大">
          <Plus size={16} strokeWidth={1.5} />
        </button>
        <button type="button" onClick={() => onZoom(-1)} title="缩小" aria-label="缩小">
          <Minus size={16} strokeWidth={1.5} />
        </button>
        <button type="button" onClick={onNorth} title="正北朝向" aria-label="正北朝向">
          <Compass size={16} strokeWidth={1.5} style={{ transform: `rotate(${-heading - 45}deg)` }} />
        </button>
        <hr />
        <button type="button" className={pop === "layers" ? "is-on" : ""} onClick={() => setPop(pop === "layers" ? null : "layers")} title="图层控制" aria-expanded={pop === "layers"}>
          <Layers size={16} strokeWidth={1.5} />
        </button>
        <button type="button" className={pop === "imagery" ? "is-on" : ""} onClick={() => setPop(pop === "imagery" ? null : "imagery")} title="底图" aria-expanded={pop === "imagery"}>
          <MapIcon size={16} strokeWidth={1.5} />
        </button>
        <button type="button" className={atmosphere ? "is-on" : ""} onClick={onAtmosphere} title="大气与雾效" aria-pressed={atmosphere}>
          <CloudFog size={16} strokeWidth={1.5} />
        </button>
      </div>

      {pop === "layers" && (
        <div data-pop="scene" className="ck-pop ck-layerpop">
          <div className="presets">
            <button type="button" onClick={() => onLayerPreset("all")}>全部</button>
            <button type="button" onClick={() => onLayerPreset("birds")}>鸟情专题</button>
            <button type="button" onClick={() => onLayerPreset("minimal")}>精简</button>
          </div>
          {LAYER_META.map((l) => (
            <label key={l.key}>
              <span>{l.label}</span>
              <input type="checkbox" checked={layers[l.key]} onChange={() => onToggleLayer(l.key)} />
              <i />
            </label>
          ))}
        </div>
      )}
      {pop === "imagery" && (
        <div data-pop="scene" className="ck-pop ck-layerpop">
          {(
            [
              ["satellite", "卫星影像"],
              ["dark", "深色底图"],
              ["offline", "离线底图"],
            ] as [ImageryMode, string][]
          ).map(([k, label]) => (
            <button
              type="button"
              key={k}
              className={imagery === k ? "is-on" : ""}
              onClick={() => {
                onImagery(k);
                setPop(null);
              }}
            >
              <Activity size={12} style={{ marginRight: 8, verticalAlign: -1, opacity: imagery === k ? 1 : 0 }} />
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
