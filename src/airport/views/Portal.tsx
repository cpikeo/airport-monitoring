import { Bell, LogOut, MonitorPlay, PanelsTopLeft, Smartphone, ArrowRight, Radar } from "lucide-react";
import { useApp } from "../store";
import { Button, Icon, IconButton, Popover } from "../components/ui";
import { alertClass, dealState, ALERT_CLASSES } from "@/domain/model";

export default function Portal() {
  const { me, alerts, board, has, navigate, logout, fmtNow } = useApp();
  const today = alerts.filter((a) => a.time.startsWith(fmtNow.slice(0, 10)));
  const sum = (list: typeof today) => ({ total: list.length, done: list.filter((a) => dealState(a) === "已处置").length, wrong: list.filter((a) => dealState(a) === "误报").length });
  const all = sum(today);
  const systems = [
    { icon: MonitorPlay, title: "监测预警中心", desc: "数据大屏 · 数字孪生空地态势", to: "/cockpit", ok: has("monitor-viewer") },
    { icon: PanelsTopLeft, title: "管理后台系统", desc: "跑道业务、告警、设备准入与系统管理", to: "/", ok: true },
    { icon: Smartphone, title: "跑道业务（移动端）", desc: "预申请、进入、退出与场务巡检办理", to: "/mobile", ok: has("runway-apply", "runway-patrol") },
  ];
  const notes = board.jobs.filter((j) => j.state.startsWith("待")).slice(0, 5);
  return (
    <div className="min-h-screen bg-paper">
      <header className="flex h-14 items-center justify-between bg-navy-900 px-5 text-white">
        <div className="flex items-center gap-3"><span className="grid size-8 place-items-center rounded-md bg-white text-navy-900"><Icon icon={Radar} /></span><span className="text-sm font-semibold">保山机场 5G-A 防侵入监测平台</span></div>
        <div className="flex items-center gap-3 text-xs">
          <span className="num hidden text-navy-200 sm:block">{fmtNow}</span>
          <span className="hidden sm:block">{me?.name}</span>
          <Popover trigger={(_, toggle) => <IconButton icon={Bell} label="系统通知" onClick={toggle} className="!text-white" />}>
            {() => (
              <div className="w-64 p-2 text-[13px] text-ink-800">
                <div className="mb-1 font-medium">系统通知</div>
                {notes.length ? notes.map((j) => <div key={j.id} className="border-t border-line py-1.5 text-xs">{j.unit} · {j.reason} — {j.state}</div>) : <div className="text-xs text-ink-400">暂无待办通知</div>}
              </div>
            )}
          </Popover>
          <Button size="sm" icon={LogOut} onClick={() => void logout()}>退出登录</Button>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] space-y-6 p-5 lg:p-8">
        <section className="grid gap-4 md:grid-cols-3">
          {systems.map((s) => (
            <button key={s.to} type="button" disabled={!s.ok} onClick={() => navigate(s.to)} className="group flex items-center gap-4 rounded-lg border border-line bg-white p-5 text-left transition-colors hover:border-brand-500 disabled:cursor-not-allowed disabled:opacity-50">
              <span className="grid size-12 place-items-center rounded-md bg-navy-900 text-white"><Icon icon={s.icon} size="lg" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ink-900">{s.title}</span><span className="block text-xs text-ink-500">{s.ok ? s.desc : "当前账号无访问权限"}</span></span>
              <Icon icon={ArrowRight} className="text-ink-300 group-hover:text-brand-600" />
            </button>
          ))}
        </section>
        <section className="rounded-lg border border-line bg-white">
          <div className="flex flex-wrap items-end gap-x-12 gap-y-3 border-b border-line px-6 py-5">
            <h2 className="text-sm font-semibold text-ink-900">今日预警概览 <span className="text-xs font-normal text-warn">SIMULATED</span></h2>
            {[["预警总数", all.total], ["已处置", all.done], ["误报", all.wrong]].map(([l, v]) => <div key={l}><div className="text-xs text-ink-500">{l}</div><div className="num text-4xl font-semibold text-ink-900">{v}</div></div>)}
          </div>
          <div className="grid divide-line sm:grid-cols-2 sm:divide-x lg:grid-cols-4">
            {ALERT_CLASSES.slice(0, 4).map((c) => {
              const s = sum(today.filter((a) => alertClass(a) === c));
              return (
                <div key={c} className="px-6 py-4">
                  <div className="text-[13px] font-medium text-ink-700">{c}预警</div>
                  <div className="num mt-1 text-2xl font-semibold">{s.total}</div>
                  <div className="text-xs text-ink-500">已处置 {s.done} · 误报 {s.wrong}</div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
