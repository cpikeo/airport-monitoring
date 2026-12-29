import { bigint, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";

/** 单一业务记录表：(collection, key) 唯一。全部写操作经 src/server/store.ts 串行事务完成。 */
export const records = pgTable(
  "records",
  {
    collection: text("collection").notNull(),
    key: text("key").notNull(),
    data: jsonb("data").notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.collection, t.key] })],
);
