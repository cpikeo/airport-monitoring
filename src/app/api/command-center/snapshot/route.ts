import { NextResponse } from "next/server";
import { loadCollectionsWithLifecycle } from "@/server/lifecycle";
import { resolveActor } from "@/server/session";
import { getVersion } from "@/server/state-repo";
import { appendServerAudit } from "@/server/audit";

export const dynamic = "force-dynamic";

/**
 * 指挥中心只读快照。
 * - 与后台共用同一 entities 存储、同一会话（airport_uid Cookie）与同一权限体系：需要 menu:dashboard。
 * - 只下发大屏需要的集合；人员手机号等不需要的字段在此剔除（最小暴露）。
 * - 仅 GET；任何写入/处置必须走后台 /api/state 的守卫、审批与审计流程。
 * - 首次进入（?entry=1）写入审计日志；轮询不写，避免日志与数据版本被刷。
 */
export async function GET(request: Request) {
  try {
    const collections = await loadCollectionsWithLifecycle();
    const { actor } = await resolveActor(collections);
    const entry = new URL(request.url).searchParams.get("entry") === "1";

    if (!actor.perms.has("menu:dashboard")) {
      await appendServerAudit({
        actor, action: "访问指挥中心被拒绝", result: "失败", category: "异常日志", module: "指挥中心",
        target: "/api/command-center/snapshot", detail: "缺少 menu:dashboard 权限。",
      });
      return NextResponse.json({ ok: false, error: "无权限访问运行指挥中心（需要 menu:dashboard）" }, { status: 403 });
    }
    if (entry) {
      await appendServerAudit({
        actor, action: "进入运行指挥中心", result: "成功", category: "用户操作", module: "指挥中心",
        target: "/command-center", detail: "只读访问机场空间态势与运行指标。",
      });
    }

    const personnel = collections.personnel.map((p) => { const rest = { ...p }; delete rest.phone; return rest; });
    return NextResponse.json({
      ok: true,
      version: await getVersion(),
      serverTime: new Date().toISOString(),
      timezone: "Asia/Shanghai",
      actor: { id: actor.id, name: actor.displayName },
      state: {
        zones: collections.zones,
        baseStations: collections.baseStations,
        departments: collections.departments,
        personnel,
        badges: collections.badges,
        vehicles: collections.vehicles,
        terminals: collections.terminals,
        authorizations: collections.authorizations,
        runwayAccessRecords: collections.runwayAccessRecords,
        inspections: collections.inspections,
        alerts: collections.alerts,
      },
    });
  } catch (error) {
    console.error("[api/command-center/snapshot]", error);
    return NextResponse.json({ ok: false, error: "指挥中心数据服务暂不可用" }, { status: 500 });
  }
}
