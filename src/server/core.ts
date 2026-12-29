import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, commandKeys, meta, records, runwayJobs, sessions } from "@/db/schema";
import { COLLECTIONS, COLLECTION_NAMES, type CollectionName } from "@/platform/lib/collections";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_DEFS, canWrite, type SessionUser } from "@/platform/lib/roles";
import {
  canRead, emptyForm, entryChecks, exitChecks, expire, latestRunwayReport, locked, overdue, transition,
  type Actor, type Catalog, type Command, type Form, type Job,
} from "@/platform/lib/runway-domain";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = Record<string, unknown>;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/* ------------------------------ 演示时钟 ------------------------------ */
const DEMO_START = Date.UTC(2026, 11, 23, 16, 25, 50);
const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

async function demoNow(tx: Tx) {
  const [row] = await tx.select().from(meta).where(eq(meta.key, "epoch"));
  const epoch = Number((row?.value as number) ?? Date.now());
  return stamp(DEMO_START + Date.now() - epoch);
}
const jobMinute = (now: string) => now.slice(0, 16).replace(" ", "T");

/* ------------------------------ 事务与版本 ------------------------------ */
/** 单一咨询锁串行化写事务：跑道唯一占用、编号唯一、审计序号都依赖它 */
async function locking<T>(fn: (tx: Tx) => Promise<T>) {
  await ensureSeed();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(815001)`);
    return fn(tx);
  });
}

async function bump(tx: Tx) {
  await tx
    .insert(meta)
    .values({ key: "rev", value: 1 })
    .onConflictDoUpdate({ target: meta.key, set: { value: sql`to_jsonb((${meta.value})::text::bigint + 1)` } });
}

/* ------------------------------ 种子 ------------------------------ */
const hash = (pw: string, salt = randomBytes(16).toString("hex")) => `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
const verify = (pw: string, stored: string) => {
  const [salt, h] = stored.split(":");
  return timingSafeEqual(scryptSync(pw, salt, 32), Buffer.from(h, "hex"));
};

async function seed(tx: Tx) {
  for (const name of COLLECTION_NAMES) {
    const def = COLLECTIONS[name];
    // 倒序插入：读取时按 ord 降序即可还原种子顺序，新记录自然排在最前
    const rows = [...(def.seed as readonly unknown[])].reverse() as Row[];
    if (rows.length)
      await tx.insert(records).values(rows.map((r) => ({ collection: name, key: String(r[def.key]), data: r })));
  }
  await tx.insert(accounts).values(DEMO_ACCOUNTS.map((a) => ({ ...a, passwordHash: hash(DEMO_PASSWORD) }))).onConflictDoNothing();
  await tx.insert(meta).values({ key: "epoch", value: Date.now() });

  // 业务种子通过与线上相同的状态机生成，保证字段与历史结构合法
  const cat = await catalog(tx);
  const jobs: Job[] = [];
  const run = (account: string, action: Command["action"], at: string, form: Partial<Form>, id?: string) => {
    const a = DEMO_ACCOUNTS.find((x) => x.account === account)!;
    let j: Job;
    try {
      j = transition(jobs, actorOf(a), cat, { id, version: jobs.find((x) => x.id === id)?.history.length, action, key: "seed", form: { ...emptyForm(), ...form } }, at);
    } catch (e) {
      throw new Error(`种子业务 ${account}/${action}@${at}: ${(e as Error).message}`);
    }
    const i = jobs.findIndex((x) => x.id === j.id);
    if (i >= 0) jobs[i] = j;
    else jobs.push(j);
    return j.id;
  };
  const people = (ids: string[]) => ids.filter((id) => cat.people.some((p) => p.id === id));
  const veh = cat.vehicles.slice(0, 3).map((v) => v.id);
  const app = (start: string, end: string, extra: Partial<Form> = {}): Partial<Form> => ({
    unit: "场务", reason: "例行检查", start, end, people: people(["P-1003"]), vehicles: [veh[0]], ...extra,
  });
  const done = run("liuyang", "pre", "2026-12-23T09:00", app("2026-12-23T09:30", "2026-12-23T10:30"));
  run("tower", "review", "2026-12-23T09:05", { result: "同意" }, done);
  run("liuyang", "linked", "2026-12-23T09:28", { time: "2026-12-23T09:30", people: people(["P-1003"]), vehicles: [veh[0]] }, done);
  run("tower", "review", "2026-12-23T09:30", { result: "同意", items: entryChecks, people: people(["P-1003"]) }, done);
  run("liuyang", "instruction", "2026-12-23T09:33", { time: "2026-12-23T09:32" }, done);
  run("liuyang", "exit", "2026-12-23T10:12", { time: "2026-12-23T10:12", result: "适航", items: ["道面正常、无异物"], code: "6/6/6" }, done);
  run("tower", "review", "2026-12-23T10:14", { result: "确认退出", items: exitChecks, people: people(["P-1003"]) }, done);
  run("liuyang", "pre", "2026-12-23T16:05", app("2026-12-23T17:00", "2026-12-23T18:30", { reason: "助航灯光巡检" }));
  const direct = run("zhaomin", "create", "2026-12-23T16:10", {});
  run("zhaomin", "prep", "2026-12-23T16:12", { answers: ["是", "否", "是"] }, direct);
  run("zhaomin", "direct", "2026-12-23T16:20", { unit: "场务", causes: ["驱鸟"], start: "2026-12-23T16:20", end: "2026-12-23T23:30", people: people(["P-1004"]), vehicles: [veh[1]] }, direct);

  for (const j of jobs) await tx.insert(runwayJobs).values({ id: j.id, data: j, version: j.history.length });
}

let seeded: Promise<void> | null = null;
export function ensureSeed() {
  seeded ??= db
    .transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(815001)`);
      const [row] = await tx.select().from(meta).where(eq(meta.key, "epoch"));
      if (!row) await seed(tx);
    })
    .catch((e) => {
      seeded = null;
      throw e;
    });
  return seeded;
}

/* ------------------------------ 身份 ------------------------------ */
export async function login(account: string, password: string) {
  await ensureSeed();
  const [a] = await db.select().from(accounts).where(eq(accounts.account, account));
  if (!a || !verify(password, a.passwordHash)) throw new HttpError(401, "账号或密码不正确");
  const token = randomBytes(24).toString("hex");
  await db.insert(sessions).values({ token, account, expiresAt: new Date(Date.now() + 7 * 864e5) });
  await locking((tx) => audit(tx, account, "登录", "用户登录", "控制台"));
  return { token, user: { account: a.account, name: a.name, role: a.role, personId: a.personId } as SessionUser };
}

export async function logout(token: string) {
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function userFor(token: string | undefined): Promise<SessionUser> {
  if (token) {
    const [row] = await db
      .select({ account: accounts.account, name: accounts.name, role: accounts.role, personId: accounts.personId })
      .from(sessions)
      .innerJoin(accounts, eq(accounts.account, sessions.account))
      .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())));
    if (row) return row as SessionUser;
  }
  throw new HttpError(401, "请先登录");
}

const actorOf = (u: SessionUser): Actor => ({
  id: u.account,
  name: u.name,
  account: u.account,
  person: u.personId,
  admin: u.role === "admin",
  rights: ROLE_DEFS[u.role].rights,
});

/* ------------------------------ 读取 ------------------------------ */
async function rowsOf(tx: Tx, c: CollectionName) {
  const xs = await tx.select({ data: records.data }).from(records).where(eq(records.collection, c)).orderBy(desc(records.ord));
  return xs.map((x) => x.data as Row);
}

/** 人员 / 车辆目录直接取自台账：改台账即改申请可选项与设备绑定 */
async function catalog(tx: Tx): Promise<Catalog> {
  const [persons, badges, vehicles] = [await rowsOf(tx, "persons"), await rowsOf(tx, "badges"), await rowsOf(tx, "vehicles")];
  const active = new Set(badges.filter((b) => b.status === "使用中").map((b) => b.no));
  return {
    people: persons
      .filter((p) => p.status !== "授权到期")
      .map((p) => ({ id: String(p.id), name: String(p.name), unit: String(p.dept), device: active.has(p.badge) ? String(p.badge) : undefined })),
    vehicles: vehicles.map((v) => ({ id: String(v.plate), name: String(v.plate), unit: `${v.kind} · ${v.dept}`, device: v.terminal ? String(v.terminal) : undefined })),
  };
}

async function allJobs(tx: Tx) {
  const xs = await tx.select().from(runwayJobs).orderBy(asc(runwayJobs.id));
  return xs.map((x) => x.data as Job);
}

/* ------------------------------ 审计 ------------------------------ */
async function audit(tx: Tx, user: string, type: string, action: string, object: string) {
  const r = await tx.execute(sql`select coalesce(max((data->>'id')::int), 9000) + 1 as id from records where collection = 'logs'`);
  const id = Number(r.rows[0].id);
  const data = { id, time: await demoNow(tx), user, type, action, object, ip: "—", result: "成功" };
  await tx.insert(records).values({ collection: "logs", key: String(id), data });
  await bump(tx);
}

async function upsert(tx: Tx, collection: CollectionName, key: string, data: Row) {
  await tx
    .insert(records)
    .values({ collection, key, data })
    .onConflictDoUpdate({ target: [records.collection, records.key], set: { data } });
}

/** 业务状态同步到既有台账与告警，使后台列表、大屏与移动端看到同一事实 */
async function project(tx: Tx, j: Job) {
  const short = j.id.slice(0, 6).toUpperCase();
  const vehicles = j.vehicles.map((v) => v.name).join("、");
  const subject = vehicles || j.people.map((p) => p.name).join("、");
  if (j.entered) {
    const end = j.released ?? j.left;
    const mins = Math.max(0, Math.round((Date.parse(`${end ?? jobMinute(await demoNow(tx))}Z`) - Date.parse(`${j.entered}Z`)) / 60000));
    await upsert(tx, "runway", `RWY-${short}`, {
      id: `RWY-${short}`, subject, subjectType: vehicles ? "车辆" : "人员", runway: "跑道 01/19", action: "进入",
      authNo: `JOB-${short}`, enter: `${j.entered.replace("T", " ")}:00`, leave: j.released ? `${j.released.replace("T", " ")}:00` : "—",
      duration: mins, operator: j.applicant, status: j.released ? "已离开" : "进行中",
    });
  }
  if (j.patrol && j.approved) {
    const finished = !!j.released;
    await upsert(tx, "patrol", `PT-${short}`, {
      id: `PT-${short}`, name: "跑道场务巡检（移动端）", type: "道面检查", route: "跑道 01/19 全程", owner: j.applicant,
      vehicle: vehicles || "—", plan: `${j.start.replace("T", " ")}:00`, status: finished ? "已完成" : "执行中",
      progress: finished ? 100 : j.entered ? 60 : 20,
      findings: j.history.flatMap((h) => h.data.seen ?? []).reduce((n, b) => n + Number(b.count), 0),
    });
  }
}

async function syncOverdue(tx: Tx, jobs: Job[], now: string) {
  const min = jobMinute(now);
  for (const j of jobs) {
    const before = j.state;
    expire(j, min);
    if (j.state !== before) {
      await tx.update(runwayJobs).set({ data: j, version: j.history.length }).where(eq(runwayJobs.id, j.id));
      await bump(tx);
    }
    if (!locked(j) || !overdue(j, min)) continue;
    const id = `ALT-OT-${j.id.slice(0, 6).toUpperCase()}`;
    const inserted = await tx
      .insert(records)
      .values({
        collection: "alerts", key: id,
        data: {
          id, title: "跑道占用超时", kind: "ground", type: "overtime",
          desc: `作业超过批准结束时间 ${j.end.replace("T", " ")}，跑道保持锁定`, target: j.vehicles[0]?.name ?? j.applicant,
          area: "跑道 01/19", time: now, source: "跑道业务规则", sourceCode: "RWY-RULE", risk: "high", status: "待核实",
          owner: "未分配", closed: false, pos: [360, 206],
        },
      })
      .onConflictDoNothing()
      .returning({ key: records.key });
    if (inserted.length) await bump(tx);
  }
}

export async function readState(user: SessionUser, since?: number) {
  return locking(async (tx) => {
    const now = await demoNow(tx);
    const jobs = await allJobs(tx);
    await syncOverdue(tx, jobs, now);
    const [rev] = await tx.select().from(meta).where(eq(meta.key, "rev"));
    const version = Number(rev?.value ?? 0);
    if (since === version) return { version, now, unchanged: true as const };
    const data: Record<string, Row[]> = {};
    for (const n of COLLECTION_NAMES) data[n] = await rowsOf(tx, n);
    // 审计日志与账号资料只对管理员与只读审计开放
    if (user.role !== "admin" && user.role !== "viewer") {
      data.logs = [];
      data.users = [];
    }
    const actor = actorOf(user);
    const cat = await catalog(tx);
    const lock = jobs.find(locked);
    return {
      version,
      now,
      user,
      data,
      board: {
        jobs: jobs.filter((j) => canRead(j, actor)).sort((a, b) => b.updated.localeCompare(a.updated)),
        lock: lock ?? null,
        people: cat.people,
        vehicles: cat.vehicles,
        report: latestRunwayReport(jobs) ?? null,
      },
    };
  });
}

/* ------------------------------ 写入：台账 ------------------------------ */
export interface MutationBody {
  op: "create" | "update" | "delete";
  collection: CollectionName;
  key: string;
  data?: Row;
  audit?: { action: string; object: string; type?: string };
}

export async function mutate(user: SessionUser, m: MutationBody) {
  if (!m || !COLLECTIONS[m.collection] || !["create", "update", "delete"].includes(m.op) || typeof m.key !== "string" || !m.key)
    throw new HttpError(400, "请求参数不正确");
  if (!canWrite(user.role, m.collection)) throw new HttpError(403, `${ROLE_DEFS[user.role].label}无权修改该数据`);
  const keyField = COLLECTIONS[m.collection].key;
  if (m.op !== "delete" && (!m.data || String(m.data[keyField]) !== m.key)) throw new HttpError(400, "记录编号不一致");
  await locking(async (tx) => {
    const where = and(eq(records.collection, m.collection), eq(records.key, m.key));
    const [cur] = await tx.select().from(records).where(where);
    if (m.op === "create") {
      if (cur) throw new HttpError(409, "编号已存在，请更换后重试");
      await tx.insert(records).values({ collection: m.collection, key: m.key, data: m.data! });
    } else {
      if (!cur) throw new HttpError(404, "记录不存在或已被删除");
      if (m.op === "update") await tx.update(records).set({ data: m.data! }).where(where);
      else await tx.delete(records).where(where);
    }
    await audit(
      tx, user.account, String(m.audit?.type ?? "操作").slice(0, 8),
      String(m.audit?.action ?? "修改数据").slice(0, 60), String(m.audit?.object ?? m.key).slice(0, 80),
    );
  });
}

/* ------------------------------ 写入：跑道业务 ------------------------------ */
export async function command(user: SessionUser, cmd: Command) {
  if (!cmd || typeof cmd.action !== "string" || typeof cmd.key !== "string" || !cmd.key || !cmd.form)
    throw new HttpError(400, "请求参数不正确");
  return locking(async (tx) => {
    const [dup] = await tx.select().from(commandKeys).where(eq(commandKeys.key, `${user.account}:${cmd.key}`));
    if (dup) return { id: dup.jobId };
    const now = jobMinute(await demoNow(tx));
    const jobs = await allJobs(tx);
    jobs.forEach((j) => expire(j, now));
    let next: Job;
    try {
      next = transition(jobs, actorOf(user), await catalog(tx), { ...cmd, form: { ...emptyForm(), ...cmd.form } }, now);
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
    const original = cmd.id ? jobs.find((j) => j.id === cmd.id) : undefined;
    if (original && next.id !== original.id) {
      // 修改重提：原记录结清，新记录接续
      original.replacedBy = next.id;
      original.state = "已重提";
      await tx.update(runwayJobs).set({ data: original, version: original.history.length }).where(eq(runwayJobs.id, original.id));
    }
    await tx
      .insert(runwayJobs)
      .values({ id: next.id, data: next, version: next.history.length })
      .onConflictDoUpdate({ target: runwayJobs.id, set: { data: next, version: next.history.length, updatedAt: new Date() } });
    await tx.insert(commandKeys).values({ key: `${user.account}:${cmd.key}`, jobId: next.id });
    await project(tx, next);
    await audit(tx, user.account, "操作", next.history.at(-1)?.label ?? cmd.action, `JOB-${next.id.slice(0, 6).toUpperCase()}`);
    return { id: next.id };
  });
}

/* ------------------------------ 复位 ------------------------------ */
export async function reset(user: SessionUser) {
  if (user.role !== "admin") throw new HttpError(403, "仅系统管理员可复位演示数据");
  await locking(async (tx) => {
    const [rev] = await tx.select().from(meta).where(eq(meta.key, "rev"));
    await tx.delete(records);
    await tx.delete(runwayJobs);
    await tx.delete(commandKeys);
    await tx.delete(meta);
    await seed(tx);
    await tx.insert(meta).values({ key: "rev", value: Number(rev?.value ?? 0) + 1 });
  });
}
