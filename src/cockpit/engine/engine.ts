/**
 * 保山云瑞机场三维数字孪生引擎。
 * 真实世界在先：卫星影像 + DEM 地形 + 影像数字化要素；业务对象叠加其上。
 */
import type * as CesiumNS from "cesium";
import { BASE_STATIONS, type AlertItem } from "../../data/mock";
import { INITIAL_DEVICES, INITIAL_TARGETS } from "../data/baoshanAirport";
import {
  AIRFIELD_BOUNDARY,
  APRONS,
  BUILDINGS,
  RUNWAY_ENDS,
  SKYLIGHTS,
  STAND_POINTS,
  TAXIWAYS,
  TOWER_POINT,
  type LonLat,
} from "../data/baoshanSurvey";
import { RISK_COLOR, schematicToGeo } from "../model";
import type { AirportTarget, CameraPresetKey, ImageryMode, LayerKey, SceneViewMode } from "../types";
import { ZPBS_ARP, enuToGeo, geoToEnu, interpolateWaypoints, runwayToEnu } from "../utils/geospatial";
import { buildAircraftGlb, buildBirdGlb, buildDroneGlb, buildRadarTowerGlb, buildVehicleGlb } from "../utils/airportModels";
import { glbBufferToObjectUrl } from "../utils/glbBuilder";
import { createOfflineEarthDataUrl } from "../utils/proceduralAssets";
import { ALERT_GLYPH, marker, reticle, ring, tag, type Glyph } from "./sprites";
import { createTerrain } from "./terrain";

export interface CameraTelemetry {
  altitudeM: number;
  headingDeg: number;
  /** 画面中心处 100 屏幕像素对应的地面距离（米） */
  metersPer100px: number | null;
}

export interface EngineCallbacks {
  onSelectTarget?: (targetId: string) => void;
  onSelectDevice?: (deviceId: string) => void;
  onSelectAlert?: (alertId: string) => void;
  onSelectStation?: (code: string) => void;
  onHoverInfo?: (info: { title: string; subtitle: string; risk?: string; x: number; y: number } | null) => void;
  onCursor?: (pos: { lon: number; lat: number } | null) => void;
  onCameraTelemetry?: (t: CameraTelemetry) => void;
  onSceneIssue?: (message: string) => void;
}

declare global {
  interface Window {
    CESIUM_BASE_URL?: string;
    Cesium?: typeof CesiumNS;
  }
}

/** 超过该视距时，场内标记收拢为一个机场聚合标签 */
const NEAR = 8500;
const TITANIUM = "#c3ccd6";
const ICE = "#7fd4e8";
const AMBER = "#f0a23b";
const RED = "#f0525c";

const LAYER_KEYS: LayerKey[] = [
  "riskZones", "perimeter", "runway", "terminal", "facilities", "sensors",
  "trajectories", "vehicles", "personnel", "aircraft", "birds", "alerts",
];

const layerOf = (t: AirportTarget): LayerKey =>
  t.category === "vehicle" ? "vehicles"
  : t.category === "personnel" ? "personnel"
  : t.category === "bird" ? "birds"
  : t.category === "other" ? "facilities"
  : "aircraft";

const TARGET_GLYPH: Record<AirportTarget["category"], Glyph> = {
  aircraft: "aircraft", bird: "bird", uav: "drone", vehicle: "vehicle", personnel: "person", other: "other",
};

const targetColor = (t: AirportTarget) => (t.risk === "high" ? RED : t.risk === "medium" ? AMBER : t.category === "aircraft" ? "#dce7f2" : ICE);

const isAirborne = (t: AirportTarget) => t.altitudeMaxM > 20 && t.waypoints.length > 1;

export class BaoshanCesiumEngine {
  private readonly Cesium: typeof CesiumNS;
  private readonly viewer: CesiumNS.Viewer;
  private readonly callbacks: EngineCallbacks;
  private readonly handler: CesiumNS.ScreenSpaceEventHandler;
  private readonly layers = {} as Record<LayerKey, CesiumNS.CustomDataSource>;
  private readonly overlay: CesiumNS.CustomDataSource;
  private readonly targets = new Map<string, CesiumNS.Entity>();
  private readonly positions = new Map<string, CesiumNS.Cartesian3>();
  private readonly trails = new Map<string, { past: CesiumNS.Entity; next: CesiumNS.Entity }>();
  private readonly flock: { entity: CesiumNS.Entity; flockId: string; east: number; north: number; up: number; phase: number }[] = [];
  private readonly alertsById = new Map<string, AlertItem>();
  private readonly urls: Record<string, string> = {};
  private readonly marks = new Map<string, { signature: string; ids: string[] }>();
  private revision = 0;
  private morphDone?: () => void;
  private readonly images = new WeakMap<CesiumNS.Entity, HTMLCanvasElement>();
  private selectedId: string | null = null;
  private followId: string | null = null;
  private minute = 0;
  private trailMinute = -99;
  private timers: number[] = [];
  private destroyed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    if (!window.Cesium) throw new Error("CesiumJS 引擎脚本未加载");
    const Cesium = (this.Cesium = window.Cesium);
    this.callbacks = callbacks;
    Cesium.Ion.defaultAccessToken = "";

    const software = isSoftwareGl();
    const imagery = this.imagery("satellite");
    this.viewer = new Cesium.Viewer(container, {
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      navigationHelpButton: false,
      shouldAnimate: true,
      terrainProvider: createTerrain(Cesium, () => callbacks.onSceneIssue?.("地形服务不可达，部分区域以平面显示")),
      baseLayer: new Cesium.ImageryLayer(imagery),
      contextOptions: { webgl: { antialias: !software, powerPreference: "high-performance" } },
    });

