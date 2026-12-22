import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { appMeta, entities } from "@/db/schema";
import { INITIAL_AIRPORT_STATE } from "@/airport/services/mockData";
import { COLLECTION_KEYS, type ChangeSet, type CollectionKey, type Row } from "./guard";

export type Collections = Record<CollectionKey, Row[]>;

const VERSION_KEY = "data_version";
const SEED_LOCK = 710_021;

function seedRows() {
  const rows: (typeof entities.$inferInsert)[] = [];
  for (const key of COLLECTION_KEYS) {
    (INITIAL_AIRPORT_STATE[key] as unknown as Row[]).forEach((item, index) => {
      rows.push({ collection: key, id: item.id, data: item, sortOrder: index * 10, updatedBy: "seed" });
    });
  }
  return rows;
}

/** 首次访问时写入演示种子数据（幂等，使用事务级咨询锁防并发重复） */
export async function ensureSeeded(): Promise<void> {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(entities);
  if (count > 0) return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEED_LOCK})`);
    const [{ count: again }] = await tx.select({ count: sql<number>`count(*)::int` }).from(entities);
    if (again > 0) return;
    const rows = seedRows();
    for (let i = 0; i < rows.length; i += 200) {
      await tx.insert(entities).values(rows.slice(i, i + 200));
    }
    await tx
      .insert(appMeta)
      .values({ key: VERSION_KEY, value: "1" })
      .onConflictDoNothing();
  });
}

export async function resetToSeed(): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEED_LOCK})`);
    await tx.delete(entities);
    const rows = seedRows();
    for (let i = 0; i < rows.length; i += 200) {
      await tx.insert(entities).values(rows.slice(i, i + 200));
    }
    await bumpVersion(tx);
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function bumpVersion(tx: Tx) {
  await tx
    .insert(appMeta)
    .values({ key: VERSION_KEY, value: "1" })
    .onConflictDoUpdate({
      target: appMeta.key,
      set: { value: sql`(${appMeta.value}::int + 1)::text`, updatedAt: sql`now()` },
    });
}

export async function getVersion(): Promise<number> {
  const rows = await db.select().from(appMeta).where(eq(appMeta.key, VERSION_KEY));
  return rows[0] ? Number(rows[0].value) : 0;
}

export async function loadCollections(): Promise<Collections> {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(entities)
    .orderBy(asc(entities.collection), asc(entities.sortOrder), asc(entities.updatedAt));
  const out = Object.fromEntries(COLLECTION_KEYS.map((k) => [k, [] as Row[]])) as Collections;
  for (const r of rows) {
    const bucket = out[r.collection as CollectionKey];
    if (bucket) bucket.push(r.data as Row);
  }
  return out;
}

/** 应用已通过守卫校验的变更：新增实体置于集合最前（与前端「新记录在前」约定一致） */
export async function applyChanges(changes: ChangeSet, current: Collections, actorName: string): Promise<number> {
  return db.transaction(async (tx) => {
    for (const key of COLLECTION_KEYS) {
      const deletes = changes.deletes[key] ?? [];
      if (deletes.length) {
        await tx.delete(entities).where(and(eq(entities.collection, key), inArray(entities.id, deletes)));
      }
      const upserts = changes.upserts[key] ?? [];
      if (!upserts.length) continue;
      const existing = new Set(current[key].map((r) => r.id));
      const [{ min }] = await tx
        .select({ min: sql<number>`coalesce(min(${entities.sortOrder}), 0)::int` })
        .from(entities)
        .where(eq(entities.collection, key));
      const fresh = upserts.filter((r) => !existing.has(r.id));
      for (const row of upserts) {
        const freshIdx = fresh.indexOf(row);
        const values = {
          collection: key,
          id: row.id,
          data: row,
          updatedBy: actorName,
          sortOrder: freshIdx >= 0 ? min - (fresh.length - freshIdx) * 10 : 0,
        };
        await tx
          .insert(entities)
          .values(values)
          .onConflictDoUpdate({
            target: [entities.collection, entities.id],
            set: { data: row, updatedAt: sql`now()`, updatedBy: actorName },
          });
      }
    }
    await bumpVersion(tx);
    const rows = await tx.select().from(appMeta).where(eq(appMeta.key, VERSION_KEY));
    return Number(rows[0]?.value ?? 0);
  });
}
