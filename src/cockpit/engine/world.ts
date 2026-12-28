/**
 * 场景渲染基础：模型图元加载（LOD / 图层 / 光照）、助航灯光、净空边界与传感覆盖。
 */
import type * as CesiumNS from "cesium";
import { RUNWAY_ENDS } from "../data/baoshanSurvey";
import { OSM_TAXIWAYS } from "../data/surroundings";
import { airfieldPoint, RWY_LEN, setGround } from "../assets3d/architecture";
import { assetUrl, invalidateEnvironment } from "../assets3d/catalog";
import { ZPBS_ARP, enuToGeo } from "../utils/geospatial";
import type { LayerKey } from "../types";
import { loadGround } from "./terrain";

export const SUN = { azimuth: 122, elevation: 27 };

export interface ModelOptions {
  id?: string;
  layer?: LayerKey;
  lod?: 0 | 1;
  near?: number;
  far?: number;
  matrix?: CesiumNS.Matrix4;
  minimumPixelSize?: number;
  maximumScale?: number;
  shadows?: boolean;
  animate?: boolean;
  animationRate?: number;
}

export class World {
  readonly groups = new Map<LayerKey, { show: boolean }[]>();
  readonly visible = {} as Record<LayerKey, boolean>;
  ground: (lon: number, lat: number) => number = () => 0;
  private readonly ibl: CesiumNS.ImageBasedLighting;
  private destroyed = false;
  pending = 0;
  loaded = 0;

  constructor(
    private readonly C: typeof CesiumNS,
    private readonly viewer: CesiumNS.Viewer,
  ) {
    const k = (x: number, y: number, z: number) => new C.Cartesian3(x, y, z);
    this.ibl = new C.ImageBasedLighting();
    this.ibl.sphericalHarmonicCoefficients = [k(0.62, 0.7, 0.85), k(0.06, 0.08, 0.12), k(0.1, 0.12, 0.16), k(0.08, 0.06, 0.04), k(0, 0, 0), k(0, 0, 0), k(0, 0, 0), k(0, 0, 0), k(0, 0, 0)];
  }

  /** 将图元登记到图层；后续由图层开关统一控制 */
  register<T extends { show: boolean }>(layer: LayerKey, item: T) {
    let g = this.groups.get(layer);
    if (!g) this.groups.set(layer, (g = []));
    g.push(item);
    item.show = this.visible[layer] !== false;
    return item;
  }

  setLayers(layers: Record<LayerKey, boolean>) {
    Object.assign(this.visible, layers);
    for (const [k, items] of this.groups) for (const i of items) i.show = layers[k];
  }

  anchor(lon: number, lat: number, height = 0, headingDeg = 0) {
    const C = this.C;
    return C.Transforms.headingPitchRollToFixedFrame(
      C.Cartesian3.fromDegrees(lon, lat, height),
      new C.HeadingPitchRoll(C.Math.toRadians(headingDeg - 90), 0, 0),
    );
  }

  async model(assetId: string, o: ModelOptions = {}) {
    const C = this.C;
    this.pending++;
    try {
      const m = await C.Model.fromGltfAsync({
        url: assetUrl(assetId, o.lod ?? 0),
        id: o.id,
        modelMatrix: o.matrix ?? this.anchor(ZPBS_ARP.lon, ZPBS_ARP.lat),
        scene: this.viewer.scene,
        minimumPixelSize: o.minimumPixelSize,
        maximumScale: o.maximumScale,
        shadows: o.shadows === false ? C.ShadowMode.RECEIVE_ONLY : C.ShadowMode.ENABLED,
        imageBasedLighting: this.ibl,
        environmentMapOptions: { enabled: false },
        incrementallyLoadTextures: false,
        distanceDisplayCondition: o.near || o.far ? new C.DistanceDisplayCondition(o.near ?? 0, o.far ?? Number.MAX_VALUE) : undefined,
      });
      if (this.destroyed) {
        m.destroy();
        return null;
      }
      if (o.animate !== false)
        m.readyEvent.addEventListener(() => {
          m.activeAnimations.addAll({ loop: C.ModelAnimationLoop.REPEAT, multiplier: o.animationRate ?? 1 });
        });
      this.viewer.scene.primitives.add(m);
      if (o.layer) this.register(o.layer, m);
      this.loaded++;
      return m;
    } catch (e) {
      console.warn("模型加载失败", assetId, e);
      return null;
    } finally {
      this.pending--;
    }
  }

