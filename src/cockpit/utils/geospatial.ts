import type {
  AirportTarget,
  DisposalStage,
  GeoPoint,
  LocalENU,
  RiskLevel,
  TargetCategory,
  TargetSummary,
  TrajectoryWaypoint,
} from '../types';

/** Real-world Aerodrome Reference Point for Baoshan Yunrui Airport (ICAO: ZPBS / IATA: BSD) */
export const ZPBS_ARP = {
  icao: 'ZPBS',
  iata: 'BSD',
  nameZh: '保山云瑞机场',
  nameEn: 'Baoshan Yunrui Airport',
  /* 跑道几何中心与真方位：卫星影像目视量测（PROVISIONAL，见 data/baoshanSurvey.ts） */
  lon: 99.1676,
  lat: 25.05206,
  elevationMsl: 1662,
  runwayHeadingDeg: 11.83, // 01 / 19 跑道真方位（影像量测）
  runwayLengthM: 2500,
  runwayWidthM: 45,
} as const;

const METERS_PER_DEG_LAT = 110750;
const METERS_PER_DEG_LON = 111320 * Math.cos((ZPBS_ARP.lat * Math.PI) / 180);

export function enuToGeo(enu: LocalENU, origin = ZPBS_ARP): GeoPoint {
  return {
    lon: origin.lon + enu.east / METERS_PER_DEG_LON,
    lat: origin.lat + enu.north / METERS_PER_DEG_LAT,
    alt: enu.up,
  };
}

export function geoToEnu(geo: GeoPoint, origin = ZPBS_ARP): LocalENU {
  return {
    east: (geo.lon - origin.lon) * METERS_PER_DEG_LON,
    north: (geo.lat - origin.lat) * METERS_PER_DEG_LAT,
    up: geo.alt,
  };
}

/**
 * Rotates runway-aligned coordinates (x = across runway positive East, y = along runway positive North-01)
 * into local ENU meters centered on ARP.
 *
 * 业务约定：横向偏移为正 = 航站楼一侧（与后台态势示意图一致）。
 * 实地航站楼位于跑道西侧，故在此唯一处取反，避免各数据源分别换算。
 */
