/**
 * 三维模拟目标 → 后台台账记录的绑定（DEMO）。
 * 后台车辆 / 人员记录没有定位字段，三维目标也不带车牌，这里按车种与姓名做只读匹配，
 * 不写回任何业务数据。接入车载终端定位后，应以终端 SN 作为唯一键替换本表。
 */
import type { useApp } from "../store";
import type { AirportTarget } from "./types";

type Data = ReturnType<typeof useApp>["data"];

const VEHICLE_CALL: Record<string, string> = { "veh-patrol-01": "XJ-01", "veh-arff-01": "XF-02", "veh-fuel-02": "LS-07", "veh-fme-03": "XJ-03", "veh-repel-04": "NQ-01" };

export function boundRecord(t: AirportTarget, data: Data): { rows: [string, string][]; href: string; label: string } | null {
  if (t.category === "vehicle") {
    const v = data.vehicles.find((x) => x.callSign === VEHICLE_CALL[t.id]);
    const d = v && data.terminals.find((x) => x.bind === v.id);
    return v
      ? { rows: [["台账车辆", `${v.callSign} · ${v.type}`], ["部门 / 终端", `${v.dept} · ${d?.no ?? "未绑定"}`], ["绑定方式", "按呼号 DEMO 绑定"]], href: "#/vehicles", label: "车辆管理" }
      : null;
  }
  if (t.category === "personnel") {
    const p = data.persons.find((x) => t.name.includes(x.name));
    const d = p && data.badges.find((x) => x.bind === p.id);
    return p
      ? { rows: [["台账人员", `${p.name} · ${p.position}`], ["工牌", d?.no ?? "未绑定"], ["台账状态", `${p.status} · 按姓名 DEMO 绑定`]], href: "#/personnel", label: "人员管理" }
      : null;
  }
  return null;
}
