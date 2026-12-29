import { useCallback, useState } from "react";
import { useDismiss } from "./parts";
import type { AlertItem } from "../../data/mock";
import { useApp } from "../../store";
import { Home, Smartphone } from "lucide-react";
import { INITIAL_DEVICES } from "../data/baoshanAirport";
import { CloudSun, Database, Maximize2, Minimize2, Orbit, PanelsTopLeft, Settings2 } from "lucide-react";

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 数据可信状态：运行状态（LIVE…）与核验状态（VERIFIED…）分开标注 */
const SOURCES: [string, string, string][] = [
  ["告警 / 车辆 / 人员台账", "SIMULATED", "与管理后台、移动端同一服务端数据库"],
  ["目标航迹与传感设备", "SIMULATED", "模拟适配器生成，非实测"],
  ["气象", "UNVERIFIED", "固定示例值，未接入气象自观系统"],
  ["卫星影像 · 地形", "PROVISIONAL", "Esri World Imagery / AWS Terrain Tiles，非实时"],
  ["飞行区矢量与建筑位置", "PROVISIONAL", "影像目视数字化（WGS84），高度为示意"],
  ["周边道路 · 建筑 · 滑行道", "PROVISIONAL", "© OpenStreetMap contributors (ODbL)"],
  ["三维模型与植被", "UNVERIFIED", "参考重建 / 概念模型，非测绘级；植被为影像分类推断"],
  ["ADS-B / 雷达实时链路", "MISSING", "尚未接入"],
];

export function Header({
  alerts,
  now,
  replaying,
  level,
  levelColor,
  autoTour,
  immersive,
  fullscreen,
  onAutoTour,
  onImmersive,
  onFullscreen,
  onHome,
}: {
  alerts: AlertItem[];
  now: Date;
  replaying: boolean;
  level: string;
  levelColor: string;
  autoTour: boolean;
  immersive: boolean;
  fullscreen: boolean;
  onAutoTour: () => void;
  onImmersive: () => void;
  onFullscreen: () => void;
  onHome: () => void;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useDismiss("data", open, close);
  const p = (n: number) => String(n).padStart(2, "0");
  const { board, me, navigate } = useApp();
  const openAlerts = alerts.filter((a) => !a.closed);
  
  const air = openAlerts.filter((a) => a.kind === "air");
  const ground = openAlerts.filter((a) => a.kind === "ground");
  const online = INITIAL_DEVICES.filter((d) => d.status === "online").length;
  const overview = [
    { href: "#/runway", label: "跑道", value: board.lock ? "占用" : "空闲", note: board.busy, tone: board.busy === "占用超时" ? "bad" : board.lock ? "warn" : "" },
    { href: "#/alerts", label: "空中威胁", value: air.length, note: `高风险 ${air.filter((a) => a.risk === "high").length}`, tone: air.some((a) => a.risk === "high") ? "bad" : "" },
    { href: "#/alerts", label: "场面威胁", value: ground.length, note: `高风险 ${ground.filter((a) => a.risk === "high").length}`, tone: ground.some((a) => a.risk === "high") ? "bad" : "" },
    { href: "", label: "感知在线", value: online, note: `/ ${INITIAL_DEVICES.length} 台 · 模拟`, tone: online < INITIAL_DEVICES.length ? "warn" : "" },
  ];
  return (
    <>
      <header className="ck-header">
        <div className="ck-brand">
          <button type="button" className="ck-logo" onClick={onHome} aria-label="回到机场全景">
            <span className="ck-icao">
              ZPBS<small>BSD</small>
            </span>
            <span>
              <h1>空地一体化数字孪生指挥中心</h1>
              <small>保山云瑞机场 · BAOSHAN YUNRUI · RWY 01/19</small>
            </span>
          </button>
        </div>

        <nav className="ck-overview" aria-label="运行总览">
          <div className="ck-ov-level" style={{ color: levelColor }}>
            <b>
              <i />
              {level}
            </b>
            <small className={replaying ? "is-replay" : ""}>{replaying ? "历史回放" : "实时视图 · 演示"}</small>
          </div>
          {overview.map((o) => {
            const body = (
              <>
                <span>{o.label}</span>
                <b className={o.tone}>{o.value}</b>
                <small>{o.note}</small>
              </>
            );
            return o.href ? (
              <a key={o.label} href={o.href}>
                {body}
              </a>
            ) : (
              <div key={o.label}>{body}</div>
            );
          })}
        </nav>

        <div className="ck-head-right">
          <button type="button" data-pop="data" className="ck-head-cell ck-data" onClick={() => setOpen(!open)} aria-expanded={open} title="数据来源与可信状态">
            <Database size={16} strokeWidth={1.5} />
            <span>
              <small>数据状态</small>
              <em className="ck-trust SIMULATED">SIMULATED</em>
            </span>
          </button>
          <div className="ck-head-cell ck-weather" title="气象数据为模拟值">
            <CloudSun size={20} strokeWidth={1.5} />
            <span>
              <b>18°C</b>
              <small>东南风 4.2 m/s · 能见度 10 km · 示例</small>
            </span>
          </div>
          <div className="ck-head-cell ck-clock">
            <span>
              <b>
                {p(now.getHours())}:{p(now.getMinutes())}
                <em>:{p(now.getSeconds())}</em>
              </b>
              <small>
                {now.getFullYear()}-{p(now.getMonth() + 1)}-{p(now.getDate())} {WEEK[now.getDay()]} · 北京时间
              </small>
            </span>
          </div>
          <div className="ck-head-actions">
            <button type="button" className={autoTour ? "is-on" : ""} onClick={onAutoTour} title="自动巡航未闭环告警" aria-pressed={autoTour}>
              <Orbit size={17} strokeWidth={1.5} />
            </button>
            <button type="button" className={immersive ? "is-on" : ""} onClick={onImmersive} title="沉浸模式 (H)" aria-pressed={immersive}>
              <PanelsTopLeft size={17} strokeWidth={1.5} />
            </button>
            <button type="button" onClick={onFullscreen} title="全屏 (F)">
              {fullscreen ? <Minimize2 size={17} strokeWidth={1.5} /> : <Maximize2 size={17} strokeWidth={1.5} />}
            </button>
            <button type="button" onClick={() => navigate("/mobile")} title="移动端办理">
              <Smartphone size={17} strokeWidth={1.5} />
            </button>
            <button type="button" onClick={() => navigate("/portal")} title="返回系统首页">
              <Home size={17} strokeWidth={1.5} />
            </button>
            <span className="ck-duty">
              <small>值班</small>
              {me?.name}
            </span>
            <a href="#/" className="ck-admin">
              <Settings2 size={14} strokeWidth={1.5} />
              管理后台
            </a>
          </div>
        </div>
      </header>

      {open && (
        <div data-pop="data" className="ck-pop ck-datapop" role="dialog" aria-label="数据来源与可信状态">
          <h3>数据来源与可信状态</h3>
          <ul>
            {SOURCES.map(([name, state, note]) => (
              <li key={name}>
                <span>{name}</span>
                <em className={`ck-trust ${state}`}>{state}</em>
                <small>{note}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
