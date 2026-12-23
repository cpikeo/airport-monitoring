import { index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * 业务实体存储：以 (collection, id) 为主键保存每个业务实体，
 * collection 对应领域模型（personnel / vehicles / badges / terminals / authorizations /
 * runwayAccessRecords / inspections / alerts / users / roles / departments / logs ...）。
 *
 * 设计取舍：实体之间的关联（badgeId / terminalId / authorizationId / zoneId ...）保存在 data 内，
 * 由服务端 `src/server/guard.ts` 在写入前校验状态流转、权限与关联完整性。
 * 后续接入生产数据源时，可逐个 collection 拆分为强类型表而无需改动前端数据服务契约。
 */
export const entities = pgTable(
  "entities",
  {
    collection: text("collection").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedBy: text("updated_by"),
  },
  (t) => [
    primaryKey({ columns: [t.collection, t.id] }),
    index("entities_collection_order_idx").on(t.collection, t.sortOrder),
  ],
);

/** 数据版本：每次成功写入递增，客户端据此判断是否需要刷新 */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
