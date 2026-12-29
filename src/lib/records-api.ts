/**
 * 统一业务记录层（浏览器持久化版）。
 * 与原服务端 `records` 表的语义保持一致：(collection, key) 唯一、新增记录排在最前、
 * 写操作与审计日志同一次提交、支持演示环境复位。
 * 若后续接回 PostgreSQL，只需按相同签名替换本文件即可。
 */
import { COLLECTIONS, COLLECTION_NAMES, type CollectionName } from "./collections";

export const STORAGE_KEY = "apm-records-v1";

type Row = Record<string, unknown>;
export type RecordsSnapshot = Record<CollectionName, Row[]>;

export interface Mutation {
  op: "create" | "update" | "delete";
  collection: CollectionName;
  key: string;
  data?: Row;
  log?: Row & { id: number };
}

let memory: RecordsSnapshot | null = null;

const seed = (): RecordsSnapshot =>
  Object.fromEntries(
    COLLECTION_NAMES.map((n) => [n, structuredClone([...COLLECTIONS[n].seed]) as unknown as Row[]]),
  ) as RecordsSnapshot;

function read(): RecordsSnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RecordsSnapshot>;
    const base = seed();
    for (const n of COLLECTION_NAMES) if (Array.isArray(parsed[n])) base[n] = parsed[n]!;
    return base;
  } catch {
    return null;
  }
}

function write(next: RecordsSnapshot) {
  memory = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 隐私模式等场景：退化为内存存储 */
  }
}

export function loadAll(): RecordsSnapshot {
  const current = read() ?? memory;
  if (current) {
    memory = current;
    return current;
  }
  const fresh = seed();
  write(fresh);
  return fresh;
}

export function applyMutation(m: Mutation) {
  const all = { ...loadAll() };
  const keyField = COLLECTIONS[m.collection].key;
  const rows = all[m.collection];
  const same = (r: Row) => String(r[keyField]) === m.key;

  if (m.op === "delete") {
    all[m.collection] = rows.filter((r) => !same(r));
  } else if (m.op === "update") {
    if (!rows.some(same)) throw new Error("记录不存在或已被删除");
    all[m.collection] = rows.map((r) => (same(r) ? m.data! : r));
  } else {
    if (rows.some(same)) throw new Error("编号已存在，请更换后重试");
    all[m.collection] = [m.data!, ...rows];
  }

  if (m.log) {
    const taken = all.logs.reduce((max, l) => Math.max(max, Number(l.id)), 9000);
    const id = all.logs.some((l) => l.id === m.log!.id) ? taken + 1 : m.log.id;
    all.logs = [{ ...m.log, id }, ...all.logs];
  }
  write(all);
}

export function resetAll(): RecordsSnapshot {
  const fresh = seed();
  write(fresh);
  return fresh;
}
