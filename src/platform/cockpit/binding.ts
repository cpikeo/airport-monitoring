/**
 * 三维模拟目标 → 后台台账记录的绑定（DEMO）。
 * 后台车辆 / 人员记录没有定位字段，三维目标也不带车牌，这里按车种与姓名做只读匹配，
 * 不写回任何业务数据。接入车载终端定位后，应以终端 SN 作为唯一键替换本表。
 */
import type { useApp } from "../store";
import type { AirportTarget } from "./types";

type Data = ReturnType<typeof useApp>["data"];

const VEHICLE_KIND: Record<string, string> = {
  "veh-patrol-01": "巡检车",
  "veh-arff-01": "消防车",
  "veh-fuel-02": "加油车",
  "veh-fme-03": "牵引车",
  "veh-repel-04": "特种车",
};

export function boundRecord(t: AirportTarget, data: Data): { rows: [string, string][]; href: string; label: string } | null {
  if (t.category === "vehicle") {
    const v = data.vehicles.find((x) => x.kind === VEHICLE_KIND[t.id]);
    return v
      ? {
          rows: [
            ["台账车辆", `${v.plate} · ${v.kind}`],
            ["驾驶员 / 终端", `${v.driver} · ${v.terminal}`],
            ["台账状态", `${v.status} · DEMO 绑定`],
          ],
          href: "#/vehicles",
          label: "车辆管理",
        }
      : null;
  }
  if (t.category === "personnel") {
    const p = data.persons.find((x) => t.name.includes(x.name));
    return p
      ? {
          rows: [
            ["台账人员", `${p.name} · ${p.position}`],
            ["工牌", p.badge],
            ["台账状态", `${p.status} · 按姓名 DEMO 绑定`],
          ],
          href: "#/personnel",
          label: "人员管理",
        }
      : null;
  }
  return null;
}
