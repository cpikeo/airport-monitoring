"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useCmd } from "./store";
import { useFeed } from "./useFeed";
import { DataPanel, LayerPanel, LeftPanel, RightPanel, SceneNotices, TopBar, Timeline } from "./Panels";
import "./command.css";

// WebGL engines are client-only and isolated from the admin bundle.
const CesiumScene = dynamic(() => import("./engine/CesiumScene"), { ssr: false });
const MapLibreScene = dynamic(() => import("./engine/MapLibreScene"), { ssr: false });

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
      style={{ gridTemplateRows: "52px minmax(0,1fr) 72px", gridTemplateColumns: "clamp(264px,16vw,320px) minmax(0,1fr) clamp(300px,18.5vw,372px)" }}
    >
      <TopBar fullscreen={fs} onFullscreen={toggleFs} />
      <LeftPanel />
      <main className="relative min-h-0 min-w-0 overflow-hidden bg-[var(--cc-midnight)]" aria-label="空间场景">
        <CesiumScene active={view === "3d"} />
        <MapLibreScene active={view === "2d"} />
        <div className="cc-scene-fade absolute inset-0 z-[5]" />
        <SceneNotices />
        {panel === "layers" && <LayerPanel />}
        {panel === "data" && <DataPanel />}
      </main>
      <RightPanel />
      <Timeline />
    </div>
  );
}
