import type { SystemLogEntry } from "@/airport/types/domain";
import type { Actor } from "./guard";
import { applyChanges, loadCollections } from "./state-repo";

function ts(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 服务端自身产生的审计记录（鉴权拒绝、会话切换、数据重置等），不依赖客户端上报 */
export async function appendServerAudit(params: {
  actor: Actor;
  action: string;
  result: SystemLogEntry["result"];
  detail: string;
  category?: SystemLogEntry["category"];
  module?: string;
  target?: string;
}): Promise<void> {
  try {
    const entry: SystemLogEntry = {
      id: `log-srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      category: params.category ?? "异常日志",
      actor: params.actor.displayName,
      module: params.module ?? "服务端鉴权",
      action: params.action,
      target: params.target ?? "/api/state",
      result: params.result,
      ip: params.actor.ip,
      timestamp: ts(),
      detail: params.detail,
    };
    const current = await loadCollections();
    await applyChanges({ upserts: { logs: [entry as never] }, deletes: {} }, current, params.actor.displayName);
  } catch (error) {
    console.error("[audit] failed to append server audit", error);
  }
}
