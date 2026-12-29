import { bigserial, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/** 后台台账记录：(collection, key) 唯一，语义与原主项目 records 层一致 */
export const records = pgTable(
  "records",
  {
    collection: text("collection").notNull(),
    key: text("key").notNull(),
    data: jsonb("data").notNull(),
    ord: bigserial("ord", { mode: "number" }),
  },
  (t) => [primaryKey({ columns: [t.collection, t.key] }), index("records_ord_idx").on(t.ord)],
);

/** 跑道进出 / 场务巡检业务（含完整办理历史） */
export const runwayJobs = pgTable("runway_jobs", {
  id: text("id").primaryKey(),
  data: jsonb("data").notNull(),
  version: integer("version").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const commandKeys = pgTable("command_keys", {
  key: text("key").primaryKey(),
  jobId: text("job_id").notNull(),
});

export const accounts = pgTable("accounts", {
  account: text("account").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  personId: text("person_id").notNull(),
  passwordHash: text("password_hash").notNull(),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  account: text("account").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const meta = pgTable("meta", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
