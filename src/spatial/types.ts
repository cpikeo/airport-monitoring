/** Unified Spatial Domain Model — shared by the server API, Cesium, MapLibre and every panel. */

export type ObjectType =
  | "bird" | "flock" | "drone" | "unknown_air" | "aircraft"
  | "vehicle" | "person" | "fod" | "unknown_ground" | "fence"
  | "sensor";

export type DataMode = "LIVE" | "SIMULATED" | "OFFLINE" | "UNKNOWN";
export type Verification = "VERIFIED" | "PROVISIONAL" | "UNVERIFIED" | "MISSING" | "SIMULATED";
export type Freshness = "FRESH" | "STALE" | "OFFLINE" | "UNKNOWN";
export type AltRef = "AGL" | "AMSL" | "ELLIPSOIDAL" | "LOCAL";
export type Risk = "high" | "mid" | "low" | "none";

export interface BusinessRef {
  collection: "alerts" | "vehicles" | "persons" | "runway" | "terminals" | "patrol";
  key: string;
}

export interface SpatialObject {
  object_id: string;
  object_type: ObjectType;
  label: string;
  track_id: string | null;
  /** WGS84 degrees */
  longitude: number;
  latitude: number;
  /** metres, referenced by altitude_reference */
  altitude: number;
  coordinate_reference: "WGS84";
  altitude_reference: AltRef;
  /** local ENU metres relative to the airport frame origin (runway midpoint) */
  enu: [number, number];
  heading: number; // deg true, clockwise from north
  speed: number; // m/s
  vertical_speed: number; // m/s
  count: number | null; // flock size
  source_id: string;
  data_mode: DataMode;
  verification_status: Verification;
  freshness: Freshness;
  confidence: number; // 0..1
  observed_at: string; // ISO 8601 with offset
  received_at: string;
  updated_at: string;
  risk: Risk;
  status: string;
  business: BusinessRef | null;
  /** alert ids linked to this object */
  alert_ids: string[];
  /** sensors whose configured coverage contains the object */
  detected_by: string[];
  /** extra, type-specific facts shown in the inspector */
  props: Record<string, string | number | null>;
}

export interface SensorObject extends SpatialObject {
  object_type: "sensor";
  sensor_kind: string;
  coverage_radius_m: number;
  coverage_basis: string;
  mast_height_m: number;
  mount_azimuth_deg: number;
  param_version: string;
  model_asset: string;
}

export interface TrackPoint {
  t: string;
  lon: number;
  lat: number;
  alt: number;
  speed: number;
  heading: number;
  vertical_speed: number;
  source_id: string;
  confidence: number;
}

export interface Track {
  track_id: string;
  object_id: string;
  altitude_reference: AltRef;
  points: TrackPoint[];
}

export interface Snapshot {
  at: string;
  mode: DataMode;
  objects: SpatialObject[];
  sensors: SensorObject[];
  generated_at: string;
  world: { seed: number; actors: number; routes: string[] };
}

export const TYPE_LABEL: Record<ObjectType, string> = {
  bird: "鸟类", flock: "鸟群", drone: "无人机", unknown_air: "不明空中目标", aircraft: "航空器",
  vehicle: "车辆", person: "人员", fod: "异物 FOD", unknown_ground: "不明地面目标", fence: "围界", sensor: "传感器",
};
export const isAir = (t: ObjectType) => t === "bird" || t === "flock" || t === "drone" || t === "unknown_air";
