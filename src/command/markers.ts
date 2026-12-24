"use client";

import type { ObjectType, Risk } from "@/spatial/types";

/**
 * Spatial markers — drawn for the 3D scene (not enlarged UI icons).
 * Shape language: air = open/winged glyphs, ground = closed/solid glyphs, equipment = hexagon.
 * Colour semantics: red = high risk only, amber = needs attention, cyan = selection/locate only, grey = offline.
 */
export const TOKENS = {
  midnight: "#05080d", navy: "#0a1119", graphite: "#0d1620", slate: "#15202c",
  soft: "#dbe5ee", ice: "#a9d4ec", cyan: "#5cd0e6", amber: "#e0a43a", orange: "#e0793a", red: "#e5483e",
  silver: "#c7d3dd", blueGrey: "#8497a8", offline: "#586673",
} as const;

export const RISK_COLOR: Record<Risk, string> = { high: TOKENS.red, mid: TOKENS.amber, low: TOKENS.ice, none: TOKENS.silver };

export interface MarkerState { risk: Risk; selected?: boolean; hover?: boolean; offline?: boolean; count?: number | null }

const cache = new Map<string, string>();
const SIZE = 72;

function glyph(c: CanvasRenderingContext2D, type: ObjectType, count?: number | null) {
  c.lineWidth = 2.6; c.lineCap = "round"; c.lineJoin = "round";
  c.beginPath();
  switch (type) {
    case "bird": // gull wings
      c.moveTo(19, 35); c.quadraticCurveTo(27, 22, 36, 36); c.quadraticCurveTo(45, 22, 53, 35); c.stroke();
      c.beginPath(); c.arc(36, 39, 2.2, 0, 7); c.fill(); return;
    case "flock":
      for (const [dx, dy, s] of [[0, -7, 1], [-9, 6, 0.8], [9, 6, 0.8]] as const) {
        c.moveTo(36 + dx - 8 * s, 34 + dy); c.quadraticCurveTo(36 + dx - 4 * s, 27 + dy, 36 + dx, 35 + dy); c.quadraticCurveTo(36 + dx + 4 * s, 27 + dy, 36 + dx + 8 * s, 34 + dy);
      }
      c.lineWidth = 2.2; c.stroke();
      if (count) {
        c.fillStyle = "#0d1620"; c.strokeStyle = c.shadowColor; c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(44, 46, 24, 16, 8); c.fill(); c.stroke();
        c.fillStyle = TOKENS.soft; c.font = "700 12px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
        c.fillText(String(count), 56, 54.5);
      }
      return;
    case "drone":
      c.arc(36, 36, 3.2, 0, 7); c.fill();
      c.beginPath(); c.moveTo(27, 27); c.lineTo(45, 45); c.moveTo(45, 27); c.lineTo(27, 45); c.stroke();
      for (const [x, y] of [[26, 26], [46, 26], [26, 46], [46, 46]]) { c.beginPath(); c.arc(x, y, 4.6, 0, 7); c.stroke(); }
      return;
    case "unknown_air":
      c.moveTo(36, 20); c.lineTo(51, 36); c.lineTo(36, 52); c.lineTo(21, 36); c.closePath(); c.stroke();
      c.font = "700 17px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("?", 36, 37.5); return;
    case "aircraft":
      c.moveTo(36, 19); c.lineTo(39, 33); c.lineTo(53, 41); c.lineTo(53, 44); c.lineTo(39, 40); c.lineTo(38, 50); c.lineTo(43, 54); c.lineTo(43, 56); c.lineTo(36, 54); c.lineTo(29, 56); c.lineTo(29, 54); c.lineTo(34, 50); c.lineTo(33, 40); c.lineTo(19, 44); c.lineTo(19, 41); c.lineTo(33, 33); c.closePath(); c.stroke(); return;
    case "vehicle":
      c.roundRect(20, 28, 32, 15, 3.5); c.stroke();
      c.beginPath(); c.moveTo(20, 34); c.lineTo(52, 34); c.stroke();
      for (const x of [27, 45]) { c.beginPath(); c.arc(x, 47, 3, 0, 7); c.fill(); }
      return;
    case "person":
      c.arc(36, 26, 6, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(23, 50); c.quadraticCurveTo(23, 35, 36, 35); c.quadraticCurveTo(49, 35, 49, 50); c.stroke(); return;
    case "fod":
      c.moveTo(36, 21); c.lineTo(51, 49); c.lineTo(21, 49); c.closePath(); c.stroke();
      c.beginPath(); c.arc(36, 42, 2.2, 0, 7); c.fill(); c.beginPath(); c.moveTo(36, 31); c.lineTo(36, 37); c.stroke(); return;
    case "unknown_ground":
      c.setLineDash([4, 3.5]); c.rect(22, 22, 28, 28); c.stroke(); c.setLineDash([]);
      c.font = "700 17px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("?", 36, 37.5); return;
    case "fence":
      for (const x of [22, 36, 50]) { c.moveTo(x, 24); c.lineTo(x, 48); }
      c.moveTo(18, 31); c.lineTo(54, 31); c.moveTo(18, 41); c.lineTo(54, 41); c.stroke(); return;
    case "sensor":
      for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; const x = 36 + 16 * Math.cos(a), y = 36 + 16 * Math.sin(a); i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.closePath(); c.stroke();
      c.beginPath(); c.arc(36, 36, 3, 0, 7); c.fill();
      c.beginPath(); c.arc(36, 36, 8, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(36, 36, 8, Math.PI - 0.9, Math.PI + 0.9); c.stroke(); return;
  }
}

export function markerImage(type: ObjectType, st: MarkerState): string {
  const key = `${type}|${st.risk}|${st.selected ? 1 : 0}|${st.hover ? 1 : 0}|${st.offline ? 1 : 0}|${st.count ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = cv.height = SIZE;
  const c = cv.getContext("2d")!;
  const rim = st.offline ? TOKENS.offline : RISK_COLOR[st.risk];
  // disc
  c.beginPath(); c.arc(36, 36, 25, 0, 7);
  c.fillStyle = st.offline ? "rgba(10,17,25,0.82)" : "rgba(7,12,19,0.88)"; c.fill();
  c.lineWidth = st.risk === "high" ? 3.6 : 2.8; c.strokeStyle = rim;
  if (st.offline) c.setLineDash([5, 4]);
  c.stroke(); c.setLineDash([]);
  // glyph
  c.shadowColor = rim; // used by flock badge border
  c.strokeStyle = st.offline ? TOKENS.blueGrey : TOKENS.soft; c.fillStyle = st.offline ? TOKENS.blueGrey : TOKENS.soft;
  glyph(c, type, st.count);
  c.shadowColor = "transparent";
  // selection: precision-cyan ring with corner ticks
  if (st.selected || st.hover) {
    c.strokeStyle = st.selected ? TOKENS.cyan : "rgba(92,208,230,0.55)"; c.lineWidth = st.selected ? 2.6 : 1.8;
    c.beginPath(); c.arc(36, 36, 32, 0, 7); c.stroke();
    if (st.selected) for (let i = 0; i < 4; i++) { const a = (Math.PI / 2) * i + Math.PI / 4; c.beginPath(); c.moveTo(36 + 29 * Math.cos(a), 36 + 29 * Math.sin(a)); c.lineTo(36 + 35.5 * Math.cos(a), 36 + 35.5 * Math.sin(a)); c.lineWidth = 3.4; c.stroke(); }
  }
  const url = cv.toDataURL("image/png");
  cache.set(key, url);
  return url;
}

export const MARKER_SIZE = SIZE;
