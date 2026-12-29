/** 告警处置扩展（对齐原型）：误报需原因；地面人员/车辆可临时授权 1–10 小时 */
import type { useApp } from "../store";
import { fmtDate } from "../store";
import type { AlertItem } from "../data/mock";

type App = ReturnType<typeof useApp>;

export function closeAsFalse(app: App, a: AlertItem, reason: string) {
  app.updateAlert(a.id, { status: "已关闭", closed: true, resolution: "误报", reason: reason.trim() }, { action: "误报关闭", object: a.id });
  app.toast("已按误报闭环");
}

export async function grantTemporary(app: App, a: AlertItem, hours: number) {
  const h = Math.min(10, Math.max(1, Math.round(hours)));
  const end = new Date(app.now.getTime() + h * 3600_000);
  const code = `AP-T-${a.id.slice(-3)}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  const ok = await app.mutate(
    "authPlans",
    "create",
    {
      code, name: `临时授权 · ${a.target}`, zones: a.area, subjects: a.target,
      window: `${fmtDate(app.now).slice(5, 16)} 起 ${h} 小时`, from: fmtDate(app.now).slice(0, 10), to: fmtDate(end).slice(0, 10),
      status: "生效中", creator: app.user.name,
    },
    { action: "临时授权", object: code },
  );
  if (!ok) return;
  app.updateAlert(a.id, { status: "已关闭", closed: true, resolution: "已处置", reason: `临时授权 ${code}（${h} 小时）` }, { action: "授权并关闭告警", object: a.id });
  app.toast(`已授权 ${h} 小时`);
}
