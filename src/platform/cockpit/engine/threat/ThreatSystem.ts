/**
 * 空间告警瞄点系统 Datum Lock。
 *
 * - 几何锚定在世界坐标（地形高度 + 台账高度），按相机距离做屏幕稳定缩放；
 * - 全部动画由 update() 单一写入（引擎 preRender），不创建任何定时器；
 * - 几何只在「等级 / 状态 / 选中」变化时重建，帧内只改矩阵与透明度；
 * - 标签为 DOM 层（清晰排印、可键盘操作、自动避让）。
 */
import type * as CesiumNS from "cesium";
import type { AlertItem } from "../../../data/mock";
import { chainage, lateral } from "../../datum";
import { schematicToGeo, schematicToRunway } from "../../model";
import { enuToGeo, runwayToEnu } from "../../utils/geospatial";
import { PATHS, ALERT_GLYPH } from "../sprites";
import * as G from "./geometry";
import {
  PALETTE, PHASE_LABEL, SEVERITY, TYPE_LABEL, byPriority, colorOf, phaseOf, severityOf, shortId,
  type Focus, type Phase, type Severity,
} from "./state";

type C3 = CesiumNS.Cartesian3;
type Cesium = typeof CesiumNS;

/** 超过该视距只保留机场聚合标签 */
const FAR = 8500;

export interface TrackInfo {
  key: string;
  position: C3;
  color: string;
  title: string;
  sub: string;
  following: boolean;
  history: C3[];
  planned: C3[];
}

interface Group {
  prim: CesiumNS.PolylineCollection | CesiumNS.Primitive;
  material: CesiumNS.Material;
  alpha: number;
  /** 面片图元需要抵消建模时的基准矩阵 */
  inverse?: CesiumNS.Matrix4;
}

interface Rig {
  signature: string;
  alert: AlertItem;
  severity: Severity;
  phase: Phase;
  focus: Focus;
  muted: boolean;
  anchor: C3;
  ground: C3;
  /** 台账给出高度的空中目标 */
  airborne: boolean;
  /** 空中事件但台账无高度 */
  heightMissing: boolean;
  frame: CesiumNS.Matrix4;
  groundFrame: CesiumNS.Matrix4;
  born: number;
  stateAt: number;
  selectedAt: number;
  leftAt: number;
  groups: Partial<Record<GroupKey, Group>>;
  point?: CesiumNS.PointPrimitive;
  /** 不随屏幕缩放的世界坐标线（高度引线、跑道关系线） */
  fixed: Group[];
  index: number;
  radius: number;
}

type GroupKey = "halo" | "base" | "orbit" | "inner" | "core" | "stem" | "cage" | "sweep" | "pulseA" | "pulseB" | "beacon" | "shadow";

