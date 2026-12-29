import { NextResponse } from "next/server";
import { readState } from "@/server/store";
import { sessionToken, userFrom } from "@/server/session";
import { boardOf, snapshotData } from "@/server/views";
import { nowSecond } from "@/server/time";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const s = await readState();
    const me = userFrom(s, await sessionToken());
    if (!me) return NextResponse.json({ error: "未登录或会话已失效" }, { status: 401 });
    const rev = s.meta[0]?.value ?? 0;
    const now = nowSecond();
    // 版本与分钟均未变化时返回轻量响应（授权、超时等按分钟派生）
    const tag = `${rev}:${now.slice(0, 16)}:${me.account}`;
    if (new URL(req.url).searchParams.get("tag") === tag) return NextResponse.json({ unchanged: true, now });
    return NextResponse.json({ tag, rev, now, me, data: snapshotData(s, me), board: boardOf(s, me) });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "业务服务暂不可用" }, { status: 503 });
  }
}
