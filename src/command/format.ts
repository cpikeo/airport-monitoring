import type { DataMode, Freshness, Risk } from "@/spatial/types";

/* Time + status vocabulary shared by every command-center panel. Airport business time is UTC+8. */
const TZ = "Asia/Shanghai";
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const parts = (ms: number) => Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value])) as Record<string, string>;
export const fmtHMS = (ms: number) => { const p = parts(ms); return `${p.hour}:${p.minute}:${p.second}`; };
export const fmtFull = (ms: number) => { const p = parts(ms); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`; };
export const fmtIso = (iso: string) => `${fmtFull(Date.parse(iso))} +08:00`;

export type Tone = "sim" | "ok" | "warn" | "bad" | "off" | undefined;

export const MODE_CHIP: Record<DataMode, [string, Tone]> = { SIMULATED: ["模拟", "sim"], LIVE: ["实时", "ok"], OFFLINE: ["离线", "off"], UNKNOWN: ["未知", "off"] };
export const FRESH_CHIP: Record<Freshness, [string, Tone]> = { FRESH: ["新鲜", "ok"], STALE: ["滞后", "warn"], OFFLINE: ["离线", "off"], UNKNOWN: ["未知", "off"] };
export const RISK_TEXT: Record<Risk, string> = { high: "高风险", mid: "中风险", low: "低风险", none: "无风险标记" };
export const RISK_ORD: Record<Risk, number> = { high: 0, mid: 1, low: 2, none: 3 };
export const riskTone = (r: Risk): Tone => (r === "high" ? "bad" : r === "mid" ? "warn" : undefined);

/** Provenance of every map layer — real / OSM-derived / simulated / configured values must never be mixed up. */
export const LAYER_SOURCE: Record<string, { tag: string; tone: Tone }> = {
  airfield: { tag: "OSM 暂定", tone: "warn" },
  roads: { tag: "OSM 暂定", tone: "warn" },
  sensors: { tag: "业务库", tone: "sim" },
  coverage: { tag: "配置值", tone: "warn" },
  air: { tag: "模拟", tone: "sim" },
  ground: { tag: "模拟", tone: "sim" },
  tracks: { tag: "模拟", tone: "sim" },
  labels: { tag: "界面", tone: "off" },
};
