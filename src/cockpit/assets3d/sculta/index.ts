/** Sculta 生产的 HERO / 关键设备几何（源文件与转换脚本见 models-src/） */
import type { MatKey } from "../materials";
import type { Node, V3 } from "../kit";
import bs5g from "./bs5g.json";
import tower from "./tower.json";

const PARTS = { tower, bs5g } as unknown as Record<"tower" | "bs5g", Partial<Record<MatKey, number[]>>>;

export function addSculta(node: Node, name: keyof typeof PARTS, at: V3 = [0, 0, 0]) {
  for (const [material, v] of Object.entries(PARTS[name]) as [MatKey, number[]][])
    for (let i = 0; i + 8 < v.length; i += 9)
      node.face(material, [0, 3, 6].map((k): V3 => [v[i + k] + at[0], v[i + k + 1] + at[1], v[i + k + 2] + at[2]]));
}
