import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { HttpError, command, login, logout, mutate, readState, reset, userFor } from "@/server/core";
import { DEMO_CODE } from "@/platform/lib/roles";

export const dynamic = "force-dynamic";
const COOKIE = "apm_session";

const tokenOf = (req: NextRequest) => req.headers.get("x-session") || req.cookies.get(COOKIE)?.value;

function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: "服务暂时不可用" }, { status: 500 });
}

type Ctx = { params: Promise<{ action: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { action } = await params;
  try {
    if (action === "health") {
      await db.execute(sql`select 1`);
      return NextResponse.json({ ok: true });
    }
    if (action === "state") {
      const since = req.nextUrl.searchParams.get("since");
      const user = await userFor(tokenOf(req));
      return NextResponse.json(await readState(user, since == null ? undefined : Number(since)));
    }
    return NextResponse.json({ error: "不存在的接口" }, { status: 404 });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { action } = await params;
  try {
    // 仅接受同源 JSON 请求，阻止跨站表单提交
    if (!req.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "请求格式不正确");
    const body = await req.json().catch(() => ({}));
    if (action === "login") {
      if (body.code !== DEMO_CODE) throw new HttpError(401, "验证码不正确");
      const r = await login(String(body.account ?? "").trim(), String(body.password ?? ""));
      const res = NextResponse.json(r);
      const secure = req.headers.get("x-forwarded-proto") === "https";
      res.cookies.set(COOKIE, r.token, { httpOnly: true, path: "/", maxAge: 7 * 86400, secure, sameSite: secure ? "none" : "lax" });
      return res;
    }
    const token = tokenOf(req);
    if (action === "logout") {
      if (token) await logout(token);
      const res = NextResponse.json({ ok: true });
      res.cookies.delete(COOKIE);
      return res;
    }
    const user = await userFor(token);
    if (action === "records") {
      await mutate(user, body);
      return NextResponse.json({ ok: true });
    }
    if (action === "runway") return NextResponse.json(await command(user, body));
    if (action === "reset") {
      await reset(user);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "不存在的接口" }, { status: 404 });
  } catch (e) {
    return fail(e);
  }
}
