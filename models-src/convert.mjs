/**
 * Sculta GLB → 按项目 PBR 材质分组的三角形数据，供 assets3d 资产管线复用
 * （统一 AO / UV / LOD / 检视器 / 导出校验）。
 * 用法：npx sculta-3d@0.5.1 eval --strict --scene --out models-src/tower.glb models-src/tower.sculta
 *       node models-src/convert.mjs
 */
import fs from "node:fs";

const MAP = {
  podium_stone: "stone", band_glass: "skyGlass", titanium: "roofEdge", concrete: "stucco", fin_titanium: "membrane",
  slot_glass: "skyGlass", collar_titanium: "titanium", service_glass: "skyGlass", deck: "steelDark", rail_metal: "steel",
  cab_glass: "glass", mullion: "membrane", roof_titanium: "roofEdge", radome: "tankWhite", obstruction_red: "lampRed",
  pad_concrete: "concrete", galvanized: "steel", cabinet: "tankWhite", dark_steel: "steelDark", antenna_white: "membrane",
  array_face: "skyGlass", status_cyan: "statusOk",
};
const SIZE = { 5121: 1, 5123: 2, 5125: 4 };

for (const name of ["tower", "bs5g"]) {
  const file = fs.readFileSync(new URL(`./${name}.glb`, import.meta.url));
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + jsonLength));
  const bin = file.subarray(28 + jsonLength);
  const out = {};
  let triangles = 0;
  for (const mesh of gltf.meshes)
    for (const p of mesh.primitives) {
      const source = gltf.materials[p.material].name;
      const key = MAP[source];
      if (!key) throw new Error(`未映射材质 ${source}`);
      const pa = gltf.accessors[p.attributes.POSITION], pv = gltf.bufferViews[pa.bufferView];
      const stride = pv.byteStride ?? 12, base = (pv.byteOffset ?? 0) + (pa.byteOffset ?? 0);
      const ia = gltf.accessors[p.indices], iv = gltf.bufferViews[ia.bufferView];
      const ib = (iv.byteOffset ?? 0) + (ia.byteOffset ?? 0), n = SIZE[ia.componentType];
      const list = (out[key] ??= []);
      for (let i = 0; i < ia.count; i++) {
        const at = base + bin.readUIntLE(ib + i * n, n) * stride;
        for (let k = 0; k < 3; k++) list.push(Math.round(bin.readFloatLE(at + k * 4) * 1000) / 1000);
      }
      triangles += ia.count / 3;
    }
  fs.writeFileSync(new URL(`../src/cockpit/assets3d/sculta/${name}.json`, import.meta.url), JSON.stringify(out));
  console.log(name, triangles, "tris");
}
