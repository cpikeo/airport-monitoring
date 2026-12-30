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

const TAB_KEY = "am:target-tab";
/** 深链到指定列表页并定位到指定页签（如工作台“待处置”直达告警“未处置”页签）。 */
export function navigateWithTab(path: string, tabKey: string) {
  try {
    sessionStorage.setItem(TAB_KEY, JSON.stringify({ path, tabKey }));
  } catch {
    // sessionStorage 不可用时退化为普通导航
  }
  window.location.hash = path;
}
export function consumeInitialTab(path: string, validKeys: string[]): string | null {
  try {
    const raw = sessionStorage.getItem(TAB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { path?: string; tabKey?: string };
    if (parsed.path !== path || !parsed.tabKey || !validKeys.includes(parsed.tabKey)) return null;
    sessionStorage.removeItem(TAB_KEY);
    return parsed.tabKey;
  } catch {
    return null;
  }
}
