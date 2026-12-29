import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { records } from "@/db/schema";
import { seed } from "./seed";
import { nowMinute } from "./time";

export const KEY_OF: Record<string, string> = {
  users: "account", creds: "account", otps: "account", sessions: "token", badges: "no", terminals: "no", plans: "code", roles: "code", depts: "code",
};
const keyOf = (c: string, row: Record<string, unknown>) => String(row[KEY_OF[c] ?? "id"]);
type Row = { collection: string; key: string; data: unknown; seq: number };
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type State = Record<string, any[]>; // eslint-disable-line @typescript-eslint/no-explicit-any

const NAMES = ["alerts", "persons", "badges", "terminals", "vehicles", "reviews", "grants", "bindings", "plans", "users", "roles", "depts", "logs", "loginLogs", "holidays", "holidayVersions", "jobs", "creds", "sessions", "otps", "keys", "meta"];

function toState(rows: Row[]): State {
  const s: State = Object.fromEntries(NAMES.map((n) => [n, []]));
  rows.sort((a, b) => b.seq - a.seq);
  for (const r of rows) (s[r.collection] ??= []).push(r.data);
  return s;
}

async function ensureSeed(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
  let rows = (await tx.select().from(records)) as Row[];
  if (!rows.some((r) => r.collection === "meta")) {
    const data = seed(nowMinute());
    const base = Date.now() * 1000;
    const values = Object.entries(data).flatMap(([collection, list]) =>
      list.map((d, i) => ({ collection, key: keyOf(collection, d as Record<string, unknown>), data: d, seq: base - i })),
    );
    values.push({ collection: "meta", key: "rev", data: { id: "rev", value: 1 }, seq: base });
    await tx.insert(records).values(values);
    rows = (await tx.select().from(records)) as Row[];
  }
  return rows;
}

export async function readState(): Promise<State> {
  const rows = (await db.select().from(records)) as Row[];
  if (rows.some((r) => r.collection === "meta")) return toState(rows);
  return db.transaction(async (tx) => toState(await ensureSeed(tx)));
}

/** 串行化写事务：回调内直接修改 state，结束后按差异落库。回调抛错则整体回滚。 */
export async function writeState<T>(fn: (s: State) => T): Promise<T> {
  return db.transaction(async (tx) => {
    const rows = await ensureSeed(tx);
    const before = new Map(rows.map((r) => [`${r.collection}\u0000${r.key}`, { json: JSON.stringify(r.data), seq: r.seq }]));
    const state = toState(rows);
    const result = fn(state);
    const upserts: Row[] = [];
    const seen = new Set<string>();
    let fresh = Date.now() * 1000;
    let visible = false;
    for (const [collection, list] of Object.entries(state)) {
      if (collection === "meta") continue;
      for (let i = list.length - 1; i >= 0; i--) {
        const data = list[i];
        const key = keyOf(collection, data);
        const id = `${collection}\u0000${key}`;
        seen.add(id);
        const old = before.get(id);
        if (old && old.json === JSON.stringify(data)) continue;
        upserts.push({ collection, key, data, seq: old?.seq ?? fresh++ });
        if (!["sessions", "otps", "keys"].includes(collection)) visible = true;
      }
    }
    const removed = rows.filter((r) => r.collection !== "meta" && !seen.has(`${r.collection}\u0000${r.key}`));
    for (const collection of new Set(removed.map((r) => r.collection))) {
      await tx.delete(records).where(and(eq(records.collection, collection), inArray(records.key, removed.filter((r) => r.collection === collection).map((r) => r.key))));
      if (collection !== "sessions" && collection !== "otps") visible = true;
    }
    for (let i = 0; i < upserts.length; i += 400)
      await tx.insert(records).values(upserts.slice(i, i + 400)).onConflictDoUpdate({ target: [records.collection, records.key], set: { data: sql`excluded.data` } });
    if (visible) await tx.execute(sql`update records set data = jsonb_set(data, '{value}', to_jsonb((data->>'value')::int + 1)) where collection = 'meta' and key = 'rev'`);
    return result;
  });
}
