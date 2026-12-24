"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useCmd } from "./store";
import { useFeed } from "./useFeed";
import { DataPanel, LeftPanel, MapToolbar, RightPanel, SceneNotices, Timeline, TopBar } from "./Panels";
import "./command.css";

// WebGL engines are client-only and isolated from the admin bundle.
const CesiumScene = dynamic(() => import("./engine/CesiumScene"), { ssr: false });
const MapLibreScene = dynamic(() => import("./engine/MapLibreScene"), { ssr: false });

/**
 * Layout contract (100vw × 100dvh, never scrolls):
 *   rows    52px top situation bar · minmax(0,1fr) stage · 72px timeline
 *   columns clamp left dock · minmax(0,1fr) map (always the dominant area) · clamp right dock
 * Docks have fixed, viewport-proportional widths; their contents paginate / tab instead of scrolling.
 */
export default function CommandCenter() {
  useFeed();
  const view = useCmd((s) => s.view);
  const panel = useCmd((s) => s.panel);
  const [fs, setFs] = useState(false);

  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFs = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => undefined); };

  return (
    <div
      className="cc-root fixed inset-0 grid overflow-hidden"
      style={{ width: "100vw", height: "100dvh", gridTemplateRows: "52px minmax(0,1fr) 72px", gridTemplateColumns: "clamp(248px,15vw,320px) minmax(0,1fr) clamp(284px,17.5vw,372px)" }}
    >
      <TopBar fullscreen={fs} onFullscreen={toggleFs} />
      <LeftPanel />
      <main className="relative min-h-0 min-w-0 overflow-hidden bg-[var(--cc-midnight)]" aria-label="空间场景">
        <CesiumScene active={view === "3d"} />
        <MapLibreScene active={view === "2d"} />
        <div className="cc-scene-fade absolute inset-0 z-[5]" />
        <SceneNotices />
        <MapToolbar />
        {panel === "data" && <DataPanel />}
      </main>
      <RightPanel />
      <Timeline />
    </div>
  );
}
