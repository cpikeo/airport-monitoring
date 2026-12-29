/**
 * 三维资产目录：统一 ID、分级、可信度、版本与 LOD。引擎、资产检视器与导出脚本共用。
 */
import { aircraft, bird, drone, person, sensor, vehicle } from "./aviation";
import { airfield, facilities, navaids, perimeter, surroundings, terminal, tower, vegetation, villages } from "./architecture";
import { assetStats, toGlb, type Node } from "./kit";

export type AssetClass = "Hero" | "Secondary" | "Environment";
/** 真实建模需测绘 / BIM 数据，本项目暂无 */
export type ModelTrust = "参考重建" | "概念模型" | "开放数据";

export interface AssetDef {
  id: string;
  name: string;
  cls: AssetClass;
  trust: ModelTrust;
  basis: string;
  build: (lod: 0 | 1) => Node;
  /** 是否提供独立的简化层级 */
  lod1?: boolean;
}

export const ASSET_VERSION = "2.2.0";

const def = (id: string, name: string, cls: AssetClass, trust: ModelTrust, basis: string, build: AssetDef["build"], lod1 = false): AssetDef =>
  ({ id, name, cls, trust, basis, build, lod1 });

const IMG = "影像目视数字化（WGS84），高度示意";
const TYPE = "公开典型机型尺度，非实机扫描";
const BIO = "物种典型体量与体态";
const DEV = "通用设备构型，非厂商型号";

export const CATALOG: AssetDef[] = [
  def("bld.terminal.t1", "T1 航站楼", "Hero", "参考重建", "Esri z18 影像：屋面轮廓、天窗、雨棚与廊桥位置；高度示意", (l) => terminal(l), true),
  def("bld.tower", "管制塔台", "Hero", "参考重建", "影像识别圆形管制室位置；形制为概念表达。LOD0 由 Sculta 建模（models-src/tower.sculta）", (l) => tower(l), true),
  def("air.a320.gear", "A320 级客机 · 地面", "Hero", "概念模型", TYPE, (l) => aircraft({ livery: "liveryBlue", gear: true, lod: l }), true),
  def("air.a320.air", "A320 级客机 · 空中", "Hero", "概念模型", TYPE, (l) => aircraft({ livery: "liveryRed", gear: false, lod: l }), true),
  def("air.a319.air", "A319 级客机 · 空中", "Hero", "概念模型", TYPE, (l) => aircraft({ livery: "liveryTeal", gear: false, length: 33.8, lod: l }), true),
  def("air.a319.gear", "A319 级客机 · 地面", "Hero", "概念模型", TYPE, (l) => aircraft({ livery: "liveryTeal", gear: true, length: 33.8, lod: l }), true),
  def("uav.quad", "多旋翼无人机", "Secondary", "概念模型", "轴距 0.9 m 级通用构型", () => drone()),
  def("bird.crane", "灰鹤", "Secondary", "概念模型", BIO, (l) => bird("crane", l), true),
  def("bird.egret", "白鹭", "Secondary", "概念模型", BIO, (l) => bird("egret", l), true),
  def("bird.buteo", "普通鵟", "Secondary", "概念模型", BIO, (l) => bird("buteo", l), true),
  def("bird.pigeon", "鸠鸽类", "Secondary", "概念模型", BIO, (l) => bird("pigeon", l), true),
  def("veh.arff", "机场消防车 6×6", "Secondary", "概念模型", DEV, (l) => vehicle("fire", l), true),
  def("veh.fuel", "航空加油车", "Secondary", "概念模型", DEV, (l) => vehicle("fuel", l), true),
  def("veh.patrol", "驱鸟巡逻车", "Secondary", "概念模型", DEV, (l) => vehicle("patrol", l), true),
  def("veh.follow", "引导车", "Secondary", "概念模型", DEV, (l) => vehicle("follow", l), true),
  def("hum.staff", "地面作业人员", "Secondary", "概念模型", "身高 1.75 m，反光背心", () => person()),
  def("sen.radar", "低空 / 探鸟雷达", "Secondary", "概念模型", DEV, (l) => sensor("radar", "statusOk", l), true),
  def("sen.eo", "光电识别塔", "Secondary", "概念模型", DEV, (l) => sensor("eo_ir", "statusOk", l), true),
  def("sen.adsb", "ADS-B 接收站", "Secondary", "概念模型", DEV, (l) => sensor("adsb", "statusOk", l), true),
  def("sen.acoustic", "定向声波驱鸟站", "Secondary", "概念模型", DEV, (l) => sensor("acoustic", "statusOk", l), true),
  def("sen.perimeter", "光纤周界节点", "Secondary", "概念模型", DEV, (l) => sensor("perimeter", "statusWarn", l), true),
  def("sen.5ga", "5G-A 通感基站", "Secondary", "概念模型", "通用构型，非厂商型号；LOD0 由 Sculta 建模（models-src/bs5g.sculta）", (l) => sensor("bs5g", "statusOk", l), true),
  def("sen.wind", "风向标", "Environment", "概念模型", "通用助航气象设施", () => sensor("weather", "statusOk")),
  def("env.airfield", "飞行区道面与标志", "Environment", "参考重建", "OSM 滑行道 / 影像跑道端点；标志按通用民航道面样式", () => airfield()),
  def("env.facilities", "机场附属建筑群", "Environment", "参考重建", IMG, (l) => facilities(l), true),
  def("env.perimeter", "飞行区围界", "Environment", "参考重建", IMG, (l) => perimeter(l), true),
  def("env.navaids", "助航与灯光设施", "Environment", "概念模型", "布局示意，非导航台站实测坐标", () => navaids()),
  def("env.roads", "周边道路与水系", "Environment", "开放数据", "© OpenStreetMap contributors", () => surroundings()),
  def("env.buildings", "周边建筑体块", "Environment", "开放数据", "© OpenStreetMap contributors，层高示意", () => villages()),
  def("env.vegetation", "植被实例", "Environment", "概念模型", "卫星影像分类推断点位", () => vegetation()),
];

