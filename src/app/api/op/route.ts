import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { records } from "@/db/schema";
import { readState, writeState } from "@/server/store";
import { sameOrigin, sessionToken, userFrom } from "@/server/session";
import { runOp } from "@/server/ops";

export async function POST(req: Request) {
  if (!(await sameOrigin())) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
  const token = await sessionToken();
  try {
    const { op, args } = await req.json();
    // 演示环境复位：仅内置管理员且 DEMO_MODE 未关闭；清空后下次读取重新播种，全部会话失效
    if (op === "demo.reset") {
      const me = userFrom(await readState(), token);
      if (!me?.admin || process.env.DEMO_MODE === "false") return NextResponse.json({ error: "没有该操作权限" }, { status: 403 });
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
        await tx.delete(records);
      });
      return NextResponse.json({ ok: true });
    }
    const result = await writeState((s) => {
      const me = userFrom(s, token);
      if (!me) throw Object.assign(new Error("会话已失效，请重新登录"), { status: 401 });
      return runOp(s, me, String(op), args);
    });
    return NextResponse.json({ ok: true, result: result ?? null });
  } catch (e) {
    const err = e as Error & { status?: number; code?: string };
    // 数据库类异常不向客户端透出细节
    const internal = "code" in err || "query" in err || "cause" in err;
    if (internal) console.error(err);
    return NextResponse.json({ error: internal ? "业务服务暂不可用，请稍后重试" : err.message }, { status: err.status ?? (internal ? 503 : 400) });
  }
}
