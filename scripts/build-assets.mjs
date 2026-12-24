#!/usr/bin/env node
/**
 * Asset Pipeline — Sculta → GLB → verification → manifest.
 *
 *   node scripts/build-assets.mjs
 *
 * Sculta is run as an EXTERNAL CLI (npm package `sculta-3d`, WASM build) pinned below.
 * It is never bundled into the Next.js app (Sculta is GPL-3.0-or-later; see docs/ASSET_PIPELINE.md).
 *
 * Per asset: parameter override → Sculta strict eval → GLB + PNG preview export →
 * geometry QA (watertight / non-manifold / boundary / degenerate / NaN / volume / components) →
 * GLB re-parse (axis conversion + bbox cross-check) → GLB re-import via `sculta inspect` → SHA-256 → manifest.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCULTA_PKG = "sculta-3d@0.4.8";
const MAX_GLB_BYTES = 512 * 1024;
const OUT_DIR = join(ROOT, "public/models");
const PREVIEW_DIR = join(OUT_DIR, "previews");
const MANIFEST = join(ROOT, "src/data/assets/manifest.generated.json");
mkdirSync(PREVIEW_DIR, { recursive: true });
mkdirSync(dirname(MANIFEST), { recursive: true });

/** Vehicle variants share one parametric script; only parameters differ. */
const VEH = (id, name, kind, params) => ({
  id, name, type: "VEHICLE", script: "vehicle", final: "vehicle", params, lod: "L1",
  role: `机场保障车辆 · ${kind}（L1 体量模型，非具体车型）`,
});

const ASSETS = [
  { id: "SENSOR_5GA_001", name: "5G-A 通感基站", type: "EQUIPMENT", script: "sensor_5ga", final: "station", params: {}, role: "5G-A 通感一体基站（三扇区）", lod: "L2" },
  { id: "SENSOR_RADAR_001", name: "监视雷达", type: "EQUIPMENT", script: "sensor_radar", final: "radar", params: {}, role: "监视雷达（资产库，尚未部署到场景）", lod: "L2" },
  { id: "SENSOR_OPTICAL_001", name: "光电转台", type: "EQUIPMENT", script: "sensor_optical", final: "turret", params: {}, role: "光电监测转台（资产库，尚未部署到场景）", lod: "L2" },
  VEH("VEHICLE_SERVICE_001", "巡检车", "巡检车", { paint_r: 0.92, paint_g: 0.64, paint_b: 0.12 }),
  VEH("VEHICLE_TUG_001", "牵引车", "牵引车", { body_l: 3.6, body_w: 1.8, body_h: 1.3, wheelbase: 2.2, cab_l: 1.5, paint_r: 0.32, paint_g: 0.42, paint_b: 0.55 }),
  VEH("VEHICLE_SHUTTLE_001", "摆渡车", "摆渡车", { body_l: 9.5, body_w: 2.5, body_h: 2.4, wheelbase: 5.8, wheel_r: 0.5, wheel_w: 0.36, cab_l: 2.2, cab_h: 1.2, paint_r: 0.86, paint_g: 0.88, paint_b: 0.9 }),
  VEH("VEHICLE_FIRE_001", "消防车", "消防车", { body_l: 7.8, body_w: 2.5, body_h: 2.2, wheelbase: 4.6, wheel_r: 0.54, wheel_w: 0.38, cab_l: 2.4, cab_h: 1.2, paint_r: 0.72, paint_g: 0.1, paint_b: 0.08 }),
  VEH("VEHICLE_FUEL_001", "加油车", "加油车", { body_l: 8.2, body_w: 2.5, body_h: 2.3, wheelbase: 5.0, wheel_r: 0.52, wheel_w: 0.36, cab_l: 2.2, cab_h: 1.1, paint_r: 0.7, paint_g: 0.73, paint_b: 0.76 }),
  VEH("VEHICLE_SPECIAL_001", "特种车", "特种车", { body_l: 5.8, body_w: 2.1, body_h: 1.7, wheelbase: 3.5, paint_r: 0.85, paint_g: 0.42, paint_b: 0.1 }),
  { id: "TARGET_DRONE_001", name: "无人机（符号模型）", type: "TARGET_SYMBOL", script: "drone", final: "drone", params: {}, role: "无人机目标符号模型：仅表达目标类别，不代表具体机型", lod: "L1" },
  { id: "TARGET_BIRD_001", name: "鸟类（符号模型）", type: "TARGET_SYMBOL", script: "bird", final: "bird", params: {}, role: "鸟类目标符号模型：仅表达目标类别，不代表具体鸟种", lod: "L1" },
];

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const run = (args, input) => {
  const r = spawnSync("npx", ["-y", SCULTA_PKG, ...args], { cwd: ROOT, input, encoding: "utf8", timeout: 120_000, maxBuffer: 32 * 1024 * 1024 });
  return { code: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
};

function applyParams(src, params) {
  let out = src;
  for (const [k, v] of Object.entries(params)) {
    const re = new RegExp(`^(${k}\\s*=\\s*)[-+0-9.eE]+\\s*$`, "m");
    if (!re.test(out)) throw new Error(`parameter "${k}" is not declared in script`);
    out = out.replace(re, `$1${v}`);
  }
  return out;
}

function parseGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("not a GLB (bad magic)");
  if (buf.readUInt32LE(4) !== 2) throw new Error("GLB version != 2");
  if (buf.readUInt32LE(8) !== buf.length) throw new Error("GLB length header mismatch");
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error("first chunk is not JSON");
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of json.meshes ?? []) for (const p of m.primitives) {
    const a = json.accessors[p.attributes.POSITION];
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min[i]); hi[i] = Math.max(hi[i], a.max[i]); }
  }
  return { json, lo, hi };
}

