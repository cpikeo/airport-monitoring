import "server-only";
import { loadAll } from "@/lib/server-data";
import { BASE_STATIONS } from "@/data/mock";
import geo from "@/data/geo/baoshan-osm.generated.json";
import { buildWorld, type BusinessInput, type GeoCollection, type World } from "./sim";

/**
 * BusinessDataAdapter (server): reads the existing business collections (records table) and builds the
 * spatial world from them. The world is rebuilt only when the relevant business rows change.
 */
let memo: { sig: string; at: number; world: World } | null = null;

export async function getWorld(): Promise<World> {
  if (memo && Date.now() - memo.at < 1500) return memo.world;
  const all = await loadAll();
  const biz: BusinessInput = {
    alerts: all.alerts as BusinessInput["alerts"],
    vehicles: all.vehicles as BusinessInput["vehicles"],
    terminals: all.terminals as BusinessInput["terminals"],
    runway: all.runway as BusinessInput["runway"],
    persons: all.persons as BusinessInput["persons"],
    stations: BASE_STATIONS,
  };
  const sig = JSON.stringify([biz.alerts.map((a) => [a.id, a.status, a.closed, a.time]), biz.vehicles, biz.terminals, biz.runway.map((r) => [r.id, r.enter, r.leave])]);
  if (memo && memo.sig === sig) { memo.at = Date.now(); return memo.world; }
  const world = buildWorld(biz, geo as unknown as GeoCollection);
  memo = { sig, at: Date.now(), world };
  return world;
}

export { geo as osmGeo };
