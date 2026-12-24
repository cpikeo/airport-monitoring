"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Database, Globe, Layers, Map as MapIcon, Maximize2, Minimize2, Radio, TriangleAlert } from "lucide-react";
import { useApp } from "@/store";
import { parseLocal } from "@/spatial/sim";
import { isAir } from "@/spatial/types";
import { actions, useCmd } from "./store";
import { bizNowMs } from "./useFeed";
import { fmtFull } from "./format";
import { Chip } from "./ui";
import { cn } from "@/utils/cn";

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 shrink-0 flex-col leading-tight"><span className="text-[10.5px] text-[var(--cc-dim)]">{label}</span><span className="flex items-center whitespace-nowrap">{children}</span></div>
);
const Num = ({ v, tone }: { v: number | string; tone?: "bad" }) => <span className={cn("cc-num text-[14px] font-medium", tone === "bad" ? "text-[var(--cc-red)]" : "text-[var(--cc-soft)]")}>{v}</span>;

/** 1 Hz heartbeat used only to age the "last snapshot" indicator; it never touches the data poll. */
function useHeartbeat() {
  const [t, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT(performance.now()), 1000); return () => clearInterval(i); }, []);
  return t;
}

export function TopBar({ fullscreen, onFullscreen }: { fullscreen: boolean; onFullscreen: () => void }) {
  const { alerts, now } = useApp();
  const snap = useCmd((s) => s.snapshot);
  const snapPerf = useCmd((s) => s.snapshotPerf);
  const mode = useCmd((s) => s.timeMode);
  const replayT = useCmd((s) => s.replayT);
  const view = useCmd((s) => s.view);
  const panel = useCmd((s) => s.panel);
  const leftTab = useCmd((s) => s.leftTab);
  const feedError = useCmd((s) => s.feedError);
  const beat = useHeartbeat();

  const at = mode === "live" ? bizNowMs(now) : replayT;
  const open = alerts.filter((a) => !a.closed && parseLocal(a.time) <= at);
  const airHigh = open.filter((a) => a.kind === "air" && a.risk === "high").length;
  const grdHigh = open.filter((a) => a.kind === "ground" && a.risk === "high").length;
  const objs = snap?.objects ?? [];
  const air = objs.filter((o) => isAir(o.object_type)).length;
  const gnd = objs.filter((o) => !isAir(o.object_type) && o.object_type !== "fence").length;
  const sOn = snap?.sensors.filter((s) => s.status === "在线").length ?? 0;
  const overall: [string, "bad" | "warn" | "ok"] = open.some((a) => a.risk === "high") ? ["需处置", "bad"] : open.some((a) => a.risk === "mid") ? ["关注", "warn"] : ["正常", "ok"];

  const age = snap && beat ? Math.max(0, Math.round((beat - snapPerf) / 1000)) : 0;
  const feed: { label: string; tone: "ok" | "warn" | "bad" | "off" | "sim"; title: string } = !snap
    ? feedError ? { label: "OFFLINE 数据源离线", tone: "bad", title: feedError } : { label: "UNKNOWN 连接中", tone: "off", title: "尚未收到第一帧快照" }
    : feedError || age > 5 ? { label: `STALE 滞后 ${age} s`, tone: "warn", title: feedError ?? "快照更新超时，画面保留最后一帧" }
    : { label: "SIMULATED 模拟", tone: "sim", title: "全部目标位置为模拟数据；业务编号与状态来自后台数据库。当前未接入真实感知设备（LIVE 0）。" };
  const count = (m: string) => objs.filter((o) => o.data_mode === m).length;
  const stale = objs.filter((o) => o.freshness === "STALE").length;

  return (
    <header className="col-span-3 flex min-w-0 items-center gap-4 overflow-hidden border-b border-[var(--cc-line)] bg-[var(--cc-navy)] px-3">
      <Link href="/" className="cc-btn !px-2" title="返回运行监测后台" aria-label="返回后台"><ArrowLeft size={16} strokeWidth={1.75} /><span className="cc-lbl">后台</span></Link>
      <div className="flex min-w-0 shrink-0 items-baseline gap-2"><span className="text-[15px] font-semibold text-[var(--cc-soft)]">保山云瑞机场</span><span className="cc-lbl text-[11px] text-[var(--cc-dim)]">ZPBS · 空地一体化数字孪生</span></div>
      <div className="h-5 w-px shrink-0 bg-[var(--cc-line-strong)]" />
      <div className="flex min-w-0 items-center gap-4 overflow-hidden text-[12px]">
        <Stat label="数据源"><Chip tone={feed.tone} title={feed.title}><Radio size={11} strokeWidth={1.75} />{feed.label}</Chip></Stat>
        <Stat label="空中目标"><Num v={air} />{airHigh > 0 && <span className="ml-1.5 text-[var(--cc-red)]">{airHigh} 高风险</span>}</Stat>
        <Stat label="地面目标"><Num v={gnd} />{grdHigh > 0 && <span className="ml-1.5 text-[var(--cc-red)]">{grdHigh} 高风险</span>}</Stat>
        <Stat label="设备在线"><Num v={`${sOn}/${snap?.sensors.length ?? 0}`} /></Stat>
        <Stat label="待处置告警"><Num v={open.length} /></Stat>
        <Stat label="整体态势"><Chip tone={overall[1]}>{overall[1] === "bad" && <TriangleAlert size={11} strokeWidth={1.75} />}{overall[0]}</Chip></Stat>
        <div className="cc-wide hidden shrink-0 items-center gap-1.5" aria-label="数据模式分布" title="当前快照内各数据模式的目标数">
          <Chip tone="ok">LIVE {count("LIVE")}</Chip><Chip tone="sim">SIM {count("SIMULATED")}</Chip><Chip tone={stale ? "warn" : "off"}>STALE {stale}</Chip><Chip tone="off">OFFLINE {count("OFFLINE")}</Chip><Chip tone="off">UNKNOWN {count("UNKNOWN")}</Chip>
        </div>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2.5">
        <div className="text-right leading-tight">
          <div className="text-[10.5px] text-[var(--cc-dim)]">{mode === "live" ? "演示时钟 · 模拟运行" : "回放时间"} · UTC+8</div>
          <div className={cn("cc-num text-[15px] font-medium", mode === "replay" ? "text-[var(--cc-amber)]" : "text-[var(--cc-soft)]")}>{fmtFull(at)}</div>
        </div>
        <div className="flex overflow-hidden rounded-[6px] border border-[var(--cc-line)]" role="group" aria-label="二维 / 三维切换">
          {(["3d", "2d"] as const).map((v) => (
            <button key={v} className="cc-btn !rounded-none !border-0 !px-2.5" data-active={view === v} aria-pressed={view === v} onClick={() => actions.setView(v)} title={v === "3d" ? "三维（Cesium）" : "二维（MapLibre）"}>
              {v === "3d" ? <Globe size={16} strokeWidth={1.75} /> : <MapIcon size={16} strokeWidth={1.75} />}{v === "3d" ? "三维" : "二维"}
            </button>
          ))}
        </div>
        <button className="cc-btn !px-2" aria-pressed={leftTab === "layers"} onClick={() => actions.setLeftTab(leftTab === "layers" ? "scene" : "layers")} title="图层控制（左侧面板）" aria-label="图层"><Layers size={16} strokeWidth={1.75} /><span className="cc-lbl">图层</span></button>
        <button className="cc-btn !px-2" aria-pressed={panel === "data"} onClick={() => actions.setPanel("data")} title="数据质量 · 三维资产 · 运行状态" aria-label="数据与验证"><Database size={16} strokeWidth={1.75} /><span className="cc-lbl">数据与验证</span></button>
        <button className="cc-btn !px-2" onClick={onFullscreen} title={fullscreen ? "退出全屏" : "全屏"} aria-label="全屏">{fullscreen ? <Minimize2 size={16} strokeWidth={1.75} /> : <Maximize2 size={16} strokeWidth={1.75} />}</button>
      </div>
    </header>
  );
}
