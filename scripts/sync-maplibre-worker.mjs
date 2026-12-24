#!/usr/bin/env node
/** Copies the MapLibre module worker next to the app (public/maplibre). Run after upgrading maplibre-gl. */
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(ROOT, "public/maplibre"), { recursive: true });
for (const f of ["maplibre-gl-worker.mjs"]) copyFileSync(join(ROOT, "node_modules/maplibre-gl/dist", f), join(ROOT, "public/maplibre", f));
console.log("maplibre worker synced");
