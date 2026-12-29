import {
  ALERTS_SEED,
  AUTH_SEED,
  BADGE_SEED,
  LOG_SEED,
  HOLIDAY_SEED,
  PATROL_SEED,
  PERSON_SEED,
  RUNWAY_SEED,
  TERMINAL_SEED,
  USER_SEED,
  VEHICLE_SEED,
} from "../data/mock";

/** 全站业务集合：名称 → 主键字段 + 初始数据。服务端播种与客户端类型共用这一份定义。 */
export const COLLECTIONS = {
  alerts: { key: "id", seed: ALERTS_SEED },
  runway: { key: "id", seed: RUNWAY_SEED },
  patrol: { key: "id", seed: PATROL_SEED },
  persons: { key: "id", seed: PERSON_SEED },
  badges: { key: "no", seed: BADGE_SEED },
  vehicles: { key: "plate", seed: VEHICLE_SEED },
  terminals: { key: "sn", seed: TERMINAL_SEED },
  authPlans: { key: "code", seed: AUTH_SEED },
  users: { key: "account", seed: USER_SEED },
  logs: { key: "id", seed: LOG_SEED },
  holidays: { key: "id", seed: HOLIDAY_SEED },
  grants: { key: "id", seed: [] as { id: string; value: Record<string, boolean> }[] },
} as const;

export type CollectionName = keyof typeof COLLECTIONS;
export const COLLECTION_NAMES = Object.keys(COLLECTIONS) as CollectionName[];
export const isCollection = (n: unknown): n is CollectionName =>
  typeof n === "string" && n in COLLECTIONS;
