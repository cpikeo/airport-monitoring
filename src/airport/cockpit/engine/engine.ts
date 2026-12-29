/**
 * 保山云瑞机场三维数字孪生引擎。
 * 真实世界在先：卫星影像 + DEM 地形 + 三维资产；业务对象叠加其上。
 */
import type * as CesiumNS from "cesium";
import { BASE_STATIONS, type AlertItem } from "../../data/mock";
import { INITIAL_DEVICES, INITIAL_TARGETS } from "../data/baoshanAirport";
import { AIRFIELD_BOUNDARY, SKYLIGHTS, STAND_POINTS, TOWER_POINT, type LonLat } from "../data/baoshanSurvey";
import { ASSET_VERSION, assetDef, exportAssets, releaseAssets, targetAsset } from "../assets3d/catalog";
import { schematicToGeo } from "../model";
import { ThreatSystem, type TrackInfo } from "./threat/ThreatSystem";
import { PALETTE } from "./threat/state";
import type { AirportTarget, CameraPresetKey, DeviceNode, ImageryMode, LayerKey, SceneViewMode } from "../types";
import { ZPBS_ARP, enuToGeo, geoToEnu, interpolateWaypoints, runwayToEnu } from "../utils/geospatial";
import { createOfflineEarthDataUrl } from "../utils/proceduralAssets";
import { marker, tag } from "./sprites";
import { createHillshade, createTerrain } from "./terrain";
import { SUN, World } from "./world";
import { Airfield } from "./airfield";
import { Atmosphere, LOOKS, type LightingMode } from "./atmosphere";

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
  onSelectAsset?: (assetId: string) => void;
  onHoverInfo?: (info: { title: string; subtitle: string; risk?: string; x: number; y: number } | null) => void;
  onCursor?: (pos: { lon: number; lat: number } | null) => void;
  onCameraTelemetry?: (t: CameraTelemetry) => void;
  onSceneIssue?: (message: string) => void;
  /** 尚在加载的影像 / 地形瓦片数 */
  onTileProgress?: (queued: number) => void;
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
const ICE = PALETTE.ice;
const AMBER = PALETTE.amber;
const RED = PALETTE.red;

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

const targetColor = (t: AirportTarget) => (t.risk === "high" ? RED : t.risk === "medium" ? AMBER : t.category === "aircraft" ? "#dce7f2" : ICE);

const isAirborne = (t: AirportTarget) => t.altitudeMaxM > 20 && t.waypoints.length > 1;

const hash = (i: number) => (((i + 1) * 2654435761) >>> 0) / 4294967296;

const DEVICE_ASSET: Record<DeviceNode["type"], string> = {
  radar: "sen.radar", eo_ir: "sen.eo", adsb: "sen.adsb", acoustic: "sen.acoustic", perimeter: "sen.perimeter", weather: "sen.wind",
};

/** 动态目标的图元组合 */
interface Actor {
  t: AirportTarget;
  models: { model: CesiumNS.Model; phase?: "air" | "ground" }[];
  members: { models: CesiumNS.Model[]; east: number; north: number; up: number; k: number }[];
  drop?: CesiumNS.Polyline;
  foot?: CesiumNS.PointPrimitive;
}