interface Node {
  root: HTMLDivElement;
  card: HTMLButtonElement;
  lead: SVGPathElement;
  html: string;
  w: number;
  h: number;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

/** 屏幕半径（px @1080） */
const PIXELS: Record<Severity, number> = { critical: 40, warning: 31, notice: 23 };

/** 等级轮廓：高危 = 菱形、预警 = 三角、提示 = 六角（不只依赖颜色区分） */
export const SHAPE: Record<Severity, string> = {
  critical: "M16 1.5 30.500 16 16 30.500 1.5 16Z",
  warning: "M16 2 31 28H1Z",
  notice: "M9 3.500h14L30 16l-7 12.500H9L2 16Z",
};

function mark(severity: Severity, type: string) {
  const dy = severity === "warning" ? 4 : 0;
  return `<svg class="tx-mark" viewBox="0 0 32 32" aria-hidden="true"><path class="s" d="${SHAPE[severity]}"/><path class="g" d="${PATHS[ALERT_GLYPH[type] ?? "other"]}" transform="translate(9 ${9 + dy}) scale(.583)"/></svg>`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 面片渐隐材质。必须声明 type：匿名 fabric 会按实例写入 Cesium 全局缓存造成泄漏 */
function fadeMaterial(C: Cesium, color: CesiumNS.Color) {
  return new C.Material({
    translucent: true,
    fabric: {
      type: "TxFade",
      uniforms: { color },
      source: `czm_material czm_getMaterial(czm_materialInput i){czm_material m=czm_getDefaultMaterial(i);m.diffuse=color.rgb;m.alpha=color.a*i.st.s;return m;}`,
    },
  });
}

export class ThreatSystem {
  private readonly C: Cesium;
  private readonly viewer: CesiumNS.Viewer;
  private readonly height: (lon: number, lat: number) => number;
  private readonly onPick: (id: string) => void;
  private readonly rigs = new Map<string, Rig>();
  private leaving: Rig[] = [];
  private readonly nodes = new Map<string, Node>();
  private readonly points: CesiumNS.PointPrimitiveCollection;
  private readonly layer: HTMLDivElement;
  private readonly still = window.matchMedia("(prefers-reduced-motion: reduce)");
  private frozen = false;
  private visible = true;
  private clock = 0;
  private last = performance.now();
  private order: Rig[] = [];
  private initialised = false;
  private track: (() => TrackInfo | null) | null = null;
  private goneNodes: { el: HTMLElement; at: number }[] = [];
  private trackRig: { key: string; groups: Group[]; born: number; node: Node; following: boolean; dots: CesiumNS.PointPrimitive[] } | null = null;

  constructor(
    C: Cesium,
    viewer: CesiumNS.Viewer,
    container: HTMLElement,
    height: (lon: number, lat: number) => number,
    onPick: (id: string) => void,
  ) {
    this.C = C;
    this.viewer = viewer;
    this.height = height;
    this.onPick = onPick;
    this.points = viewer.scene.primitives.add(new C.PointPrimitiveCollection()) as CesiumNS.PointPrimitiveCollection;
    /* 全局缓存保存首个实例：用从不渲染的实例占位，避免缓存钉住某个场景的 GL 上下文 */
    fadeMaterial(C, C.Color.WHITE.clone());
    this.layer = document.createElement("div");
    this.layer.className = "tx-layer";
    container.appendChild(this.layer);
  }

  /* ------------------------------ 数据同步 ------------------------------ */
  public sync(alerts: AlertItem[], selectedId: string | null, muted: ReadonlySet<string>) {
    const now = performance.now();
    const sorted = [...alerts].sort(byPriority);
    const primary = selectedId ? null : sorted.find((a) => phaseOf(a) === "pending" && !muted.has(a.id))?.id;
    const keep = new Set<string>();
    let stagger = 0;
    sorted.forEach((a, index) => {
      const selected = a.id === selectedId;
      const phase = phaseOf(a);
      /* 已解除事件仅在被选中时保留静态标识 */
      if (phase === "resolved" && !selected) return;
      keep.add(a.id);
      const severity = severityOf(a.risk);
      const focus: Focus = selected ? "selected" : a.id === primary ? "primary" : "none";
      const isMuted = muted.has(a.id) && !selected;
      const ground = this.groundOf(a);
      const signature = `${severity}|${phase}|${focus}|${isMuted}|${a.altitude ?? ""}|${a.pos}|${Math.round(this.C.Cartographic.fromCartesian(ground).height)}`;
      const old = this.rigs.get(a.id);
      if (old?.signature === signature) {
        old.alert = a;
        old.index = index;
        return;
      }
      const escalated = old && SEVERITY[severity].rank < SEVERITY[old.severity].rank;
      const born = old && !escalated ? old.born : this.initialised ? now : now + stagger++ * 260;
      const stateAt = old && old.phase !== phase ? now : (old?.stateAt ?? born);
      const selectedAt = selected ? (old?.focus === "selected" ? old.selectedAt : now) : 0;
      if (old) {
        if (phase === "resolved" && old.phase !== "resolved") this.retire(old, now);
        else this.dispose(old);
      }
      this.rigs.set(a.id, this.build(a, { severity, phase, focus, muted: isMuted, signature, born, stateAt, selectedAt, index }));
    });
    for (const [id, rig] of this.rigs)
      if (!keep.has(id)) {
        /* 因处置闭环而退出：收束过程转为解除绿 */
        if (alerts.some((a) => a.id === id && a.closed)) {
          const green = this.C.Color.fromCssColorString(PALETTE.green);
          for (const g of this.groupsOf(rig)) {
            const c = (g.material.uniforms as { color: CesiumNS.Color }).color;
            this.C.Color.clone(green.withAlpha(c.alpha), c);
          }
        }
        this.retire(rig, now);
        this.rigs.delete(id);
        const node = this.nodes.get(id);
        if (node) {
          node.root.classList.add("is-leaving");
          if (this.isStill()) node.root.remove();
          else this.goneNodes.push({ el: node.root, at: now });
          this.nodes.delete(id);
        }
      }
    this.order = [...this.rigs.values()].sort(
      (a, b) => Number(b.focus === "selected") - Number(a.focus === "selected") || Number(b.focus === "primary") - Number(a.focus === "primary") || Number(a.muted) - Number(b.muted) || a.index - b.index,
    );
    if (alerts.length) this.initialised = true;
  }

  public setFrozen(on: boolean) {
    this.frozen = on;
  }

  public setVisible(on: boolean) {
    this.visible = on;
  }

  public setTrack(provider: (() => TrackInfo | null) | null) {
    this.track = provider;
  }

  /** 台账位置 → 地表锚点（坐标由示意图换算，PROVISIONAL） */
  private groundOf(a: AlertItem) {
    const g = schematicToGeo(a.pos);
    return this.C.Cartesian3.fromDegrees(g.lon, g.lat, this.height(g.lon, g.lat));
  }

  /** 相机取景点 */
  public focusPoint(a: AlertItem) {
    const g = schematicToGeo(a.pos);
    return { position: this.C.Cartesian3.fromDegrees(g.lon, g.lat, this.height(g.lon, g.lat) + (a.altitude ?? 0) * 0.55), altitude: a.altitude ?? 0 };
  }

  /* ------------------------------ 构建 ------------------------------ */
  private material(css: string, alpha: number, dash = 0) {
    const C = this.C;
    const color = C.Color.fromCssColorString(css).withAlpha(Math.min(0.98, alpha));
    return dash ? C.Material.fromType("PolylineDash", { color, dashLength: dash }) : C.Material.fromType("Color", { color });
  }

  private lines(paths: G.Path[], css: string, alpha: number, width: number, id: string, dash = 0): Group {
    const C = this.C;
    const prim = new C.PolylineCollection();
    const material = this.material(css, alpha, dash);
    for (const p of paths) prim.add({ positions: p.map(([x, y, z]) => new C.Cartesian3(x, y, z)), width, material, id: `alert:${id}` });
    this.viewer.scene.primitives.add(prim);
    prim.show = false;
    return { prim, material, alpha };
  }

  private worldLine(positions: C3[], css: string, alpha: number, width: number, id: string, dash = 0): Group {
    const prim = new this.C.PolylineCollection();
    const material = this.material(css, alpha, dash);
    prim.add({ positions, width, material, id: `alert:${id}` });
    this.viewer.scene.primitives.add(prim);
    return { prim, material, alpha };
  }

  private fill(mesh: G.Mesh, css: string, alpha: number, frame: CesiumNS.Matrix4): Group {
    const C = this.C;
    const material = fadeMaterial(C, C.Color.fromCssColorString(css).withAlpha(alpha));
    const geometry = new C.Geometry({
      attributes: {
        position: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: new Float64Array(mesh.positions) }),
        st: new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 2, values: new Float32Array(mesh.st) }),
      } as unknown as CesiumNS.GeometryAttributes,
      indices: new Uint16Array(mesh.indices),
      primitiveType: C.PrimitiveType.TRIANGLES,
      boundingSphere: new C.BoundingSphere(C.Cartesian3.ZERO, 8),
    });
    const prim = new C.Primitive({
      geometryInstances: new C.GeometryInstance({ geometry, modelMatrix: C.Matrix4.clone(frame) }),
      appearance: new C.MaterialAppearance({ material, flat: true, translucent: true, closed: false, renderState: { depthMask: false, depthTest: { enabled: true }, blending: C.BlendingState.ALPHA_BLEND } }),
      asynchronous: false,
      compressVertices: false,
      allowPicking: false,
    });
    this.viewer.scene.primitives.add(prim);
    prim.show = false;
    return { prim, material, alpha, inverse: C.Matrix4.inverseTransformation(frame, new C.Matrix4()) };
  }

  private build(
    a: AlertItem,
    s: Pick<Rig, "severity" | "phase" | "focus" | "muted" | "signature" | "born" | "stateAt" | "selectedAt" | "index">,
  ): Rig {
    const C = this.C;
    const { severity, phase, focus, muted } = s;
    const css = colorOf(a);
    const id = a.id;
    const geo = schematicToGeo(a.pos);
    const floor = this.height(geo.lon, geo.lat);
    const airborne = a.kind === "air" && !!a.altitude;
    const heightMissing = a.kind === "air" && !a.altitude;
    const ground = C.Cartesian3.fromDegrees(geo.lon, geo.lat, floor);
    const anchor = airborne ? C.Cartesian3.fromDegrees(geo.lon, geo.lat, floor + a.altitude!) : ground;
    const frame = C.Transforms.eastNorthUpToFixedFrame(anchor);
    const groundFrame = C.Transforms.eastNorthUpToFixedFrame(ground);
    const rig: Rig = { ...s, alert: a, anchor, ground, airborne, heightMissing, frame, groundFrame, leftAt: 0, groups: {}, fixed: [], radius: 1 };
    const g = rig.groups;
    const sel = focus === "selected";
    const lead = sel || focus === "primary";
    const quiet = phase === "ack" || phase === "resolved";
    const base = muted ? 0.3 : quiet && !sel ? 0.55 : 0.95;
    /* 状态语义：未确认 = 断环；已确认 / 处置中 / 解除 = 闭合环 */
    const outer = phase === "pending" ? G.brokenRing(1, severity === "notice" ? 6 : 4, severity === "notice" ? 24 : 18, 45) : [G.circle(1)];

    if (muted) {
      g.base = this.lines(outer, css, base, 1, id);
    } else {
      const paths = [...outer];
      if (severity !== "notice" || sel) paths.push(...G.ticks(0.93, sel ? 5 : 15, 0.05, 45));
      if (!airborne) paths.push(G.northNotch(1));
      /* 深色衬底描边：在明亮影像上保证轮廓对比，不依赖发光 */
      g.halo = this.lines(outer, "#05090e", 0.62, severity === "critical" ? 6 : 5, id);
      g.base = this.lines(paths, css, base, sel ? 2.2 : severity === "critical" ? 2 : 1.6, id);

      if (phase === "responding") g.orbit = this.lines([G.arc(1.17, 0, 70), G.arc(1.17, 180, 200)], PALETTE.ice, 0.95, 2.6, id);
      else if (severity !== "notice" && phase === "pending")
        g.orbit = this.lines(G.brokenRing(0.74, severity === "critical" ? 3 : 2, severity === "critical" ? 46 : 100), css, base, severity === "critical" ? 4.2 : 3.4, id);

      if (severity === "critical" && !quiet) {
        const chevrons = [0, 90, 180, 270].map((d) => [G.polar(0.54, d - 9), G.polar(0.43, d), G.polar(0.54, d + 9)]);
        g.inner = this.lines([G.circle(0.34), ...chevrons], css, base * 0.85, 1.7, id);
      }

      if (airborne) {
        /* 空中目标：竖直姿态环构成球面空间感 */
        const gimbal = [G.verticalArc(0.86, 0, -38, 38), G.verticalArc(0.86, 90, -38, 38), G.verticalArc(0.86, 180, -38, 38), G.verticalArc(0.86, 270, -38, 38)];
        g.shadow = this.lines(G.brokenRing(0.62, 12, 14), css, 0.65, 1, id);
        g.stem = this.lines(gimbal, css, base * 0.7, 1.2, id);
      }

      const coreZ = airborne ? 0 : 1.05;
      const size = severity === "critical" ? 0.2 : 0.17;
      g.core = this.lines(G.core(severity, size, coreZ), css, base, severity === "critical" ? 2.4 : 2, id);
      if (!airborne) g.stem = this.lines([[[0, 0, 0], [0, 0, coreZ - size * 1.5]], G.circle(0.07)], css, base * 0.8, 1.2, id, heightMissing ? 8 : 0);

      if (sel) g.cage = this.lines(G.cageCorners(0.92, airborne ? -0.75 : 0.02, airborne ? 0.75 : 1.55), PALETTE.text, 0.95, 2.2, id);

      if (phase === "pending") {
        g.sweep = this.fill(G.sector(1, 75, 0), css, 0.52, frame);
        if (lead) {
          g.pulseA = this.fill(G.annulus(0.72, 1, 0), css, 0.5, frame);
          g.pulseB = this.fill(G.annulus(0.84, 1, 0), css, 0.35, frame);
        }
        if (severity === "critical") g.beacon = this.fill(G.column(0.055, lead ? 6 : 3.2), css, lead ? 0.5 : 0.28, groundFrame);
      }

      /* 高度引线与高度刻度（仅台账给出高度时） */
      if (airborne) {
        rig.fixed.push(this.worldLine([ground, anchor], css, 0.6, 1, id, 10));
        const step = a.altitude! > 200 ? 50 : 25;
        const east = C.Matrix4.multiplyByPointAsVector(frame, C.Cartesian3.UNIT_X, new C.Cartesian3());
        for (let h = step; h < a.altitude!; h += step) {
          const p = C.Cartesian3.fromDegrees(geo.lon, geo.lat, floor + h);
          rig.fixed.push(this.worldLine([p, C.Cartesian3.add(p, C.Cartesian3.multiplyByScalar(east, 4, new C.Cartesian3()), new C.Cartesian3())], css, 0.75, 1, id));
        }
      }
      /* 选中：目标与跑道中线的空间关系 */
      if (sel) {
        const { along, cross } = schematicToRunway(a.pos);
        if (Math.abs(cross) > 15) {
          const c = enuToGeo(runwayToEnu(0, along, 0));
          const foot = C.Cartesian3.fromDegrees(c.lon, c.lat, this.height(c.lon, c.lat) + 1.5);
          const from = C.Cartesian3.fromDegrees(geo.lon, geo.lat, floor + 1.5);
          rig.fixed.push(this.worldLine([from, foot], PALETTE.text, 0.6, 1.2, id, 14));
        }
      }
    }
    rig.point = this.points.add({
      position: C.Cartesian3.clone(anchor),
      pixelSize: sel ? 7 : 5,
      color: C.Color.fromCssColorString(css),
      outlineColor: C.Color.fromCssColorString("#0b121b"),
      outlineWidth: 1.5,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      id: `alert:${id}`,
    });
    return rig;
  }

  private groupsOf(rig: Rig) {
    return [...Object.values(rig.groups), ...rig.fixed] as Group[];
  }

  private dispose(rig: Rig) {
    for (const g of this.groupsOf(rig)) this.viewer.scene.primitives.remove(g.prim);
    if (rig.point) this.points.remove(rig.point);
    rig.groups = {};
    rig.fixed = [];
    rig.point = undefined;
  }

  /** 解除 / 移出时间窗：结构向心收束后释放 */
  private retire(rig: Rig, now: number) {
    if (this.isStill()) return this.dispose(rig);
    rig.leftAt = now;
    this.leaving.push(rig);
  }

  private isStill() {
    return this.frozen || this.still.matches;
  }

  /* ------------------------------ 帧更新 ------------------------------ */
  public update() {
    const C = this.C;
    const now = performance.now();
    const still = this.isStill();
    if (!still) this.clock += Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    const { scene, camera } = this.viewer;
    if (scene.mode === C.SceneMode.MORPHING) {
      this.layer.style.visibility = "hidden";
      return;
    }
    const flat = scene.mode !== C.SceneMode.SCENE3D;
    const canvas = scene.canvas;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const ui = clamp(H / 900, 0.85, 1.5);
    const fovy = (camera.frustum as CesiumNS.PerspectiveFrustum).fovy ?? 0.8;
    const far = camera.positionCartographic.height > FAR;
    const on = this.visible && !far;
    this.layer.style.visibility = on ? "" : "hidden";
    this.points.show = on;

    const metres = (p: C3) => (2 * C.Cartesian3.distance(camera.positionWC, p) * Math.tan(fovy / 2)) / Math.max(1, H);

    for (const rig of this.order) this.animate(rig, now, still, on && !flat, metres, ui);
    this.leaving = this.leaving.filter((rig) => {
      if ((now - rig.leftAt) / 1000 > 0.9) {
        this.dispose(rig);
        return false;
      }
      this.animate(rig, now, still, on && !flat, metres, ui);
      return true;
    });
    this.goneNodes = this.goneNodes.filter((n) => (now - n.at < 600 ? true : (n.el.remove(), false)));
    this.layoutLabels(now, still, flat, on, W, H, ui);
    this.updateTrack(now, still, on && !flat, metres, ui, W, H);
  }

  private animate(rig: Rig, now: number, still: boolean, show: boolean, metres: (p: C3) => number, ui: number) {
    const C = this.C;
    const { severity, phase, focus } = rig;
    const sel = focus === "selected";
    const lead = sel || focus === "primary";
    const age = still ? 99 : (now - rig.born) / 1000;
    const exit = rig.leftAt ? clamp((now - rig.leftAt) / 900) : 0;
    const px = (PIXELS[severity] + (sel ? 30 : focus === "primary" ? 12 : 0)) * ui * (rig.muted ? 0.55 : 1);
    const R = clamp(px * metres(rig.anchor), 3, 420);
    rig.radius = R;
    const t = this.clock + rig.index * 0.7;
    const quiet = phase === "ack" || phase === "resolved";
    /* 出现时间线：0.25 扫描 → 0.6 结构展开 → 1.2 核心显现 → 稳定 */
    const expand = easeOut((age - 0.45) / 0.8);
    const k = (1 + 0.65 * (1 - expand)) * (1 - 0.65 * easeOut(exit));
    const fade = clamp((age - 0.4) / 0.4) * (1 - exit);
    const confirm = still ? 0 : clamp(1 - (now - rig.stateAt) / 700) * (phase === "pending" ? 0 : 1);
    const lock = still || !sel ? 1 : easeOut((now - rig.selectedAt) / 750);
    const sweepPeriod = severity === "critical" ? (lead ? 3.2 : 6) : severity === "warning" ? 5 : 8;
    const sweepSpan = lead && severity === "critical" ? 3.2 : 1.7;

    const place = (key: GroupKey, o: { scale?: number; spin?: number; alpha?: number; lift?: number; base?: CesiumNS.Matrix4; visible?: boolean }) => {
      const g = rig.groups[key];
      if (!g) return;
      const alpha = o.alpha ?? 1;
      g.prim.show = show && alpha > 0.01 && o.visible !== false;
      if (!g.prim.show) return;
      const s = R * (o.scale ?? 1);
      const m = C.Matrix4.multiplyByTranslation(o.base ?? rig.frame, new C.Cartesian3(0, 0, o.lift ?? 0.4 + R * 0.025), new C.Matrix4());
      if (o.spin) C.Matrix4.multiplyByMatrix3(m, C.Matrix3.fromRotationZ(-C.Math.toRadians(o.spin)), m);
      C.Matrix4.multiplyByUniformScale(m, s, m);
      g.prim.modelMatrix = g.inverse ? C.Matrix4.multiply(m, g.inverse, new C.Matrix4()) : m;
      const color = (g.material.uniforms as { color: CesiumNS.Color }).color;
      color.alpha = Math.min(0.98, g.alpha * alpha);
    };

    const airLift = rig.airborne ? 0 : undefined;
    place("halo", { scale: k, alpha: fade * (quiet ? 0.6 : 1), lift: rig.airborne ? 0 : 0.3 + rig.radius * 0.02 });
    place("base", { scale: k, alpha: fade * (1 + confirm * 0.5), lift: airLift });
    place("orbit", {
      scale: k * (1 + confirm * 0.2),
      spin: phase === "responding" ? t * 36 : lead ? t * (severity === "critical" ? 20 : 12) : 45 + rig.index * 30,
      alpha: fade, lift: airLift,
    });
    place("inner", { scale: 1 + 0.9 * (1 - expand), spin: lead ? -t * 9 : 0, alpha: fade, lift: airLift });
    place("core", { spin: lead ? t * 28 : 20, alpha: clamp((age - 1) / 0.4) * (1 - exit), lift: airLift });
    place("stem", { alpha: fade, lift: airLift });
    place("shadow", { alpha: fade, base: rig.groundFrame });
    place("cage", { scale: 1 + 1.3 * (1 - lock), spin: (1 - lock) * 55, alpha: lock * (1 - exit), lift: airLift });

    /* 扫描：出现时完整一周，之后按等级周期性扫描；冻结时不显示 */
    const scanning = age > 0.2 && age < 1.5;
    const cycle = t % sweepPeriod;
    const periodic = age >= 1.5 && cycle < sweepSpan && (severity !== "warning" || rig.index < 8);
    const u = scanning ? (age - 0.2) / 1.3 : cycle / sweepSpan;
    place("sweep", {
      spin: u * 360,
      alpha: still || rig.muted || exit ? 0 : scanning ? 1.3 : periodic ? Math.sin(u * Math.PI) * (lead ? 1 : 0.6) : 0,
      lift: airLift,
    });
    /* 脉冲：全场只有一个焦点在脉冲；出现瞬间触发一次 */
    const period = severity === "critical" ? 2.4 : severity === "warning" ? 3.6 : 6;
    for (const [key, offset] of [["pulseA", 0], ["pulseB", 0.22]] as const) {
      const p = age < 1.6 ? clamp(age / 1.2 - offset) : ((this.clock / period + 1 - offset) % 1) * 1.45;
      place(key, { scale: 0.7 + 1.6 * easeOut(p), alpha: still || exit || p >= 1 || p <= 0 ? 0 : (1 - p) * (severity === "notice" ? 0.5 : 1), lift: airLift });
    }
    place("beacon", { alpha: clamp((age - 0.8) / 0.8) * (1 - exit), base: rig.groundFrame, lift: 0 });

    for (const g of rig.fixed) g.prim.show = show && !exit && age > 0.6;
    if (rig.point) rig.point.show = !exit;
  }

  /* ------------------------------ 标签与避让 ------------------------------ */
  private node(id: string): Node {
    let n = this.nodes.get(id);
    if (!n) {
      n = this.createNode(() => this.onPick(id));
      n.root.dataset.alert = id;
      this.nodes.set(id, n);
    }
    return n;
  }

  private createNode(onClick: () => void): Node {
    const root = document.createElement("div");
    root.className = "tx-node";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "tx-lead");
    const lead = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(lead);
    const card = document.createElement("button");
    card.type = "button";
    card.addEventListener("click", onClick);
    root.append(svg, card);
    this.layer.appendChild(root);
    return { root, card, lead, html: "", w: 0, h: 0 };
  }

  private labelScale() {
    return Math.max(1, Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
  }

  private content(node: Node, cls: string, html: string, label: string) {
    const key = cls + html + this.labelScale();
    if (node.html === key) return;
    node.html = key;
    node.card.className = `tx-card ${cls}`;
    node.card.innerHTML = html;
    node.card.setAttribute("aria-label", label);
    const k = this.labelScale();
    node.card.style.scale = String(k);
    node.w = node.card.offsetWidth * k;
    node.h = node.card.offsetHeight * k;
  }

  private layoutLabels(now: number, still: boolean, flat: boolean, on: boolean, W: number, H: number, ui: number) {
    if (!on) return;
    const C = this.C;
    const taken: { x: number; y: number; w: number; h: number; id: string; extra: number }[] = [];
    const hits = (x: number, y: number, w: number, h: number) => taken.find((r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
    const window2d = new C.Cartesian2();
    /* 顶部视角条与态势图例占用区：标签不得进入 */
    const s = Math.max(0.74, Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    const top = 128 * s;
    taken.push({ x: 0, y: 0, w: W, h: 78 * s, id: "", extra: 0 }, { x: 0, y: 0, w: 480 * s, h: top, id: "", extra: 0 });
    for (const rig of this.order) {
      const a = rig.alert;
      const node = this.node(a.id);
      const sel = rig.focus === "selected";
      const age = still ? 99 : (now - rig.born) / 1000;
      const up = C.Matrix4.multiplyByPoint(rig.frame, new C.Cartesian3(0, 0, rig.airborne || flat ? 0 : rig.radius * 1.05), new C.Cartesian3());
      const at = C.SceneTransforms.worldToWindowCoordinates(this.viewer.scene, up, window2d);
      const inside = !!at && at.x > 12 && at.x < W - 12 && at.y > 12 && at.y < H - 12;
      let x = at?.x ?? 0, y = at?.y ?? 0;
      if (!inside && !sel) {
        node.root.style.display = "none";
        continue;
      }
      node.root.style.display = "";
      if (!inside) {
        /* 选中目标在视野外：贴边指示方向 */
        const toward = C.Cartesian3.subtract(rig.anchor, this.viewer.camera.positionWC, new C.Cartesian3());
        const rx = C.Cartesian3.dot(toward, this.viewer.camera.rightWC);
        const ry = C.Cartesian3.dot(toward, this.viewer.camera.upWC);
        const len = Math.hypot(rx, ry) || 1;
        x = clamp(W / 2 + (rx / len) * W, 40, W - 40);
        y = clamp(H / 2 - (ry / len) * H, 120, H - 120);
      }
      const datum = schematicToRunway(a.pos);
      const k = chainage(datum.along), side = lateral(datum.cross);
      const sev = SEVERITY[rig.severity];
      const state = rig.phase === "resolved" ? "已解除" : a.status;
      const type = TYPE_LABEL[a.type] ?? "事件";
      node.root.style.setProperty("--c", colorOf(a));
      node.root.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      node.root.classList.toggle("is-flat", flat);
      node.root.classList.toggle("is-selected", sel);
      node.root.classList.toggle("is-muted", rig.muted);
      node.root.classList.toggle("is-offscreen", !inside);
      node.root.style.opacity = String(clamp((age - 0.9) / 0.4));
      const aria = `${sev.label} ${a.title} ${state} ${k}`;
      const reach = rig.radius / Math.max(0.001, (2 * C.Cartesian3.distance(this.viewer.camera.positionWC, rig.anchor) * 0.33) / H);

      if (sel) {
        const locking = !still && now - rig.selectedAt < 750;
        this.content(
          node, "is-full",
          `<span class="hd">${mark(rig.severity, a.type)}<i>${sev.label} ${sev.code}</i><em>${locking ? "锁定中" : PHASE_LABEL[rig.phase]}</em></span>
           <b>${esc(a.title)}<code>${shortId(a.id)}</code></b>
           <span class="kv"><span><small>目标类别</small>${type}</span><span><small>跑道里程</small>${k}</span><span><small>距中线</small>${side}</span><span><small>场高</small>${a.altitude ? `${a.altitude} m` : rig.heightMissing ? "<u>未提供</u>" : "地面"}</span></span>
           <span class="ft">SIMULATED · 坐标 PROVISIONAL · 影响范围 MISSING</span>`,
          aria,
        );
        const left = x > W * 0.64;
        /* 优先放在目标下方（场道前景），避免压住远处的航站楼与塔台 */
        const below = y + node.h + 150 < H || y - node.h - 60 < top;
        const gapX = clamp(reach * 1.1, 56, 150) * ui, gapY = clamp(reach, 40, 110);
        const cx = clamp(x + (left ? -gapX - node.w : gapX), 8, W - node.w - 56) - x;
        const cy = clamp(y + (below ? gapY : -gapY - node.h), top, H - node.h - 100 * s) - y;
        node.card.style.translate = `${cx}px ${cy}px`;
        const ex = left ? cx + node.w : cx, ey = cy + 14;
        node.lead.setAttribute("d", `M0 0 L${ex + (left ? 22 : -22)} ${ey} L${ex} ${ey}`);
        taken.push({ x: x + cx - 4, y: y + cy - 4, w: node.w + 8, h: node.h + 8, id: a.id, extra: 0 }, { x: x - 30, y: y - 30, w: 60, h: 60, id: a.id, extra: 0 });
        continue;
      }
      /* 次级目标：简签 → 图标 → 归并计数 */
      const dx = clamp(reach * 0.55, 16, 46), dy = -clamp(reach * 0.5, 22, 40);
      const wantTag = !rig.muted && rig.severity !== "notice" && rig.phase === "pending";
      let placed = false;
      if (wantTag) {
        this.content(node, "is-tag", `${mark(rig.severity, a.type)}<span><b>${esc(a.title)}</b><small>${shortId(a.id)} · ${k}</small></span>`, aria);
        for (const [ox, oy] of [[dx, dy - node.h / 2], [-dx - node.w, dy - node.h / 2], [dx, 14]]) {
          if (!hits(x + ox, y + oy, node.w, node.h) && x + ox > 4 && x + ox + node.w < W - 4 && y + oy > 80 * s) {
            node.card.style.translate = `${ox}px ${oy}px`;
            node.lead.setAttribute("d", `M0 0 L${ox > 0 ? ox : ox + node.w} ${oy + node.h / 2}`);
            taken.push({ x: x + ox, y: y + oy, w: node.w, h: node.h, id: a.id, extra: 0 });
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        this.content(node, "is-chip", mark(rig.severity, a.type), aria);
        const blocker = hits(x - 11, y - 34, 22, 22);
        node.lead.setAttribute("d", "M0 0 L0 -13");
        node.card.style.translate = "-12px -36px";
        if (blocker) {
          node.root.style.display = "none";
          blocker.extra++;
        } else taken.push({ x: x - 12, y: y - 36, w: 24, h: 24, id: a.id, extra: 0 });
      }
    }
    for (const r of taken) {
      const node = this.nodes.get(r.id);
      if (!node) continue;
      if (r.extra) node.card.dataset.more = `+${r.extra}`;
      else if (node.card.dataset.more) delete node.card.dataset.more;
    }
  }

  /* ------------------------------ 目标跟踪锁定（TRACKING） ------------------------------ */
  private dropTrack() {
    if (!this.trackRig) return;
    for (const g of this.trackRig.groups) this.viewer.scene.primitives.remove(g.prim);
    this.trackRig.node.root.remove();
    for (const d of this.trackRig.dots) this.points.remove(d);
    this.trackRig = null;
  }

  private updateTrack(now: number, still: boolean, show: boolean, metres: (p: C3) => number, ui: number, W: number, H: number) {
    const info = this.track?.() ?? null;
    if (!info) return this.dropTrack();
    const C = this.C;
    const key = `${info.key}|${info.following}`;
    if (this.trackRig?.key !== key) {
      this.dropTrack();
      const cage = this.lines(G.cageCorners(0.8, -0.55, 0.55), PALETTE.text, 0.95, 1.6, "-");
      const ring = this.lines(info.following ? [G.circle(1.2), ...G.ticks(1.2, 30, -0.1, 90)] : G.brokenRing(1.2, 4, 40), info.color, 0.85, 1.2, "-");
      const node = this.createNode(() => {});
      node.root.classList.add("is-track");
      /* 时间刻点：实心 = 历史（−9/−6/−3 分），空心 = 预设航路（+3/+6 分） */
      const dots = Array.from({ length: 5 }, () => this.points.add({ show: false, disableDepthTestDistance: Number.POSITIVE_INFINITY }));
      this.trackRig = { key, groups: [cage, ring], born: now, node, following: info.following, dots };
    }
    const rig = this.trackRig!;
    const marks = [...info.history.map((p) => ({ p, past: true })), ...info.planned.map((p) => ({ p, past: false }))];
    rig.dots.forEach((dot, i) => {
      const m = marks[i];
      dot.show = show && !!m;
      if (!m) return;
      dot.position = m.p;
      dot.pixelSize = m.past ? 3 + i : 5;
      dot.color = C.Color.fromCssColorString(info.color).withAlpha(m.past ? 0.35 + i * 0.2 : 0.02);
      dot.outlineColor = C.Color.fromCssColorString(info.color).withAlpha(0.9);
      dot.outlineWidth = m.past ? 0 : 1.5;
    });
    const lock = still ? 1 : easeOut((now - rig.born) / 800);
    const R = clamp(36 * ui * metres(info.position), 2, 300);
    const enu = C.Transforms.eastNorthUpToFixedFrame(info.position);
    rig.groups.forEach((g, i) => {
      g.prim.show = show;
      const m = C.Matrix4.clone(enu, new C.Matrix4());
      if (i === 0) C.Matrix4.multiplyByMatrix3(m, C.Matrix3.fromRotationZ((1 - lock) * 1.2), m);
      C.Matrix4.multiplyByUniformScale(m, R * (1 + (i ? 0.5 : 1.4) * (1 - lock)), m);
      g.prim.modelMatrix = m;
    });
    const at = C.SceneTransforms.worldToWindowCoordinates(this.viewer.scene, info.position);
    const node = rig.node;
    if (!at || at.x < 0 || at.y < 0 || at.x > W || at.y > H) {
      node.root.style.display = "none";
      return;
    }
    node.root.style.display = "";
    node.root.style.setProperty("--c", info.color);
    node.root.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    this.content(
      node, "is-track",
      `<i>${info.following ? "TRACKING 跟随中" : "SELECTED 已锁定"}</i><b>${esc(info.title)}</b><small>${esc(info.sub)}</small>`,
      `目标 ${info.title}`,
    );
    const ox = at.x > W * 0.66 ? -70 - node.w : 70, oy = 30;
    node.card.style.translate = `${ox}px ${oy}px`;
    node.lead.setAttribute("d", `M0 0 L${ox > 0 ? ox - 18 : ox + node.w + 18} ${oy + 14} L${ox > 0 ? ox : ox + node.w} ${oy + 14}`);
  }

  public destroy() {
    for (const rig of [...this.rigs.values(), ...this.leaving]) this.dispose(rig);
    this.dropTrack();
    this.rigs.clear();
    this.leaving = [];
    this.layer.remove();
  }
}
