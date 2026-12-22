"use client";

/**
 * SpatialEngine —— CesiumJS 三维地理空间场景（WGS84）。
 *
 * 职责边界：只负责「把空间对象画出来 + 相机 + 拾取」。业务数据由父组件注入（props），
 * 数据刷新只做增量 diff，不会重建 Viewer、不丢相机、不重复注册图层。
 *
 * 图层：L0 影像 / L1 地形 / L2 注记 / L3 机场 GIS（OSM 参考 + 模拟管控边界）/ L4 三维建筑（模拟）/
 *       L5 感知与运行对象 / L6 空域（演示）。
 */
import { useEffect, useRef } from "react";
import type * as CesiumNS from "cesium";
import { loadCesium, type CesiumModule } from "./cesiumLoader";
import { CESIUM_ION_TOKEN, getMapPlan, type MapPlan } from "./mapConfig";
import type { EngineProps, EngineStatus, LayerId } from "./types";
import {
  AIRPORT, AIRPORT_REFERENCE_LAYERS, FACILITIES, FRAME_ORIGIN, RUNWAY_BEARING, ZONE_GEOMETRY,
} from "@/lib/spatial/airport";
import type { SpatialObject, ObjectStatus } from "@/lib/spatial/objects";

type Entity = CesiumNS.Entity;

const STATUS_COLOR: Record<ObjectStatus, string> = {
  normal: "#5FD1C4", attention: "#E5A63B", alarm: "#F2603A", offline: "#6B778A",
};
const KIND_GLYPH: Record<SpatialObject["kind"], string> = { person: "人", vehicle: "车", station: "站", alert: "警" };
const ZONE_COLOR: Record<string, string> = { 一级禁区: "#F2603A", 二级管控区: "#E5A63B", 三级工作区: "#7FC4E8" };
const MODEL_FOR: Partial<Record<SpatialObject["kind"], string>> = { station: "/models/basestation.glb", vehicle: "/models/vehicle.glb" };
const FONT = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';

interface Scene {
  C: CesiumModule;
  viewer: CesiumNS.Viewer;
  plan: MapPlan;
  ds: Record<"L3" | "L4" | "L5" | "L6", CesiumNS.CustomDataSource>;
  baseLayer: CesiumNS.ImageryLayer | null;
  labelLayer: CesiumNS.ImageryLayer | null;
  terrain: CesiumNS.TerrainProvider | null;
  ellipsoid: CesiumNS.TerrainProvider;
  entities: Map<string, { sig: string; list: Entity[] }>;
  ring: Entity;
  opacity: Record<LayerId, number>;
  highlightZone: string | null;
  status: EngineStatus;
  onStatus: (s: EngineStatus) => void;
  tileOk: boolean;
  destroyed: boolean;
}

const emptyStatus = (plan: MapPlan): EngineStatus => ({
  phase: "loading", imagery: "loading", imageryName: plan.providerName, terrain: "loading",
  terrainName: "—", tileErrors: 0, modelsFailed: 0, credits: plan.noteForUi,
});