const byId = new Map(CATALOG.map((a) => [a.id, a]));
export const assetDef = (id: string) => byId.get(id)!;

const nodes = new Map<string, Node>();
/** 地面高程就绪后丢弃提前生成的环境网格，使其重新贴合地形 */
export function invalidateEnvironment() {
  for (const k of [...nodes.keys()]) if (k.startsWith("env.")) nodes.delete(k);
}

export function assetNode(id: string, lod: 0 | 1 = 0) {
  const d = assetDef(id);
  const level = d.lod1 ? lod : 0;
  const key = `${id}@${level}`;
  let n = nodes.get(key);
  if (!n) nodes.set(key, (n = d.build(level)));
  return n;
}

const urls = new Map<string, string>();
export function assetUrl(id: string, lod: 0 | 1 = 0) {
  const key = `${id}@${assetDef(id).lod1 ? lod : 0}`;
  let url = urls.get(key);
  if (!url) urls.set(key, (url = URL.createObjectURL(new Blob([toGlb(assetNode(id, lod))], { type: "model/gltf-binary" }))));
  return url;
}

/** 业务目标 → 资产 ID（与引擎一致的唯一映射） */
export function targetAsset(t: { id: string; category: string; species?: string }, airborne: boolean) {
  if (t.category === "aircraft") {
    const a320 = t.id === "ac-mu5723" || (((t.id.length + t.id.charCodeAt(3) + 1) * 2654435761) >>> 0) / 4294967296 > 0.5;
    return `air.${a320 ? "a320" : "a319"}.${airborne ? "air" : "gear"}`;
  }
  if (t.category === "vehicle") return t.id.includes("arff") ? "veh.arff" : t.id.includes("fuel") ? "veh.fuel" : t.id.includes("fme") ? "veh.follow" : "veh.patrol";
  if (t.category === "personnel") return "hum.staff";
  if (t.category === "uav") return "uav.quad";
  if (t.category !== "bird") return null;
  const s = t.species ?? "";
  return s.includes("鹤") ? "bird.crane" : s.includes("鹭") ? "bird.egret" : s.includes("鵟") ? "bird.buteo" : "bird.pigeon";
}

export function releaseAssets() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
}

/** 导出全部资产（含 LOD1）与元数据清单 */
export function exportAssets() {
  return CATALOG.flatMap((d) =>
    ([0, 1] as const)
      .filter((l) => l === 0 || d.lod1)
      .map((lod) => {
        const bytes = new Uint8Array(toGlb(assetNode(d.id, lod)));
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        const s = assetStats(assetNode(d.id, lod));
        return {
          file: `${d.id}.lod${lod}.glb`,
          id: d.id,
          name: d.name,
          lod,
          class: d.cls,
          trust: d.trust,
          basis: d.basis,
          version: ASSET_VERSION,
          triangles: s.tris,
          sizeMeters: s.size.map((v) => +v.toFixed(2)),
          bytes: bytes.length,
          data: btoa(bin),
        };
      }),
  );
}
