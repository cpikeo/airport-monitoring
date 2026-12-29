/* 由存储状态派生：权限集合、跑道目录、按权限裁剪的快照 */
import { PERMISSIONS, type Data, type Device, type Grant, type Me, type Person, type Role, type User, type Vehicle } from "@/domain/model";
import { busyState, canRead, expire, latestRunwayReport, locked, permitSnapshot, boundDevices, type Actor, type Board, type Catalog, type Job, type Right } from "@/domain/runway";
import type { State } from "./store";
import { nowMinute } from "./time";

export function rightsOf(user: User, roles: Role[]): string[] {
  const set = new Set<string>(user.extra ?? []);
  for (const code of user.roles) {
    const role = roles.find((x) => x.code === code && x.enabled);
    role?.rights.forEach((x) => set.add(x));
  }
  const add = (c: string) => PERMISSIONS.find((p) => p.code === c)?.implies?.forEach((i) => set.add(i));
  [...set].forEach(add);
  return [...set];
}
export const meOf = (user: User, roles: Role[]): Me => ({
  account: user.account, name: user.name, roles: user.roles, personId: user.personId, phone: user.phone,
  rights: rightsOf(user, roles), admin: user.roles.includes("admin"),
});
export const actorOf = (me: Me): Actor => ({
  id: me.account, account: me.account, name: me.name, person: me.personId ?? me.account, admin: me.admin,
  rights: me.rights.filter((r) => r.startsWith("runway-")).map((r) => r.slice(7) as Right),
});
export function catalogOf(s: Pick<Data, "persons" | "badges" | "vehicles" | "terminals">): Catalog {
  const bound = (list: Device[], id: string) => list.find((d) => d.bind === id)?.no;
  return {
    people: (s.persons as (Person & { deleted?: boolean })[]).filter((p) => p.status === "在职" && !p.deleted).map((p) => ({ id: p.id, name: p.name, unit: p.dept, device: bound(s.badges, p.id) })),
    vehicles: (s.vehicles as (Vehicle & { deleted?: boolean })[]).filter((v) => !v.deleted).map((v) => ({ id: v.id, name: v.callSign, unit: v.dept, device: bound(s.terminals, v.id) })),
  };
}

export function boardOf(s: State, me: Me): Board {
  const now = nowMinute();
  const jobs = structuredClone(s.jobs as Job[]);
  jobs.forEach((j) => expire(j, now));
  const u = actorOf(me);
  const lock = jobs.find(locked);
  const catalog = catalogOf(s as unknown as Data);
  const seesStatus = u.rights.includes("status") || me.rights.includes("monitor-viewer");
  const readable = jobs.filter((j) => canRead(j, u)).sort((a, b) => b.updated.localeCompare(a.updated));
  return {
    ...catalog,
    actor: u,
    jobs: readable,
    lock: lock && (seesStatus || canRead(lock, u)) ? lock : undefined,
    busy: busyState(lock, now),
    now,
    grants: [],
    permit: permitSnapshot(lock, catalog, now),
    boundDevices: lock ? boundDevices(lock, catalog) : [],
    runwayReport: latestRunwayReport(jobs),
  };
}

/** 设备绑定与授权的快照口径：只下发权限范围内的集合 */
export function snapshotData(s: State, me: Me): Data {
  const has = (...r: string[]) => r.some((x) => me.rights.includes(x));
  const pick = <T,>(ok: boolean, v: T[]) => (ok ? v : []);
  const alive = (list: { deleted?: boolean }[]) => list.filter((x) => !x.deleted);
  const badge = has("badge-viewer", "monitor-viewer");
  const term = has("terminal-viewer", "monitor-viewer", "vehicle-viewer");
  return {
    alerts: pick(has("alarm-viewer", "monitor-viewer"), s.alerts).sort((a, b) => b.time.localeCompare(a.time)),
    persons: pick(has("person-viewer", "badge-viewer", "user-viewer", "department-viewer", "monitor-viewer"), alive(s.persons) as Person[]),
    badges: pick(badge || has("person-viewer"), s.badges),
    terminals: pick(term, s.terminals),
    vehicles: pick(has("vehicle-viewer", "terminal-viewer", "department-viewer", "monitor-viewer"), alive(s.vehicles) as Vehicle[]),
    reviews: pick(has("vehicle-viewer"), s.reviews),
    grants: pick(badge || term || has("plan-viewer"), s.grants as Grant[]),
    bindings: pick(badge || term, s.bindings),
    plans: pick(has("plan-viewer", "badge-grant-plan", "terminal-grant-plan", "monitor-viewer"), s.plans),
    users: pick(has("user-viewer"), s.users),
    roles: pick(has("role-viewer", "permission-viewer", "user-viewer"), [...s.roles].sort((a, b) => a.order - b.order)),
    depts: pick(has("department-viewer", "person-viewer", "vehicle-viewer", "user-viewer"), s.depts),
    logs: pick(has("system-log-viewer"), s.logs.slice(0, 400)),
    loginLogs: pick(has("system-log-viewer", "user-viewer"), s.loginLogs.slice(0, 200)),
    holidays: pick(has("holiday-view"), s.holidays),
    holidayVersions: pick(has("holiday-view"), s.holidayVersions),
  };
}