export default function SpatialEngine(props: EngineProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const creditRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });

  /* ───────────── 创建 / 销毁 Viewer（仅首次与「重试」） ───────────── */
  useEffect(() => {
    let cancelled = false;
    let poseTimer: ReturnType<typeof setTimeout> | undefined;
    const plan = getMapPlan();
    const initStatus = emptyStatus(plan);
    propsRef.current.onStatus(initStatus);
    const fail = (message: string) =>
      propsRef.current.onStatus({ ...initStatus, phase: "error", imagery: "error", terrain: "off", message });

    (async () => {
      if (plan.blocked) return fail(plan.blocked);
      let C: CesiumModule;
      try {
        C = await loadCesium();
      } catch (e) {
        return fail((e as Error).message);
      }
      if (cancelled || !hostRef.current) return;

      let viewer: CesiumNS.Viewer;
      try {
        if (CESIUM_ION_TOKEN) C.Ion.defaultAccessToken = CESIUM_ION_TOKEN;
        viewer = new C.Viewer(hostRef.current, {
          baseLayer: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
          navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false, infoBox: false,
          selectionIndicator: false, requestRenderMode: true, maximumRenderTimeChange: Infinity, shouldAnimate: false,
          creditContainer: creditRef.current ?? undefined,
        });
      } catch (e) {
        return fail(`WebGL / 三维引擎初始化失败：${(e as Error).message}`);
      }

      const scene = viewer.scene;
      // 渲染异常（如资源损坏）不弹 Cesium 原生红色错误框，改为统一的覆盖层 + 重试
      (viewer.cesiumWidget as unknown as { showRenderLoopErrors: boolean }).showRenderLoopErrors = false;
      scene.renderError.addEventListener((_s: unknown, err: unknown) => {
        if (!cancelled) fail(`三维渲染中断：${(err as Error)?.message ?? "未知错误"}`);
      });
      scene.backgroundColor = C.Color.fromCssColorString("#060A12");
      scene.globe.baseColor = C.Color.fromCssColorString("#0A1220");
      scene.globe.showGroundAtmosphere = false;
      scene.globe.depthTestAgainstTerrain = true;
      if (scene.skyBox) scene.skyBox.show = false;
      if (scene.sun) scene.sun.show = false;
      if (scene.moon) scene.moon.show = false;
      // 固定方向光（东南偏高），使建筑体量可辨识，不依赖真实太阳位置
      const enu = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(FRAME_ORIGIN.lon, FRAME_ORIGIN.lat, 0));
      scene.light = new C.DirectionalLight({
        direction: C.Matrix4.multiplyByPointAsVector(
          enu, C.Cartesian3.normalize(new C.Cartesian3(-0.5, 0.4, -0.75), new C.Cartesian3()), new C.Cartesian3(),
        ),
        intensity: 2.2,
      });
      scene.screenSpaceCameraController.minimumZoomDistance = 40;
      scene.screenSpaceCameraController.maximumZoomDistance = 60000;

      const mkDs = (name: string) => {
        const d = new C.CustomDataSource(name);
        void viewer.dataSources.add(d);
        return d;
      };
      const ring = viewer.entities.add({
        id: "sel-ring", show: false,
        ellipse: {
          semiMajorAxis: 38, semiMinorAxis: 38, material: C.Color.fromCssColorString("#7FC4E8").withAlpha(0.28),
          classificationType: C.ClassificationType.BOTH,
        },
      });

      const sc: Scene = {
        C, viewer, plan,
        ds: { L3: mkDs("L3"), L4: mkDs("L4"), L5: mkDs("L5"), L6: mkDs("L6") },
        baseLayer: null, labelLayer: null, terrain: null, ellipsoid: new C.EllipsoidTerrainProvider(),
        entities: new Map(), ring,
        opacity: { ...propsRef.current.layers.opacity }, highlightZone: null,
        status: { ...initStatus, phase: "ready" }, onStatus: (s) => propsRef.current.onStatus(s),
        tileOk: false, destroyed: false,
      };
      sceneRef.current = sc;

      buildStatic(sc, propsRef.current.zoneLevels);
      applyBasemap(sc, propsRef.current);

      const handler = new C.ScreenSpaceEventHandler(scene.canvas);
      handler.setInputAction((mv: CesiumNS.ScreenSpaceEventHandler.PositionedEvent) => {
        const picked = scene.pick(mv.position) as { id?: Entity } | undefined;
        const id = picked?.id && typeof picked.id.id === "string" ? picked.id.id : null;
        propsRef.current.onPick(id && id !== "sel-ring" ? id.split("#")[0] : null);
      }, C.ScreenSpaceEventType.LEFT_CLICK);

      viewer.camera.moveEnd.addEventListener(() => {
        if (poseTimer) clearTimeout(poseTimer);
        poseTimer = setTimeout(() => {
          if (sc.destroyed) return;
          const c = viewer.camera.positionCartographic;
          propsRef.current.onPose({
            lon: C.Math.toDegrees(c.longitude), lat: C.Math.toDegrees(c.latitude), h: c.height,
            heading: viewer.camera.heading, pitch: viewer.camera.pitch, roll: viewer.camera.roll,
          });
        }, 500);
      });

      // 影像加载完成（队列清空且错误数低于阈值）→ ok
      scene.globe.tileLoadProgressEvent.addEventListener((n: number) => {
        if (n === 0 && !sc.destroyed && sc.status.tileErrors < 5 && !sc.tileOk) {
          sc.tileOk = true;
          emit(sc, { imagery: "ok" });
        }
      });

      // 兜底：globe 报告全部瓦片加载完成即视为影像正常（事件可能在聚焦飞行期间未触发）
      scene.postRender.addEventListener(() => {
        if (!sc.destroyed && !sc.tileOk && sc.status.tileErrors < 5 && scene.globe.tilesLoaded) {
          sc.tileOk = true;
          emit(sc, { imagery: "ok" });
        }
      });

      const pose = propsRef.current.initialPose;
      if (pose) {
        viewer.camera.setView({
          destination: C.Cartesian3.fromDegrees(pose.lon, pose.lat, pose.h),
          orientation: { heading: pose.heading, pitch: pose.pitch, roll: pose.roll },
        });
      } else {
        flyHome(sc, "oblique", 0);
      }

      void setupTerrain(sc, propsRef.current.layers.visible.L1);
      void preflightModels(sc);
      emit(sc, { phase: "ready" });
      syncAll(sc, propsRef.current);
    })();

    return () => {
      cancelled = true;
      if (poseTimer) clearTimeout(poseTimer);
      const sc = sceneRef.current;
      if (sc) {
        sc.destroyed = true;
        try {
          if (!sc.viewer.isDestroyed()) sc.viewer.destroy();
        } catch {
          /* 引擎已损坏时忽略 */
        }
        sceneRef.current = null;
      }
    };
  }, [props.retryNonce]);

  /* ───────────── 增量同步 ───────────── */
  useEffect(() => {
    const sc = sceneRef.current;
    if (sc && !sc.destroyed) syncAll(sc, props);
  }, [props.objects, props.zoneFilter, props.layers, props.selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sc = sceneRef.current;
    if (sc && !sc.destroyed) applyBasemap(sc, props);
  }, [props.basemap]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sc = sceneRef.current;
    if (sc && !sc.destroyed) void setupTerrain(sc, props.layers.visible.L1);
  }, [props.layers.visible.L1]);

  useEffect(() => {
    const sc = sceneRef.current;
    const f = props.focus;
    if (!sc || sc.destroyed || !f) return;
    const { C, viewer } = sc;
    const h = sc.terrain && viewer.terrainProvider === sc.terrain ? AIRPORT.elevationM : 0;
    viewer.camera.flyToBoundingSphere(new C.BoundingSphere(C.Cartesian3.fromDegrees(f.lon, f.lat, h), Math.max(60, f.range / 3)), {
      duration: 1.3,
      offset: new C.HeadingPitchRange(viewer.camera.heading, C.Math.toRadians(-38), f.range),
    });
  }, [props.focus]);

  useEffect(() => {
    const sc = sceneRef.current;
    const cmd = props.cameraCommand;
    if (sc && !sc.destroyed && cmd) flyHome(sc, cmd.type, 1.2);
  }, [props.cameraCommand]);

  return (
    <div className="cc-engine">
      <div ref={hostRef} className="cc-engine-host" />
      <div ref={creditRef} className="cc-credits" />
    </div>
  );
}

