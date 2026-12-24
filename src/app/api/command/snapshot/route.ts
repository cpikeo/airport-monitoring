import { NextResponse } from "next/server";
import { snapshotAt } from "@/spatial/sim";
import { getWorld } from "@/spatial/server";

export const dynamic = "force-dynamic";

/** GET /api/command/snapshot?at=<ISO-8601 with zone> — state of every spatial object at `at` (live and replay use the same call). */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("at");
  const at = raw ? Date.parse(raw) : Date.now();
  if (!Number.isFinite(at)) return NextResponse.json({ error: "参数 at 必须是带时区的 ISO 8601 时间" }, { status: 400 });
  try {
    const world = await getWorld();
    const snap = snapshotAt(world, at, Date.now());
    return NextResponse.json({ ...snap, alertPos: world.alertPos }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
