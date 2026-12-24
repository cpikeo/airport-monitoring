"use client";

import { useEffect, useRef } from "react";
import type * as CesiumT from "cesium";
import { loadCesium, type CesiumNS } from "./cesium-loader";
import { createTerrariumProvider } from "./terrarium";
import { actions, getState, passesFilter, set, subscribeCmd, type CmdState } from "../store";
import { markerImage } from "../markers";
import { isAir, type SensorObject, type SpatialObject } from "@/spatial/types";
import { ARP_LONLAT, FIELD_ELEVATION_AMSL, RUNWAY } from "@/geo/airport";

/** Heading offset between compass bearing and Cesium model heading (model +X = east at heading 0). Verified visually. */
const MODEL_YAW_OFFSET_DEG = -90;
const TERMINAL_HEIGHT_M = 27.8; // public figure for T2 total building height — PROVISIONAL
const rad = (d: number) => (d * Math.PI) / 180;

type GeoJ = { features: { properties: { kind: string; osm_id: number; name: string | null }; geometry: { type: string; coordinates: number[][] | number[][][] } }[] };
interface Rec { o: SpatialObject | SensorObject; perf: number; ent: CesiumT.Entity; ds: CesiumT.CustomDataSource; scale: number }

export default function CesiumScene({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setActive: (a: boolean) => void } | null>(null);

  useEffect(() => { api.current?.setActive(active); }, [active]);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | null = null;
    set((s) => ({ engine: { ...s.engine, cesium: "loading", cesiumMsg: "" } }));

    (async () => {
      let C: CesiumNS;
      try { C = await loadCesium(); } catch (e) { set((s) => ({ engine: { ...s.engine, cesium: "error", cesiumMsg: (e as Error).message } })); return; }
      if (disposed || !host.current) return;

      const terrain = createTerrariumProvider(C, (m) => set((s) => ({ engine: { ...s.engine, cesiumMsg: m } })));
      let viewer: CesiumT.Viewer;
      try {
        viewer = new C.Viewer(host.current, {
          animation: false, timeline: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false, navigationHelpButton: false,
          fullscreenButton: false, infoBox: false, selectionIndicator: false, baseLayer: false, terrainProvider: terrain, shadows: true, terrainShadows: C.ShadowMode.ENABLED,
          msaaSamples: 4, contextOptions: { webgl: { powerPreference: "high-performance" } },
        });
      } catch (e) {
        set((s) => ({ engine: { ...s.engine, cesium: "error", cesiumMsg: `WebGL 初始化失败：${(e as Error).message}` } }));
        return;
      }
      const scene = viewer.scene;
      // A render error stops Cesium's loop; surface it to the UI instead of leaving a black canvas (and hide Cesium's own modal).
      scene.renderError.addEventListener((_s: unknown, err: unknown) => {
        const msg = err instanceof Error ? err.message : typeof err === "string" ? err : JSON.stringify(err, Object.getOwnPropertyNames(Object(err ?? {}))).slice(0, 240);
        console.error("[cesium] render error", err);
        set((st) => ({ engine: { ...st.engine, cesium: "error", cesiumMsg: `渲染循环已停止：${msg}` } }));
      });
      (viewer.cesiumWidget.creditContainer as HTMLElement).style.display = "none";
      scene.backgroundColor = C.Color.fromCssColorString("#05080d");
      scene.globe.baseColor = C.Color.fromCssColorString("#0b121a");
      scene.globe.enableLighting = false; // constant, readable illumination at any replay time (no day/night black-out)
      scene.globe.depthTestAgainstTerrain = true;
      scene.globe.showGroundAtmosphere = false;
      if (scene.skyAtmosphere) scene.skyAtmosphere.show = false;
      if (scene.skyBox) scene.skyBox.show = false;
      if (scene.sun) scene.sun.show = false;
      if (scene.moon) scene.moon.show = false;
      scene.fog.density = 0.00018;
      scene.highDynamicRange = false;
      scene.screenSpaceCameraController.minimumZoomDistance = 25;
      scene.screenSpaceCameraController.maximumZoomDistance = 60000;
      scene.screenSpaceCameraController.enableCollisionDetection = true;
      viewer.shadowMap.size = 2048; viewer.shadowMap.softShadows = true; viewer.shadowMap.maximumDistance = 4000; viewer.shadowMap.darkness = 0.55;
      viewer.clock.shouldAnimate = false;

      const imageryUrl = process.env.NEXT_PUBLIC_IMAGERY_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
      const imagery = viewer.imageryLayers.addImageryProvider(new C.UrlTemplateImageryProvider({ url: imageryUrl, maximumLevel: 18, credit: "© OpenStreetMap contributors" }));
      imagery.brightness = 0.5; imagery.contrast = 1.12; imagery.saturation = 0.35; imagery.gamma = 1.05;

      /* ---------------- data sources == layers ---------------- */
      const mkDs = (name: string) => { const d = new C.CustomDataSource(name); void viewer.dataSources.add(d); return d; };
      const ds = { airfield: mkDs("airfield"), roads: mkDs("roads"), sensors: mkDs("sensors"), coverage: mkDs("coverage"), air: mkDs("air"), ground: mkDs("ground"), tracks: mkDs("tracks") };
      const recs = new Map<string, Rec>();
      let groundH = FIELD_ELEVATION_AMSL;

      /* ---------------- static airfield (OSM, PROVISIONAL) ---------------- */
      const col = (hex: string, a = 1) => C.Color.fromCssColorString(hex).withAlpha(a);
      const pos2 = (c: number[][]) => c.map((p) => C.Cartesian3.fromDegrees(p[0], p[1]));
      const lineMid = (c: number[][]) => c[Math.floor(c.length / 2)];
      const label = (text: string, lon: number, lat: number, h = 18, size = 13) =>
        ds.airfield.entities.add({
          position: C.Cartesian3.fromDegrees(lon, lat), label: {
            text, font: `500 ${size}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`, fillColor: col("#dbe5ee"), outlineColor: col("#05080d"), outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE,
            heightReference: C.HeightReference.RELATIVE_TO_GROUND, pixelOffset: new C.Cartesian2(0, -h), distanceDisplayCondition: new C.DistanceDisplayCondition(0, 4200), disableDepthTestDistance: Number.POSITIVE_INFINITY,
            show: new C.CallbackProperty(() => getState().layers.labels, false) as unknown as boolean,
          },
        });
      fetch("/api/command/geo").then((r) => r.json() as Promise<GeoJ>).then((geo) => {
        if (disposed) return;
        for (const f of geo.features) {
          const k = f.properties.kind;
          const coords = f.geometry.coordinates;
          if (k === "aerodrome") {
            ds.airfield.entities.add({ polyline: { positions: pos2((coords as number[][][])[0]), width: 1.6, clampToGround: true, material: new C.PolylineDashMaterialProperty({ color: col("#5cd0e6", 0.55), dashLength: 18 }) } });
          } else if (k === "runway") {
            const l = coords as number[][];
            ds.airfield.entities.add({ corridor: { positions: pos2(l), width: 45, cornerType: C.CornerType.MITERED, material: col("#1d2229"), zIndex: 3 } });
            ds.airfield.entities.add({ polyline: { positions: pos2(l), width: 2.2, clampToGround: true, zIndex: 4, material: new C.PolylineDashMaterialProperty({ color: col("#e9eef3", 0.85), dashLength: 28 }) } });
            label("跑道 01/19 · 2400 m × 45 m", lineMid(l)[0], lineMid(l)[1], 20);
          } else if (k === "taxiway") {
            ds.airfield.entities.add({ corridor: { positions: pos2(coords as number[][]), width: 18, cornerType: C.CornerType.ROUNDED, material: col("#2a3139"), zIndex: 2 } });
          } else if (k === "apron") {
            const r = (coords as number[][][])[0];
            ds.airfield.entities.add({ polygon: { hierarchy: pos2(r), material: col("#323a44"), zIndex: 1 } });
            label("机坪", r[2][0], r[2][1], 6);
          } else if (k === "terminal" || k === "building") {
            const r = (coords as number[][][])[0];
            const isT = k === "terminal";
            ds.airfield.entities.add({
              polygon: {
                hierarchy: pos2(r), material: col(isT ? "#a8b3c0" : "#8b96a3"), height: 0, heightReference: C.HeightReference.CLAMP_TO_GROUND, extrudedHeight: isT ? TERMINAL_HEIGHT_M : 9, extrudedHeightReference: C.HeightReference.RELATIVE_TO_GROUND,
                shadows: C.ShadowMode.ENABLED, outline: false,
              },
            });
            if (isT) label("T2 航站楼（L1 体量 · 暂定）", r[0][0], r[0][1], 30);
          }
        }
        for (const f of geo.features.filter((x) => x.properties.kind === "road" || x.properties.kind === "service_road")) {
          const svc = f.properties.kind === "service_road";
          ds.roads.entities.add({ polyline: { positions: pos2(f.geometry.coordinates as number[][]), width: svc ? 1.4 : 2.4, clampToGround: true, material: col(svc ? "#3c4652" : "#566272", svc ? 0.8 : 0.9) } });
        }
      }).catch(() => set((s) => ({ engine: { ...s.engine, cesiumMsg: s.engine.cesiumMsg || "机场几何数据加载失败（/api/command/geo）" } })));

      /* ---------------- camera helpers ---------------- */
      const arp = C.Cartesian3.fromDegrees(ARP_LONLAT.lon, ARP_LONLAT.lat, groundH);
      const homeView = (duration = 0) => {
        viewer.camera.cancelFlight();
        viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
        const target = C.Cartesian3.fromDegrees(ARP_LONLAT.lon - 0.0006, ARP_LONLAT.lat - 0.0008, groundH);
        const range = 2500;
        const hpr = new C.HeadingPitchRange(rad(RUNWAY.headingDeg + 108), rad(-34), range);
        const sphere = new C.BoundingSphere(target, 1);
        if (duration > 0) viewer.camera.flyToBoundingSphere(sphere, { offset: hpr, duration });
        else viewer.camera.viewBoundingSphere(sphere, hpr);
      };
      homeView();
      const sampleGround = () => {
        C.sampleTerrainMostDetailed(terrain, [C.Cartographic.fromDegrees(ARP_LONLAT.lon, ARP_LONLAT.lat)]).then((r) => {
          if (disposed) return;
          if (Number.isFinite(r[0].height) && r[0].height > 0) { groundH = r[0].height; set((s) => ({ engine: { ...s.engine, cesiumMsg: s.engine.cesiumMsg } })); homeView(); }
        }).catch(() => undefined);
      };
      sampleGround();

      /* ---------------- dynamic objects ---------------- */
      const posNow = (rec: Rec, out?: CesiumT.Cartesian3) => {
        const st = getState();
        const k = st.timeMode === "live" ? 1 : st.playing ? st.speed : 0;
        const dt = Math.min((performance.now() - rec.perf) / 1000, 2.5) * k;
        const o = rec.o;
        const h = rad(o.heading);
        const de = Math.sin(h) * o.speed * dt, dn = Math.cos(h) * o.speed * dt;
        const lat = o.latitude + dn / 110574;
        const lon = o.longitude + de / (111320 * Math.cos(rad(o.latitude)));
        return C.Cartesian3.fromDegrees(lon, lat, o.altitude + o.vertical_speed * dt, C.Ellipsoid.WGS84, out);
      };
      const DDC = (a: number, b: number) => new C.DistanceDisplayCondition(a, b);
      const ddcNear = (far: number) => DDC(0, far);
      const MODEL: Record<string, { scale: number; far: number }> = {
        drone: { scale: 4, far: 700 }, bird: { scale: 3, far: 600 }, flock: { scale: 3, far: 600 }, vehicle: { scale: 1, far: 1100 },
      };
      const modelUri = (o: SpatialObject | SensorObject): string | null => {
        if (o.object_type === "sensor") return "/models/SENSOR_5GA_001.glb";
        if (o.object_type === "drone") return "/models/TARGET_DRONE_001.glb";
        if (o.object_type === "bird" || o.object_type === "flock") return "/models/TARGET_BIRD_001.glb";
        if (o.object_type === "vehicle") return `/models/${(o.props["模型资产"] as string) || "VEHICLE_SERVICE_001"}.glb`;
        return null;
      };

      const create = (o: SpatialObject | SensorObject): Rec => {
        const sensor = o.object_type === "sensor";
        const target = sensor ? ds.sensors : isAir(o.object_type) ? ds.air : ds.ground;
        const rec: Rec = { o, perf: performance.now(), ent: null as unknown as CesiumT.Entity, ds: target, scale: 1 };
        const posProp = new C.CallbackPositionProperty((_t, res) => posNow(rec, res), false);
        const uri = modelUri(o);
        const m = MODEL[o.object_type];
        const stateOf = () => { const s = getState(); const cur = rec.o; return { risk: cur.risk, selected: s.selectedId === cur.object_id, hover: s.hoverId === cur.object_id, offline: cur.data_mode === "OFFLINE", count: cur.count }; };
        const far = sensor ? 1800 : m?.far ?? 0;
        const markerDdcNear = DDC(far || 0, Number.POSITIVE_INFINITY);
        const always = DDC(0, Number.POSITIVE_INFINITY);
        rec.ent = target.entities.add({
          id: o.object_id,
          position: posProp,
          orientation: uri ? new C.CallbackProperty((_t, res) => {
            const p = posNow(rec);
            return C.Transforms.headingPitchRollQuaternion(p, new C.HeadingPitchRoll(rad(rec.o.heading + MODEL_YAW_OFFSET_DEG), 0, 0), C.Ellipsoid.WGS84, undefined, res as CesiumT.Quaternion);
          }, false) as never : undefined,
          model: uri ? { uri, scale: sensor ? 1 : m?.scale ?? 1, heightReference: C.HeightReference.RELATIVE_TO_GROUND, distanceDisplayCondition: ddcNear(far), shadows: C.ShadowMode.ENABLED, silhouetteSize: 0, runAnimations: false } : undefined,
          billboard: {
            image: new C.CallbackProperty(() => markerImage(rec.o.object_type, stateOf()), false) as unknown as string,
            width: 34, height: 34, heightReference: C.HeightReference.RELATIVE_TO_GROUND, verticalOrigin: C.VerticalOrigin.CENTER,
            distanceDisplayCondition: new C.CallbackProperty(() => (getState().selectedId === rec.o.object_id ? always : markerDdcNear), false) as never,
            disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new C.NearFarScalar(300, 1.15, 9000, 0.7),
          },
          label: {
            text: new C.CallbackProperty(() => { const cur = rec.o; return cur.object_type === "sensor" ? cur.label : isAir(cur.object_type) ? `${cur.label} · ${Math.round(cur.altitude)} m AGL` : cur.label; }, false) as unknown as string,
            font: '500 12px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif', fillColor: col("#dbe5ee"), outlineColor: col("#05080d"), outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE,
            pixelOffset: new C.Cartesian2(0, -30), heightReference: C.HeightReference.RELATIVE_TO_GROUND, distanceDisplayCondition: DDC(0, 2600), disableDepthTestDistance: Number.POSITIVE_INFINITY,
            show: new C.CallbackProperty(() => { const s = getState(); return s.layers.labels && (s.selectedId === rec.o.object_id || s.hoverId === rec.o.object_id || rec.o.risk === "high" || rec.o.object_type === "sensor"); }, false) as unknown as boolean,
          },
        });
        // footprint: alert zones / flocks / sensor coverage drawn on the ground
        if (!sensor && (o.risk === "high" || o.risk === "mid" || o.object_type === "flock")) {
          const r = o.object_type === "flock" ? 16 + (o.count ?? 10) * 1.6 : o.risk === "high" ? 34 : 26;
          const c = o.risk === "high" ? "#e5483e" : "#e0a43a";
          target.entities.add({ id: `${o.object_id}#zone`, position: posProp, ellipse: { semiMajorAxis: r, semiMinorAxis: r, material: col(c, o.risk === "high" ? 0.2 : 0.14), classificationType: C.ClassificationType.TERRAIN, zIndex: 5 } });
        }
        if (sensor) {
          const s = o as SensorObject;
          ds.coverage.entities.add({ id: `${o.object_id}#cov`, position: C.Cartesian3.fromDegrees(o.longitude, o.latitude), ellipse: { semiMajorAxis: s.coverage_radius_m, semiMinorAxis: s.coverage_radius_m, material: col("#5cd0e6", s.status === "在线" ? 0.04 : 0.015), classificationType: C.ClassificationType.TERRAIN, zIndex: 0 } });
          const ring: CesiumT.Cartesian3[] = [];
          for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; ring.push(C.Cartesian3.fromDegrees(o.longitude + (Math.cos(a) * s.coverage_radius_m) / (111320 * Math.cos(rad(o.latitude))), o.latitude + (Math.sin(a) * s.coverage_radius_m) / 110574)); }
          ds.coverage.entities.add({ id: `${o.object_id}#covline`, polyline: { positions: ring, width: 1.4, clampToGround: true, material: new C.PolylineDashMaterialProperty({ color: col("#5cd0e6", 0.6), dashLength: 14 }) } });
        }
        return rec;
      };

      const syncSnapshot = () => {
        const st = getState();
        const snap = st.snapshot;
        if (!snap) return;
        const now = performance.now();
        const seen = new Set<string>();
        for (const o of [...snap.objects, ...snap.sensors]) {
          seen.add(o.object_id);
          const rec = recs.get(o.object_id);
          if (!rec) recs.set(o.object_id, create(o));
          else { rec.o = o; rec.perf = now; }
        }
        for (const [id, rec] of recs) {
          if (seen.has(id)) continue;
          rec.ds.entities.removeById(id); rec.ds.entities.removeById(`${id}#zone`); ds.coverage.entities.removeById(`${id}#cov`); ds.coverage.entities.removeById(`${id}#covline`);
          recs.delete(id);
        }
        const t = Date.parse(snap.at);
        if (Math.abs(C.JulianDate.toDate(viewer.clock.currentTime).getTime() - t) > 60000) viewer.clock.currentTime = C.JulianDate.fromDate(new Date(t));
      };

      const applyVisibility = () => {
        const st = getState();
        ds.airfield.show = st.layers.airfield; ds.roads.show = st.layers.roads; ds.sensors.show = st.layers.sensors; ds.coverage.show = st.layers.coverage && st.layers.sensors;
        ds.air.show = st.layers.air; ds.ground.show = st.layers.ground; ds.tracks.show = st.layers.tracks;
        for (const [id, rec] of recs) {
          if (rec.o.object_type === "sensor") continue;
          const vis = id === st.selectedId || passesFilter(rec.o as SpatialObject, st.filter);
          rec.ent.show = vis;
          const z = rec.ds.entities.getById(`${id}#zone`); if (z) z.show = vis;
        }
      };

      /* ---------------- selected track ---------------- */
      let trackEnt: CesiumT.Entity | null = null;
      let lastTrack: CmdState["track"] = null;
      const syncTrack = () => {
        const st = getState();
        if (st.track === lastTrack) return;
        lastTrack = st.track;
        if (trackEnt) { ds.tracks.entities.remove(trackEnt); trackEnt = null; }
        const tr = st.track;
        if (!tr || tr.points.length < 2) return;
        const o = recs.get(tr.object_id)?.o;
        const air = o ? isAir(o.object_type) : false;
        const positions = tr.points.map((p) => C.Cartesian3.fromDegrees(p.lon, p.lat, air ? groundH + p.alt : 0));
        trackEnt = ds.tracks.entities.add({
          polyline: { positions, width: 2.4, clampToGround: !air, material: new C.PolylineGlowMaterialProperty({ glowPower: 0.12, color: col("#5cd0e6", 0.9) }), depthFailMaterial: col("#5cd0e6", 0.35) } as never,
        });
      };

      /* ---------------- fly / follow / reset ---------------- */
      let flyUntil = 0;
      let lastFly = 0, lastReset = getState().resetNonce, lastCam = getState().cameraMode, following = false;
      const handleCamera = () => {
        const st = getState();
        if (st.fly && st.fly.nonce !== lastFly) {
          lastFly = st.fly.nonce; flyUntil = performance.now() + 1500;
          viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); following = false;
          const f = st.fly;
          viewer.camera.flyToBoundingSphere(new C.BoundingSphere(C.Cartesian3.fromDegrees(f.lon, f.lat, groundH + f.alt), 30), {
            duration: 1.3, offset: new C.HeadingPitchRange(viewer.camera.heading, rad(st.cameraMode === "top" ? -89 : -38), f.range),
            complete: () => { if (getState().follow) following = false; },
          });
        }
        if (st.resetNonce !== lastReset) { lastReset = st.resetNonce; following = false; flyUntil = performance.now() + 1500; homeView(1.4); }
        if (st.cameraMode !== lastCam) {
          lastCam = st.cameraMode; flyUntil = performance.now() + 1300;
          viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); following = false;
          const p = viewer.camera.positionCartographic;
          const sel = recs.get(st.selectedId ?? "");
          const tgt = sel ? C.Cartesian3.fromDegrees(sel.o.longitude, sel.o.latitude, groundH) : arp;
          const range = Math.max(1200, Math.min(6000, p.height - groundH + 800));
          viewer.camera.flyToBoundingSphere(new C.BoundingSphere(tgt, 1), { duration: 1.1, offset: new C.HeadingPitchRange(st.cameraMode === "top" ? rad(RUNWAY.headingDeg) : rad(RUNWAY.headingDeg + 108), rad(st.cameraMode === "top" ? -89.5 : -30), range) });
        }
        if (!st.follow && following) { viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); following = false; }
      };
      const preRender = () => {
        const st = getState();
        if (st.follow && st.selectedId) {
          const rec = recs.get(st.selectedId);
          if (rec && performance.now() > flyUntil) {
            const p = posNow(rec);
            const g = C.Cartographic.fromCartesian(p);
            const target = C.Cartesian3.fromRadians(g.longitude, g.latitude, groundH + rec.o.altitude);
            const tf = C.Transforms.eastNorthUpToFixedFrame(target);
            let off: CesiumT.Cartesian3;
            if (!following) { off = C.Cartesian3.subtract(viewer.camera.positionWC, target, new C.Cartesian3()); off = C.Matrix4.multiplyByPointAsVector(C.Matrix4.inverseTransformation(tf, new C.Matrix4()), off, new C.Cartesian3()); following = true; }
            else off = C.Cartesian3.clone(viewer.camera.position);
            viewer.camera.lookAtTransform(tf, off);
          }
        }
      };
      viewer.scene.preRender.addEventListener(preRender);

      /* ---------------- picking ---------------- */
      const handler = new C.ScreenSpaceEventHandler(scene.canvas);
      const pickId = (p: CesiumT.Cartesian2): string | null => {
        const picked = scene.pick(p);
        const id = picked?.id?.id as string | undefined;
        if (!id) return null;
        const base = id.split("#")[0];
        return recs.has(base) ? base : null;
      };
      handler.setInputAction((e: { position: CesiumT.Cartesian2 }) => { const id = pickId(e.position); if (id) actions.select(id); else actions.select(null); }, C.ScreenSpaceEventType.LEFT_CLICK);
      handler.setInputAction((e: { position: CesiumT.Cartesian2 }) => {
        const id = pickId(e.position);
        scene.canvas.style.cursor = id ? "pointer" : "default";
        if (getState().hoverId !== id) set({ hoverId: id });
      }, C.ScreenSpaceEventType.MOUSE_MOVE);

      /* ---------------- fps + lifecycle ---------------- */
      let frames = 0, lastFps = performance.now();
      const post = () => { frames++; const n = performance.now(); if (n - lastFps >= 1000) { set({ fps: Math.round((frames * 1000) / (n - lastFps)) }); frames = 0; lastFps = n; } };
      viewer.scene.postRender.addEventListener(post);
      scene.globe.tileLoadProgressEvent.addEventListener(() => undefined);

      let prevSnap: CmdState["snapshot"] = null;
      const unsub = subscribeCmd(() => {
        const st = getState();
        if (st.snapshot !== prevSnap) { prevSnap = st.snapshot; syncSnapshot(); }
        applyVisibility(); syncTrack(); handleCamera();
      });
      syncSnapshot(); applyVisibility();

      api.current = {
        setActive: (a: boolean) => {
          viewer.useDefaultRenderLoop = a;
          if (a) { viewer.resize(); viewer.scene.requestRender(); }
        },
      };
      viewer.useDefaultRenderLoop = true;
      set((s) => ({ engine: { ...s.engine, cesium: "ready" } }));
      (window as unknown as { __cmdViewer?: unknown }).__cmdViewer = viewer; // debugging / E2E handle

      cleanup = () => {
        unsub(); handler.destroy();
        viewer.scene.preRender.removeEventListener(preRender); viewer.scene.postRender.removeEventListener(post);
        if (!viewer.isDestroyed()) viewer.destroy();
        recs.clear();
        delete (window as unknown as { __cmdViewer?: unknown }).__cmdViewer;
      };
    })();

    return () => { disposed = true; cleanup?.(); };
  }, []);

  return <div ref={host} className="absolute inset-0" style={{ visibility: active ? "visible" : "hidden" }} aria-label="三维数字孪生场景" />;
}