/* ═════════════════════════ 场景构建 ═════════════════════════ */

function emit(sc: Scene, patch: Partial<EngineStatus>) {
  sc.status = { ...sc.status, ...patch };
  sc.onStatus(sc.status);
}
function cssAlpha(C: CesiumModule, hex: string, a: number) {
  return C.Color.fromCssColorString(hex).withAlpha(a);
}
/** 颜色随图层透明度实时变化（CallbackProperty 在下一次渲染时求值） */
const opProp = (sc: Scene, hex: string, a: number, layer: LayerId, boost?: () => number) =>
  new sc.C.CallbackProperty(() => cssAlpha(sc.C, hex, Math.min(1, a * sc.opacity[layer] * (boost ? boost() : 1))), false);
const ringPositions = (C: CesiumModule, ring: ReadonlyArray<readonly [number, number]>) =>
  C.Cartesian3.fromDegreesArray(ring.flatMap((p) => [p[0], p[1]]));

/** L3 机场 GIS（OSM 公开参考 + 模拟管控边界）与 L4 三维建筑（模拟 GLB） */
function buildStatic(sc: Scene, zoneLevels: Record<string, string>) {
  const { C, ds } = sc;
  const R = AIRPORT_REFERENCE_LAYERS;
  const L3 = ds.L3.entities;
  const mat = (hex: string, a: number) => new C.ColorMaterialProperty(opProp(sc, hex, a, "L3"));

  L3.add({
    id: "ref:boundary",
    polyline: {
      positions: ringPositions(C, R.boundary.ring), width: 1.5, clampToGround: true,
      material: new C.PolylineDashMaterialProperty({ color: cssAlpha(C, "#7FC4E8", 0.55), dashLength: 14 }),
    },
  });
  L3.add({ id: "ref:apron", polygon: { hierarchy: ringPositions(C, R.apron.ring), material: mat("#8FA3BD", 0.38), classificationType: C.ClassificationType.BOTH } });
  L3.add({ id: "ref:taxiway", corridor: { positions: ringPositions(C, R.taxiway.line), width: 18, material: mat("#AFC0D4", 0.55), classificationType: C.ClassificationType.BOTH } });
  L3.add({ id: "ref:runway", corridor: { positions: ringPositions(C, R.runway.line), width: R.runway.widthM, material: mat("#E6ECF5", 0.7), classificationType: C.ClassificationType.BOTH } });
  L3.add({ id: "ref:terminal", polygon: { hierarchy: ringPositions(C, R.terminal.ring), material: mat("#C7D3E2", 0.5), classificationType: C.ClassificationType.BOTH } });

  for (const [zid, g] of Object.entries(ZONE_GEOMETRY)) {
    const hex = ZONE_COLOR[zoneLevels[zid] ?? "三级工作区"] ?? "#7FC4E8";
    const boost = () => (sc.highlightZone === zid ? 2.4 : 1);
    const pos = ringPositions(C, g.polygon);
    L3.add({
      id: `zone:${zid}`,
      polygon: { hierarchy: pos, material: new C.ColorMaterialProperty(opProp(sc, hex, 0.16, "L3", boost)), classificationType: C.ClassificationType.BOTH },
    });
    L3.add({
      id: `zone:${zid}#o`,
      polyline: { positions: [...pos, pos[0]], width: 2, clampToGround: true, material: new C.ColorMaterialProperty(opProp(sc, hex, 0.9, "L3")) },
    });
  }

  for (const f of FACILITIES) {
    const position = C.Cartesian3.fromDegrees(f.lon, f.lat, 0);
    ds.L4.entities.add({
      id: f.id, position, name: f.name,
      orientation: C.Transforms.headingPitchRollQuaternion(position, new C.HeadingPitchRoll(C.Math.toRadians(f.headingDeg), 0, 0)),
      model: {
        uri: f.model, heightReference: C.HeightReference.CLAMP_TO_GROUND,
        color: new C.CallbackProperty(() => C.Color.WHITE.withAlpha(sc.opacity.L4), false),
        colorBlendMode: C.ColorBlendMode.MIX, colorBlendAmount: 0, maximumScale: 4, minimumPixelSize: 22,
      },
    });
  }
}

