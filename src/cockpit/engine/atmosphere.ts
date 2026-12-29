/**
 * 场景光照艺术指导：日间 / 黄昏 / 夜航。
 * 单一后处理阶段完成三件事：按视线高度绘制天空、按深度叠加空气透视（拉开坝区与群山层次）、
 * 压暗地表的同时保留灯光与状态色。影像本身不改写，切换图层不受影响。
 */
import type * as CesiumNS from "cesium";

export type LightingMode = "day" | "dusk" | "night";
export const LIGHTING_LABEL: Record<LightingMode, string> = { day: "日间", dusk: "黄昏", night: "夜航" };

interface Look {
  zenith: [number, number, number];
  horizon: [number, number, number];
  glow: [number, number, number];
  haze: [number, number, number];
  tint: [number, number, number];
  exposure: number;
  saturation: number;
  hazeAmount: number;
  light: string;
  intensity: number;
  lamps: number;
  /** 影像底图亮度：夜间在底图上压暗，避免连带压暗标注文字 */
  ground: number;
}

export const LOOKS: Record<LightingMode, Look> = {
  day: {
    zenith: [0.16, 0.27, 0.43], horizon: [0.58, 0.67, 0.76], glow: [0.1, 0.09, 0.07], haze: [0.46, 0.55, 0.66],
    tint: [0.975, 0.995, 1.025], exposure: 1.0, saturation: 0.94, hazeAmount: 0.46, light: "#fff3e2", intensity: 2.7, lamps: 0.35, ground: 1.0,
  },
  dusk: {
    zenith: [0.018, 0.038, 0.085], horizon: [0.2, 0.28, 0.42], glow: [0.34, 0.19, 0.09], haze: [0.14, 0.2, 0.31],
    tint: [0.93, 0.97, 1.07], exposure: 1.06, saturation: 0.86, hazeAmount: 0.58, light: "#ffd9b4", intensity: 2.4, lamps: 0.85, ground: 1.0,
  },
  night: {
    zenith: [0.004, 0.008, 0.022], horizon: [0.05, 0.085, 0.15], glow: [0.05, 0.035, 0.03], haze: [0.028, 0.048, 0.09],
    tint: [0.76, 0.9, 1.16], exposure: 0.92, saturation: 0.62, hazeAmount: 0.66, light: "#a9c2ee", intensity: 1.7, lamps: 1.15, ground: 0.8,
  },
};

const SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform vec3 u_zenith, u_horizon, u_glow, u_haze, u_tint;
uniform float u_exposure, u_saturation, u_hazeAmount, u_enabled, u_flat;
in vec2 v_textureCoordinates;

void main() {
  vec4 src = texture(colorTexture, v_textureCoordinates);
  if (u_enabled < 0.5) { out_FragColor = src; return; }
  float depth = czm_readDepth(depthTexture, v_textureCoordinates);
  /* 地表轻度反锐化：只增强影像已有边缘，不生成新细节 */
  if (depth < 1.0) {
    vec2 px = 1.0 / czm_viewport.zw;
    vec3 around = texture(colorTexture, v_textureCoordinates + vec2(px.x, 0.0)).rgb + texture(colorTexture, v_textureCoordinates - vec2(px.x, 0.0)).rgb
      + texture(colorTexture, v_textureCoordinates + vec2(0.0, px.y)).rgb + texture(colorTexture, v_textureCoordinates - vec2(0.0, px.y)).rgb;
    src.rgb = clamp(src.rgb + clamp(src.rgb - around * 0.25, -0.12, 0.12) * 0.42, 0.0, 1.0);
  }
  float peak = max(src.r, max(src.g, src.b));
  float chroma = peak - min(src.r, min(src.g, src.b));
  /* 灯光与状态色不参与压暗 */
  float keep = max(smoothstep(0.9, 1.0, peak), smoothstep(0.34, 0.62, chroma));
  float luma = dot(src.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 graded = mix(vec3(luma), src.rgb, u_saturation) * u_tint * u_exposure;
  vec3 color = mix(graded, src.rgb, keep);

  /* 2D：没有地平线与纵深，用恒定的底色融合保持同一色彩体系 */
  if (u_flat > 0.5) { out_FragColor = vec4(mix(color, u_haze, 0.1 * (1.0 - keep)), src.a); return; }

  vec4 eye = czm_windowToEyeCoordinates(gl_FragCoord.xy, depth >= 1.0 ? 0.5 : depth);
  vec3 position = eye.xyz / eye.w;
  if (depth >= 1.0) {
    vec3 dir = normalize((czm_inverseView * vec4(normalize(position), 0.0)).xyz);
    float elev = dot(dir, normalize(czm_viewerPositionWC));
    vec3 sky = mix(u_horizon, u_zenith, smoothstep(-0.02, 0.24, elev));
    sky += u_glow * exp(-abs(elev - 0.012) * 38.0);
    /* 背景为纯黑：非黑像素是半透明标注，保留其上 */
    color = src.rgb + sky * (1.0 - smoothstep(0.02, 0.12, peak));
  } else {
    float distanceM = length(position);
    float haze = (1.0 - exp(-max(distanceM - 2400.0, 0.0) / 11000.0)) * u_hazeAmount;
    haze *= 1.0 - smoothstep(9000.0, 40000.0, czm_eyeHeight);
    color = mix(color, u_haze, haze * (1.0 - keep * 0.7));
  }
  out_FragColor = vec4(color, src.a);
}`;

export class Atmosphere {
  private look = LOOKS.day;
  private readonly stage: CesiumNS.PostProcessStage;
  enabled = true;
  /** 2D 模式下没有地平线，不绘制天空 */
  flat = false;

  constructor(
    private readonly C: typeof CesiumNS,
    private readonly viewer: CesiumNS.Viewer,
  ) {
    const v3 = (key: "zenith" | "horizon" | "glow" | "haze" | "tint") => {
      const out = new C.Cartesian3();
      return () => C.Cartesian3.fromElements(...this.look[key], out);
    };
    const { scene } = viewer;
    if (scene.skyBox) scene.skyBox.show = false;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = false;
    scene.globe.showGroundAtmosphere = false;
    scene.fog.renderable = false;
    scene.backgroundColor = C.Color.BLACK;
    this.stage = scene.postProcessStages.add(
      new C.PostProcessStage({
        name: "ck-atmosphere",
        fragmentShader: SHADER,
        uniforms: {
          u_zenith: v3("zenith"),
          u_horizon: v3("horizon"),
          u_glow: v3("glow"),
          u_haze: v3("haze"),
          u_tint: v3("tint"),
          u_exposure: () => this.look.exposure,
          u_saturation: () => this.look.saturation,
          u_hazeAmount: () => this.look.hazeAmount,
          u_enabled: () => (this.enabled ? 1 : 0),
          u_flat: () => (this.flat ? 1 : 0),
        },
      }),
    ) as CesiumNS.PostProcessStage;
  }

  apply(mode: LightingMode) {
    this.look = LOOKS[mode];
    const light = this.viewer.scene.light as CesiumNS.DirectionalLight;
    light.color = this.C.Color.fromCssColorString(this.look.light);
    light.intensity = this.look.intensity;
    return this.look;
  }

  get stageReady() {
    return this.stage.ready;
  }
}
