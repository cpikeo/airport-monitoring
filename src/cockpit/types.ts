export type TargetCategory =
  | 'bird'
  | 'uav'
  | 'aircraft'
  | 'vehicle'
  | 'personnel'
  | 'other';

export type RiskLevel = 'high' | 'medium' | 'low';

export type DisposalStage =
  | 'detected'
  | 'identified'
  | 'assessed'
  | 'dispatched'
  | 'reviewed';

export type LayerKey =
  | 'facilities'
  | 'runway'
  | 'terminal'
  | 'perimeter'
  | 'sensors'
  | 'aircraft'
  | 'vehicles'
  | 'personnel'
  | 'birds'
  | 'riskZones'
  | 'trajectories'
  | 'alerts';

export type SceneViewMode = '3D' | '2.5D' | '2D';

export type ImageryMode = 'satellite' | 'dark' | 'offline';

export type CameraPresetKey =
  | 'global'
  | 'regional'
  | 'overview'
  | 'runway'
  | 'terminal'
  | 'birds'
  | 'airport'
  | 'airspace'
  | 'incident';

export interface GeoPoint {
  lon: number;
  lat: number;
  alt: number; // meters above airport ground datum (AGL for display / Cesium relative)
}

export interface LocalENU {
  east: number; // meters east of ARP
  north: number; // meters north of ARP
  up: number; // meters above ground datum
}

export interface TrajectoryWaypoint {
  minute: number; // simulation minute from 09:00 (0..180)
  east: number;
  north: number;
  alt: number; // AGL meters
  speedMps: number;
}

export interface AirportTarget {
  id: string;
  callsign: string;
  name: string;
  category: TargetCategory;
  risk: RiskLevel;
  status: string;
  altitudeLabel: string;
  altitudeMinM: number;
  altitudeMaxM: number;
  speedMps: number;
  headingDeg: number;
  source: string;
  updatedAt: string;
  zone: string;
  sensorId?: string;
  flockSize?: number;
  species?: string;
  route?: string;
  stand?: string;
  badgeId?: string;
  description: string;
  waypoints: TrajectoryWaypoint[];
  dataOrigin: 'simulated' | 'real_gis';
}

export interface AlertItem {
  id: string;
  targetId: string;
  title: string;
  category: TargetCategory;
  risk: RiskLevel;
  location: string;
  timestamp: string;
  minute: number;
  summary: string;
  stage: DisposalStage;
  source: string;
  trend: number[]; // 12-point risk curve (0..100)
}

export interface DeviceNode {
  id: string;
  code: string;
  name: string;
  type: 'radar' | 'eo_ir' | 'adsb' | 'acoustic' | 'perimeter' | 'weather';
  status: 'online' | 'degraded' | 'maintenance';
  east: number;
  north: number;
  heightM: number;
  coverageRadiusM: number;
  trackedTargetIds: string[];
  uptimePct: number;
  dataMode: 'simulated' | 'pending';
}

export interface IncidentLogEntry {
  id: string;
  minute: number;
  timestamp: string;
  title: string;
  targetId: string;
  risk: RiskLevel;
  stage: DisposalStage;
  operatorNote: string;
}

export interface AirportStand {
  id: string;
  east: number;
  north: number;
  headingDeg: number;
}

export interface TargetSummary {
  total: number;
  byCategory: Record<TargetCategory, number>;
  byRisk: Record<RiskLevel, number>;
}
