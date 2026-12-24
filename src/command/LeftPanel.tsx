"use client";

import { Cctv, Radar, Wind } from "lucide-react";
import { actions, ALL_OBJECT_TYPES, LAYER_DEFS, useCmd } from "./store";
import { ObjectIcon } from "./icons";
import { LAYER_SOURCE } from "./format";
import { Chip, Empty, PagedList, Section, Tabs } from "./ui";
import { isAir, type ObjectType, type SensorObject } from "@/spatial/types";
import { cn } from "@/utils/cn";

const GROUPS: { label: string; types: ObjectType[] }[] = [
  { label: "鸟类 · 鸟群", types: ["bird", "flock"] }, { label: "无人机", types: ["drone"] }, { label: "不明空中目标", types: ["unknown_air"] },
  { label: "车辆", types: ["vehicle"] }, { label: "人员", types: ["person"] }, { label: "航空器", types: ["aircraft"] }, { label: "异物 · 不明地面", types: ["fod", "unknown_ground"] },
];
const TABS = [["scene", "态势"], ["layers", "图层"], ["devices", "设备"]] as const;

export function LeftPanel() {
  const tab = useCmd((s) => s.leftTab);
  return (
    <aside className="cc-panel flex min-h-0 min-w-0 flex-col overflow-hidden border-y-0 border-l-0" aria-label="目标与图层">
      <Tabs tabs={TABS} value={tab} onChange={actions.setLeftTab} label="左侧面板" />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "scene" && <SceneTab />}
        {tab === "layers" && <LayersTab />}
        {tab === "devices" && <DevicesTab />}
      </div>
    </aside>
  );
}

function Tile({ label, value, tone }: { label: string; value: number | string; tone?: "bad" | "warn" }) {
  return (
    <div className="min-w-0 rounded-[6px] border border-[var(--cc-line)] bg-[var(--cc-graphite)] px-2 py-1">
      <div className="truncate text-[10.5px] text-[var(--cc-dim)]">{label}</div>
      <div className={cn("cc-num text-[18px] font-medium leading-tight", tone === "bad" ? "text-[var(--cc-red)]" : tone === "warn" ? "text-[var(--cc-amber)]" : "text-[var(--cc-soft)]")}>{value}</div>
    </div>
  );
}

