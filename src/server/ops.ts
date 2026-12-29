/* 全部业务写操作。权限与状态转换在此强制；在 writeState 事务内执行，抛错即回滚。 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { PERMISSIONS, FALSE_REASONS, RULES, liveGrants, type Device, type Grant, type Me, type Person, type Plan, type User, type Vehicle } from "@/domain/model";
import { requireThat, supersede, transition, expire, type Command, type Job } from "@/domain/runway";
import type { AlertItem } from "@/airport/data/mock";
import type { State } from "./store";
import { hashPassword, initialPassword } from "./crypto";
import { actorOf, catalogOf, rightsOf } from "./views";
import { nowMinute, nowSecond, shiftMinutes } from "./time";

interface Ctx {
  s: State;
  me: Me;
  now: string;
  log: (module: string, action: string, object: string, note?: string) => void;
}
type Handler = (c: Ctx, a: any) => unknown;

const has = (c: Ctx, ...r: string[]) => r.some((x) => c.me.rights.includes(x));
const need = (c: Ctx, ...r: string[]) => requireThat(has(c, ...r), "没有该操作权限");
const stamp = () => nowSecond().replace("T", " ");
const nid = (list: any[], prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${list.length}`;
const find = <T = any>(list: T[], pred: (x: T) => boolean, msg = "记录不存在或已被删除"): T => {
  const x = list.find(pred);
  requireThat(x, msg);
  return x!;
};
const text = (v: unknown, label: string, required = true, max = 200): string => {
  const s = String(v ?? "").trim();
  requireThat(!required || s, `请填写${label}`);
  requireThat(s.length <= max, `${label}不能超过 ${max} 字`);
  return s;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], label: string): T => {
  requireThat(list.includes(v as T), `请选择${label}`);
  return v as T;
};
const phone = (v: unknown) => {
  const s = String(v ?? "").trim();
  requireThat(/^1\d{10}$/.test(s), "请输入 11 位手机号");
  return s;
};
const kickUser = (c: Ctx, account: string) => {
  c.s.sessions = c.s.sessions.filter((x) => x.account !== account);
};
const revokeAll = (c: Ctx, kind: Grant["kind"], no: string, reason: string) => {
  const live = liveGrants(c.s.grants as Grant[], kind, no, c.now);
  live.forEach((g) => Object.assign(g, { revokedAt: c.now, revokeReason: reason }));
  return live.length;
};
const devices = (c: Ctx, kind: Grant["kind"]) => (kind === "badge" ? c.s.badges : c.s.terminals) as Device[];
const DEV = { badge: { label: "工牌", module: "工牌", edit: "badge-edit" }, terminal: { label: "车载终端", module: "车载终端", edit: "terminal-edit" } } as const;
const devKind = (k: unknown) => oneOf(k, ["badge", "terminal"] as const, "设备类型");
const bindingLog = (c: Ctx, kind: Grant["kind"], no: string, target: string, action: "绑定" | "解绑") =>
  c.s.bindings.unshift({ id: nid(c.s.bindings, "BIND"), kind, no, target, action, at: c.now, by: c.me.name });

function unbind(c: Ctx, kind: Grant["kind"], d: Device, reason: string) {
  if (!d.bind) return;
  const target = kind === "badge" ? c.s.persons.find((p) => p.id === d.bind)?.name : c.s.vehicles.find((v) => v.id === d.bind)?.callSign;
  revokeAll(c, kind, d.no, reason);
  bindingLog(c, kind, d.no, target ?? d.bind, "解绑");
  d.bind = null;
  delete d.boundAt;
  delete d.tempName;
}

function createAccount(c: Ctx, person: Person, username: string) {
  requireThat(c.me.rights.includes("person-edit") || c.me.rights.includes("user-manage"), "没有开通账号权限");
  const account = text(username, "系统用户名", true, 30);
  requireThat(/^[a-zA-Z][\w.-]{2,}$/.test(account), "用户名须以字母开头，至少 3 位");
  requireThat(!c.s.users.some((u) => u.account === account), "系统用户名已存在");
  requireThat(!c.s.users.some((u) => u.personId === person.id && !u.deleted), "该人员已开通账号");
  const password = initialPassword();
  c.s.users.unshift({ account, name: person.name, type: "人员关联", personId: person.id, phone: person.phone, otpPhone: person.phone, roles: [], extra: [], enabled: true, note: "", lastLogin: "", created: c.now });
  c.s.creds = c.s.creds.filter((x) => x.account !== account);
  c.s.creds.push({ account, ...hashPassword(password), mustChange: true, expires: shiftMinutes(c.now, 1440) });
  c.log("用户", "开通账号", account, person.name);
  return { account, password };
}

/* 告警状态机：未处置（待核实/待复核 → 已确认 → 处置中）→ 已处置 / 误报；终态不可改 */
const NEXT: Record<string, string[]> = { 待核实: ["已确认", "处置中", "已关闭", "误报"], 待复核: ["已确认", "处置中", "已关闭", "误报"], 已确认: ["处置中", "已关闭", "误报"], 处置中: ["已关闭", "误报"] };

