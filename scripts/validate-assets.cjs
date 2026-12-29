/* 校验 public/models 全部 GLB 并更新清单。用法：TOOLS=/path/node_modules node scripts/validate-assets.cjs */
const fs = require("fs");
const path = require("path");
const validator = require(path.join(process.env.TOOLS || "node_modules", "gltf-validator"));
const dir = path.join(__dirname, "..", "public", "models");
(async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json")));
  let errors = 0;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".glb")).sort();
  for (const file of files) {
    const bytes = fs.readFileSync(path.join(dir, file));
    const r = await validator.validateBytes(new Uint8Array(bytes));
    errors += r.issues.numErrors;
    let a = manifest.assets.find((x) => x.file === file);
    if (file.startsWith("sign.hold.")) {
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
      const acc = json.meshes.flatMap((m) => m.primitives.map((p) => json.accessors[p.attributes.POSITION]));
      const size = [0, 1, 2].map((i) => +(Math.max(...acc.map((x) => x.max[i])) - Math.min(...acc.map((x) => x.min[i]))).toFixed(2));
      const entry = { file, id: file.replace(".glb", ""), name: `跑道等待位置指示牌 ${file.split(".")[2]}`, lod: 0, class: "Secondary", trust: "概念模型", basis: "通用构型；布设位置为示意", triangles: r.info.totalTriangleCount, sizeMeters: size, bytes: bytes.length, source: "项目原创：scripts/assets-src（Sculta 0.6.0, MIT 工具）", license: "项目原创", materials: (json.materials || []).map((m) => m.name) };
      if (a) Object.assign(a, entry);
      else manifest.assets.push((a = entry));
    }
    if (a) a.validator = { errors: r.issues.numErrors, warnings: r.issues.numWarnings };
    else console.log("NOT IN MANIFEST", file);
  }
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`${files.length} GLB, validator errors: ${errors}`);
  console.log(JSON.stringify(manifest.assets.filter((a) => a.id.startsWith("sign.hold.A")).map((a) => [a.sizeMeters, a.triangles, a.validator])));
})();
