import { cookies, headers } from "next/headers";
import { getUserEffectivePermissions } from "@/airport/services/domainLogic";
import type { Role, SystemUser } from "@/airport/types/domain";
import type { Actor } from "./guard";
import type { Collections } from "./state-repo";

export const SESSION_COOKIE = "airport_uid";
/**
 * 演示身份：平台尚未接入机场统一身份认证（SSO / AD / 密码策略），
 * 目前通过 httpOnly Cookie 选择演示账号；所有权限判定仍由服务端基于该账号的角色执行。
 * 接入生产认证时仅需替换 resolveActor 的身份来源。
 */
export const DEFAULT_DEMO_USER = "usr-01";

export async function getClientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "127.0.0.1";
}

export async function resolveActor(collections: Collections): Promise<{ actor: Actor; userId: string }> {
  const jar = await cookies();
  const userId = jar.get(SESSION_COOKIE)?.value || DEFAULT_DEMO_USER;
  const users = collections.users as unknown as SystemUser[];
  const user = users.find((u) => u.id === userId) ?? users.find((u) => u.id === DEFAULT_DEMO_USER) ?? users[0];
  const perms = getUserEffectivePermissions(user, { roles: collections.roles as unknown as Role[] });
  return {
    userId: user?.id ?? userId,
    actor: {
      id: user?.id ?? userId,
      displayName: user?.displayName ?? "未知用户",
      ip: await getClientIp(),
      perms,
    },
  };
}
