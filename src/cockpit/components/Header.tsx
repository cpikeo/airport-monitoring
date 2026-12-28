import { Maximize2, Minimize2, Orbit, PanelsTopLeft, Settings2, Sun } from "lucide-react";

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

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
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <header className="ck-header">
      <svg className="ck-header-frame" viewBox="0 0 1920 96" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="ck-plate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#12325a" stopOpacity="0.95" />
            <stop offset="1" stopColor="#06121f" stopOpacity="0.86" />
          </linearGradient>
          <linearGradient id="ck-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#4cc9ff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#bfeeff" />
            <stop offset="1" stopColor="#4cc9ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M520 0H1400L1340 70Q1330 80 1315 80H605Q590 80 580 70Z" fill="url(#ck-plate)" />
        <path d="M0 58H505L578 82Q590 86 605 86H1315Q1330 86 1342 82L1415 58H1920" fill="none" stroke="#2d5a8c" strokeOpacity="0.7" vectorEffect="non-scaling-stroke" />
        <rect x="660" y="85" width="600" height="2" fill="url(#ck-line)" />
      </svg>

      <div className="ck-brand">
        <button type="button" className="ck-logo" onClick={onHome} aria-label="回到机场全景">
          <svg viewBox="0 0 40 32" width="40" height="32" aria-hidden="true">
            <path d="M2 28L20 4l6 8-12 16H2z" fill="#4cc9ff" />
            <path d="M18 28l9-13 11 13H28l-4-6-2 6h-4z" fill="#e8c583" />
          </svg>
          <span>
            <b>保山云瑞机场</b>
            <small>ZPBS · BSD · 5G-A SENSING</small>
          </span>
        </button>
        <span className="ck-level" style={{ color: levelColor, borderColor: `${levelColor}66` }}>
          <i style={{ background: levelColor }} />
          {level}
        </span>
        <span className={`ck-mode ${replaying ? "is-replay" : ""}`}>{replaying ? "历史回放" : "实时态势"}</span>
      </div>

      <div className="ck-title">
        <h1>空地一体化数字孪生可视化指挥中心</h1>
        <p>BAOSHAN YUNRUI AIRPORT · AIR–GROUND DIGITAL TWIN COMMAND</p>
      </div>

      <div className="ck-head-right">
        <div className="ck-weather" title="气象数据为模拟值">
          <Sun size={20} />
          <span>
            <b>18°C</b>
            <small>晴 · 东南风 4.2m/s</small>
          </span>
        </div>
        <div className="ck-clock">
          <b>
            {p(now.getHours())}:{p(now.getMinutes())}
            <em>:{p(now.getSeconds())}</em>
          </b>
          <small>
            {now.getFullYear()}-{p(now.getMonth() + 1)}-{p(now.getDate())} {WEEK[now.getDay()]}
          </small>
        </div>
        <div className="ck-head-actions">
          <button type="button" className={autoTour ? "is-on" : ""} onClick={onAutoTour} title="自动巡航告警点" aria-pressed={autoTour}>
            <Orbit size={17} />
          </button>
          <button type="button" className={immersive ? "is-on" : ""} onClick={onImmersive} title="沉浸模式 (H)" aria-pressed={immersive}>
            <PanelsTopLeft size={17} />
          </button>
          <button type="button" onClick={onFullscreen} title="全屏 (F)">
            {fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
          <a href="#/" className="ck-admin">
            <Settings2 size={15} />
            管理后台
          </a>
        </div>
      </div>
    </header>
  );
}
