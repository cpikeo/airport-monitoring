const VERSION = "1.148.1";
const BASE = `https://cdn.jsdelivr.net/npm/cesium@${VERSION}/Build/Cesium/`;

let pending: Promise<void> | null = null;

/** 进入大屏时才按需加载 Cesium，管理后台不承担任何三维引擎开销。 */
export function loadCesium(): Promise<void> {
  if (window.Cesium) return Promise.resolve();
  if (pending) return pending;
  window.CESIUM_BASE_URL = BASE;

  if (!document.getElementById("cesium-css")) {
    const link = document.createElement("link");
    link.id = "cesium-css";
    link.rel = "stylesheet";
    link.href = `${BASE}Widgets/widgets.css`;
    document.head.appendChild(link);
  }

  pending = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${BASE}Cesium.js`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      pending = null;
      reject(new Error("三维引擎资源加载失败，请检查网络后重试"));
    };
    document.head.appendChild(script);
  });
  return pending;
}
