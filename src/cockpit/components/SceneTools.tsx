import { useState } from "react";
import { CloudSun, Compass, Layers, Map as MapIcon, Rocket } from "lucide-react";
import { LAYER_META } from "../data/baoshanAirport";
import type { CameraPresetKey, ImageryMode, LayerKey, SceneViewMode } from "../types";

const PRESETS: [CameraPresetKey, string][] = [
  ["overview", "全景"],
  ["runway", "跑道"],
  ["terminal", "航站楼"],
  ["birds", "鸟情"],
  ["regional", "保山"],
  ["global", "全球"],
];

export function CameraDock({
  active,
  onPreset,
  onTour,
}: {
  active: CameraPresetKey | null;
  onPreset: (p: CameraPresetKey) => void;
  onTour: () => void;
}) {
  return (
    <div className="ck-tools ck-tools-left" role="group" aria-label="视角切换">
      {PRESETS.map(([k, label]) => (
        <button type="button" key={k} className={active === k ? "is-on" : ""} onClick={() => onPreset(k)}>
          {label}
        </button>
      ))}
      <button type="button" onClick={onTour} title="地球 → 保山 → 机场 连续飞行">
        <Rocket size={15} />
      </button>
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
}) {
  const [pop, setPop] = useState<"layers" | "imagery" | null>(null);
  return (
    <div className="ck-tools ck-tools-right" role="group" aria-label="场景设置">
      {(["3D", "2.5D", "2D"] as SceneViewMode[]).map((m) => (
        <button type="button" key={m} className={sceneMode === m ? "is-on" : ""} onClick={() => onSceneMode(m)}>
          {m}
        </button>
      ))}
      <button type="button" className={pop === "layers" ? "is-on" : ""} onClick={() => setPop(pop === "layers" ? null : "layers")} title="图层控制" aria-expanded={pop === "layers"}>
        <Layers size={16} />
      </button>
      <button type="button" className={pop === "imagery" ? "is-on" : ""} onClick={() => setPop(pop === "imagery" ? null : "imagery")} title="底图" aria-expanded={pop === "imagery"}>
        <MapIcon size={16} />
      </button>
      <button type="button" className={atmosphere ? "is-on" : ""} onClick={onAtmosphere} title="大气与雾效" aria-pressed={atmosphere}>
        <CloudSun size={16} />
      </button>
      <button type="button" onClick={onNorth} title="正北朝向">
        <Compass size={16} style={{ transform: `rotate(${-heading - 45}deg)` }} />
      </button>

      {pop === "layers" && (
        <div className="ck-pop">
          <div className="ck-pop-presets">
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
        <div className="ck-pop">
          {(
            [
              ["satellite", "卫星影像"],
              ["dark", "深色底图"],
              ["offline", "离线深空"],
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
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
