import { NextResponse } from "next/server";
import { loadCollections, resetToSeed } from "@/server/state-repo";
import { resolveActor } from "@/server/session";
import { appendServerAudit } from "@/server/audit";

export const dynamic = "force-dynamic";

/** 重置为演示种子数据：仅同时具备用户管理与角色管理权限的管理员可执行 */
export async function POST() {
  const collections = await loadCollections();
  const { actor } = await resolveActor(collections);
  if (!actor.perms.has("menu:sys-users") || !actor.perms.has("menu:sys-roles")) {
    await appendServerAudit({ actor, action: "重置演示数据被拒绝", result: "失败", detail: "缺少系统管理权限", target: "/api/state/reset" });
    return NextResponse.json({ ok: false, error: "无权限：仅系统管理员可重置演示数据" }, { status: 403 });
  }
  await resetToSeed();
  await appendServerAudit({ actor, action: "重置演示数据", result: "告警", detail: "全部业务数据已恢复为演示种子数据。", category: "用户操作", module: "系统管理", target: "/api/state/reset" });
  return NextResponse.json({ ok: true });
}