export function runwayToEnu(
  crossTrackEastM: number,
  alongTrackNorthM: number,
  upM = 0,
  headingDeg: number = ZPBS_ARP.runwayHeadingDeg
): LocalENU {
  const rad = (headingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  crossTrackEastM = -crossTrackEastM;
  return {
    east: crossTrackEastM * cos + alongTrackNorthM * sin,
    north: -crossTrackEastM * sin + alongTrackNorthM * cos,
    up: upM,
  };
}

export function computeBearingDeg(from: Pick<LocalENU, 'east' | 'north'>, to: Pick<LocalENU, 'east' | 'north'>): number {
  const de = to.east - from.east;
  const dn = to.north - from.north;
  if (Math.abs(de) < 1e-6 && Math.abs(dn) < 1e-6) return 0;
  const deg = (Math.atan2(de, dn) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function distanceMeters2D(
  a: Pick<LocalENU, 'east' | 'north'>,
  b: Pick<LocalENU, 'east' | 'north'>
): number {
  return Math.hypot(b.east - a.east, b.north - a.north);
}

export interface InterpolatedState {
  east: number;
  north: number;
  alt: number;
  speedMps: number;
  headingDeg: number;
  geo: GeoPoint;
}

export function interpolateWaypoints(
  waypoints: TrajectoryWaypoint[],
  minute: number,
  fallbackHeadingDeg = 0
): InterpolatedState {
  if (waypoints.length === 0) {
    const geo = enuToGeo({ east: 0, north: 0, up: 0 });
    return { east: 0, north: 0, alt: 0, speedMps: 0, headingDeg: fallbackHeadingDeg, geo };
  }
  if (waypoints.length === 1) {
    const w = waypoints[0];
    return {
      east: w.east,
      north: w.north,
      alt: w.alt,
      speedMps: w.speedMps,
      headingDeg: fallbackHeadingDeg,
      geo: enuToGeo({ east: w.east, north: w.north, up: w.alt }),
    };
  }

  const sorted = [...waypoints].sort((a, b) => a.minute - b.minute);
  if (minute <= sorted[0].minute) {
    const w0 = sorted[0];
    const w1 = sorted[1];
    return {
      east: w0.east,
      north: w0.north,
      alt: w0.alt,
      speedMps: w0.speedMps,
      headingDeg: computeBearingDeg(w0, w1),
      geo: enuToGeo({ east: w0.east, north: w0.north, up: w0.alt }),
    };
  }
  if (minute >= sorted[sorted.length - 1].minute) {
    const prev = sorted[sorted.length - 2];
    const last = sorted[sorted.length - 1];
    return {
      east: last.east,
      north: last.north,
      alt: last.alt,
      speedMps: last.speedMps,
      headingDeg: computeBearingDeg(prev, last),
      geo: enuToGeo({ east: last.east, north: last.north, up: last.alt }),
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (minute >= a.minute && minute <= b.minute) {
      const span = Math.max(b.minute - a.minute, 1e-6);
      const t = (minute - a.minute) / span;
      const east = a.east + (b.east - a.east) * t;
      const north = a.north + (b.north - a.north) * t;
      const alt = a.alt + (b.alt - a.alt) * t;
      const speedMps = a.speedMps + (b.speedMps - a.speedMps) * t;
      return {
        east,
        north,
        alt,
        speedMps,
        headingDeg: computeBearingDeg(a, b),
        geo: enuToGeo({ east, north, up: alt }),
      };
    }
  }

  const last = sorted[sorted.length - 1];
  return {
    east: last.east,
    north: last.north,
    alt: last.alt,
    speedMps: last.speedMps,
    headingDeg: fallbackHeadingDeg,
    geo: enuToGeo({ east: last.east, north: last.north, up: last.alt }),
  };
}

export function formatSimTime(startHour: number, offsetMinutes: number): string {
  const totalSeconds = Math.round(startHour * 3600 + offsetMinutes * 60);
  const wrapped = ((totalSeconds % 86400) + 86400) % 86400;
  const hh = Math.floor(wrapped / 3600);
  const mm = Math.floor((wrapped % 3600) / 60);
  const ss = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatCoord(lon: number, lat: number): string {
  const latHem = lat >= 0 ? 'N' : 'S';
  const lonHem = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latHem}, ${Math.abs(lon).toFixed(4)}°${lonHem}`;
}

export function summarizeTargets(targets: AirportTarget[]): TargetSummary {
  const byCategory: Record<TargetCategory, number> = {
    bird: 0,
    uav: 0,
    aircraft: 0,
    vehicle: 0,
    personnel: 0,
    other: 0,
  };
  const byRisk: Record<RiskLevel, number> = {
    high: 0,
    medium: 0,
    low: 0,
  };
  for (const t of targets) {
    byCategory[t.category] += 1;
    byRisk[t.risk] += 1;
  }
  return { total: targets.length, byCategory, byRisk };
}

/**
 * Evaluates intrusion risk based on distance to the RWY 01/19 approach centerline and altitude AGL.
 */
export function assessBirdIntrusionRisk(
  enu: LocalENU,
  flockSize = 1
): { risk: RiskLevel; zoneName: string; distanceToRunwayM: number } {
  const halfLen = ZPBS_ARP.runwayLengthM / 2;
  const rad = (-ZPBS_ARP.runwayHeadingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cross = enu.east * cos - enu.north * sin;
  const along = enu.east * sin + enu.north * cos;

  const clampedAlong = Math.max(-halfLen, Math.min(halfLen, along));
  const distToRunway = Math.hypot(cross, along - clampedAlong);

  if (Math.abs(cross) < 350 && Math.abs(along) < halfLen + 1100 && enu.up < 650 && flockSize >= 8) {
    return { risk: 'high', zoneName: '跑道净空核心保护区', distanceToRunwayM: Math.round(distToRunway) };
  }
  if (Math.abs(cross) < 750 && Math.abs(along) < halfLen + 1800 && enu.up < 900) {
    return { risk: 'medium', zoneName: '进近缓冲监测区', distanceToRunwayM: Math.round(distToRunway) };
  }
  return { risk: 'low', zoneName: '外围常态巡查区', distanceToRunwayM: Math.round(distToRunway) };
}

export const DISPOSAL_ORDER: DisposalStage[] = [
  'detected',
  'identified',
  'assessed',
  'dispatched',
  'reviewed',
];

export const DISPOSAL_LABEL: Record<DisposalStage, string> = {
  detected: '发现',
  identified: '识别',
  assessed: '研判',
  dispatched: '处置',
  reviewed: '复核',
};

export function nextDisposalStage(current: DisposalStage): DisposalStage {
  const idx = DISPOSAL_ORDER.indexOf(current);
  if (idx < 0 || idx === DISPOSAL_ORDER.length - 1) return current;
  return DISPOSAL_ORDER[idx + 1];
}

export function buildRingPolygon(
  center: Pick<LocalENU, 'east' | 'north'>,
  radiusM: number,
  segments = 36
): GeoPoint[] {
  const pts: GeoPoint[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push(
      enuToGeo({
        east: center.east + Math.cos(theta) * radiusM,
        north: center.north + Math.sin(theta) * radiusM,
        up: 0,
      })
    );
  }
  return pts;
}
