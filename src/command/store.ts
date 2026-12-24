"use client";

import { useSyncExternalStore } from "react";
import type { ObjectType, SensorObject, Snapshot, SpatialObject, Track } from "@/spatial/types";

/**
 * CommandStore — the ONE place that holds scene state. Cesium, MapLibre and all panels read/write it,
 * so switching 2D/3D keeps selection, filters, layers and time.
 */
export type ViewMode = "3d" | "2d";
export type LayerKey = "airfield" | "roads" | "sensors" | "coverage" | "air" | "ground" | "tracks" | "labels";
export const LAYER_DEFS: { key: LayerKey; label: string; hint: string }[] = [
  { key: "airfield", label: "机场设施", hint: "边界 · 跑道 · 滑行道 · 机坪 · 航站楼（OSM，暂定）" },
  { key: "roads", label: "道路", hint: "周边道路与场内服务道（OSM，暂定）" },
  { key: "sensors", label: "传感器", hint: "5G-A 通感基站" },
  { key: "coverage", label: "配置覆盖范围", hint: "由示意图换算，非实测覆盖" },
  { key: "air", label: "空中目标", hint: "鸟类 · 鸟群 · 无人机 · 不明目标" },
  { key: "ground", label: "地面目标", hint: "车辆 · 人员 · 航空器 · FOD" },
  { key: "tracks", label: "轨迹", hint: "选中对象的历史轨迹" },
  { key: "labels", label: "标注", hint: "目标与设施标签" },
];

export type SnapshotX = Snapshot & { alertPos: Record<string, { lon: number; lat: number; e: number; n: number }> };
export type EngineStatus = "idle" | "loading" | "ready" | "error";

export interface CmdState {
  view: ViewMode;
  cameraMode: "perspective" | "top";
  selectedId: string | null;
  selectedAlertId: string | null;
  hoverId: string | null;
  follow: boolean;
  layers: Record<LayerKey, boolean>;
  filter: { types: ObjectType[]; risk: "all" | "high" | "mid"; query: string };
  timeMode: "live" | "replay";
  replayT: number;
  playing: boolean;
  speed: number;
  snapshot: SnapshotX | null;
  snapshotPerf: number;
  feedError: string | null;
  feedLatencyMs: number | null;
  track: Track | null;
  fly: { nonce: number; lon: number; lat: number; alt: number; range: number } | null;
  resetNonce: number;
  engine: { cesium: EngineStatus; maplibre: EngineStatus; cesiumMsg: string; maplibreMsg: string };
  panel: "none" | "data";
  leftTab: "scene" | "layers" | "devices";
  fps: number | null;
}

const ALL_TYPES: ObjectType[] = ["bird", "flock", "drone", "unknown_air", "aircraft", "vehicle", "person", "fod", "unknown_ground", "fence"];

let state: CmdState = {
  view: "3d",
  cameraMode: "perspective",
  selectedId: null,
  selectedAlertId: null,
  hoverId: null,
  follow: false,
  layers: { airfield: true, roads: true, sensors: true, coverage: true, air: true, ground: true, tracks: true, labels: true },
  filter: { types: ALL_TYPES, risk: "all", query: "" },
  timeMode: "live",
  replayT: 0,
  playing: false,
  speed: 1,
  snapshot: null,
  snapshotPerf: 0,
  feedError: null,
  feedLatencyMs: null,
  track: null,
  fly: null,
  resetNonce: 0,
  engine: { cesium: "idle", maplibre: "idle", cesiumMsg: "", maplibreMsg: "" },
  panel: "none",
  leftTab: "scene",
  fps: null,
};
export const ALL_OBJECT_TYPES = ALL_TYPES;

const subs = new Set<() => void>();
export const getState = () => state;
export function set(patch: Partial<CmdState> | ((s: CmdState) => Partial<CmdState>)) {
  const p = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** non-React subscription for the rendering engines */
export const subscribeCmd = subscribe;
export function useCmd<T>(sel: (s: CmdState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
}

/* ------------------------------- derived helpers ------------------------------- */
export const objectById = (s: CmdState, id: string | null): SpatialObject | SensorObject | undefined => {
  if (!id || !s.snapshot) return undefined;
  return s.snapshot.objects.find((o) => o.object_id === id) ?? s.snapshot.sensors.find((o) => o.object_id === id);
};

export function passesFilter(o: SpatialObject, f: CmdState["filter"]): boolean {
  if (!f.types.includes(o.object_type)) return false;
  if (f.risk === "high" && o.risk !== "high") return false;
  if (f.risk === "mid" && o.risk !== "high" && o.risk !== "mid") return false;
  const q = f.query.trim().toLowerCase();
  if (q && !`${o.object_id} ${o.label} ${o.source_id}`.toLowerCase().includes(q)) return false;
  return true;
}

/* ---------------------------------- actions ---------------------------------- */
export const actions = {
  select(id: string | null, opts: { fly?: boolean; alertId?: string | null } = {}) {
    const s = state;
    const o = objectById(s, id);
    const alertId = opts.alertId !== undefined ? opts.alertId : o && "alert_ids" in o ? (o.alert_ids[0] ?? null) : null;
    set({ selectedId: id, selectedAlertId: alertId, track: id === s.selectedId ? s.track : null, follow: id ? s.follow : false });
    if (id && opts.fly && o) actions.flyTo(o.longitude, o.latitude, o.altitude, o.object_type === "sensor" ? 420 : 260);
  },
  /** business-first: an alert resolves to its linked spatial target if one exists at the current time */
  selectAlert(alertId: string, fly = true) {
    const s = state;
    const linked = s.snapshot?.objects.find((o) => o.alert_ids.includes(alertId));
    if (linked) return actions.select(linked.object_id, { fly, alertId });
    const p = s.snapshot?.alertPos[alertId];
    set({ selectedId: null, selectedAlertId: alertId, track: null });
    if (p && fly) actions.flyTo(p.lon, p.lat, 0, 320);
  },
  flyTo(lon: number, lat: number, alt = 0, range = 300) {
    set((s) => ({ fly: { nonce: (s.fly?.nonce ?? 0) + 1, lon, lat, alt, range } }));
  },
  setView(v: ViewMode) { set({ view: v }); },
  setCameraMode(m: CmdState["cameraMode"]) { set({ cameraMode: m }); },
  toggleLayer(k: LayerKey) { set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })); },
  setFilter(p: Partial<CmdState["filter"]>) { set((s) => ({ filter: { ...s.filter, ...p } })); },
  toggleType(groups: ObjectType[]) {
    set((s) => {
      const on = groups.every((g) => s.filter.types.includes(g));
      const types = on ? s.filter.types.filter((t) => !groups.includes(t)) : Array.from(new Set([...s.filter.types, ...groups]));
      return { filter: { ...s.filter, types } };
    });
  },
  setFollow(f: boolean) { set({ follow: f }); },
  setLeftTab(t: CmdState["leftTab"]) { set({ leftTab: t }); },
  setPanel(p: CmdState["panel"]) { set((s) => ({ panel: s.panel === p ? "none" : p })); },
  goLive() { set({ timeMode: "live", playing: false, speed: 1 }); },
  enterReplay(t: number) { set({ timeMode: "replay", replayT: t, playing: false }); },
  scrub(t: number) { set({ timeMode: "replay", replayT: t }); },
  play(p: boolean) { set((s) => ({ playing: p, timeMode: p ? "replay" : s.timeMode })); },
  setSpeed(v: number) { set({ speed: v }); },
  resetScene() { set((s) => ({ resetNonce: s.resetNonce + 1, follow: false, cameraMode: "perspective" })); },
};
