import { NextResponse } from "next/server";
import { z } from "zod";
import { loadCollections } from "@/server/state-repo";
import { SESSION_COOKIE, getClientIp } from "@/server/session";
import { appendServerAudit } from "@/server/audit";
import { getUserEffectivePermissions } from "@/airport/services/domainLogic";
import type { Role, SystemUser } from "@/airport/types/domain";

export const dynamic = "force-dynamic";

const schema = z.object({ userId: z.string().min(1).max(60) });

/** 切换演示操作账号（未接入统一身份认证；见 src/server/session.ts 说明） */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "请求格式不正确" }, { status: 400 });

  const collections = await loadCollections();
  const users = collections.users as unknown as SystemUser[];
  const user = users.find((u) => u.id === parsed.data.userId);
  if (!user) return NextResponse.json({ ok: false, error: "账号不存在" }, { status: 404 });
  if (user.status !== "启用") return NextResponse.json({ ok: false, error: "账号已被禁用，无法登录" }, { status: 403 });

  const perms = getUserEffectivePermissions(user, { roles: collections.roles as unknown as Role[] });
  await appendServerAudit({
    actor: { id: user.id, displayName: user.displayName, ip: await getClientIp(), perms },
    action: "切换演示操作账号",
    result: "成功",
    category: "登录日志",
    module: "系统鉴权",
    target: user.username,
    detail: `当前控制台视角切换为「${user.displayName}」。`,
  });

  const res = NextResponse.json({ ok: true, userId: user.id });
  res.cookies.set(SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
