import type { AuthorizationScheme, SystemLogEntry } from "@/airport/types/domain";
import type { Row } from "./guard";
import { applyChanges, loadCollections, type Collections } from "./state-repo";

/** 机场所在时区（保山，UTC+8）。有效期按截止日 23:59 判断，过了截止日才失效。 */
const AIRPORT_TZ = "Asia/Shanghai";

function airportNow(): { date: string; minute: string } {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: AIRPORT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  // sv-SE 输出形如 "2026-12-22 15:04"
  return { date: parts.slice(0, 10), minute: parts.slice(0, 16) };
}

/**
 * 生命周期自动流转：已授权方案超过有效期截止日 → 已过期（状态机 已授权→已过期 已在 domainLogic 中定义）。
 * 这是「系统自动校验」而非人工操作：审计轨迹与系统日志均记为系统操作人。
 * 审计项 / 日志 ID 由方案 ID 确定，并发请求重复执行也只会写入同一条记录（幂等）。
 */
export async function sweepExpiredAuthorizations(collections: Collections): Promise<boolean> {
  const { date, minute } = airportNow();
  const schemes = collections.authorizations as unknown as AuthorizationScheme[];
  const expired = schemes.filter((s) => s.status === "已授权" && s.validTo < date);
  if (expired.length === 0) return false;

  const upserts: Row[] = expired.map((s) => {
    const auditId = `al-exp-${s.id}`;
    const trail = s.auditTrail.some((a) => a.id === auditId)
      ? s.auditTrail
      : [{ id: auditId, time: minute, operator: "系统自动校验", action: "到期自动失效", remark: `超过有效期截止日 ${s.validTo}` }, ...s.auditTrail];
    return { ...s, status: "已过期", auditTrail: trail } as unknown as Row;
  });
  const logs: Row[] = expired.map((s) => {
    const entry: SystemLogEntry = {
      id: `log-exp-${s.id}`,
      category: "用户操作",
      actor: "系统自动校验",
      module: "授权方案管理",
      action: "授权到期自动失效",
      target: `${s.code} ${s.name}`,
      result: "成功",
      ip: "-",
      timestamp: `${minute}:00`,
      detail: `有效期截止 ${s.validTo}，状态 已授权 → 已过期`,
    };
    return entry as unknown as Row;
  });
  await applyChanges({ upserts: { authorizations: upserts, logs }, deletes: {} }, collections, "系统自动校验");
  return true;
}

/** 读取业务集合；读取前先执行生命周期流转，保证所有读写都基于最新状态 */
export async function loadCollectionsWithLifecycle(): Promise<Collections> {
  let collections = await loadCollections();
  if (await sweepExpiredAuthorizations(collections)) collections = await loadCollections();
  return collections;
}
