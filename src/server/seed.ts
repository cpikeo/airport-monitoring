/* 演示初始数据（全部为 SIMULATED）。时间相对首次启动时刻生成。 */
import { ALERTS_SEED, type AlertItem } from "@/airport/data/mock";
import { PRESET_ROLES, type Data, type Device, type Person, type Plan, type Vehicle } from "@/domain/model";
import type { Actor, Job } from "@/domain/runway";
import { initialRunwayJobs } from "./runwaySeed";
import { hashPassword } from "./crypto";
import { catalogOf } from "./views";
import { shiftMinutes } from "./time";

const NAMES = ["刘洋", "杨帆", "陈维", "赵敏", "张超", "王磊", "李强", "周婷", "孙浩", "吴桐", "陈洁", "郑凯", "黄蕾", "林栋", "何静", "许明", "马俊", "高远"];
const IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 27, 36, 41, 56, 61, 62].map((n) => `EMP-${String(n).padStart(3, "0")}`);
const DEPTS = ["场务保障部", "机场公安分局", "安全监察部", "运行指挥中心", "信息技术部", "飞行区管理部"];
const POS = ["场务巡检员", "安保队员", "安全总监", "值班指挥员", "运维工程师", "飞行区管理员"];

export type Full = Data & { jobs: Job[]; creds: Record<string, unknown>[] };

