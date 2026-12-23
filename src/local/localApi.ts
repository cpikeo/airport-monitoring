/**
 * 浏览器端本地数据服务（替代原 Next.js + PostgreSQL 的 /api/*）。
 *
 * 接口形状与原服务端完全一致，业务页面与 AirportStore 无需改动：
 *   GET  /api/state        → 快照（含按权限脱敏）
 *   POST /api/state        → 写入变更，仍经过同一套 guard（权限 / 状态机 / 审计链 / 关联完整性）
 *   POST /api/session      → 切换演示账号
 *   POST /api/state/reset  → 重置演示数据（仅系统管理员）
 * 数据持久化在 localStorage；不可用时退化为内存。
 */
import { INITIAL_AIRPORT_STATE } from "@/airport/services/mockData";
import { getUserEffectivePermissions } from "@/airport/services/domainLogic";
import type { AuthorizationScheme, Role, SystemLogEntry, SystemUser } from "@/airport/types/domain";
import {
  COLLECTION_KEYS,
  checkIntegrity,
  evaluateChanges,
  redactState,
  type Actor,
  type ChangeSet,
  type CollectionKey,
  type Row,
} from "./guard";

type Collections = Record<CollectionKey, Row[]>;
interface Db {
  schema: number;
  version: number;
  userId: string;
  collections: Collections;
}

const STORAGE_KEY = "airport-monitoring-db";
const SCHEMA = 1;
const DEFAULT_DEMO_USER = "usr-01";
const AIRPORT_TZ = "Asia/Shanghai";

let memory: Db | null = null;

function seed(): Db {
  const collections = Object.fromEntries(
    COLLECTION_KEYS.map((k) => [k, structuredClone(INITIAL_AIRPORT_STATE[k] as unknown as Row[])]),
  ) as Collections;
  return { schema: SCHEMA, version: 1, userId: DEFAULT_DEMO_USER, collections };
}

function load(): Db {
  if (memory) return memory;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Db;
      if (parsed.schema === SCHEMA && parsed.collections) {
        memory = parsed;
        return memory;
      }
    }
  } catch {
    /* ignore */
  }
  memory = seed();
  persist();
  return memory;
}

function persist() {
  if (!memory) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    /* 存储不可用：退化为内存 */
  }
}

function airportNow() {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: AIRPORT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  return { date: parts.slice(0, 10), minute: parts.slice(0, 16) };
}

