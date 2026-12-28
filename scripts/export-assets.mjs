/**
 * 导出三维资产库（GLB + manifest.json），并用 Khronos glTF-Validator 校验。
 * 依赖（按需安装，不进入生产包）：npm i --no-save playwright gltf-validator
 * 用法：npm run build && node scripts/export-assets.mjs
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const require = createRequire(import.meta.url);
const load = (name) => require(process.env.TOOLS_DIR ? path.join(process.env.TOOLS_DIR, name) : name);
const { chromium } = load("playwright");
const validator = load("gltf-validator");

const server = http.createServer((_, res) => {
  res.setHeader("content-type", "text/html");
  res.end(fs.readFileSync("dist/index.html"));
}).listen(4179);
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.goto("http://localhost:4179/#/cockpit");
await page.waitForFunction(() => window.__twin, null, { timeout: 120000 });
const assets = await page.evaluate(() => window.__twin.exportAssets());
await browser.close();
server.close();

const out = "assets/models";
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const manifest = [];
let errors = 0;
for (const { data, ...meta } of assets) {
  const bytes = Buffer.from(data, "base64");
  fs.writeFileSync(path.join(out, meta.file), bytes);
  const report = await validator.validateBytes(new Uint8Array(bytes), { maxIssues: 20 });
  errors += report.issues.numErrors;
  if (report.issues.numErrors) console.log(meta.file, report.issues.messages.filter((m) => m.severity === 0).slice(0, 3));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
  const sculta = meta.lod === 0 && ["bld.tower", "sen.5ga"].includes(meta.id);
  manifest.push({
    ...meta,
    source: sculta ? "项目原创：Sculta 脚本建模（models-src/）+ 代码建模" : "项目原创：src/cockpit/assets3d 代码建模",
    license: /OSM|OpenStreetMap|env\.(roads|buildings|vegetation|facilities|airfield)/.test(meta.id + meta.basis)
      ? "几何为项目原创；所含 OpenStreetMap 衍生位置数据按 ODbL 署名；Esri 影像描摹要素的使用授权待确认"
      : "项目原创，随仓库授权（仓库未声明开源许可证）",
    axis: { up: "+Y", forward: "+Z", unit: "meter" },
    materials: (gltf.materials ?? []).map((m) => m.name),
    pbr: { metallicRoughness: true, normalMaps: (gltf.materials ?? []).some((m) => m.normalTexture), ambientOcclusion: "顶点色烘焙" },
    validator: { errors: report.issues.numErrors, warnings: report.issues.numWarnings },
  });
}
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify({ units: "meter", upAxis: "Y", forwardAxis: "+Z", assets: manifest }, null, 2));
const total = manifest.reduce((s, a) => s + a.bytes, 0);
console.log(`${manifest.length} GLB, ${(total / 1048576).toFixed(1)} MB, validator errors: ${errors}, warnings: ${manifest.reduce((s, a) => s + a.validator.warnings, 0)}`);
