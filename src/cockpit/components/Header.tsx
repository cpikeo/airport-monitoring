import { useCallback, useState } from "react";
import { useDismiss } from "./parts";
import { CloudSun, Database, Maximize2, Minimize2, Orbit, PanelsTopLeft, Settings2 } from "lucide-react";

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 数据可信状态：运行状态（LIVE…）与核验状态（VERIFIED…）分开标注 */
const SOURCES: [string, string, string][] = [
  ["告警 / 车辆 / 人员台账", "SIMULATED", "与管理后台同一数据源（浏览器本地存储）"],
  ["目标航迹与传感设备", "SIMULATED", "模拟适配器生成，非实测"],
  ["气象", "UNVERIFIED", "固定示例值，未接入气象自观系统"],
  ["卫星影像 · 地形", "PROVISIONAL", "Esri World Imagery / AWS Terrain Tiles，非实时"],
  ["飞行区矢量与建筑位置", "PROVISIONAL", "影像目视数字化（WGS84），高度为示意"],
  ["周边道路 · 建筑 · 滑行道", "PROVISIONAL", "© OpenStreetMap contributors (ODbL)"],
  ["三维模型与植被", "UNVERIFIED", "参考重建 / 概念模型，非测绘级；植被为影像分类推断"],
  ["ADS-B / 雷达实时链路", "MISSING", "尚未接入"],
];

export function Header({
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
  return (
    <>
      <header className="ck-header">
        <div className="ck-brand">
          <button type="button" className="ck-logo" onClick={onHome} aria-label="回到机场全景">
            <svg viewBox="0 0 40 32" width="34" height="27" aria-hidden="true">
              <path d="M2 28L20 4l6 8-12 16z" fill="#eef2f6" />
              <path d="M18 28l9-13 11 13H28l-4-6-2 6z" fill="#8e9cad" />
            </svg>
            <span>
              <b>保山云瑞机场</b>
              <small>ZPBS · BSD · BAOSHAN YUNRUI</small>
            </span>
          </button>
          <span className="ck-level" style={{ color: levelColor }}>
            <i />
            {level}
          </span>
          <span className={`ck-mode ${replaying ? "is-replay" : ""}`}>{replaying ? "历史回放" : "实时视图"}</span>
        </div>

        <div className="ck-title">
          <h1>空地一体化数字孪生可视化指挥中心</h1>
          <p>AIR–GROUND DIGITAL TWIN COMMAND</p>
        </div>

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
              <small>东南风 4.2 m/s · 示例</small>
            </span>
          </div>
          <div className="ck-head-cell ck-clock">
            <span>
              <b>
                {p(now.getHours())}:{p(now.getMinutes())}
                <em>:{p(now.getSeconds())}</em>
              </b>
              <small>
                {now.getFullYear()}-{p(now.getMonth() + 1)}-{p(now.getDate())} {WEEK[now.getDay()]} · 演示时钟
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
