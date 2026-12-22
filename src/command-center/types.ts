import type { SpatialObject } from "@/lib/spatial/objects";

export type LayerId = "L0" | "L1" | "L2" | "L3" | "L4" | "L5" | "L6";
export type Basemap = "satellite" | "vector" | "relief";
export type ObjectFilter = Record<"person" | "vehicle" | "station" | "alert", boolean>;

export interface LayerState {
  visible: Record<LayerId, boolean>;
  opacity: Record<LayerId, number>;
  order: LayerId[];
  filter: ObjectFilter;
}

export const LAYER_META: Record<LayerId, { code: string; name: string; desc: string; data: string }> = {
  L0: { code: "L0", name: "卫星影像", desc: "在线真实影像（底图）", data: "在线地图服务" },
  L1: { code: "L1", name: "地形高程 DEM", desc: "真实 DEM 地形起伏", data: "需地形服务密钥" },
  L2: { code: "L2", name: "地理注记", desc: "道路、地名、行政注记", data: "在线地图服务" },
  L3: { code: "L3", name: "机场 GIS", desc: "跑道/滑行道/机坪/航站楼轮廓 + 管控区域", data: "OSM 公开参考 + 模拟边界" },
  L4: { code: "L4", name: "三维建筑", desc: "航站楼/塔台/机库示意模型", data: "模拟资产" },
  L5: { code: "L5", name: "感知与运行", desc: "基站、人员、车辆、告警", data: "模拟适配器" },
  L6: { code: "L6", name: "空域情报", desc: "空域事件（演示）", data: "无真实数据源" },
};

export const DEFAULT_LAYERS: LayerState = {
  visible: { L0: true, L1: true, L2: true, L3: true, L4: true, L5: true, L6: false },
  opacity: { L0: 1, L1: 1, L2: 1, L3: 0.9, L4: 1, L5: 1, L6: 0.9 },
  order: ["L0", "L2", "L3", "L4", "L5", "L6"],
  filter: { person: true, vehicle: true, station: true, alert: true },
};

export interface EngineStatus {
  phase: "loading" | "ready" | "error";
  message?: string;
  imagery: "loading" | "ok" | "error";
  imageryName: string;
  terrain: "off" | "loading" | "ok" | "unavailable";
  terrainName: string;
  tileErrors: number;
  modelsFailed: number;
  credits: string;
}

export interface FocusRequest {
  lon: number;
  lat: number;
  range: number;
  nonce: number;
  ring?: boolean;
}

export type CameraCommand = { type: "home" | "top" | "oblique"; nonce: number };
export interface CameraPose {
  lon: number; lat: number; h: number; heading: number; pitch: number; roll: number;
}

export interface EngineProps {
  objects: SpatialObject[];
  zoneFilter: string | null;
  zoneLevels: Record<string, string>;
  selectedId: string | null;
  layers: LayerState;
  basemap: Basemap;
  focus: FocusRequest | null;
  cameraCommand: CameraCommand | null;
  initialPose: CameraPose | null;
  retryNonce: number;
  onPick: (id: string | null) => void;
  onStatus: (s: EngineStatus) => void;
  onPose: (p: CameraPose) => void;
}
