import { useState } from "react";
import { IdCard, RadioTower } from "lucide-react";
import { useApp } from "../store";
import { Donut, Legend, PALETTE } from "../components/charts";
import { AlertTile, StatusTag } from "../components/cells";
import { Button, Icon, Panel, Progress, Select } from "../components/ui";
import { ALERT_CLASSES, access, alertClass, dealState, type Device } from "@/domain/model";

function Trend({ points }: { points: { date: string; n: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(4, ...points.map((p) => p.n));
  const x = (i: number) => 36 + (i * 950) / (points.length - 1);
  const y = (n: number) => 190 - (n / max) * 170;
  return (
    <svg viewBox="0 0 1000 215" className="h-full min-h-[190px] w-full" role="img" aria-label="最近 30 天每日告警起数折线图" onPointerLeave={() => setHover(null)}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * 1000; setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - 36) / 950) * (points.length - 1))))); }}>
      {[0, 0.5, 1].map((k) => (
        <g key={k}>
          <line x1="36" x2="986" y1={y(max * k)} y2={y(max * k)} stroke="#e8e6e1" />
          <text x="28" y={y(max * k) + 4} textAnchor="end" fontSize="11" fill="#8b94a3">{Math.round(max * k)}</text>
        </g>
      ))}
      <path d={`M${points.map((p, i) => `${x(i)},${y(p.n)}`).join(" L")} L${x(points.length - 1)},190 L${x(0)},190 Z`} fill="#2f6bc4" opacity="0.07" />
      <polyline points={points.map((p, i) => `${x(i)},${y(p.n)}`).join(" ")} fill="none" stroke="#1f5bb5" strokeWidth="2" />
      {points.map((p, i) => (i % 5 === 4 ? <text key={p.date} x={x(i)} y="208" textAnchor="middle" fontSize="11" fill="#8b94a3">{p.date.slice(5)}</text> : null))}
      {hover !== null && (
        <g>
          <line x1={x(hover)} x2={x(hover)} y1="16" y2="190" stroke="#b4bac5" strokeDasharray="4 3" />
          <circle cx={x(hover)} cy={y(points[hover].n)} r="4" fill="#1f5bb5" />
          <text x={Math.min(900, x(hover) + 8)} y="28" fontSize="12" fill="#1a1f29">{points[hover].date} · {points[hover].n} 起</text>
        </g>
      )}
    </svg>
  );
}

export default function Home() {
  const { data, alerts, navigate, openAlert, has, fmtNow } = useApp();
  const [type, setType] = useState("全部");
  const today = fmtNow.slice(0, 10);
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const todays = alerts.filter((a) => a.time.startsWith(today));
  const count = (s: string) => todays.filter((a) => dealState(a) === s).length;
  const dist = ALERT_CLASSES.map((label, i) => ({ label, value: todays.filter((a) => alertClass(a) === label).length, color: PALETTE[i] })).filter((d, i) => i < 4 || d.value);
  const trend = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(Date.parse(today) - (29 - i) * 86400000).toISOString().slice(0, 10);
    return { date, n: alerts.filter((a) => a.time.startsWith(date) && (type === "全部" || alertClass(a) === type)).length };
  });
  const open = (id: string) => { openAlert(id); navigate("/alerts"); };
  const deviceCard = (title: string, list: Device[], kind: "badge" | "terminal") => {
    const online = list.filter((d) => d.online).length;
    const ok = list.filter((d) => access(d, kind, data.grants, minute).status === "已准入").length;
    const rate = list.length ? Math.round((ok / list.length) * 100) : 0;
    return (
      <Panel title={title} extra={<Icon icon={kind === "badge" ? IdCard : RadioTower} />} bodyClass="p-4">
        <div className="grid grid-cols-4 gap-2 text-center">
          {[["总数", list.length], ["在线", online], ["离线", list.length - online], ["准入", ok]].map(([l, v]) => <div key={l}><div className="text-xs text-ink-500">{l}</div><div className="num text-2xl font-semibold text-ink-900">{v}</div></div>)}
        </div>
        <div className="mt-3 flex items-center gap-3 text-xs text-ink-500">准入占比<div className="flex-1"><Progress value={rate} /></div><span className="num">{rate}%</span></div>
      </Panel>
    );
  };

  return (
    <div className="mx-auto flex max-w-[1760px] flex-col gap-4">
      <section className="grid grid-cols-2 divide-x divide-line overflow-hidden rounded-lg border border-line bg-white lg:grid-cols-4">
        {[["今日告警总数", todays.length, ""], ["待处置", count("未处置"), "text-danger"], ["已处置", count("已处置"), "text-ink-900"], ["误报", count("误报"), "text-ink-500"]].map(([l, v, c]) => (
          <button type="button" key={l as string} onClick={() => has("alarm-viewer") && navigate("/alerts")} className="px-5 py-4 text-left hover:bg-paper-2">
            <div className="text-xs text-ink-500">{l}</div>
            <div className={`num mt-1 text-3xl font-semibold ${c}`}>{v}</div>
          </button>
        ))}
      </section>
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr_minmax(0,1.4fr)]">
        {has("badge-viewer") && deviceCard("工牌统计", data.badges, "badge")}
        {has("terminal-viewer") && deviceCard("车辆定位终端统计", data.terminals, "terminal")}
        <Panel title="告警类型分布 · 今日" bodyClass="flex flex-wrap items-center gap-6 p-4">
          <Donut items={dist} center={{ value: todays.length, label: "今日总数" }} />
          <div className="min-w-40 flex-1"><Legend items={dist.map((d) => ({ label: d.label, value: d.value, color: d.color }))} /></div>
        </Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)]">
        <Panel title="告警趋势（最近 30 天）" bodyClass="p-3" extra={<Select options={["全部", ...ALERT_CLASSES.slice(0, 4)]} value={type} onChange={setType} />}>
          <Trend points={trend} />
        </Panel>
        <Panel title="最近告警" extra={has("alarm-viewer") && <Button size="sm" variant="ghost" onClick={() => navigate("/alerts")}>查看全部</Button>} bodyClass="divide-y divide-line">
          {alerts.slice(0, 4).map((a) => (
            <button type="button" key={a.id} onClick={() => has("alarm-viewer") && open(a.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-paper-2">
              <AlertTile type={a.type} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] text-ink-900">{a.desc}</span>
                <span className="num text-[11px] text-ink-500">{a.time}</span>
              </span>
              <StatusTag s={dealState(a)} />
            </button>
          ))}
          {!alerts.length && <div className="p-6 text-center text-xs text-ink-400">暂无告警或无查看权限</div>}
        </Panel>
      </div>
    </div>
  );
}