const versionRun = run(["--version"]);
const TOOL_VERSION = (versionRun.out.trim().split("\n")[0] || "unknown") + " (npm: " + SCULTA_PKG + ")";
console.log("tool:", TOOL_VERSION);

const records = [];
let failed = 0;
for (const a of ASSETS) {
  const tpl = readFileSync(join(ROOT, "assets/sculta", `${a.script}.sculta`), "utf8");
  const script = applyParams(tpl, a.params);
  const glbPath = join(OUT_DIR, `${a.id}.glb`);
  const pngPath = join(PREVIEW_DIR, `${a.id}.png`);
  // Only the final named part is exported (no --scene): helper parts are not part of the asset.
  const r = run(["eval", "--strict", "--json", "--out", glbPath, "--render", pngPath, "--view", "iso", "--size", "512", "-"], script);
  const checks = [];
  const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail }); if (!ok) failed++; };
  let part = null;
  try {
    const line = r.out.split("\n").find((l) => l.startsWith("{"));
    const j = JSON.parse(line);
    if (!j.ok) throw new Error(j.error);
    part = j.parts[a.final];
    if (!part) throw new Error(`final part "${a.final}" missing`);
  } catch (e) {
    check("sculta_eval", false, String(e.message ?? e) + " | exit=" + r.code);
  }
  if (!part) { records.push({ asset_id: a.id, verification_status: "FAILED", checks }); console.log("FAIL", a.id); continue; }

  check("sculta_exit_0", r.code === 0, `exit ${r.code}`);
  check("watertight", part.watertight, "");
  check("non_manifold_edges=0", part.non_manifold_edges === 0, String(part.non_manifold_edges));
  check("boundary_edges=0", part.boundary_edges === 0, String(part.boundary_edges));
  check("consistent_winding", part.consistent_winding, "");
  check("degenerate_faces=0", part.degenerate_faces === 0, String(part.degenerate_faces));
  check("nan_verts=0", part.nan_verts === 0, String(part.nan_verts));
  check("signed_volume>0", part.signed_volume > 0, part.signed_volume.toFixed(4));
  check("single_component", part.components === 1, String(part.components));

  const buf = readFileSync(glbPath);
  check("glb_size<=limit", buf.length <= MAX_GLB_BYTES, `${buf.length} B`);
  let glb;
  try {
    glb = parseGlb(buf);
    check("glb_parse", true, `meshes=${glb.json.meshes?.length} materials=${glb.json.materials?.length} accessors=${glb.json.accessors?.length}`);
    // Sculta Z-up → glTF Y-up applied exactly once: gltf (x, y, z) = sculta (x, z, -y)
    const [sx0, sy0, sz0] = part.bbox_min, [sx1, sy1, sz1] = part.bbox_max;
    const exp = { lo: [sx0, sz0, -sy1], hi: [sx1, sz1, -sy0] };
    const tol = 1e-3;
    const ok = [0, 1, 2].every((i) => Math.abs(glb.lo[i] - exp.lo[i]) < tol && Math.abs(glb.hi[i] - exp.hi[i]) < tol);
    check("glb_axis_bbox_matches_zup_to_yup", ok, `gltf lo=${glb.lo.map((n) => +n.toFixed(3))} hi=${glb.hi.map((n) => +n.toFixed(3))}`);
    check("glb_no_external_textures", !(glb.json.images?.length), `images=${glb.json.images?.length ?? 0}`);
  } catch (e) {
    check("glb_parse", false, String(e.message));
  }
  const re = run(["inspect", "--json", glbPath]);
  check("glb_reimport_inspect", re.code === 0, `exit ${re.code}`);

  const failedChecks = checks.filter((c) => !c.ok).map((c) => c.name);
  const now = new Date().toISOString();
  records.push({
    asset_id: a.id,
    asset_name: a.name,
    asset_type: a.type,
    role: a.role,
    source: "Sculta-Pipe parametric script (original, project-authored)",
    source_license: "Project-authored geometry; no third-party mesh or texture used. Sculta tool itself is GPL-3.0-or-later (run as external CLI).",
    modeling_tool: "Sculta",
    tool_version: TOOL_VERSION,
    script_path: `assets/sculta/${a.script}.sculta`,
    script_hash: sha256(Buffer.from(script)),
    parameters: a.params,
    model_version: "1.0.0",
    unit: "m",
    coordinate_system: "Sculta right-handed Z-up (authoring) → glTF 2.0 Y-up (exported once by Sculta)",
    axis: "Authoring: Z up, front = -Y. GLB: Y up, front = +Z.",
    origin: "Ground contact point at footprint centre (pivot = origin)",
    dimensions: { x: +part.size[0].toFixed(3), y: +part.size[1].toFixed(3), z: +part.size[2].toFixed(3) },
    bounding_box: { min: part.bbox_min.map((n) => +n.toFixed(3)), max: part.bbox_max.map((n) => +n.toFixed(3)) },
    glb_path: `/models/${a.id}.glb`,
    glb_bytes: buf.length,
    glb_sha256: sha256(buf),
    preview_path: `/models/previews/${a.id}.png`,
    lod_level: a.lod ?? "L2",
    material_info: (glb?.json.materials ?? []).map((m) => m.name),
    geometry_quality: {
      watertight: part.watertight, non_manifold_edges: part.non_manifold_edges, boundary_edges: part.boundary_edges,
      degenerate_faces: part.degenerate_faces, nan_verts: part.nan_verts, components: part.components,
      signed_volume_m3: +part.signed_volume.toFixed(4), triangles: part.tris,
    },
    checks,
    verification_status: failedChecks.length ? "FAILED" : "PROVISIONAL",
    verification_note: failedChecks.length
      ? `failed: ${failedChecks.join(", ")}`
      : "Automated geometry + GLB checks PASS. Real-world dimensions, placement in Cesium and visual review are not surveyed — PROVISIONAL.",
    created_at: now,
    updated_at: now,
  });
  console.log(failedChecks.length ? "FAIL" : "ok  ", a.id, `${buf.length}B`, `tris=${part.tris}`, failedChecks.join(","));
}

writeFileSync(MANIFEST, JSON.stringify({ generated_at: new Date().toISOString(), tool: TOOL_VERSION, assets: records }, null, 2) + "\n");
console.log(`manifest → ${MANIFEST} (${records.length} assets, ${failed} failed checks)`);
process.exit(failed ? 1 : 0);
