"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/store";
import type { AlertItem } from "@/data/mock";
import { parseLocal } from "@/spatial/sim";
import { isAir, type SpatialObject } from "@/spatial/types";
import { actions, passesFilter, set as setStore, useCmd } from "./store";
import { ObjectIcon } from "./icons";
import { bizNowMs } from "./useFeed";
import { FRESH_CHIP, RISK_ORD, RISK_TEXT, riskTone } from "./format";
import { Chip, Empty, PagedList, Tabs } from "./ui";
import { Inspector } from "./Inspector";
import { cn } from "@/utils/cn";

const hover = (id: string | null) => setStore({ hoverId: id });

export function RightPanel() {
  const sel = useCmd((s) => s.selectedId);
  const selAlert = useCmd((s) => s.selectedAlertId);
  const [tab, setTab] = useState<"targets" | "alerts">("targets");
  const detail = sel || selAlert;
  return (
    <aside className="cc-panel flex min-h-0 min-w-0 flex-col overflow-hidden border-y-0 border-r-0" aria-label="告警与对象详情">
      {detail ? <Inspector key={`${sel}|${selAlert}`} fromAlerts={tab === "alerts"} /> : <ListMode tab={tab} setTab={setTab} />}
    </aside>
  );
}

function ListMode({ tab, setTab }: { tab: "targets" | "alerts"; setTab: (t: "targets" | "alerts") => void }) {
  const { alerts, now } = useApp();
  const snap = useCmd((s) => s.snapshot);
  const filter = useCmd((s) => s.filter);
  const layers = useCmd((s) => s.layers);
  const mode = useCmd((s) => s.timeMode);
  const replayT = useCmd((s) => s.replayT);
  const feedError = useCmd((s) => s.feedError);
  const at = mode === "live" ? bizNowMs(now) : replayT;

  const list = useMemo(
    () => (snap?.objects ?? []).filter((o) => passesFilter(o, filter) && (isAir(o.object_type) ? layers.air : layers.ground)).sort((a, b) => RISK_ORD[a.risk] - RISK_ORD[b.risk] || a.label.localeCompare(b.label, "zh")),
    [snap, filter, layers.air, layers.ground],
  );
  const visAlerts = useMemo(
    () => alerts.filter((a) => parseLocal(a.time) <= at).sort((a, b) => (a.closed === b.closed ? parseLocal(b.time) - parseLocal(a.time) : a.closed ? 1 : -1)),
    [alerts, at],
  );
  const openCount = visAlerts.filter((a) => !a.closed).length;
  return (
    <>
      <Tabs
        label="右侧列表" value={tab} onChange={setTab}
        tabs={[["targets", `目标 ${list.length}`], ["alerts", `告警 ${openCount}`]] as const}
        right={
          <label className="flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--cc-line)] bg-[var(--cc-graphite)] px-2">
            <Search size={14} strokeWidth={1.75} className="shrink-0 text-[var(--cc-dim)]" />
            <input value={filter.query} onChange={(e) => actions.setFilter({ query: e.target.value })} placeholder="编号 / 名称" aria-label="搜索目标" className="w-[84px] min-w-0 bg-transparent text-[12px] text-[var(--cc-soft)] outline-none placeholder:text-[var(--cc-mute)]" />
          </label>
        }
      />
      {tab === "targets" ? (
        <PagedList<SpatialObject>
          items={list} rowH={46} getKey={(o) => o.object_id} unit="个目标"
          empty={<Empty text={snap ? "没有符合筛选条件的目标" : feedError ? "数据源离线，暂无目标数据" : "正在连接数据源…"} sub={snap ? "调整左侧筛选或图层" : undefined} />}
          render={(o) => <TargetRow o={o} />}
        />
      ) : (
        <PagedList<AlertItem>
          items={visAlerts} rowH={46} getKey={(a) => a.id} unit="条告警"
          empty={<Empty text="当前时刻没有告警" sub="告警来自后台业务库" />}
          render={(a) => <AlertRow a={a} />}
        />
      )}
    </>
  );
}

function TargetRow({ o }: { o: SpatialObject }) {
  const selected = useCmd((s) => s.selectedId === o.object_id);
  const [fl, tone] = FRESH_CHIP[o.freshness];
  return (
    <button className="cc-row h-full" aria-selected={selected} onClick={() => actions.select(o.object_id, { fly: true })} onMouseEnter={() => hover(o.object_id)} onMouseLeave={() => hover(null)}>
      <ObjectIcon type={o.object_type} size={18} state={o.data_mode === "OFFLINE" ? "disabled" : o.risk === "high" ? "alert" : selected ? "selected" : "default"} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[var(--cc-soft)]">{o.label}</span>
        <span className="block truncate text-[11px] text-[var(--cc-dim)]">{o.object_id} · {isAir(o.object_type) ? `${Math.round(o.altitude)} m AGL · ` : ""}{o.speed.toFixed(1)} m/s</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="flex items-center gap-1.5"><span className="cc-dot" data-risk={o.risk} /><span className="text-[11px] text-[var(--cc-dim)]">{RISK_TEXT[o.risk].replace("无风险标记", "—")}</span></span>
        <Chip tone={tone}>{fl}</Chip>
      </span>
    </button>
  );
}

function AlertRow({ a }: { a: AlertItem }) {
  const selected = useCmd((s) => s.selectedAlertId === a.id);
  return (
    <button className="cc-row h-full" aria-selected={selected} onClick={() => actions.selectAlert(a.id)}>
      <span className="cc-dot" data-risk={a.closed ? "none" : a.risk} />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate", a.closed ? "text-[var(--cc-dim)]" : "text-[var(--cc-soft)]")}>{a.title} · {a.target}</span>
        <span className="block truncate text-[11px] text-[var(--cc-dim)]">{a.id.slice(-3)} · {a.area} · {a.time.slice(11)}</span>
      </span>
      <Chip tone={a.closed ? "off" : riskTone(a.risk)}>{a.status}</Chip>
    </button>
  );
}
