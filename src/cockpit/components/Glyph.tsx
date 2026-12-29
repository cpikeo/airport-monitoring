/**
 * 指挥中心统一图标：与三维场景标记共用同一套 24 栅格线性图形（engine/sprites.ts），
 * 保证“列表里看到的”与“地图上看到的”是同一个符号。菱形 = 告警事件，圆角方 = 目标。
 */
import { PATHS, type Glyph as Name } from "../engine/sprites";

export function Glyph({ name, size = 16 }: { name: Name; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Emblem({ name, color, shape }: { name: Name; color: string; shape: "diamond" | "square" }) {
  return (
    <span className={`ck-emblem ${shape}`} style={{ color }}>
      <Glyph name={name} size={15} />
    </span>
  );
}