export function seed(now: string): Record<string, object[]> {
  const persons: Person[] = NAMES.map((name, i) => ({
    id: IDS[i], name, empNo: `BS${1001 + i}`, phone: `1380875${String(2100 + i * 37).slice(-4)}`,
    dept: DEPTS[i % 6], position: POS[i % 6], status: "在职", note: "", created: shiftMinutes(now, -60 * 24 * (200 - i)),
  }));
  const fleet: [string, string, Vehicle["type"], string][] = [
    ["CAR-001", "XJ-01", "场务", "场务保障部"], ["CAR-012", "DG-02", "灯光", "场务保障部"], ["CAR-023", "XJ-03", "场务", "飞行区管理部"],
    ["CAR-031", "NQ-01", "场务", "场务保障部"], ["CAR-042", "XF-02", "消防", "安全监察部"], ["CAR-055", "LS-07", "临时", "飞行区管理部"],
  ];
  const vehicles: Vehicle[] = fleet.map(([id, callSign, type, dept], i) => ({
    id, callSign, type, dept, plate: `云M·${String(3201 + i * 17)}`, brand: ["江铃", "东风", "庆铃"][i % 3], model: ["场务巡检车", "工程车", "消防车"][i % 3], color: ["黄色", "白色", "红色"][i % 3], reviewPending: false, created: shiftMinutes(now, -60 * 24 * 90),
  }));
  const device = (prefix: string, i: number, name: string, bind: string | null): Device => ({
    no: `${prefix}-${20260 + i}`, name, model: prefix === "BD" ? "5G-A 定位工牌 G2" : "车载定位终端 T5",
    imei: `86${String(5000000000000 + i * 7919)}`, iccid: `898600${String(1000000000 + i * 131)}`, vendor: "演示厂商", note: "",
    enabled: i % 13 !== 11, online: i % 5 !== 4, battery: prefix === "BD" ? 34 + ((i * 17) % 66) : undefined, locating: i % 5 !== 4,
    lastOnline: shiftMinutes(now, i % 5 === 4 ? -600 : -(i % 4)), bind, boundAt: bind ? shiftMinutes(now, -60 * 24 * 30) : undefined, created: shiftMinutes(now, -60 * 24 * 120), createdBy: "系统管理员",
  });
  const badges = persons.map((p, i) => device("BD", i, `定位工牌 ${String(i + 1).padStart(2, "0")}`, i < 16 ? p.id : null));
  const terminals = vehicles.map((v, i) => device("VT", i, `${v.callSign} 车载终端`, i < 5 ? v.id : null));

  const plans: Plan[] = [
    { code: "PLAN-001", name: "场务日常巡检通行", category: "通用", timeType: "长期时段", dateFrom: "", dateTo: "", dailyStart: "06:00", dailyEnd: "22:00", allDay: false, purpose: "场务巡检与道面维护", note: "", rules: [{ type: "规定路径", name: "跑道西侧巡视路径", risk: "一般", deviation: 25, confirmSec: 8, note: "示意路径", points: [[99.16785, 25.0455], [99.1646, 25.0524], [99.1617, 25.0586]] }], state: "已发布", version: 1, created: shiftMinutes(now, -60 * 24 * 40), updated: shiftMinutes(now, -60 * 24 * 40) },
    { code: "PLAN-002", name: "机坪地服车辆通行", category: "车辆", timeType: "长期时段", dateFrom: "", dateTo: "", dailyStart: "00:00", dailyEnd: "23:59", allDay: true, purpose: "机坪保障", note: "", rules: [{ type: "自定义禁区", name: "机坪外侧禁入", risk: "严重", deviation: 10, confirmSec: 5, note: "示意区域", points: [[99.1672, 25.0525], [99.1686, 25.0525], [99.1686, 25.0540], [99.1672, 25.0540]] }], state: "草稿", version: 0, created: shiftMinutes(now, -60 * 24 * 3), updated: shiftMinutes(now, -60 * 24 * 3) },
  ];
  const grants = badges.slice(0, 6).map((b, i) => ({ id: `GR-${100 + i}`, kind: "badge" as const, no: b.no, mode: "方案授权" as const, planCode: "PLAN-001", planVersion: 1, areas: "跑道西侧巡视路径", start: shiftMinutes(now, -60 * 24), end: shiftMinutes(now, 60 * 24 * 90), by: "系统管理员", at: shiftMinutes(now, -60 * 24), sync: i === 5 ? ("同步失败" as const) : ("已同步" as const) }));
  grants.push(...terminals.slice(0, 3).map((t, i) => ({ id: `GR-${200 + i}`, kind: "terminal" as never, no: t.no, mode: "方案授权" as const, planCode: "PLAN-001", planVersion: 1, areas: "跑道西侧巡视路径", start: shiftMinutes(now, -60 * 24), end: shiftMinutes(now, 60 * 24 * 90), by: "系统管理员", at: shiftMinutes(now, -60 * 24), sync: "已同步" as const })));

  /* 告警：当日事件由样例按时间间隔平移到“现在”之前；另生成 29 天历史用于趋势 */
  const day = now.slice(0, 10);
  const RULE: Record<string, string> = { fence: "已有禁区侵入", anomaly: "定位异常", vehicle: "自定义禁区侵入" };
  const base = [...ALERTS_SEED].sort((a, b) => b.time.localeCompare(a.time));
  const alerts: AlertItem[] = base.map((a, i) => {
    let t = shiftMinutes(now, -(6 + i * 23));
    if (t.slice(0, 10) !== day) t = `${day}T00:${String(Math.max(0, 40 - i * 3)).padStart(2, "0")}`;
    const time = `${t.replace("T", " ")}:${a.time.slice(17)}`;
    return { ...a, id: `ALT-${day.replace(/-/g, "")}-${a.id.slice(-3)}`, time, rule: RULE[a.type] ?? "未授权进入管制区", owner: a.owner };
  });
  for (let d = 1; d < 30; d++) {
    for (let k = 0; k < 3 + ((d * 37 + ((d * d) % 11) * 5) % 9); k++) {
      const s = ALERTS_SEED[(d * 3 + k * 5) % ALERTS_SEED.length];
      const date = shiftMinutes(now, -d * 1440).slice(0, 10);
      const time = `${date} ${String(6 + ((d + k * 5) % 16)).padStart(2, "0")}:${String((d * 11 + k * 17) % 60).padStart(2, "0")}:00`;
      const wrong = (d + k) % 9 === 0;
      alerts.push({ ...s, id: `ALT-${date.replace(/-/g, "")}-${String(k + 1).padStart(3, "0")}`, time, status: wrong ? "误报" : "已关闭", closed: true, owner: "王磊", rule: RULE[s.type] ?? "未授权进入管制区", handledBy: "王磊", handledAt: time, falseReason: wrong ? "目标识别错误" : undefined });
    }
  }

  const users = [
    ["admin", "系统管理员", null, ["admin"], "Admin@2026", false],
    ["tower", "王磊", "EMP-006", ["tower"], "Demo@2026", false],
    ["apply", "刘洋", "EMP-001", ["runway-applicant", "patroller"], "Demo@2026", false],
    ["operator", "赵敏", "EMP-004", ["operator"], "Demo@2026", false],
    ["watch", "周婷", "EMP-008", ["monitor"], "Demo@2026", false],
    ["newuser", "张超", "EMP-005", ["runway-applicant"], "Init@2026", true],
  ] as const;

  const depts = [
    { code: "BSJC", name: "保山云瑞机场", parent: "", kind: "组织分组", leader: "陈维", phone: "0875-2160001", order: 1, enabled: true, note: "" },
    ...DEPTS.map((name, i) => ({ code: `D${i + 1}`, name, parent: "BSJC", kind: "部门", leader: NAMES[i], phone: `0875-21600${10 + i}`, order: i + 1, enabled: true, note: "" })),
  ];

  const year = Number(now.slice(0, 4));
  const holidays = (
    [["元旦", "01-01", "01-03"], ["劳动节", "05-01", "05-05"], ["国庆节", "10-01", "10-07"]] as const
  ).map(([name, f, t], i) => ({ id: `HD-${i + 1}`, name, year, type: "国家节假日", from: `${year}-${f}`, to: `${year}-${t}`, source: "历史迁移", state: "草稿", basis: "演示示例，须以正式放假通知为准", note: "", by: "系统管理员", at: now }));

  const data: Record<string, object[]> = {
    persons, vehicles, badges, terminals, plans, grants, alerts, depts, holidays,
    roles: PRESET_ROLES,
    users: users.map(([account, name, personId, roles]) => ({ account, name, type: personId ? "人员关联" : "系统用户", personId, phone: "13808750000", otpPhone: "13808750000", roles, extra: [], enabled: true, note: "演示账号", lastLogin: "", created: now })),
    creds: users.map(([account, , , , password, mustChange]) => ({ account, ...hashPassword(password), mustChange, expires: "" })),
    logs: [{ id: "LOG-0", time: now, module: "系统管理", action: "初始化演示数据", user: "系统", object: "全部集合", result: "成功", note: "SIMULATED" }],
    loginLogs: [], reviews: [], bindings: [], holidayVersions: [],
  };

  const owner: Actor = { id: "apply", account: "apply", person: "EMP-001", name: "刘洋", admin: false, rights: ["apply", "patrol", "view", "inspections"] };
  data.jobs = initialRunwayJobs(owner, catalogOf(data as never), now.slice(0, 16));
  return data;
}
