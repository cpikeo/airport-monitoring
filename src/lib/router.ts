import { useSyncExternalStore } from "react";

/** 轻量 hash 路由：静态单文件部署下保留原有的全部页面路径。 */
export const COCKPIT_PATH = "/cockpit";

const read = () => {
  const h = window.location.hash.replace(/^#/, "").split("?")[0];
  return h || COCKPIT_PATH;
};

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export const useHashPath = () => useSyncExternalStore(subscribe, read, () => COCKPIT_PATH);

export const navigateTo = (path: string) => {
  window.location.hash = path;
};