const OPS: Record<string, Handler> = {
  "alert.update": (c, a) => {
    need(c, "security-operator");
    const al = find<AlertItem>(c.s.alerts, (x) => x.id === a.id);
    requireThat(!al.closed, "该告警已闭环，不能再次处置");
    const status = a.status ?? al.status;
    requireThat(status === al.status || NEXT[al.status]?.includes(status), `不能从「${al.status}」变更为「${status}」`);
    let note = text(a.note, "处置说明", false);
    if (status === "误报") {
      al.falseReason = oneOf(a.falseReason, FALSE_REASONS, "误报原因");
      note = [al.falseReason, note].filter(Boolean).join("；");
    }
    al.status = status;
    al.owner = a.owner ? text(a.owner, "处理人员") : al.owner === "未分配" ? c.me.name : al.owner;
    al.closed = status === "已关闭" || status === "误报";
    if (al.closed) Object.assign(al, { handledBy: c.me.name, handledAt: stamp(), note });
    (al.history ??= []).push({ at: stamp(), text: `${status === "已关闭" ? "标记已处置" : status === "误报" ? "标记误报" : status}${note ? `：${note}` : ""}`, by: c.me.name });
    c.log("告警管理", status === "已关闭" ? "标记已处置" : status === "误报" ? "标记误报" : `告警${status}`, al.id, note);
  },
  "alert.report": (c, a) => {
    need(c, "security-operator");
    const day = c.now.slice(0, 10).replace(/-/g, "");
    const seq = c.s.alerts.filter((x) => x.id.includes(day)).length + 1;
    const id = `ALT-${day}-M${String(seq).padStart(2, "0")}`;
    const type = oneOf(a.type, ["person", "vehicle", "bird", "drone", "fod", "fence", "anomaly"], "告警类型");
    c.s.alerts.unshift({ id, title: text(a.title, "告警标题"), kind: type === "bird" || type === "drone" ? "air" : "ground", type, desc: text(a.desc, "告警概述"), target: text(a.target, "目标"), area: text(a.area, "区域"), time: stamp(), source: "人工上报", sourceCode: "MANUAL", risk: oneOf(a.risk, ["high", "mid", "low"], "风险"), status: "待核实", owner: "未分配", closed: false, pos: [400, 206], rule: oneOf(a.rule ?? RULES[0], RULES, "触发规则") });
    c.log("告警管理", "人工上报告警", id);
  },

  "device.save": (c, a) => {
    const kind = devKind(a.kind);
    need(c, DEV[kind].edit);
    const list = devices(c, kind);
    const v = a.value;
    const no = text(v.no, `${DEV[kind].label}编号`, true, 30);
    const fields = { name: text(v.name, `${DEV[kind].label}名称`), model: text(v.model, "设备型号", false), imei: text(v.imei, "IMEI", false), iccid: text(v.iccid, "物联网卡号", false), vendor: text(v.vendor, "生产厂商", false), note: text(v.note, "备注", false) };
    if (a.isNew) {
      requireThat(!list.some((d) => d.no === no), "编号已存在");
      list.unshift({ no, ...fields, enabled: v.enabled !== "停用", online: false, lastOnline: "", bind: null, created: c.now, createdBy: c.me.name });
    } else {
      Object.assign(find(list, (d) => d.no === no), fields, { updated: c.now });
    }
    c.log(DEV[kind].module, a.isNew ? "新增" : "编辑", no);
  },
  "device.delete": (c, a) => {
    const kind = devKind(a.kind);
    need(c, DEV[kind].edit);
    const d = find(devices(c, kind), (x) => x.no === a.no);
    requireThat(!d.bind, "请先解绑后再删除");
    requireThat(!liveGrants(c.s.grants as Grant[], kind, d.no, c.now).length, "存在未到期授权，请先撤销");
    c.s[kind === "badge" ? "badges" : "terminals"] = devices(c, kind).filter((x) => x.no !== d.no);
    c.log(DEV[kind].module, "删除", d.no);
  },
  "device.enable": (c, a) => {
    const kind = devKind(a.kind);
    need(c, DEV[kind].edit);
    const d = find(devices(c, kind), (x) => x.no === a.no);
    d.enabled = !!a.enabled;
    const n = d.enabled ? 0 : revokeAll(c, kind, d.no, "设备禁用");
    c.log(DEV[kind].module, d.enabled ? "启用" : "禁用", d.no, n ? `撤销授权 ${n} 条` : "");
    return { revoked: n };
  },
  "device.bind": (c, a) => {
    const kind = devKind(a.kind);
    need(c, DEV[kind].edit);
    const d = find(devices(c, kind), (x) => x.no === a.no);
    requireThat(!d.bind, "设备已绑定，请先解绑");
    let target = a.target as string;
    if (kind === "badge" && a.temp) {
      const name = text(a.temp.name, "临时人员姓名", true, 20);
      target = `TMP-${Date.now().toString(36).toUpperCase()}`;
      c.s.persons.push({ id: target, name, empNo: target, phone: phone(a.temp.phone), dept: "临时人员", position: "临时", status: "在职", note: "工牌绑定时录入", created: c.now });
    }
    const owner = kind === "badge" ? find(c.s.persons, (p) => p.id === target && p.status === "在职" && !p.deleted, "人员不可用") : find(c.s.vehicles, (v) => v.id === target && !v.deleted, "车辆不可用");
    requireThat(!devices(c, kind).some((x) => x.bind === target), "该对象已绑定其他设备");
    d.bind = target;
    d.boundAt = c.now;
    bindingLog(c, kind, d.no, (owner as any).name ?? (owner as any).callSign, "绑定");
    c.log(DEV[kind].module, "绑定", d.no, (owner as any).name ?? (owner as any).callSign);
  },
  "device.unbind": (c, a) => {
    const kind = devKind(a.kind);
    need(c, DEV[kind].edit);
    const d = find(devices(c, kind), (x) => x.no === a.no);
    requireThat(d.bind, "设备未绑定");
    unbind(c, kind, d, "解除绑定");
    c.log(DEV[kind].module, "解绑", d.no);
  },
  "device.grant": (c, a) => {
    const kind = devKind(a.kind);
    const temp = a.mode === "临时授权";
    need(c, `${kind}-grant-${temp ? "temp" : "plan"}`);
    const d = find(devices(c, kind), (x) => x.no === a.no);
    requireThat(d.enabled, "设备已禁用");
    requireThat(d.bind, "请先绑定后再授权");
    requireThat(!liveGrants(c.s.grants as Grant[], kind, d.no, c.now).length, "已有未到期授权，请先撤销");
    const g: Grant = { id: nid(c.s.grants, "GR"), kind, no: d.no, mode: temp ? "临时授权" : "方案授权", areas: "", start: c.now, end: "", by: c.me.name, at: c.now, sync: "已同步" };
    if (temp) {
      const m = Number(a.minutes);
      requireThat(Number.isInteger(m) && m >= 5 && m <= 60 && m % 5 === 0, "临时授权时长为 5–60 分钟，步长 5");
      g.end = shiftMinutes(c.now, m);
      g.areas = text(a.areas || "跑道禁区", "授权区域");
    } else {
      const plan = find<Plan>(c.s.plans, (p) => p.code === a.planCode && p.state === "已发布", "请选择已发布的授权方案");
      requireThat(plan.category === "通用" || plan.category === (kind === "badge" ? "人员" : "车辆"), "方案分类与设备不匹配");
      g.planCode = plan.code;
      g.planVersion = plan.version;
      g.areas = plan.rules.map((r) => r.name).join("、");
      if (plan.timeType === "指定日期时段") {
        g.start = `${plan.dateFrom}T${plan.allDay ? "00:00" : plan.dailyStart}`;
        g.end = `${plan.dateTo}T${plan.allDay ? "23:59" : plan.dailyEnd}`;
        requireThat(g.end > c.now, "方案时段已结束");
      } else g.end = shiftMinutes(c.now, 60 * 24 * 365);
    }
    c.s.grants.unshift(g);
    c.log(DEV[kind].module, g.mode, d.no, `${g.start} 至 ${g.end}`);
  },
  "device.revoke": (c, a) => {
    const g = find<Grant>(c.s.grants, (x) => x.id === a.id);
    need(c, `${g.kind}-grant-plan`, `${g.kind}-grant-temp`);
    requireThat(!g.revokedAt && c.now < g.end, "授权已结束或已撤销");
    Object.assign(g, { revokedAt: c.now, revokeReason: text(a.reason, "撤销原因", false) });
    c.log(DEV[g.kind].module, "撤销授权", g.no, g.revokeReason);
  },
  "device.resync": (c, a) => {
    const g = find<Grant>(c.s.grants, (x) => x.id === a.id);
    need(c, `${g.kind}-grant-plan`, `${g.kind}-grant-temp`);
    requireThat(g.sync === "同步失败", "无需重试");
    g.sync = "已同步";
    c.log(DEV[g.kind].module, "重试同步", g.no, "模拟适配器");
  },

  "vehicle.save": (c, a) => {
    need(c, "vehicle-edit");
    const v = a.value;
    const fields = { callSign: text(v.callSign, "车辆呼号", true, 20), type: oneOf(v.type, ["场务", "灯光", "消防", "临时"] as const, "车辆类型"), dept: text(v.dept, "所属部门"), plate: text(v.plate, "车牌号", false), brand: text(v.brand, "品牌", false), model: text(v.model, "型号", false), color: text(v.color, "颜色", false) };
    requireThat(!c.s.vehicles.some((x) => !x.deleted && x.callSign === fields.callSign && x.id !== v.id), "车辆呼号已存在");
    if (a.isNew) {
      c.s.vehicles.unshift({ id: nid(c.s.vehicles, "CAR"), ...fields, reviewPending: false, created: c.now });
    } else {
      const old = find<Vehicle>(c.s.vehicles, (x) => x.id === v.id);
      const changed = (["callSign", "type", "dept"] as const).filter((k) => old[k] !== fields[k]);
      const t = (c.s.terminals as Device[]).find((x) => x.bind === old.id);
      const live = t ? liveGrants(c.s.grants as Grant[], "terminal", t.no, c.now).length : 0;
      if (changed.length && live) {
        old.reviewPending = true;
        c.s.reviews.unshift({ id: nid(c.s.reviews, "RV"), vehicleId: old.id, at: c.now, change: changed.map((k) => `${old[k]} → ${fields[k]}`).join("；"), terminal: t!.no, affected: live, status: "待复核" });
      }
      Object.assign(old, fields);
    }
    c.log("车辆", a.isNew ? "新增" : "编辑", fields.callSign);
  },
  "vehicle.delete": (c, a) => {
    need(c, "vehicle-edit");
    const v = find(c.s.vehicles, (x) => x.id === a.id);
    const t = (c.s.terminals as Device[]).find((x) => x.bind === v.id);
    requireThat(!t, `车辆已绑定终端 ${t?.no}，请先解绑`);
    requireThat(!(c.s.terminals as Device[]).some((d) => d.bind === v.id && liveGrants(c.s.grants as Grant[], "terminal", d.no, c.now).length), "存在未到期授权");
    v.deleted = true;
    c.log("车辆", "删除", v.callSign);
  },
  "vehicle.review": (c, a) => {
    need(c, "vehicle-review");
    const r = find(c.s.reviews, (x) => x.id === a.id && x.status === "待复核", "复核记录不存在或已处理");
    const result = oneOf(a.result, ["保留有效授权", "撤销有效授权", "重新授权", "无需调整"] as const, "复核结果");
    const note = text(a.note, "复核说明");
    const revoked = result === "撤销有效授权" || result === "重新授权" ? revokeAll(c, "terminal", r.terminal, `权限复核：${result}`) : 0;
    Object.assign(r, { status: "已复核", result, note, revoked, by: c.me.name, reviewedAt: c.now });
    const v = find(c.s.vehicles, (x) => x.id === r.vehicleId);
    v.reviewPending = c.s.reviews.some((x) => x.vehicleId === v.id && x.status === "待复核");
    c.log("车辆", "准入权限复核", v.callSign, result);
  },

  "person.save": (c, a) => {
    need(c, "person-edit");
    const v = a.value;
    const fields = { name: text(v.name, "姓名", true, 20), empNo: text(v.empNo, "工号", true, 20), phone: phone(v.phone), dept: text(v.dept, "所属部门"), position: text(v.position, "岗位"), note: text(v.note, "备注", false) };
    requireThat(!c.s.persons.some((p) => !p.deleted && p.empNo === fields.empNo && p.id !== v.id), "工号已存在");
    if (a.isNew) {
      const person: Person = { id: nid(c.s.persons, "EMP"), ...fields, status: "在职", created: c.now };
      c.s.persons.unshift(person);
      c.log("人员", "新增", person.name);
      return v.account ? createAccount(c, person, v.account) : undefined;
    }
    const p = find(c.s.persons, (x) => x.id === v.id);
    const moved = p.dept !== fields.dept || p.position !== fields.position;
    Object.assign(p, fields);
    c.log("人员", "编辑", p.name, moved ? "部门或岗位变更，请复核授权" : "");
    return moved ? { notice: "部门或岗位已变更，请复核该人员的准入授权" } : undefined;
  },
  "person.account": (c, a) => createAccount(c, find(c.s.persons, (x) => x.id === a.id && x.status === "在职"), a.account),
  "person.leave": (c, a) => {
    need(c, "person-edit");
    const p = find(c.s.persons, (x) => x.id === a.id);
    requireThat(p.status === "在职", "该人员已离职");
    requireThat(c.me.personId !== p.id, "不能办理本人离职");
    p.status = "离职";
    (c.s.badges as Device[]).filter((b) => b.bind === p.id).forEach((b) => unbind(c, "badge", b, "人员离职"));
    c.s.users.filter((u) => u.personId === p.id).forEach((u) => {
      u.enabled = false;
      kickUser(c, u.account);
    });
    c.log("人员", "办理离职", p.name, "解绑工牌、撤销授权、禁用账号");
  },
  "person.restore": (c, a) => {
    need(c, "person-edit");
    const p = find(c.s.persons, (x) => x.id === a.id);
    p.status = "在职";
    c.log("人员", "恢复在职", p.name);
  },
  "person.delete": (c, a) => {
    need(c, "person-edit");
    const p = find(c.s.persons, (x) => x.id === a.id);
    requireThat(!(c.s.badges as Device[]).some((b) => b.bind === p.id), "请先解绑工牌或办理离职");
    requireThat(!c.s.users.some((u) => u.personId === p.id && u.enabled), "请先禁用关联账号");
    p.deleted = true;
    c.log("人员", "删除", p.name, "历史记录保留");
  },

  "user.save": (c, a) => {
    need(c, "user-manage");
    const v = a.value;
    const roles = (v.roles as string[]).filter((r) => c.s.roles.some((x) => x.code === r));
    const personId = v.personId || null;
    const fields = { name: text(v.name, "用户姓名", true, 20), phone: phone(v.phone), otpPhone: phone(v.otpPhone || v.phone), roles, personId, type: personId ? "人员关联" : "系统用户", note: text(v.note, "账号备注", false) };
    if (a.isNew) {
      const account = text(v.account, "系统用户名", true, 30);
      requireThat(/^[a-zA-Z][\w.-]{2,}$/.test(account), "用户名须以字母开头，至少 3 位");
      requireThat(!c.s.users.some((u) => u.account === account), "系统用户名已存在");
      const password = initialPassword();
      c.s.users.unshift({ account, ...fields, extra: [], enabled: true, lastLogin: "", created: c.now });
      c.s.creds.push({ account, ...hashPassword(password), mustChange: true, expires: shiftMinutes(c.now, 1440) });
      c.log("用户", "新增", account);
      return { account, password };
    }
    const u = find<User>(c.s.users, (x) => x.account === v.account);
    requireThat(u.account !== "admin" || roles.includes("admin"), "内置管理员必须保留管理员角色");
    const relink = u.personId !== personId || [...u.roles].sort().join() !== [...roles].sort().join();
    Object.assign(u, fields);
    if (relink && u.account !== c.me.account) kickUser(c, u.account);
    c.log("用户", "编辑", u.account, relink ? "角色或关联人员变更，现有会话已结束" : "");
  },
  "user.reset": (c, a) => {
    need(c, "user-manage");
    const u = find<User>(c.s.users, (x) => x.account === a.account);
    requireThat(u.account !== c.me.account, "不能在此重置本人密码");
    const password = initialPassword();
    c.s.creds = c.s.creds.filter((x) => x.account !== u.account);
    c.s.creds.push({ account: u.account, ...hashPassword(password), mustChange: true, expires: shiftMinutes(c.now, 1440) });
    kickUser(c, u.account);
    c.log("用户", "重置密码", u.account);
    return { account: u.account, password };
  },
  "user.kick": (c, a) => {
    need(c, "user-manage");
    requireThat(a.account !== c.me.account, "请使用退出登录结束本人会话");
    kickUser(c, a.account);
    c.log("用户", "撤销会话", a.account);
  },
  "user.enable": (c, a) => {
    need(c, "user-manage");
    const u = find<User>(c.s.users, (x) => x.account === a.account);
    requireThat(u.account !== "admin" && u.account !== c.me.account, "不能禁用内置管理员或本人账号");
    u.enabled = !!a.enabled;
    if (!u.enabled) kickUser(c, u.account);
    c.log("用户", u.enabled ? "启用账号" : "禁用账号", u.account);
  },
  "user.delete": (c, a) => {
    need(c, "user-manage");
    const u = find<User>(c.s.users, (x) => x.account === a.account);
    requireThat(!u.enabled, "仅已禁用账号可删除");
    c.s.users = c.s.users.filter((x) => x.account !== u.account);
    c.s.creds = c.s.creds.filter((x) => x.account !== u.account);
    kickUser(c, u.account);
    c.log("用户", "删除账号", u.account);
  },
  "user.direct": (c, a) => {
    requireThat(c.me.admin, "仅内置管理员可设置跑道业务权限");
    const u = find<User>(c.s.users, (x) => x.account === a.account);
    u.extra = (u.extra ?? []).filter((x) => x !== "runway-direct");
    if (a.on) u.extra.push("runway-direct");
    c.log("跑道进出管理", a.on ? "授予直接申请" : "收回直接申请", u.account);
  },

  "dept.save": (c, a) => {
    need(c, "department-edit");
    const v = a.value;
    const fields = { name: text(v.name, "部门名称", true, 30), parent: v.parent || "", kind: oneOf(v.kind, ["部门", "组织分组"] as const, "节点类型"), leader: text(v.leader, "负责人", false), phone: text(v.phone, "联系电话", false), order: Math.max(0, Number(v.order) || 0), note: text(v.note, "备注", false) };
    const code = text(v.code, "部门编码", true, 20);
    if (a.isNew) {
      requireThat(!c.s.depts.some((d) => d.code === code), "部门编码已存在");
      c.s.depts.push({ code, ...fields, enabled: true });
    } else {
      const d = find(c.s.depts, (x) => x.code === code);
      for (let p = fields.parent; p; p = c.s.depts.find((x) => x.code === p)?.parent ?? "") requireThat(p !== code, "上级部门不能是自身或下级");
      if (d.name !== fields.name) {
        c.s.persons.filter((p) => p.dept === d.name).forEach((p) => (p.dept = fields.name));
        c.s.vehicles.filter((p) => p.dept === d.name).forEach((p) => (p.dept = fields.name));
      }
      Object.assign(d, fields);
    }
    c.log("部门", a.isNew ? "新增" : "编辑", fields.name);
  },
  "dept.enable": (c, a) => {
    need(c, "department-edit");
    const d = find(c.s.depts, (x) => x.code === a.code);
    if (a.enabled) requireThat(!d.parent || c.s.depts.find((x) => x.code === d.parent)?.enabled, "请先启用上级部门");
    const set = (code: string) => {
      find(c.s.depts, (x) => x.code === code).enabled = !!a.enabled;
      if (!a.enabled) c.s.depts.filter((x) => x.parent === code).forEach((x) => set(x.code));
    };
    set(d.code);
    c.log("部门", a.enabled ? "启用" : "停用", d.name);
  },
  "dept.delete": (c, a) => {
    need(c, "department-edit");
    const d = find(c.s.depts, (x) => x.code === a.code);
    requireThat(!c.s.depts.some((x) => x.parent === d.code), "存在子部门，不能删除");
    requireThat(!c.s.persons.some((p) => !p.deleted && p.dept === d.name), "存在关联人员，不能删除");
    requireThat(!c.s.vehicles.some((p) => !p.deleted && p.dept === d.name), "存在关联车辆，不能删除");
    c.s.depts = c.s.depts.filter((x) => x.code !== d.code);
    c.log("部门", "删除", d.name);
  },

  "role.save": (c, a) => {
    need(c, "role-manage");
    const v = a.value;
    const code = text(v.code, "角色编码", true, 30);
    const fields = { name: text(v.name, "角色名称", true, 30), order: Number(v.order) || 99, note: text(v.note, "角色说明", false) };
    const rights = (v.rights as string[] | undefined)?.filter((r) => PERMISSIONS.some((p) => p.code === r && !p.adminOnly));
    if (a.isNew) {
      requireThat(!c.s.roles.some((r) => r.code === code), "角色编码已存在");
      c.s.roles.push({ code, ...fields, rights: rights ?? [], preset: false, enabled: true });
    } else {
      const r = find(c.s.roles, (x) => x.code === code);
      Object.assign(r, fields);
      if (rights && code !== "admin" && [...r.rights].sort().join() !== [...rights].sort().join()) {
        r.rights = rights;
        c.s.users.filter((u) => u.roles.includes(code) && u.account !== c.me.account).forEach((u) => kickUser(c, u.account));
      }
    }
    c.log("角色", a.isNew ? "新增" : "编辑", fields.name);
  },
  "role.enable": (c, a) => {
    need(c, "role-manage");
    const r = find(c.s.roles, (x) => x.code === a.code);
    requireThat(r.code !== "admin", "系统管理员角色不可停用");
    r.enabled = !!a.enabled;
    c.s.users.filter((u) => u.roles.includes(r.code) && u.account !== c.me.account).forEach((u) => kickUser(c, u.account));
    c.log("角色", r.enabled ? "启用" : "停用", r.name);
  },
  "role.delete": (c, a) => {
    need(c, "role-manage");
    const r = find(c.s.roles, (x) => x.code === a.code);
    requireThat(!r.preset, "预置角色不可删除");
    requireThat(!c.s.users.some((u) => u.roles.includes(r.code)), "仍有账号关联该角色");
    c.s.roles = c.s.roles.filter((x) => x.code !== r.code);
    c.log("角色", "删除", r.name);
  },
  "permission.assign": (c, a) => {
    need(c, "permission-assign");
    const perm = find(PERMISSIONS, (p) => p.code === a.code, "权限不存在");
    requireThat(!perm.adminOnly, "系统管理员专属权限不可分配");
    for (const r of c.s.roles) {
      if (r.code === "admin") continue;
      const on = (a.roles as string[]).includes(r.code);
      if (r.rights.includes(perm.code) === on) continue;
      r.rights = on ? [...r.rights, perm.code] : r.rights.filter((x: string) => x !== perm.code);
      c.s.users.filter((u) => u.roles.includes(r.code) && u.account !== c.me.account).forEach((u) => kickUser(c, u.account));
      c.log("权限", on ? "分配权限" : "移除权限", `${r.name} · ${perm.name}`);
    }
  },

  "plan.save": (c, a) => {
    need(c, "plan-edit");
    const v = a.value as Plan;
    const timeType = oneOf(v.timeType, ["指定日期时段", "长期时段"] as const, "时间规则");
    const fields = { name: text(v.name, "方案名称", true, 40), category: oneOf(v.category, ["人员", "车辆", "通用"] as const, "分类"), timeType, dateFrom: v.dateFrom, dateTo: v.dateTo, dailyStart: v.dailyStart, dailyEnd: v.dailyEnd, allDay: !!v.allDay, purpose: text(v.purpose, "用途", false), note: text(v.note, "备注", false), updated: c.now };
    if (timeType === "指定日期时段") requireThat(fields.dateFrom && fields.dateTo >= fields.dateFrom, "请选择有效授权日期");
    requireThat(fields.allDay || fields.dailyEnd > fields.dailyStart, "每日结束时间须晚于开始时间");
    const rules = (v.rules ?? []).map((r) => {
      requireThat(Array.isArray(r.points) && r.points.length >= (r.type === "规定路径" ? 2 : 3), `空间规则「${r.name}」顶点不足`);
      requireThat(r.points.every((p) => p.length === 2 && p.every(Number.isFinite)), "空间坐标无效");
      return { type: oneOf(r.type, ["已有禁区", "自定义禁区", "规定路径"] as const, "规则类型"), name: text(r.name, "规则名称", true, 30), risk: oneOf(r.risk, ["一般", "严重"] as const, "风险等级"), deviation: Math.max(0, Number(r.deviation) || 0), confirmSec: Math.max(0, Number(r.confirmSec) || 0), note: text(r.note, "规则说明", false), points: r.points };
    });
    if (!v.code) {
      const n = Math.max(0, ...c.s.plans.map((p) => Number(p.code.slice(5)) || 0)) + 1;
      c.s.plans.unshift({ code: `PLAN-${String(n).padStart(3, "0")}`, ...fields, rules, state: "草稿", version: 0, created: c.now });
    } else Object.assign(find(c.s.plans, (p) => p.code === v.code), fields, { rules, state: "草稿" });
    c.log("授权方案", v.code ? "保存草稿" : "新增", fields.name);
  },
  "plan.publish": (c, a) => {
    need(c, "plan-publish");
    const p = find<Plan>(c.s.plans, (x) => x.code === a.code);
    requireThat(p.state !== "已发布", "当前版本已发布");
    requireThat(p.rules.length, "请至少配置一条空间规则");
    p.version += 1;
    p.state = "已发布";
    p.updated = c.now;
    c.log("授权方案", "发布", p.name, `V${p.version}，既有授权沿用原版本`);
  },
  "plan.state": (c, a) => {
    need(c, "plan-change");
    const p = find<Plan>(c.s.plans, (x) => x.code === a.code);
    if (a.enabled) requireThat(p.state === "停用" && p.version > 0, "仅停用的已发布方案可启用");
    else requireThat(p.state === "已发布", "仅已发布方案可停用");
    p.state = a.enabled ? "已发布" : "停用";
    c.log("授权方案", a.enabled ? "启用" : "停用", p.name);
  },
  "plan.delete": (c, a) => {
    need(c, "plan-change");
    const p = find<Plan>(c.s.plans, (x) => x.code === a.code);
    requireThat(!(c.s.grants as Grant[]).some((g) => g.planCode === p.code && !g.revokedAt && c.now < g.end), "存在未结束授权，不可删除");
    c.s.plans = c.s.plans.filter((x) => x.code !== p.code);
    c.log("授权方案", "删除", p.name);
  },

  "holiday.save": (c, a) => {
    need(c, "holiday-edit");
    const list = Array.isArray(a.rows) ? a.rows : [a.value];
    requireThat(list.length && list.length <= 100, "导入条数须为 1–100");
    list.forEach((v: any, i: number) => {
      const row = list.length > 1 ? `第 ${i + 1} 行：` : "";
      const fields = { name: text(v.name, `${row}配置名称`, true, 30), type: oneOf(v.type, ["国家节假日", "调休补班", "机场自定义"] as const, `${row}日期类型`), source: oneOf(v.source, ["正式放假通知", "机场内部安排", "历史迁移"] as const, `${row}数据来源`), from: v.from, to: v.to || v.from, basis: text(v.basis, "配置依据", false), note: text(v.note, "备注", false), state: "草稿", by: c.me.name, at: c.now };
      requireThat(/^\d{4}-\d{2}-\d{2}$/.test(fields.from) && /^\d{4}-\d{2}-\d{2}$/.test(fields.to) && fields.to >= fields.from, `${row}日期范围无效`);
      requireThat(!c.s.holidays.some((h) => h.id !== v.id && h.from <= fields.to && h.to >= fields.from), `${row}与已有特殊日期重叠`);
      const year = Number(fields.from.slice(0, 4));
      if (v.id) Object.assign(find(c.s.holidays, (h) => h.id === v.id), fields, { year });
      else c.s.holidays.unshift({ id: nid(c.s.holidays, "HD"), year, ...fields });
    });
    c.log("节假日", list.length > 1 ? "批量导入" : "保存特殊日期", list[0].name);
  },
  "holiday.delete": (c, a) => {
    need(c, "holiday-edit");
    const h = find(c.s.holidays, (x) => x.id === a.id);
    const reason = text(a.reason, "删除原因");
    c.s.holidays = c.s.holidays.filter((x) => x.id !== h.id);
    c.log("节假日", "删除特殊日期", h.name, reason);
  },
  "holiday.publish": (c, a) => {
    need(c, "holiday-publish");
    const year = Number(a.year);
    const items = c.s.holidays.filter((h) => h.year === year);
    requireThat(items.length, "该年度没有配置");
    requireThat(items.some((h) => h.state === "草稿") || c.s.holidayVersions.length === 0, "没有待发布的变更");
    items.forEach((h) => (h.state = "已发布"));
    const version = c.s.holidayVersions.filter((v) => v.year === year).length + 1;
    c.s.holidayVersions.unshift({ id: `HV-${year}-${version}`, year, version, state: "已发布", by: c.me.name, at: c.now, note: text(a.note, "发布说明"), items: structuredClone(items) });
    c.log("节假日", "发布年度日历", `${year} V${version}`);
  },
  "holiday.restore": (c, a) => {
    need(c, "holiday-edit");
    const v = find(c.s.holidayVersions, (x) => x.id === a.id);
    c.s.holidays = [...c.s.holidays.filter((h) => h.year !== v.year), ...v.items.map((h: any) => ({ ...h, state: "草稿", at: c.now }))];
    c.log("节假日", "恢复为草稿", `${v.year} V${v.version}`);
  },

  "log.export": (c, a) => {
    need(c, "system-log-viewer");
    c.log("系统日志", "导出筛选结果", `${Number(a.count) || 0} 条`);
  },

  "runway.command": (c, a) => {
    const cmd = a.cmd as Command;
    requireThat(cmd?.key && cmd.form, "请求不完整");
    const done = c.s.keys.find((k) => k.id === cmd.key);
    if (done) return { id: done.job };
    const jobs = c.s.jobs as Job[];
    const at = nowMinute();
    jobs.forEach((j) => expire(j, at));
    const user = find<User>(c.s.users, (u) => u.account === c.me.account);
    const actor = actorOf({ ...c.me, rights: rightsOf(user, c.s.roles) });
    const original = jobs.find((j) => j.id === cmd.id);
    const result = transition(jobs, actor, catalogOf(c.s as never), cmd, at);
    if (result.retryOf && original && result.id !== original.id) {
      jobs[jobs.indexOf(original)] = supersede(original, result, actor, at);
      jobs.unshift(result);
    } else if (original) jobs[jobs.indexOf(original)] = result;
    else jobs.unshift(result);
    c.s.keys.push({ id: cmd.key, job: result.id });
    const label = result.history[result.history.length - 1]?.label ?? cmd.action;
    c.log(result.patrol ? "场务巡检管理" : "跑道进出管理", label, `${result.unit || "巡检准备"} ${result.reason}`.trim(), result.state);
    return { id: result.id };
  },
};

export function runOp(s: State, me: Me, op: string, args: unknown) {
  const handler = OPS[op];
  requireThat(handler, "无效操作");
  const c: Ctx = {
    s, me, now: nowMinute(),
    log: (module, action, object, note = "") => s.logs.unshift({ id: nid(s.logs, "LOG"), time: nowMinute(), module, action, user: me.name, object, result: "成功", note }),
  };
  return handler(c, args ?? {});
}
