/**
 * 业务时间口径：机场所在地 Asia/Shanghai（UTC+8，无夏令时）。
 *
 * - 接口传输（serverTime 等）统一为 ISO-8601 UTC。
 * - 现有业务实体的时间字段（enterTime / triggeredAt / planDate ...）以无时区字符串
 *   "YYYY-MM-DD HH:mm:ss" 存储，其语义即机场本地时间（Asia/Shanghai）；这里统一按 +08:00 解析为绝对时刻，
 *   不依赖浏览器/服务器所在时区，避免重复转换。
 */
export const BIZ_TZ = "Asia/Shanghai";
export const BIZ_OFFSET_MS = 8 * 3600_000;
export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;

const NAIVE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** 解析业务时间字符串为 epoch ms；无法解析返回 null（不伪造时间） */
export function parseBizTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = NAIVE.exec(value.trim());
  if (m) {
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)) - BIZ_OFFSET_MS;
  }
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

export function startOfBizDay(ms: number): number {
  return Math.floor((ms + BIZ_OFFSET_MS) / DAY_MS) * DAY_MS - BIZ_OFFSET_MS;
}

/** YYYY-MM-DD（业务日） */
export function bizDate(ms: number): string {
  return new Date(ms + BIZ_OFFSET_MS).toISOString().slice(0, 10);
}

/** YYYY-MM-DD HH:mm:ss（业务时间） */
export function formatBiz(ms: number): string {
  return new Date(ms + BIZ_OFFSET_MS).toISOString().slice(0, 19).replace("T", " ");
}

export type RangeKey = "today" | "7d" | "30d" | "custom";

export interface TimeRange {
  key: RangeKey;
  label: string;
  /** [start, end) epoch ms */
  start: number;
  end: number;
  prevStart: number;
  prevEnd: number;
  bucket: "hour" | "day";
  bucketCount: number;
}

export interface CustomRange {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD（含）
}

/**
 * 解析时间范围。today/7d/30d 的终点为 now（已发生部分），上一周期取等长且紧邻其前的窗口，
 * 因此「今日 06:00 时」对比的是「昨日 00:00–06:00」，而不是昨日全天。
 */
export function resolveRange(key: RangeKey, now: number, custom?: CustomRange): TimeRange {
  let start: number;
  let end: number;
  let label: string;
  if (key === "custom" && custom) {
    const s = parseBizTime(custom.from);
    const e = parseBizTime(custom.to);
    if (s !== null && e !== null && e >= s) {
      start = startOfBizDay(s);
      end = startOfBizDay(e) + DAY_MS;
      label = `${custom.from} ~ ${custom.to}`;
    } else {
      return resolveRange("today", now);
    }
  } else if (key === "7d") {
    start = startOfBizDay(now) - 6 * DAY_MS;
    end = now;
    label = "近 7 天";
  } else if (key === "30d") {
    start = startOfBizDay(now) - 29 * DAY_MS;
    end = now;
    label = "近 30 天";
  } else {
    key = "today";
    start = startOfBizDay(now);
    end = now;
    label = "今日";
  }
  const len = end - start;
  const bucket: "hour" | "day" = len <= 2 * DAY_MS ? "hour" : "day";
  const step = bucket === "hour" ? HOUR_MS : DAY_MS;
  const bucketCount = Math.max(1, Math.ceil(len / step));
  return { key, label, start, end, prevStart: start - len, prevEnd: start, bucket, bucketCount };
}

export function bucketIndex(range: TimeRange, t: number, previous: boolean): number {
  const s = previous ? range.prevStart : range.start;
  const e = previous ? range.prevEnd : range.end;
  if (t < s || t >= e) return -1;
  const step = range.bucket === "hour" ? HOUR_MS : DAY_MS;
  // 日桶按业务日边界对齐（start 已是业务日 00:00）；小时桶对齐整点
  return Math.floor((t - s) / step);
}

export function bucketLabels(range: TimeRange): string[] {
  const step = range.bucket === "hour" ? HOUR_MS : DAY_MS;
  return Array.from({ length: range.bucketCount }, (_, i) => {
    const t = range.start + i * step;
    return range.bucket === "hour" ? formatBiz(t).slice(11, 16) : bizDate(t).slice(5);
  });
}
