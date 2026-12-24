import { NextResponse } from "next/server";
import { osmGeo } from "@/spatial/server";

export const dynamic = "force-static";

/** Static, provenance-tagged OSM extract (PROVISIONAL). Keeps the 60 KB dataset out of the JS bundle. */
export function GET() {
  return NextResponse.json(osmGeo, { headers: { "Cache-Control": "public, max-age=3600" } });
}
