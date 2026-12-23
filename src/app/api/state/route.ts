import { NextResponse } from "next/server";
import { z } from "zod";
import { COLLECTION_KEYS, checkIntegrity, evaluateChanges, redactState, type ChangeSet, type Row } from "@/server/guard";
import { applyChanges, getVersion } from "@/server/state-repo";
import { loadCollectionsWithLifecycle } from "@/server/lifecycle";
import { resolveActor } from "@/server/session";
import { appendServerAudit } from "@/server/audit";

export const dynamic = "force-dynamic";

async function snapshot() {
  const collections = await loadCollectionsWithLifecycle();
  const { actor, userId } = await resolveActor(collections);
  const version = await getVersion();
  const state = redactState({ ...collections }, actor);
  return {
    version,
    serverTime: new Date().toISOString(),
    state: { currentUserId: userId, ...state },
    actor,
    collections,
  };
}

export async function GET() {
  try {
    const { version, serverTime, state } = await snapshot();
    return NextResponse.json({ ok: true, version, serverTime, state });
  } catch (error) {
    console.error("[api/state][GET]", error);
    return NextResponse.json({ ok: false, error: "数据服务暂不可用" }, { status: 500 });
  }
}

const rowSchema = z.object({ id: z.string().min(1).max(120) }).passthrough();
const collectionKey = z.enum(COLLECTION_KEYS as [string, ...string[]]);
const bodySchema = z.object({
  upserts: z.partialRecord(collectionKey, z.array(rowSchema).max(500)).default({}),
  deletes: z.partialRecord(collectionKey, z.array(z.string().min(1).max(120)).max(500)).default({}),
});

export async function POST(request: Request) {
  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "请求格式不正确" }, { status: 400 });
    }
    const changes = parsed.data as unknown as ChangeSet;
    const { actor, collections } = await snapshot();

    const guarded = evaluateChanges(actor, collections, changes);
    const { accepted } = guarded;
    const violations = [...guarded.violations];
    if (violations.length === 0) violations.push(...checkIntegrity(collections, accepted));

    const hasAccepted =
      Object.values(accepted.upserts).some((v) => (v as Row[]).length > 0) ||
      Object.values(accepted.deletes).some((v) => (v as string[]).length > 0);

    if (violations.length > 0) {
      // 部分违规即整体拒绝，避免关联数据只写入一半造成状态不一致
      await appendServerAudit({
        actor,
        action: "写入被服务端拒绝",
        result: "失败",
        detail: violations.slice(0, 5).join("；"),
      });
      const fresh = await snapshot();
      return NextResponse.json(
        { ok: false, error: violations[0], violations, version: fresh.version, state: fresh.state },
        { status: violations.some((v) => v.startsWith("无权限")) ? 403 : 409 },
      );
    }

    let version = await getVersion();
    if (hasAccepted) version = await applyChanges(accepted, collections, actor.displayName);
    return NextResponse.json({ ok: true, version });
  } catch (error) {
    console.error("[api/state][POST]", error);
    return NextResponse.json({ ok: false, error: "写入失败，请稍后重试" }, { status: 500 });
  }
}
