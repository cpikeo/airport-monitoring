"use client";

import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MLMap, GeoJSONSource, MapMouseEvent } from "maplibre-gl";
import { actions, getState, passesFilter, set, subscribeCmd, type CmdState } from "../store";
import { markerImage } from "../markers";
import { isAir, type ObjectType, type Risk, type SpatialObject } from "@/spatial/types";
import { ARP_LONLAT, RUNWAY } from "@/geo/airport";

const M2PX = (m: number, z: number) => (m / (156543.03 * Math.cos((ARP_LONLAT.lat * Math.PI) / 180))) * 2 ** z;
const widthExpr = (m: number) => ["interpolate", ["exponential", 2], ["zoom"], 10, M2PX(m, 10), 20, M2PX(m, 20)] as never;
const EMPTY = { type: "FeatureCollection", features: [] } as const;

function circle(lon: number, lat: number, r: number) {
  const ring: [number, number][] = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; ring.push([lon + (Math.cos(a) * r) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (Math.sin(a) * r) / 110574]); }
  return ring;
}

export default function MapLibreScene({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const bootRef = useRef<boolean>(false);
  const unsubRef = useRef<(() => void) | null>(null);
  const disposedRef = useRef(false);

  useEffect(() => () => { disposedRef.current = true; unsubRef.current?.(); mapRef.current?.remove(); mapRef.current = null; delete (window as unknown as { __cmdMap?: unknown }).__cmdMap; }, []);

  // lazily create the map when first shown; afterwards only resize
  useEffect(() => {
    if (!active) return;
    if (mapRef.current) { mapRef.current.resize(); return; }
    if (bootRef.current || !host.current) return;
    bootRef.current = true;
    set((s) => ({ engine: { ...s.engine, maplibre: "loading", maplibreMsg: "" } }));

    (async () => {
      const ml = await import("maplibre-gl");
      if (disposedRef.current || !host.current) return;
      // Turbopack resolves the bundled worker URL to the page URL; self-host the (module) worker explicitly.
      ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const imageryUrl = process.env.NEXT_PUBLIC_IMAGERY_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
      const map = new ml.Map({
        container: host.current,
        center: [ARP_LONLAT.lon, ARP_LONLAT.lat], zoom: 13.6, bearing: 0, pitch: 0, maxPitch: 70, attributionControl: false,
        style: {
          version: 8,
          sources: {
            osm: { type: "raster", tiles: [imageryUrl], tileSize: 256, maxzoom: 18, attribution: "© OpenStreetMap contributors" },
            dem: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 13 },
          },
          layers: [
            { id: "bg", type: "background", paint: { "background-color": "#101a25" } },
            { id: "osm", type: "raster", source: "osm", paint: { "raster-brightness-max": 0.66, "raster-saturation": -0.7, "raster-contrast": 0.1 } },
            { id: "hill", type: "hillshade", source: "dem", paint: { "hillshade-exaggeration": 0.22, "hillshade-shadow-color": "#101a25", "hillshade-highlight-color": "#556679", "hillshade-accent-color": "#18232f" } },
          ],
        },
      });
      mapRef.current = map;
      (window as unknown as { __cmdMap?: unknown }).__cmdMap = map; // debugging / E2E handle
      map.on("error", (e) => { const m = (e.error as Error | undefined)?.message ?? ""; if (/tile|fetch|Failed/i.test(m)) set((s) => ({ engine: { ...s.engine, maplibreMsg: "底图瓦片加载异常，已降级显示矢量图层" } })); });

      map.on("styleimagemissing", (e) => {
        const [type, risk, sel, off, count] = e.id.split("|");
        const url = markerImage(type as ObjectType, { risk: risk as Risk, selected: sel === "1", offline: off === "1", count: count ? Number(count) : null });
        const img = new Image(); img.onload = () => { if (!map.hasImage(e.id)) map.addImage(e.id, img, { pixelRatio: 2 }); }; img.src = url;
      });

      // style.load (not load): "load" waits for every basemap tile, which never completes on a restricted airport network.
      map.once("style.load", () => {
        const add = (id: string, data: object) => map.addSource(id, { type: "geojson", data: data as never });
        add("geo", EMPTY); add("targets", EMPTY); add("sensors", EMPTY); add("coverage", EMPTY); add("track", EMPTY); add("alerts", EMPTY);
        const L = (l: object) => map.addLayer(l as never);
        L({ id: "g-apron", type: "fill", source: "geo", filter: ["==", ["get", "kind"], "apron"], paint: { "fill-color": "#323a44", "fill-opacity": 0.95 } });
        L({ id: "g-road", type: "line", source: "geo", filter: ["in", ["get", "kind"], ["literal", ["road", "service_road"]]], paint: { "line-color": "#566272", "line-width": widthExpr(6), "line-opacity": 0.8 } });
        L({ id: "g-taxi", type: "line", source: "geo", filter: ["==", ["get", "kind"], "taxiway"], layout: { "line-cap": "round" }, paint: { "line-color": "#2f3741", "line-width": widthExpr(18) } });
        L({ id: "g-rwy", type: "line", source: "geo", filter: ["==", ["get", "kind"], "runway"], paint: { "line-color": "#1d2229", "line-width": widthExpr(45) } });
        L({ id: "g-rwy-c", type: "line", source: "geo", filter: ["==", ["get", "kind"], "runway"], paint: { "line-color": "#e9eef3", "line-width": 1.4, "line-dasharray": [6, 5], "line-opacity": 0.8 } });
        L({ id: "g-bld", type: "fill", source: "geo", filter: ["in", ["get", "kind"], ["literal", ["terminal", "building"]]], paint: { "fill-color": "#a8b3c0", "fill-opacity": 0.9 } });
        L({ id: "g-aero", type: "line", source: "geo", filter: ["==", ["get", "kind"], "aerodrome"], paint: { "line-color": "#5cd0e6", "line-width": 1.4, "line-dasharray": [4, 3], "line-opacity": 0.6 } });
        L({ id: "cov-fill", type: "fill", source: "coverage", paint: { "fill-color": "#5cd0e6", "fill-opacity": 0.07 } });
        L({ id: "cov-line", type: "line", source: "coverage", paint: { "line-color": "#5cd0e6", "line-width": 1.2, "line-dasharray": [3, 3], "line-opacity": 0.65 } });
        L({ id: "alert-zone", type: "circle", source: "alerts", paint: { "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 10, M2PX(30, 10), 20, M2PX(30, 20)], "circle-color": ["get", "color"], "circle-opacity": 0.16 } });
        L({ id: "track-line", type: "line", source: "track", paint: { "line-color": "#5cd0e6", "line-width": 2.4, "line-opacity": 0.95 } });
        L({ id: "sensor-sym", type: "symbol", source: "sensors", layout: { "icon-image": ["get", "icon"], "icon-size": 0.6, "icon-allow-overlap": true, "text-field": ["get", "label"], "text-size": 11, "text-offset": [0, 1.8], "text-font": ["Open Sans Regular"], "text-optional": true }, paint: { "text-color": "#dbe5ee", "text-halo-color": "#05080d", "text-halo-width": 1.5 } });
        L({ id: "target-sym", type: "symbol", source: "targets", layout: { "icon-image": ["get", "icon"], "icon-size": 0.5, "icon-allow-overlap": true, "icon-rotation-alignment": "map", "symbol-sort-key": ["get", "z"] } });
        L({ id: "target-lbl", type: "symbol", source: "targets", filter: ["==", ["get", "showLabel"], 1], layout: { "text-field": ["get", "label"], "text-size": 11, "text-offset": [0, 1.9], "text-anchor": "top", "text-font": ["Open Sans Regular"], "text-allow-overlap": false }, paint: { "text-color": "#dbe5ee", "text-halo-color": "#05080d", "text-halo-width": 1.6 } });

        fetch("/api/command/geo").then((r) => r.json()).then((g) => (map.getSource("geo") as GeoJSONSource).setData(g)).catch(() => set((s) => ({ engine: { ...s.engine, maplibreMsg: "机场几何数据加载失败" } })));

        const onClick = (e: MapMouseEvent) => {
          const f = map.queryRenderedFeatures(e.point, { layers: ["target-sym", "sensor-sym"] })[0];
          if (f) actions.select(String(f.properties?.id)); else actions.select(null);
        };
        map.on("click", onClick);
        map.on("mousemove", (e) => { const f = map.queryRenderedFeatures(e.point, { layers: ["target-sym", "sensor-sym"] })[0]; map.getCanvas().style.cursor = f ? "pointer" : ""; const id = f ? String(f.properties?.id) : null; if (getState().hoverId !== id) set({ hoverId: id }); });

        /* ---- sync from the shared store ---- */
        let lastFly = 0, lastReset = getState().resetNonce, lastCam = getState().cameraMode, lastSnap: CmdState["snapshot"] = null, lastTrack: CmdState["track"] = null;
        const sync = () => {
          const st = getState();
          const snap = st.snapshot;
          const sel = st.selectedId;
          if (snap) {
            const objs = snap.objects.filter((o) => o.object_id === sel || (passesFilter(o, st.filter) && (isAir(o.object_type) ? st.layers.air : st.layers.ground)));
            (map.getSource("targets") as GeoJSONSource).setData({
              type: "FeatureCollection",
              features: objs.map((o: SpatialObject) => ({
                type: "Feature", geometry: { type: "Point", coordinates: [o.longitude, o.latitude] },
                properties: {
                  id: o.object_id, label: o.label, z: o.object_id === sel ? 10 : o.risk === "high" ? 5 : 1, showLabel: st.layers.labels && (o.object_id === sel || o.risk === "high") ? 1 : 0,
                  icon: `${o.object_type}|${o.risk}|${o.object_id === sel ? 1 : 0}|${o.data_mode === "OFFLINE" ? 1 : 0}|${o.count ?? ""}`,
                },
              })),
            } as never);
            (map.getSource("alerts") as GeoJSONSource).setData({
              type: "FeatureCollection",
              features: objs.filter((o) => o.risk === "high" || o.risk === "mid").map((o) => ({ type: "Feature", geometry: { type: "Point", coordinates: [o.longitude, o.latitude] }, properties: { color: o.risk === "high" ? "#e5483e" : "#e0a43a" } })),
            } as never);
            if (snap !== lastSnap) {
              lastSnap = snap;
              (map.getSource("sensors") as GeoJSONSource).setData({
                type: "FeatureCollection",
                features: snap.sensors.map((s) => ({ type: "Feature", geometry: { type: "Point", coordinates: [s.longitude, s.latitude] }, properties: { id: s.object_id, label: s.label, icon: `sensor|none|${s.object_id === sel ? 1 : 0}|${s.status === "在线" ? 0 : 1}|` } })),
              } as never);
              (map.getSource("coverage") as GeoJSONSource).setData({
                type: "FeatureCollection",
                features: snap.sensors.map((s) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: [circle(s.longitude, s.latitude, s.coverage_radius_m)] }, properties: {} })),
              } as never);
            }
          }
          if (st.track !== lastTrack) {
            lastTrack = st.track;
            (map.getSource("track") as GeoJSONSource).setData(st.track && st.track.points.length > 1 ? ({ type: "Feature", geometry: { type: "LineString", coordinates: st.track.points.map((p) => [p.lon, p.lat]) }, properties: {} } as never) : (EMPTY as never));
          }
          const vis = (id: string, on: boolean) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
          for (const id of ["g-apron", "g-taxi", "g-rwy", "g-rwy-c", "g-bld", "g-aero"]) vis(id, st.layers.airfield);
          vis("g-road", st.layers.roads); vis("sensor-sym", st.layers.sensors); vis("cov-fill", st.layers.coverage && st.layers.sensors); vis("cov-line", st.layers.coverage && st.layers.sensors); vis("track-line", st.layers.tracks);
          if (st.fly && st.fly.nonce !== lastFly) { lastFly = st.fly.nonce; map.flyTo({ center: [st.fly.lon, st.fly.lat], zoom: Math.max(map.getZoom(), 16.4), duration: 1100 }); }
          if (st.resetNonce !== lastReset) { lastReset = st.resetNonce; map.flyTo({ center: [ARP_LONLAT.lon, ARP_LONLAT.lat], zoom: 13.6, bearing: 0, pitch: 0, duration: 1200 }); }
          if (st.cameraMode !== lastCam) { lastCam = st.cameraMode; map.easeTo({ pitch: st.cameraMode === "top" ? 0 : 55, bearing: st.cameraMode === "top" ? 0 : RUNWAY.headingDeg, duration: 900 }); }
          if (st.follow && sel) { const o = snap?.objects.find((x) => x.object_id === sel); if (o) map.easeTo({ center: [o.longitude, o.latitude], duration: 900, easing: (t) => t }); }
        };
        unsubRef.current = subscribeCmd(sync);
        sync();
        set((s) => ({ engine: { ...s.engine, maplibre: "ready" } }));
      });
    })().catch((e) => set((s) => ({ engine: { ...s.engine, maplibre: "error", maplibreMsg: (e as Error).message } })));

  }, [active]);

  return <div ref={host} style={{ position: "absolute", inset: 0, visibility: active ? "visible" : "hidden" }} aria-label="二维地图场景" />;
}
