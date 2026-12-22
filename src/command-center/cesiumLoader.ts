import type * as CesiumNS from "cesium";

export type CesiumModule = typeof CesiumNS;

declare global {
  interface Window {
    Cesium?: CesiumModule;
    CESIUM_BASE_URL?: string;
  }
}

let loading: Promise<CesiumModule> | null = null;

/**
 * 按需加载 CesiumJS（预构建 IIFE，静态资源位于 /public/cesium）。
 * 仅在进入指挥中心时加载，避免后台首屏承担体积；失败时清除缓存以便「重试」。
 */
export function loadCesium(): Promise<CesiumModule> {
  if (typeof window === "undefined") return Promise.reject(new Error("Cesium 仅能在浏览器中加载"));
  if (window.Cesium) return Promise.resolve(window.Cesium);
  if (loading) return loading;
  window.CESIUM_BASE_URL = "/cesium/";
  loading = new Promise<CesiumModule>((resolve, reject) => {
    if (!document.querySelector('link[data-cesium-css]')) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "/cesium/Widgets/widgets.css";
      css.dataset.cesiumCss = "1";
      document.head.appendChild(css);
    }
    const s = document.createElement("script");
    s.src = "/cesium/Cesium.js";
    s.async = true;
    s.onload = () => (window.Cesium ? resolve(window.Cesium) : reject(new Error("Cesium 脚本已加载但未导出全局对象")));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("无法加载三维引擎资源 /cesium/Cesium.js"));
    };
    document.head.appendChild(s);
  });
  return loading;
}
