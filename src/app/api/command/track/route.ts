import { NextResponse } from "next/server";
import { trackOf } from "@/spatial/sim";
import { getWorld } from "@/spatial/server";

export const dynamic = "force-dynamic";
const MAX_SPAN = 24 * 3600 * 1000;

/** GET /api/command/track?object_id=&from=&to=&step=<seconds> — history of one object (queried by object and time window). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get("object_id");
  const from = Date.parse(q.get("from") ?? ""), to = Date.parse(q.get("to") ?? "");
  const step = Math.min(Math.max(Number(q.get("step") ?? 5), 1), 600) * 1000;
  if (!id || id.length > 80 || !Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > MAX_SPAN) {
    return NextResponse.json({ error: "参数不合法：需要 object_id、from、to（ISO 8601，跨度 ≤ 24 h）" }, { status: 400 });
  }
  try {
    const track = trackOf(await getWorld(), id, from, to, step);
    if (!track) return NextResponse.json({ error: "对象不存在" }, { status: 404 });
    return NextResponse.json(track, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
