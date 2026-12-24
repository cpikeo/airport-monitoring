#!/usr/bin/env node
/** Derive src/data/geo/baoshan-osm.generated.json (GeoJSON + provenance) from the raw Overpass response kept in data/geo/raw. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rawPath = join(ROOT, "data/geo/raw/overpass-baoshan-20261224.json");
const rawBuf = readFileSync(rawPath);
const raw = JSON.parse(rawBuf);
const r6 = (n) => Math.round(n * 1e6) / 1e6;
const coords = (e) => e.geometry.map((p) => [r6(p.lon), r6(p.lat)]);
const isClosed = (c) => c.length > 3 && c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1];
const features = [];
for (const e of raw.elements) {
  if (e.type !== "way" || !e.geometry) continue;
  const t = e.tags ?? {};
  const c = coords(e);
  let kind = null, geomType = "LineString";
  if (t.aeroway === "aerodrome") { kind = "aerodrome"; geomType = "Polygon"; }
  else if (t.aeroway === "runway") kind = "runway";
  else if (t.aeroway === "taxiway") kind = "taxiway";
  else if (t.aeroway === "apron") { kind = "apron"; geomType = "Polygon"; }
  else if (t.aeroway === "terminal") { kind = "terminal"; geomType = "Polygon"; }
  else if (t.building) { kind = "building"; geomType = "Polygon"; }
  else if (t.highway) kind = t.highway.startsWith("service") ? "service_road" : "road";
  if (!kind) continue;
  if (geomType === "Polygon" && !isClosed(c)) continue;
  features.push({
    type: "Feature",
    properties: { kind, osm_id: e.id, name: t.name ?? null, highway: t.highway ?? null, osm_source: t.source ?? null },
    geometry: geomType === "Polygon" ? { type: "Polygon", coordinates: [c] } : { type: "LineString", coordinates: c },
  });
}
const out = {
  type: "FeatureCollection",
  metadata: {
    dataset: "OpenStreetMap — Baoshan Yunrui Airport (ZPBS) aeroway / building / highway extract",
    source: "OpenStreetMap contributors via Overpass API (mirror: maps.mail.ru/osm/tools/overpass)",
    license: "ODbL 1.0 — © OpenStreetMap contributors (attribution required, share-alike on derived databases)",
    retrieved_at: "2026-12-24T02:57:00Z",
    raw_file: "data/geo/raw/overpass-baoshan-20261224.json",
    raw_sha256: createHash("sha256").update(rawBuf).digest("hex"),
    spatial_reference: "WGS84 (EPSG:4326) lon/lat, degrees",
    vertical_reference: "none (2D data)",
    accuracy: "Not surveyed. Runway/taxiway/apron geometry in OSM is community-traced (runway way carries source=bing). Typical positional error several metres; NOT usable for engineering or safety decisions.",
    verification_status: "PROVISIONAL",
    known_issues: ["OSM aerodrome ICAO tag reads 'SPBS' (official ICAO is ZPBS) — tag not used", "Runway OSM line length is shorter than the published 2400 m — OSM line used for registration"],
    bbox_query: [25.0, 99.12, 25.1, 99.22],
    feature_count: features.length,
  },
  features,
};
writeFileSync(join(ROOT, "src/data/geo/baoshan-osm.generated.json"), JSON.stringify(out));
const c = {}; for (const f of features) c[f.properties.kind] = (c[f.properties.kind] ?? 0) + 1;
console.log(c);
