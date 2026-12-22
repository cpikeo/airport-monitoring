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
      <path d={path(rings[0], true)} fill="none" stroke="#24415f" strokeWidth="1" strokeDasharray="4 5" />
      <path d={path(rings[1], true)} fill="#10243a" stroke="#2c5379" strokeWidth="1" />
      <path d={path(rings[2], true)} fill="#16314d" stroke="#3a6b96" strokeWidth="1" />
      <path d={path(lines[1])} fill="none" stroke="#3a6b96" strokeWidth="2" strokeLinecap="round" />
      <path d={path(lines[0])} fill="none" stroke="#9fd0ee" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export default function PortalPage() {
  return (
    <main className="relative min-h-full overflow-hidden bg-[#060A12] text-[#E6ECF5]">
      <LegacyHashRedirect />
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[46%] opacity-90 lg:block"><Outline /></div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_40%,rgba(36,87,184,0.18),transparent_60%)]" />

      <div className="relative mx-auto flex min-h-full max-w-[1280px] flex-col px-8 py-10 sm:px-14">
        <header className="flex items-center justify-between text-[12px] tracking-[0.22em] text-[#8593A8]">
          <span>BAOSHAN YUNRUI · ZPBS</span>
          <span className="hidden sm:inline">AIRPORT OPERATION INTELLIGENCE PLATFORM</span>
        </header>

        <section className="my-auto max-w-[640px] py-16">
          <p className="mb-5 text-[12px] tracking-[0.3em] text-[#7FC4E8]">AIRPORT MONITORING V2.0</p>
          <h1 className="text-[40px] font-semibold leading-[1.15] tracking-tight sm:text-[54px]">
            保山机场
            <br />
            运行智能平台
          </h1>
          <p className="mt-6 max-w-[520px] text-[15px] leading-7 text-[#8593A8]">
            同一套业务数据、同一套权限与审计，两种工作视角：在后台完成管理与处置，在指挥中心观察全局、研判异常。
          </p>

          <nav className="mt-14 border-t border-[#1B2840]" aria-label="工作模式">
            <Link href="/admin" className="group flex items-center gap-6 border-b border-[#1B2840] py-7 transition-colors hover:bg-white/[0.03]">
              <span className="font-mono text-[13px] text-[#5D6B82]">01</span>
              <span className="flex-1">
                <span className="block text-[12px] tracking-[0.26em] text-[#8593A8]">ADMINISTRATION</span>
                <span className="mt-1 block text-[22px] font-medium">运行管理后台</span>
                <span className="mt-1 block text-[13px] text-[#8593A8]">跑道进出 · 场务巡检 · 告警处置 · 人员车辆设备 · 授权与审计</span>
              </span>
              <span className="text-[22px] text-[#5D6B82] transition-transform group-hover:translate-x-1 group-hover:text-[#E6ECF5]">→</span>
            </Link>
            <Link href="/command-center" className="group flex items-center gap-6 border-b border-[#1B2840] py-7 transition-colors hover:bg-white/[0.03]">
              <span className="font-mono text-[13px] text-[#5D6B82]">02</span>
              <span className="flex-1">
                <span className="block text-[12px] tracking-[0.26em] text-[#7FC4E8]">COMMAND CENTER</span>
                <span className="mt-1 block text-[22px] font-medium">运行指挥中心</span>
                <span className="mt-1 block text-[13px] text-[#8593A8]">真实地图 · 三维空间 · 目标与设备监测 · 事件研判 · 趋势分析</span>
              </span>
              <span className="text-[22px] text-[#5D6B82] transition-transform group-hover:translate-x-1 group-hover:text-[#7FC4E8]">→</span>
            </Link>
          </nav>
        </section>

        <footer className="max-w-[640px] text-[12px] leading-6 text-[#5D6B82]">
          <span className="mr-2 inline-block rounded border border-[#E5A63B]/50 px-1.5 text-[11px] text-[#E5A63B]">SIMULATED</span>
          当前业务数据来自模拟适配器与演示数据；尚未接入真实设备、机场 GIS 与统一身份认证。
        </footer>
      </div>
    </main>
  );
}
