import Link from "next/link";
import LegacyHashRedirect from "./LegacyHashRedirect";
import { AIRPORT_REFERENCE_LAYERS as R, toAlongAcross } from "@/lib/spatial/airport";

/** 入口页背景：用 OSM 公开的跑道/滑行道/机坪/航站楼几何绘制的线稿（不是地图，不声称精确）。 */
function Outline() {
  const rings = [R.boundary.ring, R.apron.ring, R.terminal.ring] as unknown as Array<Array<[number, number]>>;
  const lines = [R.runway.line, R.taxiway.line] as unknown as Array<Array<[number, number]>>;
  const all = [...rings, ...lines].flat().map(toAlongAcross);
  const minA = Math.min(...all.map((p) => p.along)), maxA = Math.max(...all.map((p) => p.along));
  const minC = Math.min(...all.map((p) => p.across)), maxC = Math.max(...all.map((p) => p.across));
  const W = 520, H = 760, pad = 24;
  const s = Math.min((W - pad * 2) / (maxC - minC), (H - pad * 2) / (maxA - minA));
  const pt = (p: [number, number]) => {
    const a = toAlongAcross(p);
    return `${(W / 2 - (a.across - (minC + maxC) / 2) * s).toFixed(1)},${(H / 2 - (a.along - (minA + maxA) / 2) * s).toFixed(1)}`;
  };
  const path = (pts: Array<[number, number]>, close = false) => `M${pts.map(pt).join("L")}${close ? "Z" : ""}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" aria-hidden="true" role="img">
      <path d={path(rings[0], true)} fill="none" stroke="#4C6A8C" strokeWidth="1" strokeDasharray="4 5" />
      <path d={path(rings[1], true)} fill="#12304f" stroke="#35597f" strokeWidth="1" />
      <path d={path(rings[2], true)} fill="#18385a" stroke="#4A7AA8" strokeWidth="1" />
      <path d={path(lines[1])} fill="none" stroke="#5E8DB8" strokeWidth="2" strokeLinecap="round" />
      <path d={path(lines[0])} fill="none" stroke="#9fd0ee" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

const MODES = [
  {
    href: "/admin",
    index: "01",
    title: "运行管理",
    sub: "业务处置与台账管理",
    points: ["跑道进出与审批", "场务巡检", "告警核实与处置", "人员 · 车辆 · 工牌 · 终端", "授权方案与审计"],
    cta: "进入管理后台",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><path d="M14 17h6M17 14v6" />
      </svg>
    ),
  },
  {
    href: "/command-center",
    index: "02",
    title: "运行指挥中心",
    sub: "只读态势与研判",
    points: ["机场三维空间态势", "地面目标与空中事件", "5G-A 基站与设备状态", "风险与趋势分析", "处置跳转后台执行"],
    cta: "进入指挥中心",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5" />
      </svg>
    ),
  },
];

export default function PortalPage() {
  return (
    <main className="relative flex min-h-full flex-col overflow-y-auto bg-[#F3F2EE] text-[#141F33] lg:flex-row lg:overflow-hidden">
      <LegacyHashRedirect />

      <section className="relative z-10 flex flex-1 flex-col px-6 py-8 sm:px-12 lg:px-16 lg:py-12 xl:px-24">
        <header className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-[8px] bg-[#0F2A47]" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M5 3.5v7M8 3.5v7M11 3.5v7M14 3.5v7M17 3.5v7M20 3.5v7" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" transform="translate(-1.5 0)" /><path d="M12 14v2.5M12 19v2" stroke="#7FB0F0" strokeWidth="2" strokeLinecap="round" /></svg>
          </span>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold text-[#0F2A47]">保山云瑞机场</div>
            <div className="text-[12px] text-[#828B9B]">ZPBS · 运行智能平台</div>
          </div>
        </header>

        <div className="my-auto max-w-[760px] py-12 lg:py-10">
          <h1 className="text-[34px] font-semibold leading-[1.2] tracking-tight text-[#0F2A47] sm:text-[42px]">选择工作模式</h1>
          <p className="mt-3 max-w-[560px] text-[14.5px] leading-7 text-[#5A6578]">
            两种视角共用同一套业务数据、账号权限与操作审计：在后台完成管理与处置，在指挥中心观察全局、研判异常。
          </p>

          <nav className="mt-9 grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="工作模式">
            {MODES.map((m, idx) => (
              <Link
                key={m.href}
                href={m.href}
                className={`group relative flex flex-col rounded-[10px] border p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2457B8] ${
                  idx === 0
                    ? "border-[#0F2A47] bg-[#0F2A47] text-white hover:bg-[#143a63]"
                    : "border-[#DAD6CB] bg-white text-[#141F33] hover:border-[#0F2A47]"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className={`grid h-10 w-10 place-items-center rounded-[8px] ${idx === 0 ? "bg-white/10 text-white" : "bg-[#EAF0FA] text-[#2457B8]"}`}>{m.icon}</span>
                  <span className={`font-mono text-[12px] ${idx === 0 ? "text-white/50" : "text-[#9A9385]"}`}>{m.index}</span>
                </div>
                <div className="mt-5 text-[20px] font-semibold">{m.title}</div>
                <div className={`mt-0.5 text-[13px] ${idx === 0 ? "text-white/70" : "text-[#5A6578]"}`}>{m.sub}</div>
                <ul className={`mt-4 space-y-1.5 border-t pt-4 text-[13px] ${idx === 0 ? "border-white/15 text-white/85" : "border-[#EBE8E1] text-[#3F4A5E]"}`}>
                  {m.points.map((pt) => (
                    <li key={pt} className="flex items-center gap-2">
                      <span className={`h-1 w-1 rounded-full ${idx === 0 ? "bg-[#7FB0F0]" : "bg-[#2457B8]"}`} aria-hidden="true" />
                      {pt}
                    </li>
                  ))}
                </ul>
                <span className={`mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium ${idx === 0 ? "text-white" : "text-[#2457B8]"}`}>
                  {m.cta}
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-hover:translate-x-0.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </span>
              </Link>
            ))}
          </nav>
        </div>

        <footer className="flex max-w-[760px] items-start gap-2.5 text-[12.5px] leading-6 text-[#5A6578]">
          <span className="mt-[3px] inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-[#E1C48C] bg-[#FAF1DF] px-1.5 text-[11.5px] font-medium text-[#8E5B0B]">模拟数据</span>
          <span>当前业务数据来自模拟适配器与演示数据；尚未接入真实设备、机场 GIS 与统一身份认证。指挥中心保持只读，处置与审批在后台执行。</span>
        </footer>
      </section>

      <aside className="relative hidden w-[38%] max-w-[620px] shrink-0 bg-[#0F2A47] lg:block" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(76,119,163,0.28),transparent_65%)]" />
        <div className="absolute inset-x-8 inset-y-10"><Outline /></div>
        <div className="absolute bottom-6 left-8 right-8 flex justify-between text-[11.5px] text-white/45">
          <span>跑道 01/19 · 2400 × 45 m</span>
          <span>OSM 公开几何 · 非测绘成果</span>
        </div>
      </aside>
    </main>
  );
}