    const { scene } = this.viewer;
    scene.backgroundColor = Cesium.Color.fromCssColorString("#080b10");
    scene.globe.baseColor = Cesium.Color.fromCssColorString("#111820");
    scene.globe.depthTestAgainstTerrain = false;
    scene.globe.maximumScreenSpaceError = software ? 2.2 : 1.5;
    scene.fog.enabled = true;
    scene.fog.density = 0.00012;
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.saturationShift = -0.35;
      scene.skyAtmosphere.brightnessShift = -0.25;
    }
    if (scene.moon) scene.moon.show = false;
    if (scene.sun) scene.sun.show = false;
    this.viewer.clock.currentTime = Cesium.JulianDate.fromIso8601("2026-12-23T03:00:00Z");
    this.viewer.resolutionScale = software ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.grade(this.viewer.imageryLayers.get(0));

    const glb = (k: string, b: ArrayBuffer) => (this.urls[k] = glbBufferToObjectUrl(b));
    glb("ac", buildAircraftGlb([0.1, 0.42, 0.72, 1]));
    glb("ac-alt", buildAircraftGlb([0.55, 0.62, 0.7, 1]));
    glb("fire", buildVehicleGlb("fire"));
    glb("fuel", buildVehicleGlb("fuel"));
    glb("patrol", buildVehicleGlb("patrol"));
    glb("follow", buildVehicleGlb("follow"));
    glb("drone", buildDroneGlb());
    glb("bird", buildBirdGlb(true));
    glb("radar", buildRadarTowerGlb(true));
    glb("radar-warn", buildRadarTowerGlb(false));

    for (const key of LAYER_KEYS) {
      this.layers[key] = new Cesium.CustomDataSource(key);
      this.viewer.dataSources.add(this.layers[key]);
    }
    this.overlay = new Cesium.CustomDataSource("selection");
    this.viewer.dataSources.add(this.overlay);

    this.buildAirfield();
    this.buildStructures();
    this.buildZones();
    this.buildSensors();
    this.buildTargets();
    this.updateDynamicPositions(84.6);
    this.flyToPreset("overview", true);

    this.handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    this.wireInput();

    this.viewer.camera.percentageChanged = 0.01;
    this.viewer.camera.changed.addEventListener(this.emitTelemetry);
    this.viewer.camera.moveEnd.addEventListener(this.emitTelemetry);
  }

  /* ------------------------------ 基础 ------------------------------ */
  private grade(layer: CesiumNS.ImageryLayer) {
    layer.brightness = 0.88;
    layer.contrast = 1.12;
    layer.saturation = 0.58;
    layer.gamma = 0.96;
  }

  private imagery(mode: ImageryMode): CesiumNS.ImageryProvider {
    const Cesium = this.Cesium;
    if (mode === "offline")
      return new Cesium.SingleTileImageryProvider({
        url: createOfflineEarthDataUrl(),
        tileWidth: 1024,
        tileHeight: 512,
        rectangle: Cesium.Rectangle.MAX_VALUE,
      });
    const service = mode === "dark" ? "Canvas/World_Dark_Gray_Base" : "World_Imagery";
    const provider = new Cesium.UrlTemplateImageryProvider({
      url: `https://server.arcgisonline.com/ArcGIS/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`,
      credit: mode === "dark" ? "Esri Dark Gray Canvas" : "Esri World Imagery",
      maximumLevel: mode === "dark" ? 16 : 18,
    });
    provider.errorEvent.addEventListener(() => {
      if (!this.destroyed) this.callbacks.onSceneIssue?.("在线影像加载受限，可切换为离线底图");
    });
    return provider;
  }

  private color(css: string, alpha = 1) {
    return this.Cesium.Color.fromCssColorString(css).withAlpha(alpha);
  }
  private ll([lon, lat]: LonLat, h = 0) {
    return this.Cesium.Cartesian3.fromDegrees(lon, lat, h);
  }
  /** 跑道坐标系（正向 = 航站楼一侧） */
  private rw(cross: number, along: number, h = 0) {
    const g = enuToGeo(runwayToEnu(cross, along, h));
    return this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, h);
  }
  private line(layer: LayerKey, positions: CesiumNS.Cartesian3[], css: string, alpha: number, width = 1, dash = 0, far = 2e7) {
    const material = dash
      ? new this.Cesium.PolylineDashMaterialProperty({ color: this.color(css, alpha), dashLength: dash })
      : this.color(css, alpha);
    return this.layers[layer].entities.add({
      polyline: { positions, width, material, distanceDisplayCondition: new this.Cesium.DistanceDisplayCondition(0, far) },
    });
  }
  private sprite(image: HTMLCanvasElement, extra: CesiumNS.BillboardGraphics.ConstructorOptions = {}) {
    return {
      image,
      scale: 0.5,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      distanceDisplayCondition: new this.Cesium.DistanceDisplayCondition(0, NEAR),
      ...extra,
    };
  }
  private label(layer: LayerKey, position: CesiumNS.Cartesian3, image: HTMLCanvasElement, far = 9000, near = 0) {
    return this.layers[layer].entities.add({
      position,
      billboard: this.sprite(image, {
        verticalOrigin: this.Cesium.VerticalOrigin.BOTTOM,
        distanceDisplayCondition: new this.Cesium.DistanceDisplayCondition(near, far),
      }),
    });
  }

  /* ------------------------------ 飞行区 ------------------------------ */
  private buildAirfield() {
    const half = ZPBS_ARP.runwayLengthM / 2;
    const w = ZPBS_ARP.runwayWidthM / 2;
    this.layers.runway.entities.add({
      polygon: {
        hierarchy: [this.rw(-w, -half), this.rw(w, -half), this.rw(w, half), this.rw(-w, half)],
        material: this.color("#05080c", 0.34),
        height: 0.3,
      },
    });
    for (const s of [-w, w]) this.line("runway", [this.rw(s, -half, 1), this.rw(s, half, 1)], "#eef4fa", 0.85, 1.5);
    this.line("runway", [this.rw(0, -half + 90, 1), this.rw(0, half - 90, 1)], "#eef4fa", 0.8, 1.2, 18);
    for (const [name, end] of [["01", RUNWAY_ENDS[1]], ["19", RUNWAY_ENDS[0]]] as const)
      this.label("runway", this.ll(end, 6), tag(`RWY ${name}`, "", "#eef4fa"), 14000);
    for (const sign of [-1, 1])
      for (let i = 1; i <= 8; i++)
        this.layers.runway.entities.add({
          position: this.rw(0, sign * (half + i * 55), 2),
          point: { pixelSize: 3, color: this.color("#f4f1e6", 0.85), distanceDisplayCondition: new this.Cesium.DistanceDisplayCondition(0, 9000) },
        });
    for (const pts of Object.values(TAXIWAYS)) this.line("runway", pts.map((p) => this.ll(p, 1)), "#e9bd5b", 0.7, 1.2, 0, 9000);
    for (const pts of Object.values(APRONS))
      this.line("runway", [...pts, pts[0]].map((p) => this.ll(p, 1)), TITANIUM, 0.4, 1, 0, 9000);

    const ring3 = AIRFIELD_BOUNDARY.map((p) => this.ll(p));
    ring3.push(ring3[0]);
    this.layers.perimeter.entities.add({
      wall: { positions: ring3, maximumHeights: ring3.map(() => 12), minimumHeights: ring3.map(() => 0), material: this.color(ICE, 0.09) },
    });
    this.line("perimeter", AIRFIELD_BOUNDARY.concat([AIRFIELD_BOUNDARY[0]]).map((p) => this.ll(p, 12)), ICE, 0.55, 1.2);
  }

  /** 建筑体量：轮廓取自影像，高度为示意值 */
  private buildStructures() {
    const Cesium = this.Cesium;
    for (const b of BUILDINGS) {
      const hero = b.id.startsWith("t1");
      this.layers[hero ? "terminal" : "facilities"].entities.add({
        id: `building:${b.id}`,
        polygon: {
          hierarchy: b.ring.map((p) => this.ll(p)),
          height: 0,
          extrudedHeight: b.id === "t1" ? b.height - 4 : b.height,
          material: this.color(b.id === "t1" ? "#34495c" : hero ? "#dfe5ec" : "#8b98a8", hero ? 0.94 : 0.62),
          outline: true,
          outlineColor: this.color(hero ? "#f2f6fa" : "#b8c4d1", hero ? 0.75 : 0.4),
        },
      });
    }
    /* 航站楼分层：深色玻璃幕墙之上是钛银屋面 */
    const t1 = BUILDINGS.find((b) => b.id === "t1")!;
    this.layers.terminal.entities.add({
      id: "building:t1-roof",
      polygon: {
        hierarchy: t1.ring.map((p) => this.ll(p)),
        height: t1.height - 4,
        extrudedHeight: t1.height,
        material: this.color("#c9d3de"),
        outline: true,
        outlineColor: this.color("#f4f8fb", 0.9),
      },
    });
    for (const p of SKYLIGHTS)
      this.layers.terminal.entities.add({
        position: this.ll(p, 16.4),
        ellipse: { semiMajorAxis: 9, semiMinorAxis: 9, height: 16.4, material: this.color("#24485c", 0.95) },
      });
    this.label("terminal", this.ll(SKYLIGHTS[1], 34), tag("T1 航站楼", "", ICE), 9000);

    STAND_POINTS.forEach((p, i) => {
      const id = `S0${i + 1}`;
      const s = geoToEnu({ lon: p[0], lat: p[1], alt: 0 });
      const h = (ZPBS_ARP.runwayHeadingDeg * Math.PI) / 180;
      /* 廊桥：自机头向西延伸至航站楼立面 */
      const at = (d: number): LonLat => {
        const g = enuToGeo({ east: s.east - Math.cos(h) * d, north: s.north + Math.sin(h) * d, up: 0 });
        return [g.lon, g.lat];
      };
      this.layers.terminal.entities.add({
        corridor: { positions: [this.ll(at(20)), this.ll(at(50))], width: 4, height: 4, extrudedHeight: 7.5, material: this.color(TITANIUM, 0.95) },
      });
      this.label("terminal", this.ll(at(-24), 2), tag(id), 1500);
    });

    const [lon, lat] = TOWER_POINT;
    this.layers.facilities.entities.add({
      position: Cesium.Cartesian3.fromDegrees(lon, lat, 17),
      cylinder: { length: 34, topRadius: 3.2, bottomRadius: 4.5, material: this.color(TITANIUM) },
    });
    this.layers.facilities.entities.add({
      position: Cesium.Cartesian3.fromDegrees(lon, lat, 37),
      cylinder: { length: 6, topRadius: 8, bottomRadius: 6, material: this.color("#2c5a70") },
    });
    this.label("facilities", Cesium.Cartesian3.fromDegrees(lon, lat, 46), tag("塔台 · 位置待核实", "", TITANIUM), 3400);
  }

  /** 净空与保护区（示意范围，非公布的净空限制面） */
  private buildZones() {
    const zone = (pts: [number, number][], css: string, fill: number, edge: number, dash = 14) => {
      const ring3 = pts.map(([c, a]) => this.rw(c, a, 1.5));
      if (fill)
        this.layers.riskZones.entities.add({ polygon: { hierarchy: ring3, height: 0.8, material: this.color(css, fill) } });
      this.line("riskZones", [...ring3, ring3[0]], css, edge, 1.2, dash);
    };
    zone([[-150, -1330], [150, -1330], [150, 1330], [-150, 1330]], AMBER, 0, 0.55);
    for (const s of [-1, 1])
      zone([[-150, s * 1330], [150, s * 1330], [480, s * 3300], [-480, s * 3300]], ICE, 0.05, 0.55);
    this.label("riskZones", this.rw(0, 2350, 4), tag("19 端进近保护区 · 示意", "", ICE), 14000, 1500);
    this.label("riskZones", this.rw(0, -2350, 4), tag("01 端进近保护区 · 示意", "", ICE), 14000, 1500);
  }

  private buildSensors() {
    const Cesium = this.Cesium;
    const ds = this.layers.sensors.entities;
    BASE_STATIONS.forEach((bs, i) => {
      const g = schematicToGeo(bs.pos);
      const base: LonLat = [g.lon, g.lat];
      this.line("sensors", [this.ll(base), this.ll(base, 45)], ICE, 0.9, 2);
      ds.add({
        id: `station:${bs.code}`,
        position: this.ll(base, 45),
        billboard: this.sprite(marker("sensor", ICE, "round"), { scale: 0.42 }),
      });
      this.label("sensors", this.ll(base, 62), tag(`5G-A 0${i + 1}`, "", ICE), 2600);
      const circle = Array.from({ length: 73 }, (_, k) => {
        const a = (k / 72) * Math.PI * 2;
        const e = geoToEnu(g);
        const p = enuToGeo({ east: e.east + Math.cos(a) * 420, north: e.north + Math.sin(a) * 420, up: 0 });
        return Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 1);
      });
      this.line("sensors", circle, ICE, 0.24, 1);
    });
    for (const d of INITIAL_DEVICES) {
      const g = enuToGeo({ east: d.east, north: d.north, up: 0 });
      const position = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 0);
      ds.add({
        id: `device:${d.id}`,
        position,
        model: { uri: this.urls[d.status === "online" ? "radar" : "radar-warn"], minimumPixelSize: 20, maximumScale: 6 },
      });
    }
  }

  /* ------------------------------ 动态目标 ------------------------------ */
  private orientation(position: CesiumNS.Cartesian3, headingDeg: number, pitch = 0) {
    const Cesium = this.Cesium;
    return Cesium.Transforms.headingPitchRollQuaternion(
      position,
      new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(headingDeg - 90), Cesium.Math.toRadians(pitch), 0),
    );
  }

  private buildTargets() {
    const Cesium = this.Cesium;
    for (const t of INITIAL_TARGETS) {
      const layer = this.layers[layerOf(t)];
      const position = Cesium.Cartesian3.ZERO;
      let entity: CesiumNS.Entity.ConstructorOptions = { id: t.id, position };
      if (t.category === "aircraft") {
        entity.model = { uri: this.urls[t.risk === "low" && isAirborne(t) ? "ac" : "ac-alt"], minimumPixelSize: isAirborne(t) ? 48 : 28, maximumScale: 40 };
      } else if (t.category === "vehicle") {
        const key = t.id.includes("arff") ? "fire" : t.id.includes("fuel") ? "fuel" : t.id.includes("fme") ? "follow" : "patrol";
        entity.model = { uri: this.urls[key], scale: 1.4, minimumPixelSize: 18, maximumScale: 30 };
      } else if (t.category === "uav") {
        entity.model = { uri: this.urls.drone, scale: 3, minimumPixelSize: 30, maximumScale: 40 };
        entity.billboard = this.sprite(marker("drone", targetColor(t), "round"), { pixelOffset: new Cesium.Cartesian2(0, -24), scale: 0.45 });
      } else if (t.category === "bird") {
        entity.point = {
          pixelSize: t.risk === "low" ? 4 : 6,
          color: this.color(targetColor(t), t.risk === "low" ? 0.75 : 1),
          outlineColor: this.color("#080b10", 0.8),
          outlineWidth: 1,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        };
      } else {
        entity.billboard = this.sprite(marker(TARGET_GLYPH[t.category], ICE, "round"), { scale: 0.34 });
      }
      this.targets.set(t.id, layer.entities.add(entity));

      if (t.waypoints.length > 1) {
        const css = targetColor(t);
        const past = this.layers.trajectories.entities.add({ polyline: { positions: [], width: 2, material: this.color(css, 0.85) } });
        const next = this.layers.trajectories.entities.add({
          polyline: { positions: [], width: 1.2, material: new Cesium.PolylineDashMaterialProperty({ color: this.color(css, 0.6), dashLength: 10 }) },
        });
        this.trails.set(t.id, { past, next });
      }

      if (t.category === "bird" && t.id.startsWith("bird-flock")) {
        const count = t.risk === "high" ? 16 : 8;
        for (let i = 0; i < count; i++) {
          const a = i * 2.4;
          const r = 22 + Math.sqrt(i) * 30;
          this.flock.push({
            flockId: t.id,
            entity: this.layers.birds.entities.add({
              id: `subbird:${t.id}:${i}`,
              position,
              model: { uri: this.urls.bird, scale: 0.7, minimumPixelSize: 11, maximumScale: 20, color: this.color(targetColor(t)), colorBlendMode: Cesium.ColorBlendMode.MIX, colorBlendAmount: 0.45 },
            }),
            east: Math.cos(a) * r,
            north: Math.sin(a) * r,
            up: ((i % 3) - 1) * 22,
            phase: i * 0.8,
          });
        }
      }
    }
  }

  private sample(t: AirportTarget, minute: number) {
    const s = interpolateWaypoints(t.waypoints, minute, t.headingDeg);
    return { s, pos: this.Cesium.Cartesian3.fromDegrees(s.geo.lon, s.geo.lat, Math.max(s.alt, 1.5)) };
  }

  public updateDynamicPositions(minute: number) {
    if (this.destroyed) return;
    const Cesium = this.Cesium;
    this.minute = minute;
    const refreshTrails = Math.abs(minute - this.trailMinute) > 0.5;
    if (refreshTrails) this.trailMinute = minute;

    for (const t of INITIAL_TARGETS) {
      const entity = this.targets.get(t.id)!;
      const { s, pos } = this.sample(t, minute);
      this.positions.set(t.id, pos);
      entity.position = new Cesium.ConstantPositionProperty(pos);
      if (entity.model) {
        const pitch = t.id === "ac-mu5723" && s.alt > 20 ? -3 : t.id === "ac-ca4182" && s.alt > 20 ? 8 : 0;
        entity.orientation = new Cesium.ConstantProperty(this.orientation(pos, s.headingDeg, pitch));
      }
      if (refreshTrails) this.updateTrail(t);
    }

    const time = performance.now() / 1000;
    for (const b of this.flock) {
      const t = INITIAL_TARGETS.find((x) => x.id === b.flockId)!;
      const { s } = this.sample(t, minute);
      const g = enuToGeo({
        east: s.east + b.east + Math.sin(time * 0.6 + b.phase) * 14,
        north: s.north + b.north + Math.cos(time * 0.5 + b.phase) * 14,
        up: s.alt + b.up,
      });
      const pos = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, g.alt);
      b.entity.position = new Cesium.ConstantPositionProperty(pos);
      b.entity.orientation = new Cesium.ConstantProperty(this.orientation(pos, s.headingDeg));
    }
    this.updateSelection();
  }

  /** 实线 = 已发生航迹；虚线 = 预测航迹。仅关键目标与当前选中目标显示 */
  private updateTrail(t: AirportTarget) {
    const trail = this.trails.get(t.id);
    if (!trail) return;
    const show = t.id === this.selectedId || (t.risk !== "low" && isAirborne(t)) || (t.category === "aircraft" && isAirborne(t));
    trail.past.show = show;
    trail.next.show = show;
    if (!show) return;
    const at = (m: number) => this.sample(t, m).pos;
    const marks = t.waypoints.map((w) => w.minute);
    const from = t.id === this.selectedId ? marks[0] : Math.max(marks[0], this.minute - 24);
    const to = t.id === this.selectedId ? marks[marks.length - 1] : this.minute + 18;
    const path = (a: number, b: number) =>
      b <= a ? [] : [at(a), ...marks.filter((m) => m > a && m < b).map(at), at(b)];
    trail.past.polyline!.positions = new this.Cesium.ConstantProperty(path(from, this.minute));
    trail.next.polyline!.positions = new this.Cesium.ConstantProperty(path(this.minute, to));
  }

  /** 关键目标标签 + 选中框 */
  private updateSelection() {
    const Cesium = this.Cesium;
    const wanted = new Set(["bird-flock-01", "uav-01", "ac-mu5723"]);
    if (this.selectedId) wanted.add(this.selectedId);
    for (const t of INITIAL_TARGETS) {
      const id = `focus:${t.id}`;
      const e = this.overlay.entities.getById(id);
      if (!wanted.has(t.id) || !this.layers[layerOf(t)].show) {
        if (e) this.overlay.entities.remove(e);
        continue;
      }
      const pos = this.positions.get(t.id)!;
      const st = interpolateWaypoints(t.waypoints, this.minute, t.headingDeg);
      const sel = t.id === this.selectedId;
      const sub = st.alt > 20 ? `高度 ${Math.round(st.alt / 5) * 5} m · ${Math.round((st.speedMps * 3.6) / 10) * 10} km/h` : t.status;
      const title = t.flockSize && t.risk !== "low" ? `${t.callsign}  鸟群 ×${t.flockSize}` : t.callsign;
      this.place(id, pos, tag(title, sub, targetColor(t)), {
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
        pixelOffset: new Cesium.Cartesian2(20, -16),
      });
      if (sel) this.place("reticle", pos, reticle(targetColor(t)));
    }
    if (!this.selectedId) this.overlay.entities.removeById("reticle");
  }

  /** 逐帧只移动位置；贴图变化时才重建图元 */
  private place(id: string, position: CesiumNS.Cartesian3, image: HTMLCanvasElement, extra: CesiumNS.BillboardGraphics.ConstructorOptions = {}) {
    const C = this.Cesium;
    const e = this.overlay.entities.getById(id) ?? this.overlay.entities.add({ id, position });
    e.position = new C.ConstantPositionProperty(position);
    if (!e.billboard || this.images.get(e) !== image) {
      this.images.set(e, image);
      e.billboard = new C.BillboardGraphics(this.sprite(image, extra));
    }
  }

  public setSelectedTarget(id: string | null) {
    this.selectedId = id;
    this.trailMinute = this.minute;
    for (const t of INITIAL_TARGETS) this.updateTrail(t);
    this.updateSelection();
  }

  /* ------------------------------ 告警 ------------------------------ */
  private alertPoint(a: AlertItem, up: number) {
    const g = schematicToGeo(a.pos);
    return this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, up);
  }
  private alertHead(a: AlertItem) {
    return a.altitude ?? (a.risk === "high" ? 90 : 60);
  }

  /** 以后台告警数据为唯一来源同步告警标记；仅重建发生变化的条目，避免整体闪烁 */
  public setAlerts(alerts: AlertItem[], selectedId: string | null) {
    if (this.destroyed) return;
    this.alertsById.clear();
    const keep = new Set<string>();
    alerts.forEach((a, i) => {
      this.alertsById.set(a.id, a);
      const sel = a.id === selectedId;
      keep.add(a.id);
      this.syncMarks(a.id, `${a.status}|${a.risk}|${a.closed}|${sel}`, (add) => this.drawAlert(a, sel, i, add));
    });
    const open = alerts.filter((a) => !a.closed);
    const high = open.some((a) => a.risk === "high");
    keep.add("summary");
    this.syncMarks("summary", `${open.length}|${high}`, (add) =>
      add("airport-summary", {
        position: this.rw(0, 0, 60),
        billboard: this.sprite(tag("保山云瑞机场 · ZPBS", `${open.length} 条未闭环告警`, high ? RED : ICE), {
          verticalOrigin: this.Cesium.VerticalOrigin.BOTTOM,
          distanceDisplayCondition: new this.Cesium.DistanceDisplayCondition(NEAR, 40_000_000),
        }),
      }),
    );
    for (const [key, mark] of this.marks)
      if (!keep.has(key)) {
        mark.ids.forEach((id) => this.layers.alerts.entities.removeById(id));
        this.marks.delete(key);
      }
  }

  private syncMarks(key: string, signature: string, draw: (add: (kind: string, e: CesiumNS.Entity.ConstructorOptions) => void) => void) {
    const ds = this.layers.alerts.entities;
    const old = this.marks.get(key);
    if (old?.signature === signature) return;
    old?.ids.forEach((id) => ds.removeById(id));
    const ids: string[] = [];
    const revision = ++this.revision;
    draw((kind, e) => {
      /* 实体 ID 带版本号：避免同名实体删除后立即复用导致的图元丢失 */
      const id = `${kind}#${revision}`;
      ds.add({ ...e, id });
      ids.push(id);
    });
    this.marks.set(key, { signature, ids });
  }

  private drawAlert(a: AlertItem, sel: boolean, i: number, add: (kind: string, e: CesiumNS.Entity.ConstructorOptions) => void) {
    const Cesium = this.Cesium;
      if (a.closed && !sel) {
        add(`alert:${a.id}`, { position: this.alertPoint(a, 4), point: { pixelSize: 5, color: this.color("#8391a3", 0.8), disableDepthTestDistance: Number.POSITIVE_INFINITY, distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, NEAR) } });
        return;
      }
      const css = a.closed ? "#57c79a" : RISK_COLOR[a.risk];
      const top = this.alertHead(a);
      const head = this.alertPoint(a, top);
      add(`alert:${a.id}`, {
        position: head,
        polyline: { positions: [this.alertPoint(a, 1), head], width: sel ? 2 : 1, material: this.color(css, 0.9), distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, NEAR) },
        billboard: this.sprite(marker(ALERT_GLYPH[a.type] ?? "anomaly", css, "diamond", sel), { scale: sel ? 0.62 : a.risk === "high" ? 0.48 : 0.42 }),
      });
      if (a.risk === "high" || sel)
        add(`alert-zone:${a.id}`, {
          position: this.alertPoint(a, 1),
          ellipse: { semiMajorAxis: sel ? 90 : 48, semiMinorAxis: sel ? 90 : 48, height: 1.2, material: this.color(css, sel ? 0.22 : 0.14), outline: true, outlineColor: this.color(css, 0.9) },
        });
      if (sel) {
        add(`alert-pulse:${a.id}`, {
          position: head,
          billboard: this.sprite(ring(css), {
            scale: new Cesium.CallbackProperty(() => 0.45 + ((performance.now() / 1800 + i) % 1) * 0.8, false),
            color: new Cesium.CallbackProperty(() => Cesium.Color.WHITE.withAlpha(1 - ((performance.now() / 1800 + i) % 1)), false),
          }),
        });
        add(`alert-tag:${a.id}`, {
          position: head,
          billboard: this.sprite(tag(`${a.title} · ${a.status}`, `${a.area} · ${a.time.slice(11, 16)}`, css), {
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -30),
          }),
        });
      }
  }

  /* ------------------------------ 相机 ------------------------------ */
  private stopMotion() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.followId = null;
    this.viewer.trackedEntity = undefined;
    this.viewer.camera.cancelFlight();
  }

  private flyTo(center: CesiumNS.Cartesian3, headingDeg: number, pitchDeg: number, range: number, duration = 1.5) {
    /* 2D→3D 过渡初期 scene.mode 尚未变化，须以自身状态判断 */
    if (this.morphDone) return;
    const C = this.Cesium;
    const offset = new C.HeadingPitchRange(C.Math.toRadians(headingDeg), C.Math.toRadians(pitchDeg), range);
    const mode = this.viewer.scene.mode;
    if (mode === C.SceneMode.SCENE2D) {
      const c = C.Cartographic.fromCartesian(center);
      this.viewer.camera.flyTo({ destination: C.Cartesian3.fromRadians(c.longitude, c.latitude, range * 1.3), duration });
    } else this.viewer.camera.flyToBoundingSphere(new C.BoundingSphere(center, 1), { offset, duration });
  }

  public flyToPreset(preset: CameraPresetKey, instant = false) {
    /* 模式切换进行中时不打断，切换结束后会自动取景 */
    if (this.destroyed || this.morphDone) return;
    this.stopMotion();
    const d = instant ? 0 : 1.6;
    switch (preset) {
      case "overview":
        return this.flyTo(this.rw(120, 140), 296, -24, 3500, d);
      case "runway":
        return this.flyTo(this.rw(0, -350), 11.8, -20, 1900, d);
      case "terminal":
        return this.flyTo(this.rw(380, -220), 278, -28, 820, d);
      case "birds":
        this.flyTo(this.positions.get("bird-flock-01")!, 318, -18, 1500, d);
        return this.setSelectedTarget("bird-flock-01");
      case "regional":
        return this.flyTo(this.rw(200, 0), 320, -32, 15000, d);
      case "global":
        this.viewer.camera.flyTo({ destination: this.Cesium.Cartesian3.fromDegrees(ZPBS_ARP.lon, ZPBS_ARP.lat, 16_000_000), duration: instant ? 0 : 2.2 });
    }
  }

  public playGlobalToAirportTour() {
    this.flyToPreset("global");
    this.timers.push(
      window.setTimeout(() => this.flyTo(this.rw(200, 0), 320, -40, 15000, 3), 2600),
      window.setTimeout(() => this.flyToPreset("overview"), 6200),
    );
  }

  public focusAlert(id: string) {
    const a = this.alertsById.get(id);
    if (!a || this.destroyed) return;
    this.stopMotion();
    this.flyTo(this.alertPoint(a, this.alertHead(a) * 0.5), 298, -28, 900);
  }

  public focusStation(code: string) {
    const bs = BASE_STATIONS.find((b) => b.code === code);
    if (!bs || this.destroyed) return;
    this.stopMotion();
    const g = schematicToGeo(bs.pos);
    this.flyTo(this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 20), 298, -34, 1400);
  }

  public focusDevice(id: string) {
    const d = INITIAL_DEVICES.find((x) => x.id === id);
    if (!d || this.destroyed) return;
    this.stopMotion();
    const g = enuToGeo({ east: d.east, north: d.north, up: 12 });
    this.flyTo(this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 12), 298, -28, 520);
  }

  public focusTarget(id: string) {
    const pos = this.positions.get(id);
    if (!pos || this.destroyed) return;
    this.stopMotion();
    this.setSelectedTarget(id);
    const t = INITIAL_TARGETS.find((x) => x.id === id)!;
    this.flyTo(pos, 298, -25, t.category === "aircraft" ? 950 : t.category === "bird" ? 850 : 460);
  }

  public setFollowTarget(id: string | null) {
    if (this.destroyed) return;
    this.stopMotion();
    this.followId = id;
    const entity = id ? this.targets.get(id) : undefined;
    if (entity) {
      entity.viewFrom = new this.Cesium.ConstantPositionProperty(new this.Cesium.Cartesian3(420, -260, 260));
      this.viewer.trackedEntity = entity;
    }
  }

  /** 画面中心的地理位置，用于 2D / 3D 切换时保持视野一致 */
  private viewCenter() {
    const { camera, scene } = this.viewer;
    const c = new this.Cesium.Cartesian2(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2);
    return camera.pickEllipsoid(c) ?? this.rw(120, -40);
  }

  public setSceneMode(mode: SceneViewMode) {
    if (this.destroyed) return;
    const C = this.Cesium;
    const { scene } = this.viewer;
    this.morphDone?.();
    this.morphDone = undefined;
    if (scene.mode === C.SceneMode.MORPHING) scene.completeMorph();
    const target = mode === "3D" ? C.SceneMode.SCENE3D : mode === "2D" ? C.SceneMode.SCENE2D : C.SceneMode.COLUMBUS_VIEW;
    if (!this.morphDone && scene.mode === target) return;
    const center = C.Cartographic.fromCartesian(this.viewCenter());
    const at = C.Cartesian3.fromRadians(center.longitude, center.latitude, 0);
    const following = this.followId;
    this.stopMotion();
    const finish = () => {
      if (this.destroyed) return;
      if (mode === "2D") this.viewer.camera.setView({ destination: C.Cartesian3.fromRadians(center.longitude, center.latitude, 3600) });
      else this.flyTo(at, mode === "3D" ? 296 : 0, mode === "3D" ? -23 : -56, mode === "3D" ? 3600 : 3200, 0.6);
      if (following) this.setFollowTarget(following);
    };
    const done = (this.morphDone = scene.morphComplete.addEventListener(() => {
      done();
      this.morphDone = undefined;
      /* 等引擎写回切换后的相机，再设定视角 */
      this.timers.push(window.setTimeout(finish, 60));
    }));
    if (mode === "3D") scene.morphTo3D(0.8);
    else if (mode === "2D") scene.morphTo2D(0.8);
    else scene.morphToColumbusView(0.8);
  }

  public zoom(direction: 1 | -1) {
    const { camera } = this.viewer;
    const amount = Math.max(80, camera.positionCartographic.height * 0.35);
    if (direction > 0) camera.zoomIn(amount);
    else camera.zoomOut(amount);
  }

  public resetNorth() {
    if (this.destroyed || this.viewer.scene.mode === this.Cesium.SceneMode.MORPHING) return;
    const center = this.viewCenter();
    const range = this.Cesium.Cartesian3.distance(this.viewer.camera.positionWC, center);
    this.stopMotion();
    this.flyTo(center, 0, this.Cesium.Math.toDegrees(this.viewer.camera.pitch), Math.min(Math.max(range, 500), 30000), 0.8);
  }

  public setLayerVisibility(layers: Record<LayerKey, boolean>) {
    for (const k of LAYER_KEYS) this.layers[k].show = layers[k];
    this.updateSelection();
  }

  public setImageryMode(mode: ImageryMode) {
    if (this.destroyed) return;
    this.viewer.imageryLayers.removeAll();
    const layer = this.viewer.imageryLayers.addImageryProvider(this.imagery(mode));
    if (mode === "satellite") this.grade(layer);
  }

  public setAtmosphereEnabled(on: boolean) {
    const { scene } = this.viewer;
    scene.fog.enabled = on;
    scene.globe.showGroundAtmosphere = on;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = on;
  }

  /* ------------------------------ 输入 ------------------------------ */
  private describe(id: string): { title: string; subtitle: string; risk?: string } | null {
    const [kind, key] = id.split("#")[0].split(":");
    if (kind.startsWith("alert")) {
      const a = this.alertsById.get(key);
      return a ? { title: a.title, subtitle: `${a.area} · ${a.status}`, risk: a.risk } : null;
    }
    if (kind === "station") {
      const b = BASE_STATIONS.find((x) => x.code === key);
      return b ? { title: b.name, subtitle: `${b.code} · ${b.targets} 目标 · ${b.latency} ms（模拟）` } : null;
    }
    if (kind === "device") {
      const d = INITIAL_DEVICES.find((x) => x.id === key);
      return d ? { title: d.name, subtitle: `${d.code} · 在线率 ${d.uptimePct}%（模拟）` } : null;
    }
    const tid = kind === "focus" || kind === "subbird" ? key : kind;
    const t = INITIAL_TARGETS.find((x) => x.id === tid);
    return t ? { title: `${t.callsign} · ${t.name}`, subtitle: `${t.zone} · ${t.status}`, risk: t.risk } : null;
  }

  private wireInput() {
    const Cesium = this.Cesium;
    const { scene, camera } = this.viewer;
    const pickId = (p: CesiumNS.Cartesian2) => {
      const hit = scene.pick(p);
      return hit?.id instanceof Cesium.Entity ? (hit.id as CesiumNS.Entity).id : null;
    };
    this.handler.setInputAction((e: { position: CesiumNS.Cartesian2 }) => {
      const id = pickId(e.position);
      if (!id) return;
      const [kind, key] = id.split("#")[0].split(":");
      if (kind.startsWith("alert")) this.callbacks.onSelectAlert?.(key);
      else if (kind === "station") this.callbacks.onSelectStation?.(key);
      else if (kind === "device") this.callbacks.onSelectDevice?.(key);
      else {
        const tid = kind === "focus" || kind === "subbird" ? key : kind;
        if (this.targets.has(tid)) this.callbacks.onSelectTarget?.(tid);
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    let last = 0;
    this.handler.setInputAction((e: { endPosition: CesiumNS.Cartesian2 }) => {
      const now = performance.now();
      if (now - last < 60) return;
      last = now;
      const id = pickId(e.endPosition);
      const info = id ? this.describe(id) : null;
      scene.canvas.style.cursor = info ? "pointer" : "";
      this.callbacks.onHoverInfo?.(info ? { ...info, x: e.endPosition.x, y: e.endPosition.y } : null);
      const ray = camera.getPickRay(e.endPosition);
      const ground = scene.mode === Cesium.SceneMode.SCENE3D && ray ? scene.globe.pick(ray, scene) : camera.pickEllipsoid(e.endPosition);
      const c = ground && Cesium.Cartographic.fromCartesian(ground);
      this.callbacks.onCursor?.(c ? { lon: Cesium.Math.toDegrees(c.longitude), lat: Cesium.Math.toDegrees(c.latitude) } : null);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
  }

  private emitTelemetry = () => {
    const C = this.Cesium;
    const { camera, scene } = this.viewer;
    if (this.destroyed || scene.mode === C.SceneMode.MORPHING) return;
    const x = scene.canvas.clientWidth / 2;
    const y = scene.canvas.clientHeight / 2;
    const a = camera.pickEllipsoid(new C.Cartesian2(x - 50, y));
    const b = camera.pickEllipsoid(new C.Cartesian2(x + 50, y));
    this.callbacks.onCameraTelemetry?.({
      altitudeM: Math.round(camera.positionCartographic.height),
      headingDeg: C.Math.toDegrees(camera.heading),
      metersPer100px: a && b ? C.Cartesian3.distance(a, b) : null,
    });
  };

  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.timers.forEach(clearTimeout);
    this.handler.destroy();
    this.viewer.destroy();
    Object.values(this.urls).forEach((u) => URL.revokeObjectURL(u));
  }
}

function isSoftwareGl() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return true;
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return !!ext && /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)));
}
