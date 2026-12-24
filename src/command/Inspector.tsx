"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, Crosshair, History, Locate, Navigation, Route } from "lucide-react";
import { useApp } from "@/store";
import { alertTimeline, type AlertItem } from "@/data/mock";
import { parseLocal } from "@/spatial/sim";
import { TYPE_LABEL, type SensorObject, type SpatialObject } from "@/spatial/types";
import { actions, getState, objectById, useCmd } from "./store";
import { ObjectIcon } from "./icons";
import { FRESH_CHIP, MODE_CHIP, RISK_TEXT, fmtIso, riskTone } from "./format";
import { Chip, Empty, KV, PagedList, Tabs } from "./ui";

type TabKey = "overview" | "quality" | "business" | "alert" | "coverage";
const TAB_LABEL: Record<TabKey, string> = { overview: "概览", quality: "溯源", business: "业务", alert: "告警", coverage: "覆盖" };
const Sub = ({ children }: { children: ReactNode }) => <h4 className="cc-h mb-1 mt-2.5 first:mt-0">{children}</h4>;
const Dim = ({ children }: { children: ReactNode }) => <span className="text-[var(--cc-dim)]">{children}</span>;

/** Object / alert detail. Always fits the right dock: facts are split over tabs instead of a scrolling column. */
export function Inspector({ fromAlerts }: { fromAlerts: boolean }) {
  const app = useApp();
  const selectedId = useCmd((s) => s.selectedId);
  const selectedAlertId = useCmd((s) => s.selectedAlertId);
  const snapshot = useCmd((s) => s.snapshot);
  const follow = useCmd((s) => s.follow);
  const tracksOn = useCmd((s) => s.layers.tracks);
  const o = objectById(getState(), selectedId);
  const alert = app.alerts.find((a) => a.id === selectedAlertId) ?? null;
  const sensor = o && o.object_type === "sensor" ? (o as SensorObject) : null;
  const obj = o && !sensor ? (o as SpatialObject) : null;
  const bk = obj?.business;
  const vehicle = bk?.collection === "vehicles" ? app.data.vehicles.find((v) => v.plate === bk.key) : undefined;
  const person = bk?.collection === "persons" ? app.data.persons.find((p) => p.id === bk.key) : undefined;
  const rw = bk?.collection === "runway" ? app.data.runway.find((r) => r.id === bk.key) : undefined;
  const hasBiz = !!(vehicle || person || rw);

  const tabs: TabKey[] = sensor ? ["overview", "quality", "coverage"] : obj ? ["overview", "quality", ...(hasBiz ? ["business" as const] : []), ...(alert ? ["alert" as const] : [])] : ["alert"];
  const [tab, setTab] = useState<TabKey>(fromAlerts && alert ? "alert" : tabs[0]);
  const cur = tabs.includes(tab) ? tab : tabs[0];
  const alertPos = alert ? snapshot?.alertPos[alert.id] : undefined;
  const alertTime = alert ? parseLocal(alert.time) : NaN;
  const act = (patch: Partial<AlertItem>, action: string) => alert && app.updateAlert(alert.id, patch, { action, object: alert.id });
  const locate = () => {
    if (o) actions.flyTo(o.longitude, o.latitude, o.altitude, 260);
    else if (alertPos) actions.flyTo(alertPos.lon, alertPos.lat, 0, 320);
  };

  return (
    <div className="cc-in flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--cc-line)] px-2.5 py-2">
        <button className="cc-btn !h-7 !w-7 !justify-center !px-0" onClick={() => actions.select(null, { alertId: null })} aria-label="返回列表" title="返回列表"><ChevronLeft size={16} strokeWidth={1.75} /></button>
        {o ? <ObjectIcon type={o.object_type} size={20} state={o.risk === "high" ? "alert" : "selected"} /> : <Crosshair size={20} strokeWidth={1.75} className="text-[var(--cc-amber)]" />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-medium text-[var(--cc-soft)]">{o ? o.label : alert?.title}</div>
          <div className="truncate text-[11px] text-[var(--cc-dim)]">{o ? `${o.object_id} · ${TYPE_LABEL[o.object_type]}` : `${alert?.id ?? ""} · 告警`}</div>
        </div>
        {o && <Chip tone={riskTone(o.risk)}>{RISK_TEXT[o.risk].replace("无风险标记", "无风险")}</Chip>}
      </div>
      <div className="flex shrink-0 gap-1.5 border-b border-[var(--cc-line)] px-2.5 py-2">
        <button className="cc-btn flex-1 justify-center !px-1.5" onClick={locate} disabled={!o && !alertPos} title="相机定位到该目标"><Locate size={14} strokeWidth={1.75} />定位</button>
        {obj && <button className="cc-btn flex-1 justify-center !px-1.5" aria-pressed={follow} onClick={() => actions.setFollow(!follow)} title="相机跟随选中目标"><Navigation size={14} strokeWidth={1.75} />跟随</button>}
        {obj && <button className="cc-btn flex-1 justify-center !px-1.5" aria-pressed={tracksOn} onClick={() => actions.toggleLayer("tracks")} title="显示 / 隐藏轨迹"><Route size={14} strokeWidth={1.75} />轨迹</button>}
        {alert && Number.isFinite(alertTime) && <button className="cc-btn flex-1 justify-center !px-1.5" onClick={() => actions.enterReplay(alertTime - 90000)} title="跳转到告警发生前 90 秒，并还原当时状态"><History size={14} strokeWidth={1.75} />回放</button>}
      </div>
      <Tabs tabs={tabs.map((k) => [k, TAB_LABEL[k]] as const)} value={cur} onChange={setTab} label="详情分类" />

      <div className={cur === "coverage" ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "min-h-0 flex-1 overflow-hidden px-3 py-2.5"}>
        {cur === "coverage" && sensor && <Coverage sensor={sensor} />}
        {cur === "overview" && o && (
          <>
            <KV rows={[
              ["经纬度", <span key="p" className="cc-num">{o.longitude.toFixed(5)}°E · {o.latitude.toFixed(5)}°N</span>],
              ["高度", <span key="h" className="cc-num">{o.altitude} m <Dim>{o.altitude_reference}</Dim></span>],
              ["局部 ENU", <span key="e" className="cc-num">E {o.enu[0]} m · N {o.enu[1]} m</span>],
              ...(obj ? [["运动", <span key="m" className="cc-num">{obj.speed.toFixed(1)} m/s · {obj.heading.toFixed(0)}° · 垂速 {obj.vertical_speed.toFixed(1)}</span>] as [string, ReactNode]] : []),
              ...(obj?.count ? [["数量", <span key="c" className="cc-num">{obj.count} 只</span>] as [string, ReactNode]] : []),
              ["状态", <Chip key="s" tone={o.status === "在线" ? "ok" : undefined}>{o.status}</Chip>],
            ]} />
            {sensor ? (
              <>
                <Sub>设备参数</Sub>
                <KV rows={[
                  ["类型", sensor.sensor_kind],
                  ["安装高度", <span key="m">{sensor.mast_height_m} m AGL <Dim>模型默认，未核实</Dim></span>],
                  ["覆盖", <span key="r">{sensor.coverage_radius_m} m <Dim>配置值</Dim></span>],
                  ["参数版本", sensor.param_version],
                ]} />
              </>
            ) : obj && Object.keys(obj.props).filter((k) => k !== "模型资产").length > 0 ? (
              <>
                <Sub>类型属性</Sub>
                <KV rows={Object.entries(obj.props).filter(([k]) => k !== "模型资产").slice(0, 4).map(([k, v]) => [k, v === null || v === "" ? "暂无数据" : String(v)] as [string, ReactNode])} />
              </>
            ) : null}
          </>
        )}

        {cur === "quality" && o && (
          <>
            <KV rows={[
              ["运行模式", <Chip key="a" tone={MODE_CHIP[o.data_mode][1]}>{MODE_CHIP[o.data_mode][0]} {o.data_mode}</Chip>],
              ["验证状态", <Chip key="b" tone={o.verification_status === "UNVERIFIED" ? "warn" : "sim"}>{o.verification_status}</Chip>],
              ["新鲜度", <Chip key="c" tone={FRESH_CHIP[o.freshness][1]}>{FRESH_CHIP[o.freshness][0]} {o.freshness}</Chip>],
              ["置信度", <span key="d" className="flex items-center gap-2"><span className="h-1 w-16 overflow-hidden rounded bg-[var(--cc-slate)]"><span className="block h-full bg-[var(--cc-ice)]" style={{ width: `${Math.round(o.confidence * 100)}%` }} /></span><span className="cc-num">{Math.round(o.confidence * 100)}%</span></span>],
              ["来源", o.source_id],
              ["观测时间", <span key="e" className="cc-num">{fmtIso(o.observed_at)}</span>],
              ["接收时间", <span key="f" className="cc-num">{fmtIso(o.received_at)}</span>],
              ...(obj ? [["覆盖设备", obj.detected_by.length ? <span key="g">{obj.detected_by.map((id) => <button key={id} className="mr-1.5 text-[var(--cc-ice)] hover:underline" onClick={() => actions.select(id, { fly: true })}>{id}</button>)}</span> : <Dim key="g">不在任何配置覆盖范围内</Dim>] as [string, ReactNode]] : []),
            ]} />
            <p className="mt-2 text-[11px] leading-snug text-[var(--cc-mute)]">{o.data_mode === "SIMULATED" ? "该目标为模拟数据，不是真实探测结果；不得作为航空安全依据。" : o.data_mode === "LIVE" ? "实时数据，来源见上。" : "当前无可用实时数据。"}</p>
          </>
        )}

        {cur === "business" && (
          <>
            {vehicle && (
              <>
                <Sub>车辆 · 业务库</Sub>
                <KV rows={[
                  ["车牌", vehicle.plate], ["车型 / 部门", `${vehicle.kind} · ${vehicle.dept}`], ["驾驶员", vehicle.driver],
                  ["车载终端", (() => { const t = app.data.terminals.find((x) => x.sn === vehicle.terminal); return `${vehicle.terminal} · ${t?.status ?? "—"} · 信号 ${t?.signal ?? "—"}/4`; })()],
                  ["业务区域", vehicle.zone],
                  ["状态", <Chip key="s" tone={vehicle.status === "在线" ? "ok" : vehicle.status === "告警" ? "warn" : "off"}>{vehicle.status}</Chip>],
                  ["路径", String(obj?.props["行驶路径"] ?? "—")],
                  ["关联任务", (() => { const ts = app.data.patrol.filter((p) => p.owner === vehicle.driver); return ts.length ? `${ts[0].name} · ${ts[0].status}${ts.length > 1 ? ` 等 ${ts.length} 项` : ""}` : "无"; })()],
                ]} />
                <Link href="/vehicles" className="cc-btn mt-2">在后台查看车辆</Link>
              </>
            )}
            {person && (() => {
              const badge = app.data.badges.find((b) => b.no === (person as { badge: string }).badge);
              return (
                <>
                  <Sub>人员 · 业务库</Sub>
                  <KV rows={[
                    ["姓名", `${person.name}（${person.id}）`], ["部门 / 岗位", `${person.dept} · ${person.position}`], ["授权区域", person.zones],
                    ["状态", <Chip key="s" tone={person.status === "在岗" ? "ok" : "warn"}>{person.status}</Chip>],
                    ["工牌", badge ? `${badge.no} · ${badge.status} · 电量 ${badge.battery}%` : "暂无数据"],
                  ]} />
                </>
              );
            })()}
            {rw && (
              <>
                <Sub>跑道进出记录 · 业务库</Sub>
                <KV rows={[["记录", `${rw.id} · ${rw.subject}`], ["授权", rw.authNo], ["进入 / 离开", <span key="t" className="cc-num">{rw.enter.slice(11)} → {rw.leave.slice(11)}</span>], ["说明", String(obj?.props["说明"] ?? "暂无数据")]]} />
              </>
            )}
          </>
        )}

        {cur === "alert" && alert && (
          <>
            <KV rows={[
              ["编号", alert.id],
              ["风险 / 状态", <span key="r" className="flex flex-wrap gap-1"><Chip tone={riskTone(alert.risk)}>{RISK_TEXT[alert.risk]}</Chip><Chip>{alert.status}</Chip></span>],
              ["描述", alert.desc], ["区域", alert.area], ["发现时间", <span key="t" className="cc-num">{alert.time} +08:00</span>],
              ["来源设备", alert.sourceCode], ["责任人", alert.owner],
              ...(!o ? [["位置", alertPos ? <span key="p" className="cc-num">{alertPos.lon.toFixed(5)}°E · {alertPos.lat.toFixed(5)}°N <Dim>示意图换算 · 推算</Dim></span> : <Dim key="p">暂无数据</Dim>] as [string, ReactNode]] : []),
            ]} />
            <div className="my-2 flex flex-wrap gap-1.5">
              {(alert.status === "待核实" || alert.status === "待复核") && <button className="cc-btn" onClick={() => act({ status: "已确认" }, "确认告警（指挥中心）")}>确认告警</button>}
              {alert.status === "已确认" && <button className="cc-btn" onClick={() => act({ status: "处置中", owner: alert.owner === "未分配" ? "陈维" : alert.owner }, "派单处置（指挥中心）")}>派单处置</button>}
              {alert.status === "处置中" && <button className="cc-btn" onClick={() => act({ status: "已关闭", closed: true }, "关闭告警（指挥中心）")}>关闭告警</button>}
              <Link href="/alerts" className="cc-btn">在后台查看</Link>
            </div>
            <ol className="space-y-0.5 border-l border-[var(--cc-line-strong)] pl-3 text-[12px]">
              {alertTimeline(alert).slice(-3).map((t, i) => <li key={i} className="break-words"><span className="cc-num text-[var(--cc-dim)]">{t.time.slice(11)}</span> {t.text} <Dim>· {t.by}</Dim></li>)}
            </ol>
          </>
        )}

      </div>

      {obj && cur === "overview" && obj.alert_ids.length > 0 && !alert && (
        <div className="shrink-0 border-t border-[var(--cc-line)] px-3 py-2 text-[12px]"><Dim>关联告警：</Dim>{obj.alert_ids.map((id) => <button key={id} className="mr-2 text-[var(--cc-ice)] hover:underline" onClick={() => actions.selectAlert(id, false)}>{id.slice(-3)}</button>)}</div>
      )}
    </div>
  );
}

function Coverage({ sensor }: { sensor: SensorObject }) {
  const snap = useCmd((s) => s.snapshot);
  const items = (snap?.objects ?? []).filter((x) => x.detected_by.includes(sensor.object_id));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PagedList<SpatialObject>
        items={items} rowH={38} getKey={(x) => x.object_id} unit="个目标"
        empty={<Empty text="配置覆盖范围内暂无目标" sub="覆盖半径为配置值，非实测" />}
        render={(x) => (
          <button className="cc-row h-full" onClick={() => actions.select(x.object_id, { fly: true })}>
            <ObjectIcon type={x.object_type} size={16} /><span className="min-w-0 flex-1 truncate">{x.label}</span><span className="text-[11px] text-[var(--cc-dim)]">{x.object_id}</span>
          </button>
        )}
      />
    </div>
  );
}
