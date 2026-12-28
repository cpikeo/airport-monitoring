/** 三维场景内的标记与标签：统一线性图标 + 精密引线标签（2× 绘制保证清晰） */

export type Glyph = "drone" | "bird" | "person" | "vehicle" | "fod" | "unknown" | "anomaly" | "fence" | "aircraft" | "sensor" | "other";

const PATHS: Record<Glyph, string> = {
  drone: "M8 8l8 8M16 8l-8 8M5.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M18.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  bird: "M2 13c3.5-5 7-5 10 0 3-5 6.5-5 10 0",
  person: "M12 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M5 21c0-4 3-7 7-7s7 3 7 7",
  vehicle: "M3 16V9h11v7M14 11h4l3 3v2h-2M3 16h2M9 16h6M7 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  fod: "M12 4l9 15H3zM12 10v4M12 16.5v.5",
  unknown: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.500 1.200-1.500 2.400M12 18v.5",
  anomaly: "M12 5v9M12 18v.5",
  fence: "M5 21V6l2-2 2 2v15M15 21V6l2-2 2 2v15M3 10h18M3 16h18",
  aircraft: "M12 3c1 0 1.5 1 1.5 2v5l8 4.5v2l-8-2.5v4l2.500 2v1.500L12 20.500l-4 1V20l2.500-2v-4l-8 2.500v-2l8-4.500V5c0-1 .5-2 1.5-2z",
  sensor: "M12 13a1.5 1.5 0 1 0 0-3 1.500 1.500 0 0 0 0 3M12 13v8M8 8a5.500 5.500 0 0 0 0 7M16 8a5.500 5.500 0 0 1 0 7",
  other: "M6 6h12v12H6z",
};

export const ALERT_GLYPH: Record<string, Glyph> = {
  drone: "drone",
  bird: "bird",
  person: "person",
  vehicle: "vehicle",
  fod: "fod",
  unknown: "unknown",
  anomaly: "anomaly",
  fence: "fence",
};

const cache = new Map<string, HTMLCanvasElement>();
function canvas(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  let el = cache.get(key);
  if (!el) {
    el = document.createElement("canvas");
    el.width = w * 2;
    el.height = h * 2;
    const c = el.getContext("2d")!;
    c.scale(2, 2);
    paint(c);
    cache.set(key, el);
    if (cache.size > 400) cache.delete(cache.keys().next().value!);
  }
  return el;
}

function glyph(c: CanvasRenderingContext2D, g: Glyph, x: number, y: number, size: number, color: string) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke(new Path2D(PATHS[g]));
  c.restore();
}

/** 菱形 = 告警事件；圆形 = 目标 / 设备 */
export function marker(g: Glyph, color: string, shape: "diamond" | "round", solid = false) {
  return canvas(`m${g}${color}${shape}${solid}`, 36, 36, (c) => {
    c.beginPath();
    if (shape === "diamond") {
      c.moveTo(18, 2);
      c.lineTo(34, 18);
      c.lineTo(18, 34);
      c.lineTo(2, 18);
      c.closePath();
    } else c.arc(18, 18, 13, 0, Math.PI * 2);
    c.fillStyle = solid ? color : "rgba(9,13,19,0.92)";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = color;
    c.stroke();
    glyph(c, g, 18, 18, shape === "diamond" ? 15 : 14, solid ? "#0a0e14" : color);
  });
}

export function reticle(color: string) {
  return canvas(`r${color}`, 56, 56, (c) => {
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(28, 28);
      c.rotate((i * Math.PI) / 2);
      c.beginPath();
      c.moveTo(-24, -14);
      c.lineTo(-24, -24);
      c.lineTo(-14, -24);
      c.stroke();
      c.restore();
    }
  });
}

export function ring(color: string) {
  return canvas(`g${color}`, 64, 64, (c) => {
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(32, 32, 30, 0, Math.PI * 2);
    c.stroke();
  });
}

const FONT = '"Barlow Semi Condensed", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

/** 信息标签：石墨底 + 左侧语义色条，底部居中锚定 */
export function tag(title: string, sub = "", color = "#9fb0c3") {
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `600 12.5px ${FONT}`;
  let w = probe.measureText(title).width;
  probe.font = `500 11px ${FONT}`;
  w = Math.ceil(Math.max(w, probe.measureText(sub).width)) + 20;
  const h = sub ? 36 : 22;
  return canvas(`t${title}|${sub}|${color}`, w, h, (c) => {
    c.fillStyle = "rgba(10,14,20,0.9)";
    c.fillRect(0, 0, w, h);
    c.fillStyle = color;
    c.fillRect(0, 0, 2, h);
    c.textBaseline = "middle";
    c.font = `600 12.5px ${FONT}`;
    c.fillStyle = "#eef2f6";
    c.fillText(title, 10, 11.5);
    if (sub) {
      c.font = `500 11px ${FONT}`;
      c.fillStyle = "#97a6b8";
      c.fillText(sub, 10, 26);
    }
  });
}
