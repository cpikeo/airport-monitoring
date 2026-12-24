"use client";

import {
  Bird, Car, CircleHelp, Cctv, Drone, Footprints, Plane, Radar, RadioTower, ShieldAlert, TriangleAlert, User, Wind, Layers, Crosshair,
  type LucideProps,
} from "lucide-react";
import type { ComponentType } from "react";
import type { ObjectType } from "@/spatial/types";
import { cn } from "@/utils/cn";

/**
 * ICON REGISTRY — the only mapping from airport object classes to UI icons (lucide, 1.75 stroke).
 * Sizes: 16 / 18 / 20 / 24. States: default, hover, active, selected, disabled, alert.
 */
export type IconCmp = ComponentType<LucideProps>;
export const OBJECT_ICON: Record<ObjectType, { icon: IconCmp; label: string }> = {
  bird: { icon: Bird, label: "单只鸟类" },
  flock: { icon: Bird, label: "鸟群" },
  drone: { icon: Drone, label: "无人机" },
  unknown_air: { icon: CircleHelp, label: "不明空中目标" },
  aircraft: { icon: Plane, label: "航空器" },
  vehicle: { icon: Car, label: "车辆" },
  person: { icon: User, label: "人员" },
  fod: { icon: TriangleAlert, label: "异物 FOD" },
  unknown_ground: { icon: CircleHelp, label: "不明地面目标" },
  fence: { icon: ShieldAlert, label: "围界" },
  sensor: { icon: RadioTower, label: "传感器" },
};
export const EXTRA_ICON = { radar: Radar, optical: Cctv, weather: Wind, zone: Layers, locate: Crosshair, ground: Footprints } as const;

export type IconState = "default" | "hover" | "active" | "selected" | "disabled" | "alert";
const STATE_CLS: Record<IconState, string> = {
  default: "text-[var(--cc-dim)]",
  hover: "text-[var(--cc-soft)]",
  active: "text-[var(--cc-ice)]",
  selected: "text-[var(--cc-cyan)]",
  disabled: "text-[var(--cc-mute)] opacity-60",
  alert: "text-[var(--cc-red)]",
};

export function ObjectIcon({ type, size = 18, state = "default", className }: { type: ObjectType; size?: 16 | 18 | 20 | 24; state?: IconState; className?: string }) {
  const { icon: I, label } = OBJECT_ICON[type];
  return (
    <span className={cn("inline-flex shrink-0", STATE_CLS[state], className)} role="img" aria-label={label} title={label}>
      <I size={size} strokeWidth={1.75} />
    </span>
  );
}
