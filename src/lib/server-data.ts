import "server-only";
import { and, asc, eq, min, sql } from "drizzle-orm";
import { db } from "@/db";
import { records } from "@/db/schema";
import { COLLECTIONS, COLLECTION_NAMES, type CollectionName } from "./collections";

let ready: Promise<void> | null = null;

/** 建表（幂等）并为空集合写入初始数据；使用 advisory lock 避免并发请求重复播种。 */
export function ensureReady() {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`
        create table if not exists records (
          collection text not null,
          key text not null,
          data jsonb not null,
          position integer not null default 0,
          updated_at timestamptz not null default now(),
          primary key (collection, key)
        )`);
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(871201)`);
        for (const name of COLLECTION_NAMES) {
          const def = COLLECTIONS[name];
          if (def.seed.length === 0) continue;
          const [{ n }] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(records)
            .where(eq(records.collection, name));
          if (n > 0) continue;
          const rows = (def.seed as readonly Record<string, unknown>[]).map((d, i) => ({
            collection: name,
            key: String(d[def.key]),
            data: d,
            position: i,
          }));
          for (let i = 0; i < rows.length; i += 200) {
            await tx.insert(records).values(rows.slice(i, i + 200)).onConflictDoNothing();
          }
        }
      });
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export async function loadAll(): Promise<Record<CollectionName, unknown[]>> {
  await ensureReady();
  const rows = await db
    .select({ collection: records.collection, data: records.data })
    .from(records)
    .orderBy(asc(records.position), asc(records.key));
  const out = Object.fromEntries(COLLECTION_NAMES.map((n) => [n, [] as unknown[]])) as Record<
    CollectionName,
    unknown[]
  >;
  for (const r of rows) out[r.collection as CollectionName]?.push(r.data);
  return out;
}

export interface Mutation {
  op: "create" | "update" | "delete";
  collection: CollectionName;
  key: string;
  data?: Record<string, unknown>;
  /** 同一事务内写入的审计日志 */
  log?: Record<string, unknown> & { id: number };
}

export async function applyMutation(m: Mutation) {
  await ensureReady();
  await db.transaction(async (tx) => {
    const where = and(eq(records.collection, m.collection), eq(records.key, m.key));
    if (m.op === "delete") {
      await tx.delete(records).where(where);
    } else if (m.op === "update") {
      const res = await tx
        .update(records)
        .set({ data: m.data!, updatedAt: new Date() })
        .where(where)
        .returning({ key: records.key });
      if (res.length === 0) throw new Error("记录不存在或已被删除");
    } else {
      const [{ lo }] = await tx
        .select({ lo: min(records.position) })
        .from(records)
        .where(eq(records.collection, m.collection));
      const dup = await tx.select({ k: records.key }).from(records).where(where);
      if (dup.length) throw new Error("编号已存在，请更换后重试");
      await tx.insert(records).values({
        collection: m.collection,
        key: m.key,
        data: m.data!,
        position: (lo ?? 0) - 1,
      });
    }
    if (m.log) {
      const [{ lo }] = await tx
        .select({ lo: min(records.position) })
        .from(records)
        .where(eq(records.collection, "logs"));
      await tx
        .insert(records)
        .values({
          collection: "logs",
          key: String(m.log.id),
          data: m.log,
          position: (lo ?? 0) - 1,
        })
        .onConflictDoNothing();
    }
  });
}

/** 演示环境复位：清空并重新播种。 */
export async function resetAll() {
  await ensureReady();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(871201)`);
    await tx.delete(records);
  });
  ready = null;
  await ensureReady();
}