/** HEAD 预检模型文件（实体 Model 不暴露加载失败事件），失败计入状态 */
async function preflightModels(sc: Scene) {
  let failed = 0;
  await Promise.all(
    ["terminal", "tower", "hangar", "basestation", "vehicle"].map(async (n) => {
      try {
        const r = await fetch(`/models/${n}.glb`, { method: "HEAD" });
        if (!r.ok) failed++;
      } catch {
        failed++;
      }
    }),
  );
  if (!sc.destroyed) emit(sc, { modelsFailed: failed });
}

async function setupTerrain(sc: Scene, want: boolean) {
  const { C, viewer, plan } = sc;
  if (!want) {
    viewer.terrainProvider = sc.ellipsoid;
    emit(sc, { terrain: "off", terrainName: "已关闭（椭球面）" });
    viewer.scene.requestRender();
    return;
  }
  if (sc.terrain) {
    viewer.terrainProvider = sc.terrain;
    emit(sc, { terrain: "ok" });
    viewer.scene.requestRender();
    return;
  }
  if (plan.terrain.kind === "none") {
    emit(sc, { terrain: "unavailable", terrainName: "DEM 不可用：未配置地形服务密钥" });
    return;
  }
  emit(sc, { terrain: "loading" });
  try {
    const provider =
      plan.terrain.kind === "ion"
        ? await C.createWorldTerrainAsync()
        : await C.CesiumTerrainProvider.fromUrl(plan.terrain.url!, { requestVertexNormals: false });
    if (sc.destroyed) return;
    sc.terrain = provider;
    viewer.terrainProvider = provider;
    emit(sc, { terrain: "ok", terrainName: plan.terrain.kind === "ion" ? "Cesium World Terrain" : "天地图地形（swdx）" });
  } catch (e) {
    if (!sc.destroyed) emit(sc, { terrain: "unavailable", terrainName: `DEM 加载失败：${(e as Error).message}` });
  }
  viewer.scene.requestRender();
}

