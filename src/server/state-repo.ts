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

let tablesReady: Promise<void> | null = null;

/** 全新环境自愈：与 src/db/schema.ts 一致的幂等建表（等价于 drizzle-kit push 的首次结果） */
function ensureTables(): Promise<void> {
  tablesReady ??= (async () => {
    await db.execute(sql`create table if not exists entities (
      collection text not null,
      id text not null,
      data jsonb not null,
      sort_order integer not null default 0,
      updated_at timestamptz not null default now(),
      updated_by text,
      primary key (collection, id)
    )`);
    await db.execute(sql`create index if not exists entities_collection_order_idx on entities (collection, sort_order)`);
    await db.execute(sql`create table if not exists app_meta (
      key text primary key,
      value text not null,
      updated_at timestamptz not null default now()
    )`);
  })().catch((e) => {
    tablesReady = null;
    throw e;
  });
  return tablesReady;
}

/** 首次访问时写入演示种子数据（幂等，使用事务级咨询锁防并发重复） */
export async function ensureSeeded(): Promise<void> {
  await ensureTables();
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(entities);
  if (count > 0) {
    await migrateLegacyAlerts();
    return;
  }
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

/**
 * 旧版告警（单一泛化模型：severity / 待确认 / 处理中…）→ 新版空地双体系。
 * 旧数据无法无损映射（缺少分类、证据、研判因子），因此整体替换为新版演示数据；
 * 同时补齐「告警复核与关闭」权限点，并授予已拥有「告警核实与处置」的内置运行角色。
 */
async function migrateLegacyAlerts(): Promise<void> {
  const legacy = await db.execute(
    sql`select 1 from entities where collection = 'alerts' and data->>'domain' is null limit 1`,
  );
  if (legacy.rows.length === 0) return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEED_LOCK})`);
    const again = await tx.execute(
      sql`select 1 from entities where collection = 'alerts' and data->>'domain' is null limit 1`,
    );
    if (again.rows.length === 0) return;
    await tx.delete(entities).where(eq(entities.collection, "alerts"));
    const alerts = INITIAL_AIRPORT_STATE.alerts as unknown as Row[];
    await tx.insert(entities).values(
      alerts.map((item, index) => ({ collection: "alerts", id: item.id, data: item, sortOrder: index * 10, updatedBy: "migration" })),
    );
    const perm = (INITIAL_AIRPORT_STATE.permissions as unknown as Row[]).find((p) => p.code === "action:alert-review");
    if (perm) {
      await tx
        .insert(entities)
        .values({ collection: "permissions", id: perm.id, data: perm, sortOrder: 205, updatedBy: "migration" })
        .onConflictDoNothing();
    }
    await tx.execute(sql`
      update entities
      set data = jsonb_set(data, '{permissionCodes}', (data->'permissionCodes') || '"action:alert-review"'::jsonb)
      where collection = 'roles'
        and data->>'code' in ('ROLE_SAFETY_ADMIN', 'ROLE_DUTY_OFFICER')
        and data->'permissionCodes' ? 'action:alert-handle'
        and not (data->'permissionCodes' ? 'action:alert-review')`);
    await bumpVersion(tx);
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