function SceneTab() {
  const snap = useCmd((s) => s.snapshot);
  const filter = useCmd((s) => s.filter);
  const objs = snap?.objects ?? [];
  const of = (ts: ObjectType[]) => objs.filter((o) => ts.includes(o.object_type));
  const birds = of(["flock"]).reduce((a, o) => a + (o.count ?? 0), 0) + of(["bird"]).length;
  const airObjs = objs.filter((o) => isAir(o.object_type));
  const uncovered = airObjs.filter((o) => o.detected_by.length === 0).length;
  const mc = (m: string) => objs.filter((o) => o.data_mode === m).length;
  const stale = objs.filter((o) => o.freshness === "STALE").length;
  return (
    <>
      <Section title="对象筛选" right={<button className="text-[11px] text-[var(--cc-dim)] hover:text-[var(--cc-soft)]" onClick={() => actions.setFilter({ types: ALL_OBJECT_TYPES, risk: "all", query: "" })}>重置</button>}>
        <div className="space-y-px">
          {GROUPS.map((g) => {
            const n = of(g.types).length; const on = g.types.every((t) => filter.types.includes(t));
            return (
              <button key={g.label} className="cc-row !h-[28px] !border-b-0 !px-2 rounded-[4px]" aria-pressed={on} onClick={() => actions.toggleType(g.types)} title={on ? "点击隐藏该类对象" : "点击显示该类对象"}>
                <ObjectIcon type={g.types[0]} size={18} state={on ? "active" : "disabled"} />
                <span className={cn("flex-1 truncate", on ? "text-[var(--cc-soft)]" : "text-[var(--cc-mute)] line-through")}>{g.label}</span>
                <span className={cn("cc-num", n ? "text-[var(--cc-soft)]" : "text-[var(--cc-mute)]")}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label="风险筛选">
          {([["all", "全部"], ["mid", "中高风险"], ["high", "仅高风险"]] as const).map(([k, l]) => (
            <button key={k} className="cc-btn justify-center !px-1" data-active={filter.risk === k} aria-pressed={filter.risk === k} onClick={() => actions.setFilter({ risk: k })}>{l}</button>
          ))}
        </div>
      </Section>

      <Section title="风险摘要" right={<span className="text-[10.5px] text-[var(--cc-mute)]">当前时刻</span>}>
        <div className="grid grid-cols-2 gap-1.5">
          <Tile label="高风险目标" value={objs.filter((o) => o.risk === "high").length} tone="bad" />
          <Tile label="中风险目标" value={objs.filter((o) => o.risk === "mid").length} tone="warn" />
          <Tile label="鸟类个体" value={birds} />
          <Tile label="覆盖外空中目标" value={uncovered} tone={uncovered ? "warn" : undefined} />
        </div>
      </Section>

      <Section title="数据可信度" className="border-b-0">
        <div className="flex flex-wrap gap-1.5">
          <Chip tone="ok" title="真实感知设备实时数据">LIVE {mc("LIVE")}</Chip><Chip tone="sim" title="模拟数据">SIMULATED {mc("SIMULATED")}</Chip>
          <Chip tone={stale ? "warn" : "off"}>STALE {stale}</Chip><Chip tone="off">OFFLINE {mc("OFFLINE")}</Chip><Chip tone="off">UNKNOWN {mc("UNKNOWN")}</Chip>
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-[var(--cc-mute)]">未接入真实感知设备（LIVE 0）：位置为沿 OSM 路径推算的模拟轨迹，编号来自后台库。仅供可视化，不得用于航空安全决策。</p>
      </Section>
    </>
  );
}

function LayersTab() {
  const layers = useCmd((s) => s.layers);
  return (
    <>
      <div className="min-h-0 flex-1 overflow-hidden px-1.5 py-1.5">
        {LAYER_DEFS.map((l) => {
          const on = layers[l.key]; const src = LAYER_SOURCE[l.key];
          return (
            <button key={l.key} role="switch" aria-checked={on} onClick={() => actions.toggleLayer(l.key)} className="cc-row !h-[52px] !border-b-0 rounded-[4px]" title={l.hint}>
              <span className="cc-switch" data-on={on} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate", on ? "text-[var(--cc-soft)]" : "text-[var(--cc-dim)]")}>{l.label}</span>
                <span className="block truncate text-[11px] text-[var(--cc-dim)]">{l.hint}</span>
              </span>
              <Chip tone={src.tone}>{src.tag}</Chip>
            </button>
          );
        })}
      </div>
      <div className="shrink-0 border-t border-[var(--cc-line)] px-3 py-2 text-[11px] leading-snug text-[var(--cc-mute)]">图层状态在二维 / 三维视图间共享。覆盖范围为配置半径，不是实测探测范围。</div>
    </>
  );
}

function DevicesTab() {
  const snap = useCmd((s) => s.snapshot);
  const sel = useCmd((s) => s.selectedId);
  const sensors = snap?.sensors ?? [];
  return (
    <>
      <PagedList<SensorObject>
        items={sensors} rowH={56} getKey={(s) => s.object_id} activeKey={sel} unit="台"
        empty={<Empty text={snap ? "没有已登记的感知设备" : "正在连接数据源…"} />}
        render={(s) => (
          <button className="cc-row h-full" aria-selected={sel === s.object_id} onClick={() => actions.select(s.object_id, { fly: true })}>
            <ObjectIcon type="sensor" size={18} state={s.status === "在线" ? "active" : "disabled"} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[var(--cc-soft)]">{s.label}</span><span className="block truncate text-[11px] text-[var(--cc-dim)]">{s.object_id} · 覆盖 {s.coverage_radius_m} m（配置）</span></span>
            <span className="flex flex-col items-end gap-0.5"><Chip tone={s.status === "在线" ? "ok" : "off"}>{s.status}</Chip><span className="cc-num text-[11px] text-[var(--cc-dim)]">范围内 {String(s.props["覆盖内目标数"] ?? 0)}</span></span>
          </button>
        )}
      />
      <Section title="未接入设备" className="shrink-0 border-b-0 border-t">
        {([[Radar, "监视雷达", "资产库已建模，未部署"], [Cctv, "光电转台", "资产库已建模，未部署"], [Wind, "气象站（风 · 温 · 能见度）", "无数据，不显示任何数值"]] as const).map(([I, n, d]) => (
          <div key={n} className="flex h-8 items-center gap-2 text-[12px]">
            <I size={16} strokeWidth={1.75} className="shrink-0 text-[var(--cc-mute)]" />
            <span className="min-w-0 flex-1"><span className="block truncate text-[var(--cc-dim)]">{n}</span><span className="block truncate text-[10.5px] text-[var(--cc-mute)]">{d}</span></span>
            <Chip tone="off">未接入</Chip>
          </div>
        ))}
      </Section>
    </>
  );
}