export class BaoshanCesiumEngine {
  private readonly Cesium: typeof CesiumNS;
  private readonly viewer: CesiumNS.Viewer;
  private readonly callbacks: EngineCallbacks;
  private readonly handler: CesiumNS.ScreenSpaceEventHandler;
  private readonly layers = {} as Record<LayerKey, CesiumNS.CustomDataSource>;
  private readonly overlay: CesiumNS.CustomDataSource;
  private readonly world: World;
  private readonly airfield: Airfield;
  private readonly atmosphere: Atmosphere;
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private frozen = false;
  /** 目标群体扰动的时间基准；冻结时停止推进 */
  private motionClock = 0;
  private motionAt = performance.now();
  private linkAlertId: string | null = null;
  private imageryMode: ImageryMode = "satellite";
  private look = LOOKS.dusk;
  private readonly actors = new Map<string, Actor>();
  private readonly positions = new Map<string, CesiumNS.Cartesian3>();
  private readonly trails = new Map<string, { past: CesiumNS.Polyline; next: CesiumNS.Polyline }>();
  private readonly lines: CesiumNS.PolylineCollection;
  private readonly groundPoints: CesiumNS.PointPrimitiveCollection;
  private readonly volumes: { layer: LayerKey; fill: CesiumNS.Primitive; edge: CesiumNS.Primitive; id: string }[] = [];
  private readonly deviceMarks: CesiumNS.Entity[] = [];
  private sensorLink!: CesiumNS.Polyline;
  private threats!: ThreatSystem;
  private threatInput: { alerts: AlertItem[]; selectedId: string | null; muted: ReadonlySet<string> } | null = null;
  private trackCache: { key: string; minute: number; history: CesiumNS.Cartesian3[]; planned: CesiumNS.Cartesian3[] } | null = null;
  private followLast: CesiumNS.Cartesian3 | null = null;
  private frames = 0;
  private fps = 0;
  private fpsAt = performance.now();
  private readonly born = performance.now();
  private readyMs = 0;
  private adaptive = false;
  private slowSeconds = 0;
  private readonly alertsById = new Map<string, AlertItem>();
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
    const shadows = !software || location.search.includes("shadows");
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
      shadows,
      msaaSamples: software ? 1 : 4,
    });

    const { scene } = this.viewer;
    scene.backgroundColor = Cesium.Color.fromCssColorString("#05070b");
    scene.globe.baseColor = Cesium.Color.fromCssColorString("#111820");
    scene.globe.depthTestAgainstTerrain = true;
    scene.globe.maximumScreenSpaceError = software ? 1.7 : 1.33;
    scene.globe.tileCacheSize = 300;
    scene.fog.enabled = true;
    scene.fog.density = 0.000065;
    scene.fog.minimumBrightness = 0.22;
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.hueShift = -0.02;
      scene.skyAtmosphere.saturationShift = -0.2;
      scene.skyAtmosphere.brightnessShift = -0.12;
    }
    if (scene.moon) scene.moon.show = false;
    if (scene.sun) scene.sun.show = false;
    /* 固定晨间低角度日照：山体与建筑具备明确体量 */
    const az = Cesium.Math.toRadians(SUN.azimuth), el = Cesium.Math.toRadians(SUN.elevation);
    const toSun = new Cesium.Cartesian3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(ZPBS_ARP.lon, ZPBS_ARP.lat));
    const direction = Cesium.Cartesian3.negate(Cesium.Matrix4.multiplyByPointAsVector(enu, toSun, new Cesium.Cartesian3()), new Cesium.Cartesian3());
    scene.light = new Cesium.DirectionalLight({ direction: Cesium.Cartesian3.normalize(direction, direction), color: Cesium.Color.fromCssColorString("#ffe8cc"), intensity: 2.4 });
    const shadow = this.viewer.shadowMap;
    shadow.size = 2048;
    shadow.softShadows = true;
    shadow.darkness = 0.52;
    shadow.maximumDistance = 4200;
    this.viewer.terrainShadows = Cesium.ShadowMode.RECEIVE_ONLY;
    this.viewer.resolutionScale = software ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.grade(this.viewer.imageryLayers.get(0));
    this.addHillshade();

    for (const key of LAYER_KEYS) {
      this.layers[key] = new Cesium.CustomDataSource(key);
      this.viewer.dataSources.add(this.layers[key]);
    }
    this.overlay = new Cesium.CustomDataSource("selection");
    this.viewer.dataSources.add(this.overlay);
    this.world = new World(Cesium, this.viewer);
    this.lines = scene.primitives.add(new Cesium.PolylineCollection()) as CesiumNS.PolylineCollection;
    this.groundPoints = scene.primitives.add(new Cesium.PointPrimitiveCollection()) as CesiumNS.PointPrimitiveCollection;

    this.airfield = new Airfield(Cesium, this.viewer, this.world);
    this.threats = new ThreatSystem(Cesium, this.viewer, container, (lon, lat) => this.world.ground(lon, lat), (id) => callbacks.onSelectAlert?.(id));
    this.threats.setTrack(this.trackInfo);
    this.atmosphere = new Atmosphere(Cesium, this.viewer);
    this.setLighting("day");
    this.buildAnnotations();
    this.buildZones();
    this.buildSensors();
    this.buildTargets();
    this.updateDynamicPositions(84.6);
    this.flyToPreset("overview", true);
    void this.world.buildStatic().then(() => {
      if (this.destroyed) return;
      this.readyMs = performance.now() - this.born;
      this.updateDynamicPositions(this.minute);
      if (this.threatInput) this.threats.sync(this.threatInput.alerts, this.threatInput.selectedId, this.threatInput.muted);
    });
    scene.preRender.addEventListener(this.tick);
    let tileAt = 0;
    scene.globe.tileLoadProgressEvent.addEventListener((queued: number) => {
      const now = performance.now();
      if (queued && now - tileAt < 500) return;
      tileAt = now;
      callbacks.onTileProgress?.(queued);
    });
    this.adaptive = !software;

    this.handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    this.wireInput();

    this.viewer.camera.percentageChanged = 0.01;
    this.viewer.camera.changed.addEventListener(this.emitTelemetry);
    this.viewer.camera.moveEnd.addEventListener(this.emitTelemetry);
  }

  /* ------------------------------ 基础 ------------------------------ */
  private grade(layer: CesiumNS.ImageryLayer) {
    layer.brightness = this.look?.ground ?? 1;
    layer.contrast = 1.07;
    layer.saturation = 0.92;
    layer.gamma = 1;
  }

  private addHillshade() {
    /* 山影只做体量提示，不得压过影像本身 */
    this.viewer.imageryLayers.addImageryProvider(createHillshade(this.Cesium, SUN.azimuth, SUN.elevation)).alpha = 0.42;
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

  /* ------------------------------ 场景标注 ------------------------------ */
  private buildAnnotations() {
    const Cesium = this.Cesium;
    const half = ZPBS_ARP.runwayLengthM / 2;
    for (const [name, sign] of [["01", -1], ["19", 1]] as const) this.label("runway", this.rw(0, sign * half, 8), tag(`RWY ${name}`, "", "#eef4fa"), 14000, 500);
    const ring3 = AIRFIELD_BOUNDARY.concat([AIRFIELD_BOUNDARY[0]]).map((p) => this.ll(p, 3));
    this.layers.perimeter.entities.add({ polyline: { positions: ring3, width: 1.2, material: this.color(ICE, 0.45) } });
    this.label("terminal", this.ll(SKYLIGHTS[1], 34), tag("T1 航站楼", "参考重建", ICE), 9000, 250);
    STAND_POINTS.forEach((p, i) => this.label("terminal", this.ll([p[0] + 0.0004, p[1]], 2), tag(`S0${i + 1}`), 900));
    this.label("facilities", Cesium.Cartesian3.fromDegrees(TOWER_POINT[0], TOWER_POINT[1], 46), tag("管制塔台", "影像识别 · 高度示意", TITANIUM), 3400);
  }

  /** 净空与保护区（示意范围，非公布的净空限制面） */
  private buildZones() {
    const zone = (pts: [number, number][], css: string, fill: number, edge: number, dash = 14) => {
      const ring3 = pts.map(([c, a]) => this.rw(c, a, 1.5));
      if (fill)
        this.layers.riskZones.entities.add({ polygon: { hierarchy: ring3, height: 0.8, material: this.color(css, fill) } });
      this.line("riskZones", [...ring3, ring3[0]], css, edge, 1.2, dash);
      /* 竖向渐隐边界面：表达空域边界（示意，非公布限制面） */
      const wall = pts.map(([c, a]) => this.rw(c, a, 0));
      wall.push(wall[0]);
      this.layers.riskZones.entities.add({
        wall: {
          positions: wall,
          minimumHeights: wall.map(() => 0),
          maximumHeights: wall.map(() => (css === AMBER ? 45 : 150)),
          material: new this.Cesium.ImageMaterialProperty({ image: fade(css), transparent: true }),
        },
      });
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
    const circle = (east: number, north: number, r: number) =>
      Array.from({ length: 97 }, (_, k) => {
        const a = (k / 96) * Math.PI * 2;
        const p = enuToGeo({ east: east + Math.cos(a) * r, north: north + Math.sin(a) * r, up: 0 });
        return Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 2);
      });
    BASE_STATIONS.forEach((bs, i) => {
      const g = schematicToGeo(bs.pos);
      void this.world.model("sen.5ga", { id: `station:${bs.code}`, layer: "sensors", matrix: this.world.anchor(g.lon, g.lat), minimumPixelSize: 34, maximumScale: 3 });
      this.label("sensors", this.ll([g.lon, g.lat], 42), tag(`5G-A 0${i + 1}`, "", ICE), 2600);
      const e = geoToEnu(g);
      this.line("sensors", circle(e.east, e.north, 420), ICE, 0.2, 1, 12);
    });
    for (const d of INITIAL_DEVICES) {
      const g = enuToGeo({ east: d.east, north: d.north, up: 0 });
      const css = d.status === "online" ? ICE : AMBER;
      void this.world.model(DEVICE_ASSET[d.type], {
        id: `device:${d.id}`, layer: "sensors", matrix: this.world.anchor(g.lon, g.lat), minimumPixelSize: 30, maximumScale: 3,
        animate: d.status === "online",
      });
      ds.add({ id: `device:${d.id}#m`, position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, d.type === "perimeter" ? 8 : 18), billboard: this.sprite(marker("sensor", css, "round"), { scale: 0.34 }) });
      this.line("sensors", circle(d.east, d.north, d.coverageRadiusM), css, 0.14, 1);
    }
    for (const [e, n] of [[-190, 900], [-190, -900]]) {
      const g = enuToGeo(runwayToEnu(e, n, 0));
      void this.world.model("sen.wind", { id: "asset:sen.wind", layer: "runway", matrix: this.world.anchor(g.lon, g.lat, 0, 120), minimumPixelSize: 12, maximumScale: 3 });
    }
  }

  /** 选中设备：按台账覆盖半径绘制半球包络（设计覆盖，非实测探测结果） */
  private showCoverage(d: DeviceNode | null) {
    this.deviceMarks.splice(0).forEach((e) => this.overlay.entities.remove(e));
    if (!d) return;
    const C = this.Cesium;
    const g = enuToGeo({ east: d.east, north: d.north, up: 0 });
    const r = d.coverageRadiusM;
    this.deviceMarks.push(
      this.overlay.entities.add({
        position: C.Cartesian3.fromDegrees(g.lon, g.lat, 0),
        ellipsoid: {
          radii: new C.Cartesian3(r, r, r * 0.55), maximumCone: Math.PI / 2, material: this.color(ICE, 0.045),
          outline: true, outlineColor: this.color(ICE, 0.22), slicePartitions: 24, stackPartitions: 16,
        },
      }),
      this.overlay.entities.add({
        position: C.Cartesian3.fromDegrees(g.lon, g.lat, r * 0.55),
        billboard: this.sprite(tag(`${d.code} 设计覆盖 ${d.coverageRadiusM} m`, "台账参数 · 模拟", ICE), { distanceDisplayCondition: undefined }),
      }),
    );
  }

  /* ------------------------------ 动态目标 ------------------------------ */
  private polyline(width: number, css: string, alpha: number, kind: "solid" | "dash" | "glow" = "solid") {
    const C = this.Cesium;
    const color = this.color(css, alpha);
    const material =
      kind === "dash" ? C.Material.fromType("PolylineDash", { color, dashLength: 12 })
      : kind === "glow" ? C.Material.fromType("PolylineGlow", { color, glowPower: 0.22, taperPower: 1 })
      : C.Material.fromType("Color", { color });
    const p = this.lines.add({ width, material, positions: [], show: false });
    return p as CesiumNS.Polyline;
  }

  private buildTargets() {
    const Cesium = this.Cesium;
    for (const t of INITIAL_TARGETS) {
      const layer = layerOf(t);
      const actor: Actor = { t, models: [], members: [] };
      this.actors.set(t.id, actor);
      const add = (asset: string, px: number, max: number, phase?: "air" | "ground") => {
        const def = { id: t.id, minimumPixelSize: px, maximumScale: max };
        for (const [lod, near, far] of [[0, 0, 1400], [1, 1400, 60000]] as const)
          void this.world.model(asset, { ...def, lod, near, far }).then((m) => {
            if (!m) return;
            actor.models.push({ model: m, phase });
            this.placeActor(actor);
          });
      };
      if (t.category === "aircraft") {
        add(targetAsset(t, true)!, 58, 6, "air");
        add(targetAsset(t, false)!, 30, 4, "ground");
      } else if (t.category === "vehicle") add(targetAsset(t, false)!, 24, 9);
      else if (t.category === "personnel") add("hum.staff", 22, 12);
      else if (t.category === "uav") {
        void this.world.model("uav.quad", { id: t.id, minimumPixelSize: 54, maximumScale: 60 }).then((m) => m && actor.models.push({ model: m }));
      } else if (t.category === "bird") {
        const flock = t.id.startsWith("bird-flock");
        const count = flock ? Math.min(t.flockSize ?? 12, 40) : Math.min(t.flockSize ?? 1, 2);
        for (let i = 0; i < count; i++) {
          /* 混群：鹤群中约四分之一为白鹭 */
          const asset = t.species?.includes("鹤") && i % 4 === 3 ? "bird.egret" : targetAsset(t, true)!;
          /* 人字形编队 + 随机扰动 */
          const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
          const h = hash(i * 7 + t.id.length);
          const member = {
            models: [] as CesiumNS.Model[],
            east: flock ? side * rank * 2.6 + (hash(i * 3) - 0.5) * (i > 14 ? 46 : 6) : i * 9,
            north: flock ? -rank * 3 + (hash(i * 5) - 0.5) * (i > 14 ? 56 : 6) + 18 : -i * 6,
            up: (h - 0.5) * (i > 14 ? 24 : 6),
            k: h,
          };
          actor.members.push(member);
          for (const [lod, near, far] of [[0, 0, 900], [1, 900, 30000]] as const)
            void this.world
              .model(asset, { shadows: false, id: `subbird:${t.id}:${i}`, lod, near, far, minimumPixelSize: t.risk === "low" ? 14 : 44, maximumScale: 14, animationRate: 0.85 + h * 0.3 })
              .then((m) => m && member.models.push(m));
        }
      } else {
        const g = interpolateWaypoints(t.waypoints, 0, t.headingDeg).geo;
        this.label(layer, Cesium.Cartesian3.fromDegrees(g.lon, g.lat, Math.max(2, g.alt)), marker("other", ICE, "round"), 2400);
      }

      if (isAirborne(t)) {
        actor.drop = this.polyline(1, targetColor(t), t.risk === "low" ? 0.28 : 0.65);
        actor.foot = this.groundPoints.add({ position: Cesium.Cartesian3.ZERO, pixelSize: 5, color: this.color(targetColor(t), 0.2), outlineWidth: 1.5, outlineColor: this.color(targetColor(t), 0.9) });
      }
      if (t.waypoints.length > 1) {
        const css = targetColor(t);
        this.trails.set(t.id, { past: this.polyline(t.risk === "low" ? 4 : 7, css, 0.9, "glow"), next: this.polyline(1.4, css, 0.75, "dash") });
      }
    }
    this.volume("bird-flock-01", "riskZones", RED, "ellipsoid");
    this.sensorLink = this.polyline(1.2, ICE, 0.6, "dash");
  }

  /** 告警目标的空间风险体：鸟群包络 = 成员实际分布；无人机 = 示意风险柱 */
  private volume(id: string, layer: LayerKey, css: string, shape: "ellipsoid" | "cylinder") {
    const C = this.Cesium;
    const make = (outline: boolean) => {
      const geometry =
        shape === "ellipsoid"
          ? outline
            ? new C.EllipsoidOutlineGeometry({ radii: new C.Cartesian3(1, 1, 1), stackPartitions: 2, slicePartitions: 4, subdivisions: 96 })
            : new C.EllipsoidGeometry({ radii: new C.Cartesian3(1, 1, 1), vertexFormat: C.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT })
          : outline
            ? new C.CylinderOutlineGeometry({ length: 1, topRadius: 1, bottomRadius: 1, numberOfVerticalLines: 6 })
            : new C.CylinderGeometry({ length: 1, topRadius: 1, bottomRadius: 1, vertexFormat: C.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT });
      return this.viewer.scene.primitives.add(
        new C.Primitive({
          geometryInstances: new C.GeometryInstance({ geometry, attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(this.color(css, outline ? 0.34 : 0.022)) } }),
          appearance: new C.PerInstanceColorAppearance({ flat: true, translucent: true }),
          asynchronous: false,
          allowPicking: false,
        }),
      ) as CesiumNS.Primitive;
    };
    this.volumes.push({ id, layer, fill: make(false), edge: make(true) });
  }

  private sample(t: AirportTarget, minute: number) {
    const s = interpolateWaypoints(t.waypoints, minute, t.headingDeg);
    const floor = this.world.ground(s.geo.lon, s.geo.lat);
    return { s, floor, pos: this.Cesium.Cartesian3.fromDegrees(s.geo.lon, s.geo.lat, floor + Math.max(s.alt, 0.4)) };
  }

  private placeActor(a: Actor) {
    const C = this.Cesium;
    const { t } = a;
    const { s, floor, pos } = this.sample(t, this.minute);
    const layerOn = this.world.visible[layerOf(t)] !== false;
    this.positions.set(t.id, pos);
    const airborne = s.alt > 6;
    /* 静止地面目标保持台账航向 */
    const heading = t.speedMps === 0 || t.waypoints.length < 2 ? t.headingDeg : s.headingDeg;
    const pitch = t.id === "ac-mu5723" && airborne ? 3 : t.id === "ac-ca4182" && airborne ? 9 : 0;
    const matrix = C.Transforms.headingPitchRollToFixedFrame(pos, new C.HeadingPitchRoll(C.Math.toRadians(heading - 90), C.Math.toRadians(pitch), 0));
    for (const m of a.models) {
      m.model.modelMatrix = matrix;
      m.model.show = layerOn && (!m.phase || (m.phase === "air") === airborne);
      m.model.silhouetteSize = t.id === this.selectedId ? 1.8 : 0;
      m.model.silhouetteColor = this.color(targetColor(t));
    }
    if (a.members.length) {
      const time = this.motionClock;
      const h = C.Math.toRadians(heading);
      const [sin, cos] = [Math.sin(h), Math.cos(h)];
      for (const b of a.members) {
        const phase = b.k * 6.28;
        const g = enuToGeo({
          east: s.east + b.east * cos + b.north * sin + Math.sin(time * 0.6 + phase) * 3,
          north: s.north - b.east * sin + b.north * cos + Math.cos(time * 0.5 + phase) * 3,
          up: s.alt + b.up + Math.sin(time * 1.3 + phase) * 1.2,
        });
        const p = C.Cartesian3.fromDegrees(g.lon, g.lat, this.world.ground(g.lon, g.lat) + g.alt);
        const mm = C.Transforms.headingPitchRollToFixedFrame(p, new C.HeadingPitchRoll(C.Math.toRadians(heading - 90 + (b.k - 0.5) * 16), 0, 0));
        for (const m of b.models) {
          m.modelMatrix = mm;
          m.show = layerOn;
          m.silhouetteSize = t.id === this.selectedId ? 0.8 : 0;
          m.silhouetteColor = this.color("#ffd5d8", 0.75);
        }
      }
    }
    if (a.drop && a.foot) {
      const show = layerOn && airborne && this.world.visible.trajectories !== false && (t.category !== "bird" || t.risk !== "low" || t.id === this.selectedId);
      a.drop.show = show;
      a.foot.show = show;
      if (show) {
        const base = C.Cartesian3.fromDegrees(s.geo.lon, s.geo.lat, floor + 1);
        a.drop.positions = [base, pos];
        a.foot.position = base;
      }
    }
  }

  public updateDynamicPositions(minute: number) {
    if (this.destroyed) return;
    const C = this.Cesium;
    this.minute = minute;
    const at = performance.now();
    if (!this.frozen) this.motionClock += Math.min(0.25, (at - this.motionAt) / 1000);
    this.motionAt = at;
    const refreshTrails = Math.abs(minute - this.trailMinute) > 0.25;
    if (refreshTrails) this.trailMinute = minute;
    for (const actor of this.actors.values()) {
      this.placeActor(actor);
      if (refreshTrails) this.updateTrail(actor.t);
    }

    const is3d = this.viewer.scene.mode === C.SceneMode.SCENE3D;
    for (const v of this.volumes) {
      const actor = this.actors.get(v.id)!;
      const s = interpolateWaypoints(actor.t.waypoints, minute, actor.t.headingDeg);
      const show = is3d && this.world.visible[v.layer] !== false && this.world.visible[layerOf(actor.t)] !== false;
      v.fill.show = v.edge.show = show;
      if (!show) continue;
      const floor = this.world.ground(s.geo.lon, s.geo.lat);
      let scale: CesiumNS.Cartesian3, height: number;
      if (actor.members.length) {
        /* 取成员水平距离的 85 分位，避免离群个体放大包络 */
        const spread = actor.members.map((m) => Math.hypot(m.east, m.north)).sort((a, b) => a - b);
        const r = spread[Math.floor(spread.length * 0.85)] + 6;
        scale = new C.Cartesian3(r, r, 18);
        height = floor + s.alt;
      } else {
        scale = new C.Cartesian3(70, 70, s.alt + 30);
        height = floor + (s.alt + 30) / 2;
      }
      const m = C.Matrix4.multiplyByScale(C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(s.geo.lon, s.geo.lat, height)), scale, new C.Matrix4());
      v.fill.modelMatrix = m;
      v.edge.modelMatrix = m;
    }

    const sel = this.selectedId ? this.actors.get(this.selectedId)?.t : undefined;
    const device = sel?.sensorId ? INITIAL_DEVICES.find((d) => d.id === sel.sensorId) : undefined;
    this.sensorLink.show = !!device && this.world.visible.sensors !== false;
    if (device && sel && this.sensorLink.show) {
      const g = enuToGeo({ east: device.east, north: device.north, up: 0 });
      this.sensorLink.positions = [C.Cartesian3.fromDegrees(g.lon, g.lat, Math.min(device.heightM, 20)), this.positions.get(sel.id)!];
    }
    this.updateSelection();
  }

  /** 实线辉光 = 已发生航迹；虚线 = 预测航迹。仅关键目标与当前选中目标显示 */
  private updateTrail(t: AirportTarget) {
    const trail = this.trails.get(t.id);
    if (!trail) return;
    const on = this.world.visible.trajectories !== false && this.world.visible[layerOf(t)] !== false;
    const show = on && (t.id === this.selectedId || (t.risk !== "low" && isAirborne(t)) || (t.category === "aircraft" && isAirborne(t)));
    trail.past.show = show;
    trail.next.show = show;
    if (!show) return;
    const at = (m: number) => this.sample(t, m).pos;
    const marks = t.waypoints.map((w) => w.minute);
    const from = t.id === this.selectedId ? marks[0] : Math.max(marks[0], this.minute - 24);
    const to = t.id === this.selectedId ? marks[marks.length - 1] : this.minute + 18;
    const path = (a: number, b: number) => {
      if (b - a < 0.05) return [];
      const stops = [a, ...marks.filter((m) => m > a && m < b), b];
      return stops.flatMap((m, i) => (i ? Array.from({ length: 6 }, (_, k) => at(stops[i - 1] + ((m - stops[i - 1]) * (k + 1)) / 6)) : [at(m)]));
    };
    trail.past.positions = path(from, this.minute);
    trail.next.positions = path(this.minute, to);
  }

  /** 关键目标标签 + 选中框 + 高度幕墙 */
  private updateSelection() {
    const Cesium = this.Cesium;
    const wanted = new Set(["bird-flock-01", "uav-01", "ac-mu5723"]);
    const locked = this.followId ?? this.selectedId;
    if (locked) wanted.delete(locked);
    for (const t of INITIAL_TARGETS) {
      const id = `focus:${t.id}`;
      const e = this.overlay.entities.getById(id);
      const pos = this.positions.get(t.id);
      if (!pos || !wanted.has(t.id) || this.world.visible[layerOf(t)] === false) {
        if (e) this.overlay.entities.remove(e);
        continue;
      }
      const st = interpolateWaypoints(t.waypoints, this.minute, t.headingDeg);
      const sub = st.alt > 20 ? `高度 ${Math.round(st.alt / 5) * 5} m · ${Math.round((st.speedMps * 3.6) / 10) * 10} km/h · 模拟` : `${t.status} · 模拟`;
      const title = t.flockSize && t.risk !== "low" ? `${t.callsign}  鸟群 ×${t.flockSize}` : t.callsign;
      this.place(id, pos, tag(title, sub, targetColor(t)), {
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
        pixelOffset: new Cesium.Cartesian2(22, -18),
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 14000),
      });
    }
    this.updateCurtain();
  }

  private curtainKey = "";
  private updateCurtain() {
    const C = this.Cesium;
    const t = this.selectedId ? this.actors.get(this.selectedId)?.t : undefined;
    const key = t && t.category !== "bird" && isAirborne(t) && this.world.visible.trajectories !== false ? `${t.id}:${Math.round(this.minute / 2)}` : "";
    if (key === this.curtainKey) return;
    this.curtainKey = key;
    this.overlay.entities.removeById("curtain");
    if (!key || !t) return;
    const marks = t.waypoints.map((w) => w.minute);
    const pts: CesiumNS.Cartesian3[] = [], tops: number[] = [], floors: number[] = [];
    for (let m = marks[0]; m <= marks[marks.length - 1]; m += 3) {
      const { s, floor, pos } = this.sample(t, m);
      if (pts.length && C.Cartesian3.distance(pts[pts.length - 1], pos) < 3) continue;
      pts.push(pos);
      tops.push(floor + s.alt);
      floors.push(floor);
    }
    if (pts.length > 1)
      this.overlay.entities.add({ id: "curtain", wall: { positions: pts, maximumHeights: tops, minimumHeights: floors, material: new C.ImageMaterialProperty({ image: fade(targetColor(t), true), transparent: true }) } });
  }

  /** 逐帧只移动位置；贴图变化时才重建图元 */
  private place(id: string, position: CesiumNS.Cartesian3, image: HTMLCanvasElement, extra: CesiumNS.BillboardGraphics.ConstructorOptions = {}) {
    const C = this.Cesium;
    const e = this.overlay.entities.getById(id) ?? this.overlay.entities.add({ id, position });
    e.position = new C.ConstantPositionProperty(position);
    if (!e.billboard || this.images.get(e) !== image) {
      this.images.set(e, image);
      e.billboard = new C.BillboardGraphics(this.sprite(image, { distanceDisplayCondition: undefined, ...extra }));
    }
  }

  public setSelectedTarget(id: string | null) {
    this.selectedId = id;
    this.showCoverage(null);
    this.trailMinute = this.minute;
    for (const t of INITIAL_TARGETS) this.updateTrail(t);
    this.updateSelection();
  }

  /** 逐帧：跟随相机平移与帧率统计 */
  private tick = () => {
    this.threats.update();
    this.frames++;
    const now = performance.now();
    if (now - this.fpsAt > 1000) {
      const fps = (this.frames * 1000) / (now - this.fpsAt);
      this.fps = fps < 10 ? Math.round(fps * 10) / 10 : Math.round(fps);
      /* 场景就绪后持续低帧率则关闭实时阴影，保证交互流畅（页面隐藏时不计） */
      if (this.adaptive && this.readyMs && !document.hidden && now - this.born > this.readyMs + 6000) {
        this.slowSeconds = fps < 24 ? this.slowSeconds + 1 : 0;
        if (this.slowSeconds >= 4) {
          this.adaptive = false;
          this.viewer.shadows = false;
          this.viewer.resolutionScale = 1;
        }
      }
      this.frames = 0;
      this.fpsAt = now;
    }
    if (!this.followId || !this.followLast) return;
    const p = this.positions.get(this.followId);
    if (!p) return;
    const delta = this.Cesium.Cartesian3.subtract(p, this.followLast, new this.Cesium.Cartesian3());
    if (this.Cesium.Cartesian3.magnitude(delta) < 800) this.Cesium.Cartesian3.add(this.viewer.camera.position, delta, this.viewer.camera.position);
    this.followLast = this.Cesium.Cartesian3.clone(p);
  };

  /** 导出资产库 GLB 与元数据（供 scripts/export-assets.mjs 使用） */
  public exportAssets() {
    return exportAssets();
  }

  public metrics() {
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: this.fps,
      models: this.world.loaded,
      pending: this.world.pending,
      readyS: this.readyMs / 1000,
      heapMb: memory ? Math.round(memory.usedJSHeapSize / 1048576) : null,
    };
  }

  /* ------------------------------ 告警 ------------------------------ */
  private alertPoint(a: AlertItem, up: number) {
    const g = schematicToGeo(a.pos);
    return this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, this.world.ground(g.lon, g.lat) + up);
  }

  /** 以后台告警数据为唯一来源同步空间瞄点；仅状态变化的条目重建 */
  public setAlerts(alerts: AlertItem[], selectedId: string | null, muted: ReadonlySet<string> = new Set()) {
    if (this.destroyed) return;
    this.alertsById.clear();
    for (const a of alerts) this.alertsById.set(a.id, a);
    this.threatInput = { alerts, selectedId, muted };
    this.threats.sync(alerts, selectedId, muted);
    const open = alerts.filter((a) => !a.closed);
    this.airfield.setIncursion(open.some((a) => a.area.includes("跑道")));
    this.linkAlertId = selectedId;
    this.updateLink();
    const high = open.some((a) => a.risk === "high");
    this.syncMarks("summary", `${open.length}|${high}`, (add) =>
      add("airport-summary", {
        position: this.rw(0, 0, 60),
        billboard: this.sprite(tag("保山云瑞机场 · ZPBS", `${open.length} 条未闭环告警`, high ? RED : ICE), {
          verticalOrigin: this.Cesium.VerticalOrigin.BOTTOM,
          distanceDisplayCondition: new this.Cesium.DistanceDisplayCondition(NEAR, 40_000_000),
        }),
      }),
    );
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

  /** 当前选中 / 跟随目标的锁定数据（逐帧读取；航迹点 1 模拟分钟刷新一次） */
  private trackInfo = (): TrackInfo | null => {
    const id = this.followId ?? this.selectedId;
    const t = id ? this.actors.get(id)?.t : undefined;
    const position = id ? this.positions.get(id) : undefined;
    if (!id || !t || !position || this.world.visible[layerOf(t)] === false) return null;
    const minute = Math.round(this.minute);
    if (this.trackCache?.key !== id || this.trackCache.minute !== minute) {
      const marks = t.waypoints.map((w) => w.minute);
      const at = (ms: number[]) => (marks.length > 1 ? ms.filter((m) => m >= marks[0] && m <= marks[marks.length - 1]).map((m) => this.sample(t, m).pos) : []);
      this.trackCache = { key: id, minute, history: at([minute - 9, minute - 6, minute - 3]), planned: at([minute + 3, minute + 6]) };
    }
    const s = interpolateWaypoints(t.waypoints, this.minute, t.headingDeg);
    const motion = s.speedMps > 0.3 ? `${Math.round(s.speedMps * 3.6)} km/h · 航向 ${String(Math.round((s.headingDeg + 360) % 360)).padStart(3, "0")}°` : "静止";
    return {
      key: id,
      position,
      color: targetColor(t),
      title: t.callsign,
      sub: `${s.alt > 6 ? `场高 ${Math.round(s.alt)} m` : "地面"} · ${motion} · 模拟`,
      following: this.followId === id,
      history: this.trackCache.history,
      planned: this.trackCache.planned,
    };
  };

  /* ------------------------------ 相机 ------------------------------ */
  private stopMotion() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.followId = null;
    this.followLast = null;
    this.viewer.camera.cancelFlight();
  }

  private flyTo(center: CesiumNS.Cartesian3, headingDeg: number, pitchDeg: number, range: number, duration = 1.8, complete?: () => void) {
    /* 2D→3D 过渡初期 scene.mode 尚未变化，须以自身状态判断 */
    if (this.morphDone) return;
    if (this.reducedMotion.matches) duration = 0;
    const C = this.Cesium;
    const offset = new C.HeadingPitchRange(C.Math.toRadians(headingDeg), C.Math.toRadians(pitchDeg), range);
    const mode = this.viewer.scene.mode;
    if (mode === C.SceneMode.SCENE2D) {
      const c = C.Cartographic.fromCartesian(center);
      this.viewer.camera.flyTo({ destination: C.Cartesian3.fromRadians(c.longitude, c.latitude, range * 1.3), duration, complete });
    } else this.viewer.camera.flyToBoundingSphere(new C.BoundingSphere(center, 1), { offset, duration, complete, easingFunction: C.EasingFunction.CUBIC_IN_OUT });
  }

  public flyToPreset(preset: CameraPresetKey, instant = false) {
    /* 模式切换进行中时不打断，切换结束后会自动取景 */
    if (this.destroyed || this.morphDone) return;
    this.stopMotion();
    this.showCoverage(null);
    const d = instant ? 0 : 2;
    switch (preset) {
      case "overview":
        return this.flyTo(this.rw(285, -190, 0), 291, -25, 880, d);
      case "airport":
        return this.flyTo(this.rw(80, 150, 0), 24, -27, 3100, d);
      case "runway":
        return this.flyTo(this.rw(0, -640, 0), 11.8, -11, 760, d);
      case "terminal":
        return this.flyTo(this.rw(400, -240, 8), 306, -23, 500, d);
      case "airspace":
        return this.flyTo(this.rw(0, 620, 170), 262, -13, 3000, d);
      case "incident":
        return; /* 由界面选定最紧急告警后调用 focusAlert */
      case "birds": {
        this.setSelectedTarget("bird-flock-01");
        return this.flyTo(this.positions.get("bird-flock-01")!, 215, -13, 140, d);
      }
      case "regional":
        return this.flyTo(this.rw(200, 0), 320, -30, 16000, d);
      case "global":
        this.viewer.camera.flyTo({ destination: this.Cesium.Cartesian3.fromDegrees(ZPBS_ARP.lon, ZPBS_ARP.lat, 16_000_000), duration: instant ? 0 : 2.2 });
    }
  }

  public playGlobalToAirportTour() {
    if (this.reducedMotion.matches) return this.flyToPreset("overview", true);
    this.flyToPreset("global");
    this.timers.push(
      window.setTimeout(() => this.flyTo(this.rw(200, 0), 320, -40, 15000, 3), 2600),
      window.setTimeout(() => this.flyToPreset("overview"), 6200),
    );
  }

  /** 按目标高度决定视距与俯角；保留当前航向以维持空间连续性 */
  public focusAlert(id: string) {
    const a = this.alertsById.get(id);
    if (!a || this.destroyed) return;
    this.stopMotion();
    const C = this.Cesium;
    const { camera } = this.viewer;
    const { position, altitude } = this.threats.focusPoint(a);
    const near = camera.positionCartographic.height < 2500 && C.Cartesian3.distance(camera.positionWC, position) < 6000;
    const heading = near ? C.Math.toDegrees(camera.heading) : 298;
    const range = altitude ? Math.max(400, altitude * 4.2) : 430;
    const duration = C.Math.clamp(C.Cartesian3.distance(camera.positionWC, position) / 1800, 1.1, 2.4);
    this.flyTo(position, heading, altitude ? -19 : -31, range, duration);
  }

  public focusStation(code: string) {
    const bs = BASE_STATIONS.find((b) => b.code === code);
    if (!bs || this.destroyed) return;
    this.stopMotion();
    this.showCoverage(null);
    const g = schematicToGeo(bs.pos);
    this.flyTo(this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 22), 298, -20, 260);
  }

  public focusDevice(id: string) {
    const d = INITIAL_DEVICES.find((x) => x.id === id);
    if (!d || this.destroyed) return;
    this.stopMotion();
    this.showCoverage(d);
    const g = enuToGeo({ east: d.east, north: d.north, up: 0 });
    this.flyTo(this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 40), 298, -26, d.coverageRadiusM * 2.3);
  }

  private viewRange(t: AirportTarget) {
    return t.category === "aircraft" ? 190 : t.category === "bird" ? (t.id.startsWith("bird-flock") ? 140 : 60) : t.category === "uav" ? 32 : t.category === "personnel" ? 45 : 80;
  }

  public focusTarget(id: string) {
    const pos = this.positions.get(id);
    if (!pos || this.destroyed) return;
    this.stopMotion();
    this.setSelectedTarget(id);
    const t = INITIAL_TARGETS.find((x) => x.id === id)!;
    this.flyTo(pos, 250, -18, this.viewRange(t));
  }

  public setFollowTarget(id: string | null) {
    if (this.destroyed) return;
    this.stopMotion();
    this.followId = id;
    const pos = id ? this.positions.get(id) : undefined;
    if (!id || !pos) return;
    const t = this.actors.get(id)!.t;
    this.flyTo(pos, t.headingDeg - 25, -18, this.viewRange(t) * 1.3, 1.6, () => {
      if (this.followId === id) this.followLast = this.Cesium.Cartesian3.clone(this.positions.get(id)!);
    });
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
    this.atmosphere.flat = mode === "2D";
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
    this.world.setLayers(layers);
    this.threats.setVisible(layers.alerts);
    this.curtainKey = "-";
    for (const t of INITIAL_TARGETS) this.updateTrail(t);
    this.updateDynamicPositions(this.minute);
  }

  private zoneEntities: CesiumNS.Entity[] = [];
  private signs: CesiumNS.Entity[] = [];
  private operation: CesiumNS.Entity[] = [];

  /**
   * 跑道业务状态 → 三维场景（只读映射，不控制任何设备）：
   * 锁定时高亮跑道；记录实际进入后放置作业车辆（模拟位置）；高亮巡检登记的等待位置。
   */
  public setRunwayOperation(op: { locked: boolean; entered: boolean; late: boolean; position: string; label: string }) {
    const C = this.Cesium;
    const at = (cross: number, along: number, up = 0) => {
      const g = enuToGeo(runwayToEnu(cross, along, 0));
      return C.Cartesian3.fromDegrees(g.lon, g.lat, this.world.ground(g.lon, g.lat) + up);
    };
    const heading = (deg: number) => C.Transforms.headingPitchRollQuaternion(at(0, 0), new C.HeadingPitchRoll(C.Math.toRadians(deg), 0, 0));
    if (!this.signs.length) {
      /* 等待位置 A–D：平面位置为示意 */
      (["A", "B", "C", "D"] as const).forEach((key, i) => {
        const position = at(95, -900 + i * 600);
        this.signs.push(
          this.viewer.entities.add({
            id: `sign.hold.${key}`,
            position,
            orientation: C.Transforms.headingPitchRollQuaternion(position, new C.HeadingPitchRoll(C.Math.toRadians(ZPBS_ARP.runwayHeadingDeg), 0, 0)),
            model: { uri: `/models/sign.hold.${key}.glb`, minimumPixelSize: 34, maximumScale: 8, silhouetteColor: C.Color.fromCssColorString("#ffd27a"), silhouetteSize: 0 },
          }),
        );
      });
    }
    this.signs.forEach((e) => {
      (e.model as CesiumNS.ModelGraphics).silhouetteSize = new C.ConstantProperty(op.locked && e.id === `sign.hold.${op.position}` ? 3 : 0);
    });
    this.operation.forEach((e) => this.viewer.entities.remove(e));
    this.operation = [];
    if (op.locked) {
      const color = C.Color.fromCssColorString(op.late ? "#dc6872" : "#e8b05a");
      const half = ZPBS_ARP.runwayLengthM / 2;
      this.operation.push(
        this.viewer.entities.add({
          polyline: { positions: [at(-24, -half, 1.5), at(-24, half, 1.5), at(24, half, 1.5), at(24, -half, 1.5), at(-24, -half, 1.5)], width: 4, material: color, clampToGround: true },
        }),
        this.viewer.entities.add({
          position: at(0, 0, 30),
          label: { text: op.label, font: "13px sans-serif", fillColor: color, showBackground: true, backgroundColor: C.Color.fromCssColorString("#06121f").withAlpha(0.85), disableDepthTestDistance: Number.POSITIVE_INFINITY },
        }),
      );
      if (op.entered) {
        const position = at(8, -350);
        this.operation.push(
          this.viewer.entities.add({
            position,
            orientation: heading(ZPBS_ARP.runwayHeadingDeg),
            model: { uri: "/models/veh.patrol.lod0.glb", minimumPixelSize: 48, maximumScale: 10, silhouetteColor: color, silhouetteSize: 2 },
            label: { text: "作业车辆 · 位置 SIMULATED", font: "11px sans-serif", pixelOffset: new C.Cartesian2(0, -34), showBackground: true, disableDepthTestDistance: Number.POSITIVE_INFINITY },
          }),
        );
      }
    }
    this.viewer.scene.requestRender();
  }
  /** 聚焦锁定跑道上的作业位置（减少动态时由 flyTo 直接切换） */
  public focusOperation() {
    const g = enuToGeo(runwayToEnu(8, -350, 0));
    this.flyTo(this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, this.world.ground(g.lon, g.lat) + 2), 250, -28, 190);
  }

  private planEntities: CesiumNS.Entity[] = [];
  /** 已发布授权方案的空间规则（WGS84 贴地线）：禁区红 / 橙，规定路径蓝 */
  public setPlanRules(rules: { type: string; name: string; points: [number, number][] }[]) {
    const C = this.Cesium;
    this.planEntities.forEach((e) => this.viewer.entities.remove(e));
    this.planEntities = rules.map((r) => {
      const color = C.Color.fromCssColorString(r.type === "规定路径" ? "#4aa8d8" : r.type === "已有禁区" ? "#d9534f" : "#e8903a");
      const points = r.type === "规定路径" ? r.points : [...r.points, r.points[0]];
      return this.viewer.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArray(points.flat()), width: 3, clampToGround: true, material: new C.PolylineDashMaterialProperty({ color, dashLength: 14 }) } });
    });
    this.viewer.scene.requestRender();
  }

  /** A/B/C 分区管控体积（示意范围，非公布净空面）：沿跑道走向的棱柱，高出场面 75 / 120 / 150 m */
  public setZones(on: Record<"A" | "B" | "C", boolean>) {
    const C = this.Cesium;
    this.zoneEntities.forEach((e) => this.viewer.entities.remove(e));
    this.zoneEntities = [];
    const spec = [["A", 110, 1350, 75, "#e06a72"], ["B", 260, 1650, 120, "#e0a558"], ["C", 480, 2100, 150, "#7fcbe0"]] as const;
    for (const [key, half, len, height, hex] of spec) {
      if (!on[key]) continue;
      const corners = ([[-half, -len], [half, -len], [half, len], [-half, len]] as const).map(([cross, along]) => enuToGeo(runwayToEnu(cross, along, 0)));
      const base = 0; // 场景高程基准：场面 = 0（地形已按场面归零）
      const color = C.Color.fromCssColorString(hex);
      this.zoneEntities.push(
        this.viewer.entities.add({
          polygon: { hierarchy: new C.PolygonHierarchy(corners.map((p) => C.Cartesian3.fromDegrees(p.lon, p.lat))), height: base, extrudedHeight: base + height, material: color.withAlpha(0.06), outline: true, outlineColor: color.withAlpha(0.85) },
        }),
        this.viewer.entities.add({
          position: C.Cartesian3.fromDegrees(corners[2].lon, corners[2].lat, base + height),
          label: { text: `${key} 区 +${height}m · 示意`, font: "12px sans-serif", fillColor: color, showBackground: true, backgroundColor: C.Color.fromCssColorString("#06121f").withAlpha(0.8), disableDepthTestDistance: Number.POSITIVE_INFINITY },
        }),
      );
    }
    this.viewer.scene.requestRender();
  }

  public setImageryMode(mode: ImageryMode) {
    if (this.destroyed) return;
    this.imageryMode = mode;
    this.viewer.imageryLayers.removeAll();
    const layer = this.viewer.imageryLayers.addImageryProvider(this.imagery(mode));
    if (mode === "satellite") this.grade(layer);
    if (mode !== "offline") this.addHillshade();
    this.world.setDrapedVisible(mode !== "satellite");
  }

  /** 空气透视与天空；关闭后呈现原始影像 */
  public setAtmosphereEnabled(on: boolean) {
    this.atmosphere.enabled = on;
  }

  public setLighting(mode: LightingMode) {
    if (this.destroyed) return;
    const look = (this.look = this.atmosphere.apply(mode));
    this.airfield.setIntensity(look.lamps);
    if (this.imageryMode === "satellite") this.viewer.imageryLayers.get(0).brightness = look.ground;
  }

  /** 冻结全部场景动态（目标扰动与模型动画），不影响相机操作 */
  public setFrozen(on: boolean) {
    if (this.destroyed) return;
    this.frozen = on;
    this.threats.setFrozen(on);
    this.viewer.clock.shouldAnimate = !on;
  }

  private updateLink() {
    const a = this.linkAlertId ? this.alertsById.get(this.linkAlertId) : undefined;
    const station = a && !a.closed ? BASE_STATIONS.find((b) => b.code === a.sourceCode) : undefined;
    if (!a || !station) return this.airfield.setLink(null);
    const g = schematicToGeo(station.pos);
    this.airfield.setLink(this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 22), this.alertPoint(a, 4));
  }

  /* ------------------------------ 输入 ------------------------------ */
  private describe(id: string): { title: string; subtitle: string; risk?: string } | null {
    const [kind, key] = id.split("#")[0].split(":");
    if (kind.startsWith("alert")) {
      const a = this.alertsById.get(key);
      return a ? { title: a.title, subtitle: `${a.area} · ${a.status}`, risk: a.risk } : null;
    }
    if (kind === "asset") {
      const d = assetDef(key);
      return d ? { title: d.name, subtitle: `${d.trust} · ${d.cls} · v${ASSET_VERSION}` } : null;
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
      return hit?.id instanceof Cesium.Entity ? (hit.id as CesiumNS.Entity).id : typeof hit?.id === "string" ? (hit.id as string) : null;
    };
    this.handler.setInputAction((e: { position: CesiumNS.Cartesian2 }) => {
      const id = pickId(e.position);
      if (!id) return;
      if (id.startsWith("asset:")) return void this.callbacks.onSelectAsset?.(id.slice(6));
      const [kind, key] = id.split("#")[0].split(":");
      if (kind.startsWith("alert")) this.callbacks.onSelectAlert?.(key);
      else if (kind === "station") this.callbacks.onSelectStation?.(key);
      else if (kind === "device") this.callbacks.onSelectDevice?.(key);
      else {
        const tid = kind === "focus" || kind === "subbird" ? key : kind;
        if (this.actors.has(tid)) this.callbacks.onSelectTarget?.(tid);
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
    this.threats.destroy();
    this.world.destroy();
    this.handler.destroy();
    this.viewer.destroy();
    releaseAssets();
  }
}

const fadeCache = new Map<string, HTMLCanvasElement>();
/** 自下而上渐隐的墙面纹理 */
function fade(css: string, soft = false) {
  const key = css + soft;
  let c = fadeCache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = 4;
    c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 64, 0, 0);
    grad.addColorStop(0, `${css}${soft ? "08" : "40"}`);
    grad.addColorStop(1, `${css}${soft ? "26" : "00"}`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 64);
    fadeCache.set(key, c);
  }
  return c;
}

function isSoftwareGl() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return true;
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  return !!ext && /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)));
}