  /** 静态场景：先取地面高程，再分帧生成，避免长时间阻塞主线程 */
  async buildStatic() {
    this.ground = await loadGround();
    setGround((e, n) => {
      const g = enuToGeo({ east: e, north: n, up: 0 });
      return this.ground(g.lon, g.lat);
    });
    invalidateEnvironment();
    const yieldFrame = () => new Promise((r) => setTimeout(r, 16));
    const put = async (id: string, layer: LayerKey, o: ModelOptions = {}) => {
      if (this.destroyed) return;
      await this.model(id, { id: `asset:${id}`, layer, animate: true, ...o });
      await yieldFrame();
    };
    await put("env.airfield", "runway", { shadows: false });
    await put("bld.terminal.t1", "terminal", { far: 2600 });
    await put("bld.terminal.t1", "terminal", { lod: 1, near: 2600 });
    await put("bld.tower", "facilities", { far: 2600 });
    await put("bld.tower", "facilities", { lod: 1, near: 2600 });
    await put("env.facilities", "facilities", { far: 3000 });
    await put("env.facilities", "facilities", { lod: 1, near: 3000 });
    await put("env.navaids", "runway");
    await put("env.perimeter", "perimeter", { far: 2600, shadows: false });
    await put("env.perimeter", "perimeter", { lod: 1, near: 2600, far: 12000, shadows: false });
    await put("env.roads", "perimeter", { shadows: false });
    await put("env.buildings", "facilities", { far: 14000 });
    await put("env.vegetation", "facilities", { far: 9000, shadows: false });
  }

  /** 助航灯光（布局按通用规范示意） */
  lights() {
    const C = this.C;
    const points = this.register("runway", this.viewer.scene.primitives.add(new C.PointPrimitiveCollection()) as CesiumNS.PointPrimitiveCollection);
    const scale = new C.NearFarScalar(300, 1.3, 9000, 0.35);
    const lamp = (lon: number, lat: number, css: string, size = 3.4, h = 0.8) =>
      points.add({ position: C.Cartesian3.fromDegrees(lon, lat, h), color: C.Color.fromCssColorString(css), pixelSize: size, scaleByDistance: scale });
    const at = (s: number, c: number, css: string, size?: number) => {
      const [e, n] = airfieldPoint(s, c);
      const g = enuToGeo({ east: e, north: n, up: 0 });
      lamp(g.lon, g.lat, css, size);
    };
    const w = ZPBS_ARP.runwayWidthM / 2 + 1.5;
    for (let s = 0; s <= RWY_LEN; s += 60)
      for (const c of [-w, w]) at(s, c, s < 600 || s > RWY_LEN - 600 ? "#ffd27a" : "#fff6e2");
    for (let c = -w; c <= w; c += 4) {
      at(-1.5, c, "#43f0a0", 4);
      at(RWY_LEN + 1.5, c, "#43f0a0", 4);
    }
    for (let d = 30; d <= 420; d += 30)
      for (const s of [-d, RWY_LEN + d]) {
        at(s, 0, "#fff6e2", 3);
        if (d === 300) for (let c = -12; c <= 12; c += 3) at(s, c, "#fff6e2", 3);
      }
    for (const [s, side] of [[300, 1], [RWY_LEN - 300, -1]])
      for (let i = 0; i < 4; i++) at(s, side * (w + 14 + i * 9), i < 2 ? "#ff4a40" : "#ffffff", 5);
    for (const t of OSM_TAXIWAYS)
      for (let i = 0; i + 3 < t.length; i += 2) {
        const len = Math.hypot(t[i + 2] - t[i], t[i + 3] - t[i + 1]);
        for (let d = 0; d < len; d += 30) {
          const g = enuToGeo({ east: t[i] + ((t[i + 2] - t[i]) * d) / len, north: t[i + 1] + ((t[i + 3] - t[i + 1]) * d) / len, up: 0 });
          lamp(g.lon, g.lat, "rgba(70,150,255,0.85)", 2.4);
        }
      }
    return RUNWAY_ENDS;
  }

  destroy() {
    this.destroyed = true;
  }
}
