import { NextResponse } from "next/server";
import { isCollection } from "@/lib/collections";
import { applyMutation, loadAll, resetAll, type Mutation } from "@/lib/server-data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await loadAll());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: Partial<Mutation>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }
  if (
    !isCollection(body.collection) ||
    !body.key ||
    !["create", "update", "delete"].includes(body.op ?? "") ||
    (body.op !== "delete" && (typeof body.data !== "object" || body.data === null))
  ) {
    return NextResponse.json({ error: "参数不合法" }, { status: 400 });
  }
  try {
    await applyMutation(body as Mutation);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 409 });
  }
}

/** 演示环境复位：恢复全部初始数据 */
export async function DELETE() {
  try {
    await resetAll();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