function addImagery(sc: Scene, src: NonNullable<MapPlan["base"]["satellite"]>) {
  const { C, viewer } = sc;
  const provider = new C.UrlTemplateImageryProvider({
    url: src.url, subdomains: src.subdomains, maximumLevel: src.maximumLevel,
    tilingScheme: new C.WebMercatorTilingScheme(), credit: new C.Credit(src.credit, true),
  });
  provider.errorEvent.addEventListener(() => {
    if (sc.destroyed) return;
    const n = sc.status.tileErrors + 1;
    emit(sc, { tileErrors: n, imagery: n >= 5 && !sc.tileOk ? "error" : sc.status.imagery });
  });
  return viewer.imageryLayers.addImageryProvider(provider);
}

function applyBasemap(sc: Scene, p: EngineProps) {
  const { viewer, plan } = sc;
  if (sc.baseLayer) viewer.imageryLayers.remove(sc.baseLayer, true);
  if (sc.labelLayer) viewer.imageryLayers.remove(sc.labelLayer, true);
  sc.baseLayer = sc.labelLayer = null;
  sc.tileOk = false;
  const base = plan.base[p.basemap];
  const labels = plan.labels[p.basemap];
  emit(sc, { imagery: "loading", tileErrors: 0 });
  if (base) {
    sc.baseLayer = addImagery(sc, base);
    viewer.imageryLayers.lowerToBottom(sc.baseLayer);
  }
  if (labels) sc.labelLayer = addImagery(sc, labels);
  applyLayerState(sc, p);
  viewer.scene.requestRender();
}

function applyLayerState(sc: Scene, p: EngineProps) {
  const { layers } = p;
  sc.opacity = { ...layers.opacity };
  if (sc.baseLayer) {
    sc.baseLayer.show = layers.visible.L0;
    sc.baseLayer.alpha = layers.opacity.L0;
  }
  if (sc.labelLayer) {
    sc.labelLayer.show = layers.visible.L2;
    sc.labelLayer.alpha = layers.opacity.L2;
    // 图层顺序：L2 位于 L0 之上（默认）或之下
    if (layers.order.indexOf("L2") < layers.order.indexOf("L0")) sc.viewer.imageryLayers.lowerToBottom(sc.labelLayer);
    else sc.viewer.imageryLayers.raiseToTop(sc.labelLayer);
  }
  sc.ds.L3.show = layers.visible.L3;
  sc.ds.L4.show = layers.visible.L4;
  sc.ds.L5.show = layers.visible.L5;
  sc.ds.L6.show = layers.visible.L6;
}

