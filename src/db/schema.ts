import { integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * 业务记录表。每条业务对象（告警、人员、车辆、授权方案……）以 (collection, key) 为主键，
 * 字段保存为 jsonb，position 决定列表默认顺序（新增记录排在最前）。
 * 这样所有业务模块共用同一套持久化与审计链路，而不是各自维护一份本地状态。
 */
export const records = pgTable(
  "records",
  {
    collection: text("collection").notNull(),
    key: text("key").notNull(),
    data: jsonb("data").notNull(),
    position: integer("position").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.collection, t.key] })],
);
