/**
 * 场景渲染基础：模型图元加载（LOD / 图层 / 光照）与静态场景装配。
 */
import type * as CesiumNS from "cesium";
import { setGround } from "../assets3d/architecture";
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
  draped?: boolean;
}

export class World {
  readonly groups = new Map<LayerKey, { show: boolean }[]>();
  readonly visible = {} as Record<LayerKey, boolean>;
  ground: (lon: number, lat: number) => number = () => 0;
  private readonly ibl: CesiumNS.ImageBasedLighting;
  private destroyed = false;
  pending = 0;
  loaded = 0;
  /** 程序化道面与道路：卫星影像本身即真实道面，仅在暗色 / 离线底图下显示 */
  private readonly draped: { layer: LayerKey; item: { show: boolean } }[] = [];
  private drapedVisible = false;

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
    this.setDrapedVisible(this.drapedVisible);
  }

  setDrapedVisible(on: boolean) {
    this.drapedVisible = on;
    for (const d of this.draped) d.item.show = on && this.visible[d.layer] !== false;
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
      if (o.draped && o.layer) {
        this.draped.push({ layer: o.layer, item: m });
        this.setDrapedVisible(this.drapedVisible);
      }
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
    await put("env.airfield", "runway", { shadows: false, draped: true });
    await put("bld.terminal.t1", "terminal", { far: 2600 });
    await put("bld.terminal.t1", "terminal", { lod: 1, near: 2600 });
    await put("bld.tower", "facilities", { far: 2600 });
    await put("bld.tower", "facilities", { lod: 1, near: 2600 });
    await put("env.facilities", "facilities", { far: 3000 });
    await put("env.facilities", "facilities", { lod: 1, near: 3000 });
    await put("env.navaids", "runway");
    await put("env.perimeter", "perimeter", { far: 2600, shadows: false });
    await put("env.perimeter", "perimeter", { lod: 1, near: 2600, far: 12000, shadows: false });
    await put("env.roads", "perimeter", { shadows: false, draped: true });
    await put("env.buildings", "facilities", { far: 14000 });
    await put("env.vegetation", "facilities", { far: 2000, shadows: false });
  }

  destroy() {
    this.destroyed = true;
  }
}