/** 业务对象增量 diff：只重建发生变化的实体 */
function syncAll(sc: Scene, p: EngineProps) {
  const { C, viewer } = sc;
  applyLayerState(sc, p);
  sc.highlightZone = p.zoneFilter ?? (p.selectedId?.startsWith("zone:") ? p.selectedId.slice(5) : null);

  const want = new Map<string, SpatialObject>();
  for (const o of p.objects) {
    if (!o.pos || !p.layers.filter[o.kind]) continue;
    if (p.zoneFilter && o.zoneId !== p.zoneFilter) continue;
    want.set(o.id, o);
  }
  for (const [id, rec] of sc.entities) {
    if (!want.has(id)) {
      rec.list.forEach((e) => e.entityCollection?.remove(e));
      sc.entities.delete(id);
    }
  }
  const heading = C.Math.toRadians(RUNWAY_BEARING);
  for (const [id, o] of want) {
    const sel = p.selectedId === id;
    const pos = o.pos!;
    const sig = `${pos.lon.toFixed(6)},${pos.lat.toFixed(6)}|${o.status}|${o.label}|${sel ? 1 : 0}`;
    const prev = sc.entities.get(id);
    if (prev?.sig === sig) continue;
    prev?.list.forEach((e) => e.entityCollection?.remove(e));
    const target = o.layer === "L6" ? sc.ds.L6 : sc.ds.L5;
    const layerId: LayerId = o.layer;
    const position = C.Cartesian3.fromDegrees(pos.lon, pos.lat, 0);
    const hex = STATUS_COLOR[o.status];
    const list: Entity[] = [];
    list.push(
      target.entities.add({
        id, position, name: o.label,
        label: {
          text: KIND_GLYPH[o.kind], font: `700 13px ${FONT}`, fillColor: C.Color.fromCssColorString("#06101C"),
          showBackground: true, backgroundColor: new C.CallbackProperty(() => cssAlpha(C, hex, sc.opacity[layerId]), false),
          backgroundPadding: new C.Cartesian2(6, 4), horizontalOrigin: C.HorizontalOrigin.CENTER, verticalOrigin: C.VerticalOrigin.CENTER,
          heightReference: C.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scale: sel ? 1.4 : o.kind === "alert" ? 1.15 : 1,
        },
      }),
      target.entities.add({
        id: `${id}#t`, position,
        label: {
          text: o.label, font: `500 12px ${FONT}`, fillColor: C.Color.fromCssColorString("#E6ECF5"),
          outlineColor: C.Color.fromCssColorString("#050A12"), outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new C.Cartesian2(0, -20), heightReference: C.HeightReference.CLAMP_TO_GROUND,
          distanceDisplayCondition: new C.DistanceDisplayCondition(0, sel ? 20000 : 2600),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      }),
    );
    const modelUri = MODEL_FOR[o.kind];
    if (modelUri && o.layer === "L5") {
      list.push(
        target.entities.add({
          id: `${id}#m`, position,
          orientation: C.Transforms.headingPitchRollQuaternion(position, new C.HeadingPitchRoll(heading - Math.PI / 2, 0, 0)),
          model: {
            uri: modelUri, heightReference: C.HeightReference.CLAMP_TO_GROUND,
            color: new C.CallbackProperty(() => C.Color.WHITE.withAlpha(sc.opacity.L5), false),
            colorBlendMode: C.ColorBlendMode.MIX, colorBlendAmount: 0, minimumPixelSize: 0, maximumScale: 3,
          },
        }),
      );
    }
    sc.entities.set(id, { sig, list });
  }

  const selObj = p.selectedId ? want.get(p.selectedId) : undefined;
  if (selObj?.pos) {
    sc.ring.position = new C.ConstantPositionProperty(C.Cartesian3.fromDegrees(selObj.pos.lon, selObj.pos.lat, 0));
    sc.ring.show = true;
  } else sc.ring.show = false;
  viewer.scene.requestRender();
}

function flyHome(sc: Scene, mode: "home" | "top" | "oblique", duration: number) {
  const { C, viewer } = sc;
  const h = sc.terrain && viewer.terrainProvider === sc.terrain ? AIRPORT.elevationM : 0;
  const target = new C.BoundingSphere(C.Cartesian3.fromDegrees(FRAME_ORIGIN.lon, FRAME_ORIGIN.lat, h), 1500);
  const hd = C.Math.toRadians(RUNWAY_BEARING);
  const [pitch, range] = mode === "top" ? [-90, 4600] : mode === "home" ? [-45, 3800] : [-32, 3500];
  viewer.camera.flyToBoundingSphere(target, {
    duration, offset: new C.HeadingPitchRange(mode === "top" ? 0 : hd, C.Math.toRadians(pitch), range),
  });
}

/** 区域包络尺寸（米），供父组件聚焦使用 */
export function zoneExtentM(zoneId: string): number {
  const g = ZONE_GEOMETRY[zoneId];
  if (!g) return 800;
  const lons = g.polygon.map((p) => p[0]);
  const lats = g.polygon.map((p) => p[1]);
  const dx = (Math.max(...lons) - Math.min(...lons)) * 101000;
  const dy = (Math.max(...lats) - Math.min(...lats)) * 110600;
  return Math.max(400, Math.hypot(dx, dy) * 1.6);
}
