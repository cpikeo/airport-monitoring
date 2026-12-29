import { cookies, headers } from "next/headers";
import { meOf } from "./views";
import type { State } from "./store";
import type { User } from "@/domain/model";

export const COOKIE = "bs_session";

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value ?? "";
}
export function userFrom(s: State, token: string) {
  const session = s.sessions.find((x) => x.token === token && x.until > Date.now());
  const user = session && (s.users as User[]).find((u) => u.account === session.account && u.enabled);
  return user ? meOf(user, s.roles) : null;
}
/** 写请求须带自定义头（跨站无法在无 CORS 许可时附加），防 CSRF */
export async function sameOrigin() {
  return (await headers()).get("x-app") === "1";
}
export async function cookieOptions() {
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  return { httpOnly: true, path: "/", maxAge: 8 * 3600, secure, sameSite: secure ? ("none" as const) : ("lax" as const), partitioned: secure };
}
