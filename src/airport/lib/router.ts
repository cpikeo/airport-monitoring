import { useSyncExternalStore } from "react";

export const COCKPIT_PATH = "/cockpit";
const read = () => window.location.hash.replace(/^#/, "").split("?")[0] || "/portal";
const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
export const useHashPath = () => useSyncExternalStore(subscribe, read, () => "/portal");
export const navigateTo = (path: string) => {
  window.location.hash = path;
};
