"use client";

import { useState } from "react";
import { Boxes, Eye, Globe, X } from "lucide-react";
import { actions, useCmd } from "./store";
import { GEO_READINESS, type GeoReadinessRow } from "@/geo/airport";
import manifest from "@/data/assets/manifest.generated.json";
import { Chip, KV, PagedList, Tabs } from "./ui";
import type { Tone } from "./format";
import { cn } from "@/utils/cn";

interface Asset { asset_id: string; asset_name: string; lod_level: string; glb_bytes: number; glb_sha256: string; preview_path: string; verification_status: string; tool_version: string; script_path: string; role: string; geometry_quality: { triangles: number; watertight: boolean }; checks: { ok: boolean }[]; dimensions: { x: number; y: number; z: number } }
const ASSETS = manifest.assets as unknown as Asset[];
const geoTone = (s: string): Tone => (s === "VERIFIED" ? "ok" : s === "PROVISIONAL" || s === "SIMULATED" ? "sim" : s === "UNVERIFIED" ? "warn" : "bad");
type Tab = "geo" | "assets" | "run";

const Row = ({ active, onClick, title, sub, chip }: { active: boolean; onClick: () => void; title: string; sub: string; chip: React.ReactNode }) => (
  <button className="cc-row h-full" aria-selected={active} onClick={onClick}>
    <span className="min-w-0 flex-1"><span className="block truncate text-[var(--cc-soft)]">{title}</span><span className="block truncate text-[11px] text-[var(--cc-dim)]">{sub}</span></span>{chip}
  </button>
);

/** Data & verification drawer: geo readiness matrix, 3D asset registry, runtime facts. Master–detail so nothing scrolls. */
export function DataPanel() {
  const [tab, setTab] = useState<Tab>("geo");
  return (
    <div className="cc-panel cc-in absolute inset-y-3 right-3 z-20 flex w-[min(780px,calc(100%-24px))] flex-col overflow-hidden rounded-[8px] shadow-2xl" role="dialog" aria-label="数据与验证">
      <Tabs<Tab>
        label="数据与验证" value={tab} onChange={setTab}
        tabs={[["geo", `地理数据就绪 ${GEO_READINESS.length}`], ["assets", `三维资产 ${ASSETS.length}`], ["run", "运行状态"]] as const}
        right={<button className="cc-btn !h-6 !w-6 !justify-center !px-0" onClick={() => actions.setPanel("none")} aria-label="关闭"><X size={14} strokeWidth={1.75} /></button>}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "geo" && <GeoTab />}
        {tab === "assets" && <AssetTab />}
        {tab === "run" && <RunTab />}
      </div>
    </div>
  );
}

function GeoTab() {
  const [id, setId] = useState(GEO_READINESS[0].id);
  const r: GeoReadinessRow = GEO_READINESS.find((x) => x.id === id) ?? GEO_READINESS[0];
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex min-h-0 flex-col border-r border-[var(--cc-line)]">
        <p className="px-3 py-2 text-[11.5px] leading-snug text-[var(--cc-dim)]">每份数据记录来源、授权、精度与验证状态；未核实的在线地图不冒充机场 GIS，缺失项标记 MISSING。</p>
        <PagedList<GeoReadinessRow> items={GEO_READINESS} rowH={44} getKey={(x) => x.id} activeKey={id} unit="项" empty={null}
          render={(x) => <Row active={x.id === id} onClick={() => setId(x.id)} title={x.name} sub={x.source} chip={<Chip tone={geoTone(x.status)}>{x.status}</Chip>} />} />
      </div>
      <div className="min-h-0 overflow-hidden p-3 text-[12px]">
        <div className="mb-2 flex items-center gap-2"><span className="text-[14px] font-medium text-[var(--cc-soft)]">{r.name}</span><Chip tone={geoTone(r.status)}>{r.status}</Chip></div>
        <KV rows={[["来源", r.source], ["授权", r.license], ["获取日期", r.acquired], ["空间参考", r.crs], ["精度", r.accuracy], ["分辨率", r.resolution], ["覆盖", r.coverage], ["更新频率", r.refresh], ["说明", r.note]]} />
      </div>
    </div>
  );
}

