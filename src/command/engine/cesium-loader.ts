"use client";

export type CesiumNS = typeof import("cesium");

let loading: Promise<CesiumNS> | null = null;

/**
 * Loads the self-hosted Cesium runtime (public/cesium, copied from node_modules/cesium/Build/Cesium) on the client only.
 * Using the prebuilt IIFE bundle keeps WebGL code out of the Next.js SSR/Turbopack graph and out of the admin pages' bundles.
 */
export function loadCesium(): Promise<CesiumNS> {
  if (typeof window === "undefined") return Promise.reject(new Error("Cesium is client-only"));
  const w = window as unknown as { Cesium?: CesiumNS; CESIUM_BASE_URL?: string };
  if (w.Cesium) return Promise.resolve(w.Cesium);
  if (loading) return loading;
  w.CESIUM_BASE_URL = "/cesium/";
  loading = new Promise<CesiumNS>((resolve, reject) => {
    if (!document.querySelector("link[data-cesium]")) {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.href = "/cesium/Widgets/widgets.css"; l.dataset.cesium = "1";
      document.head.appendChild(l);
    }
    const s = document.createElement("script");
    s.src = "/cesium/Cesium.js"; s.async = true;
    s.onload = () => (w.Cesium ? resolve(w.Cesium) : reject(new Error("Cesium global missing")));
    s.onerror = () => { loading = null; reject(new Error("无法加载 Cesium 运行库 (/cesium/Cesium.js)")); };
    document.head.appendChild(s);
  });
  return loading;
}