function ts(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 新增实体置于集合最前，已有实体原位更新 */
function applyChanges(changes: ChangeSet): number {
  const db = load();
  for (const key of COLLECTION_KEYS) {
    const deletes = new Set(changes.deletes[key] ?? []);
    let rows = db.collections[key];
    if (deletes.size) rows = rows.filter((r) => !deletes.has(r.id));
    const upserts = changes.upserts[key] ?? [];
    if (upserts.length) {
      const existing = new Map(rows.map((r, i) => [r.id, i]));
      const fresh: Row[] = [];
      const next = [...rows];
      for (const row of upserts) {
        const idx = existing.get(row.id);
        if (idx === undefined) fresh.push(row);
        else next[idx] = row;
      }
      rows = [...fresh, ...next];
    }
    db.collections[key] = rows;
  }
  db.version += 1;
  persist();
  return db.version;
}

/** 生命周期：已授权方案超过有效期截止日 → 已过期（系统自动校验，幂等） */
function sweepExpiredAuthorizations() {
  const db = load();
  const { date, minute } = airportNow();
  const schemes = db.collections.authorizations as unknown as AuthorizationScheme[];
  const expired = schemes.filter((s) => s.status === "已授权" && s.validTo < date);
  if (expired.length === 0) return;
  const upserts = expired.map((s) => {
    const auditId = `al-exp-${s.id}`;
    const trail = s.auditTrail.some((a) => a.id === auditId)
      ? s.auditTrail
      : [{ id: auditId, time: minute, operator: "系统自动校验", action: "到期自动失效", remark: `超过有效期截止日 ${s.validTo}` }, ...s.auditTrail];
    return { ...s, status: "已过期", auditTrail: trail } as unknown as Row;
  });
  const logs = expired
    .filter((s) => !db.collections.logs.some((l) => l.id === `log-exp-${s.id}`))
    .map((s) => {
      const entry: SystemLogEntry = {
        id: `log-exp-${s.id}`,
        category: "用户操作",
        actor: "系统自动校验",
        module: "授权方案管理",
        action: "授权到期自动失效",
        target: `${s.code} ${s.name}`,
        result: "成功",
        ip: "-",
        timestamp: `${minute}:00`,
        detail: `有效期截止 ${s.validTo}，状态 已授权 → 已过期`,
      };
      return entry as unknown as Row;
    });
  applyChanges({ upserts: { authorizations: upserts, logs }, deletes: {} });
}

function resolveActor(): { actor: Actor; userId: string } {
  const db = load();
  const users = db.collections.users as unknown as SystemUser[];
  const user = users.find((u) => u.id === db.userId) ?? users.find((u) => u.id === DEFAULT_DEMO_USER) ?? users[0];
  const perms = getUserEffectivePermissions(user, { roles: db.collections.roles as unknown as Role[] });
  return {
    userId: user?.id ?? db.userId,
    actor: { id: user?.id ?? db.userId, displayName: user?.displayName ?? "未知用户", ip: "127.0.0.1", perms },
  };
}

function appendAudit(params: {
  actor: Actor;
  action: string;
  result: SystemLogEntry["result"];
  detail: string;
  category?: SystemLogEntry["category"];
  module?: string;
  target?: string;
}) {
  const entry: SystemLogEntry = {
    id: `log-srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    category: params.category ?? "异常日志",
    actor: params.actor.displayName,
    module: params.module ?? "服务端鉴权",
    action: params.action,
    target: params.target ?? "/api/state",
    result: params.result,
    ip: params.actor.ip,
    timestamp: ts(),
    detail: params.detail,
  };
  applyChanges({ upserts: { logs: [entry as unknown as Row] }, deletes: {} });
}

function snapshot() {
  sweepExpiredAuthorizations();
  const db = load();
  const { actor, userId } = resolveActor();
  const state = redactState({ ...db.collections }, actor);
  return {
    version: db.version,
    serverTime: new Date().toISOString(),
    state: { currentUserId: userId, ...state },
    actor,
    collections: db.collections,
  };
}

type Reply = { status: number; body: unknown };
const ok = (body: Record<string, unknown> = {}): Reply => ({ status: 200, body: { ok: true, ...body } });
const fail = (status: number, error: string, extra: Record<string, unknown> = {}): Reply => ({
  status,
  body: { ok: false, error, ...extra },
});

function handle(method: string, path: string, payload: unknown): Reply {
  try {
    if (path === "/api/state" && method === "GET") {
      const { version, serverTime, state } = snapshot();
      return ok({ version, serverTime, state });
    }

    if (path === "/api/state" && method === "POST") {
      const body = payload as { upserts?: ChangeSet["upserts"]; deletes?: ChangeSet["deletes"] } | null;
      if (!body || typeof body !== "object") return fail(400, "请求格式不正确");
      const changes: ChangeSet = { upserts: body.upserts ?? {}, deletes: body.deletes ?? {} };
      for (const k of [...Object.keys(changes.upserts), ...Object.keys(changes.deletes)]) {
        if (!COLLECTION_KEYS.includes(k as CollectionKey)) return fail(400, "请求格式不正确");
      }
      const { actor, collections } = snapshot();
      const guarded = evaluateChanges(actor, collections, changes);
      const { accepted } = guarded;
      const violations = [...guarded.violations];
      if (violations.length === 0) violations.push(...checkIntegrity(collections, accepted));
      const hasAccepted =
        Object.values(accepted.upserts).some((v) => (v as Row[]).length > 0) ||
        Object.values(accepted.deletes).some((v) => (v as string[]).length > 0);

      if (violations.length > 0) {
        appendAudit({ actor, action: "写入被服务端拒绝", result: "失败", detail: violations.slice(0, 5).join("；") });
        const fresh = snapshot();
        return fail(violations.some((v) => v.startsWith("无权限")) ? 403 : 409, violations[0], {
          violations,
          version: fresh.version,
          state: fresh.state,
        });
      }
      const version = hasAccepted ? applyChanges(accepted) : load().version;
      return ok({ version });
    }

    if (path === "/api/session" && method === "POST") {
      const userId = (payload as { userId?: string } | null)?.userId;
      if (!userId) return fail(400, "请求格式不正确");
      const db = load();
      const users = db.collections.users as unknown as SystemUser[];
      const user = users.find((u) => u.id === userId);
      if (!user) return fail(404, "账号不存在");
      if (user.status !== "启用") return fail(403, "账号已被禁用，无法登录");
      const perms = getUserEffectivePermissions(user, { roles: db.collections.roles as unknown as Role[] });
      appendAudit({
        actor: { id: user.id, displayName: user.displayName, ip: "127.0.0.1", perms },
        action: "切换演示操作账号",
        result: "成功",
        category: "登录日志",
        module: "系统鉴权",
        target: user.username,
        detail: `当前控制台视角切换为「${user.displayName}」。`,
      });
      db.userId = user.id;
      persist();
      return ok({ userId: user.id });
    }

    if (path === "/api/state/reset" && method === "POST") {
      const { actor } = resolveActor();
      if (!actor.perms.has("menu:sys-users") || !actor.perms.has("menu:sys-roles")) {
        appendAudit({ actor, action: "重置演示数据被拒绝", result: "失败", detail: "缺少系统管理权限", target: "/api/state/reset" });
        return fail(403, "无权限：仅系统管理员可重置演示数据");
      }
      const prev = load();
      memory = { ...seed(), version: prev.version + 1, userId: prev.userId };
      persist();
      appendAudit({
        actor,
        action: "重置演示数据",
        result: "告警",
        detail: "全部业务数据已恢复为演示种子数据。",
        category: "用户操作",
        module: "系统管理",
        target: "/api/state/reset",
      });
      return ok();
    }

    return fail(404, "接口不存在");
  } catch (error) {
    console.error("[local-api]", error);
    return fail(500, "数据服务暂不可用");
  }
}

/** 拦截 /api/* 请求并由本地数据服务应答；其它请求原样放行 */
export function installLocalApi() {
  const w = window as typeof window & { __airportLocalApi?: boolean };
  if (w.__airportLocalApi) return;
  w.__airportLocalApi = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    // 仅拦截站内绝对路径 /api/*（兼容 file:// 直接打开 dist/index.html 的场景）
    if (!raw.startsWith("/api/")) return nativeFetch(input, init);
    const url = new URL(raw, "http://local.invalid");
    const method = (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
    let payload: unknown = null;
    if (typeof init?.body === "string") {
      try {
        payload = JSON.parse(init.body);
      } catch {
        payload = null;
      }
    }
    // 模拟极短的网络往返，保持原有的「保存中 → 已同步」异步时序
    await new Promise((r) => setTimeout(r, 30));
    const reply = handle(method, url.pathname, payload);
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  };
}