function AssetTab() {
  const [id, setId] = useState(ASSETS[0].asset_id);
  const a = ASSETS.find((x) => x.asset_id === id) ?? ASSETS[0];
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex min-h-0 flex-col border-r border-[var(--cc-line)]">
        <p className="px-3 py-2 text-[11.5px] leading-snug text-[var(--cc-dim)]">由 Sculta（{manifest.tool}）参数化脚本生成并通过几何与 GLB 重载检查。航站楼不使用 Sculta（无 BIM/CAD，仅 OSM 轮廓拉伸 L1 体量）。</p>
        <PagedList<Asset> items={ASSETS} rowH={44} getKey={(x) => x.asset_id} activeKey={id} unit="个资产" empty={null}
          render={(x) => <Row active={x.asset_id === id} onClick={() => setId(x.asset_id)} title={x.asset_name} sub={`${x.asset_id} · ${x.lod_level}`} chip={<Chip tone={x.verification_status === "FAILED" ? "bad" : "sim"}>{x.verification_status}</Chip>} />} />
      </div>
      <div className="min-h-0 overflow-hidden p-3 text-[12px]">
        <div className="mb-2 flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.preview_path} alt={a.asset_name} width={88} height={88} className="h-[88px] w-[88px] shrink-0 rounded bg-[#e8ecf2]" />
          <div className="min-w-0"><div className="truncate text-[14px] font-medium text-[var(--cc-soft)]">{a.asset_name}</div><div className="text-[11px] text-[var(--cc-dim)]">{a.role}</div></div>
        </div>
        <KV rows={[
          ["尺寸", <span key="d" className="cc-num">{a.dimensions.x} × {a.dimensions.y} × {a.dimensions.z} m</span>],
          ["三角面 / 体积", <span key="t" className="cc-num">{a.geometry_quality.triangles} · {(a.glb_bytes / 1024).toFixed(0)} KB · {a.geometry_quality.watertight ? "水密" : "非水密"}</span>],
          ["检查", <span key="c" className="cc-num">{a.checks.filter((c) => c.ok).length}/{a.checks.length} 通过</span>],
          ["脚本", a.script_path], ["工具", a.tool_version],
          ["SHA-256", <span key="h" className="font-mono text-[10.5px]" title={a.glb_sha256}>{a.glb_sha256.slice(0, 24)}…</span>],
        ]} />
      </div>
    </div>
  );
}

function RunTab() {
  const st = useCmd((s) => s);
  const modes = st.snapshot?.objects.reduce<Record<string, number>>((m, o) => ((m[o.data_mode] = (m[o.data_mode] ?? 0) + 1), m), {}) ?? {};
  const eng = (n: string, s: string, m: string) => <span className={cn(s === "error" && "text-[var(--cc-red)]")}>{n} · {s}{m ? ` — ${m}` : ""}</span>;
  return (
    <div className="min-h-0 flex-1 overflow-hidden p-3 text-[12px]">
      <KV rows={[
        ["三维引擎", eng("Cesium", st.engine.cesium, st.engine.cesiumMsg)],
        ["二维引擎", eng("MapLibre", st.engine.maplibre, st.engine.maplibreMsg)],
        ["实测帧率", <span key="f" className="cc-num">{st.fps ?? "暂无数据"}{st.fps ? " FPS" : ""} <span className="text-[var(--cc-dim)]">仅三维可见时有效，不代表其他设备</span></span>],
        ["快照延迟", <span key="l" className="cc-num">{st.feedLatencyMs ?? "暂无数据"}{st.feedLatencyMs !== null ? " ms" : ""}</span>],
        ["目标 / 传感器", <span key="n" className="cc-num">{st.snapshot?.objects.length ?? 0} / {st.snapshot?.sensors.length ?? 0}</span>],
        ["数据模式分布", Object.entries(modes).map(([k, v]) => `${k} ${v}`).join(" · ") || "暂无数据"],
        ["仿真种子", <span key="s" className="cc-num">{st.snapshot?.world.seed ?? "暂无数据"} <span className="text-[var(--cc-dim)]">同一时刻、同一业务数据 → 同一结果</span></span>],
        ["垂直基准", "目标高度为 AGL；地形为 AMSL（Terrarium），未应用大地水准面改正 — UNVERIFIED"],
        ["真实数据接入", "无。未接入雷达 / 光电 / 气象 / ADS-B / 5G-A 真实探测流；全部目标为模拟"],
        ["权限", "继承后台现状：演示模式，未启用真实登录与 RBAC；操作审计沿用后台日志"],
      ]} />
      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--cc-dim)]"><Globe size={12} strokeWidth={1.75} /><Boxes size={12} strokeWidth={1.75} /><Eye size={12} strokeWidth={1.75} />以上状态均来自本次运行时的真实测量或配置，未提供的项显示“暂无数据”。</div>
    </div>
  );
}
