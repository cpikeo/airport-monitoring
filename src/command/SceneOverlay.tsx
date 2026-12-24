"use client";

import { Locate, Navigation, RotateCcw, ScanSearch, TriangleAlert } from "lucide-react";
import { actions, useCmd } from "./store";
import { Chip } from "./ui";

/** Notices drawn over the map: engine/feed errors, replay banner, loading, attribution and the marker legend. */
export function SceneNotices() {
  const eng = useCmd((s) => s.engine);
  const view = useCmd((s) => s.view);
  const mode = useCmd((s) => s.timeMode);
  const feedError = useCmd((s) => s.feedError);
  const hasSnap = useCmd((s) => !!s.snapshot);
  const msgs: string[] = [];
  if (view === "3d" && eng.cesium === "error") msgs.push(`三维引擎不可用：${eng.cesiumMsg}。可切换到二维视图，后台管理不受影响。`);
  else if (view === "3d" && eng.cesiumMsg) msgs.push(eng.cesiumMsg);
  if (view === "2d" && eng.maplibreMsg) msgs.push(eng.maplibreMsg);
  if (feedError) msgs.push(hasSnap ? `数据源异常：${feedError}（保留最后一帧，目标状态为 STALE）` : `数据源离线：${feedError}。暂无目标数据。`);
  const loading = view === "3d" ? eng.cesium === "loading" : eng.maplibre === "loading";
  return (
    <>
      {mode === "replay" && <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2"><Chip tone="warn">回放模式 · 目标为该时刻的模拟状态（告警状态为当前值）</Chip></div>}
      {msgs.length > 0 && (
        <div className="absolute left-3 top-3 z-10 w-[min(420px,60%)] space-y-1">
          {msgs.map((m, i) => <div key={i} className="flex items-start gap-2 rounded-[6px] border border-[rgba(224,164,58,0.4)] bg-[rgba(12,20,29,0.92)] px-3 py-2 text-[12px] text-[var(--cc-amber)]" role="alert"><TriangleAlert size={14} strokeWidth={1.75} className="mt-0.5 shrink-0" />{m}</div>)}
        </div>
      )}
      {loading && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-[13px] text-[var(--cc-dim)]">正在加载空间场景…</div>}
      {!hasSnap && !feedError && !loading && <div className="pointer-events-none absolute inset-x-0 bottom-16 z-10 text-center text-[12px] text-[var(--cc-dim)]">等待第一帧目标快照…</div>}
      <div className="pointer-events-none absolute bottom-1.5 right-3 z-10 max-w-[62%] text-right text-[10.5px] leading-tight text-[var(--cc-mute)]">
        © OpenStreetMap contributors · DEM: AWS Terrain Tiles · 机场几何为 OSM 暂定数据 · 模型：Sculta 参数化 · 仅供可视化辅助，不得用于航空安全决策
      </div>
      <div className="absolute bottom-3 left-3 z-10 flex flex-col gap-1 rounded-[6px] border border-[var(--cc-line)] bg-[rgba(10,17,25,0.85)] px-2.5 py-2 text-[11px]" aria-label="图例">
        <span className="flex items-center gap-2"><span className="cc-dot" data-risk="high" />高风险</span>
        <span className="flex items-center gap-2"><span className="cc-dot" data-risk="mid" />中风险 · 需关注</span>
        <span className="flex items-center gap-2"><span className="cc-dot" />无告警 / 背景</span>
        <span className="flex items-center gap-2"><span className="h-[7px] w-[7px] rounded-full border border-dashed border-[var(--cc-mute)]" />离线</span>
        <span className="flex items-center gap-2"><span className="h-[7px] w-[7px] rounded-full border border-[var(--cc-cyan)]" />选中 / 定位</span>
      </div>
    </>
  );
}

/** Camera tools live on the map, where the hands already are. */
export function MapToolbar() {
  const camera = useCmd((s) => s.cameraMode);
  const follow = useCmd((s) => s.follow);
  const sel = useCmd((s) => s.selectedId);
  const snap = useCmd((s) => s.snapshot);
  const o = sel ? (snap?.objects.find((x) => x.object_id === sel) ?? snap?.sensors.find((x) => x.object_id === sel)) : undefined;
  const isObj = !!o && o.object_type !== "sensor";
  const B = "cc-btn !h-8 !w-8 !justify-center !px-0";
  return (
    <div className="absolute right-3 top-3 z-10 flex flex-col gap-1 rounded-[8px] border border-[var(--cc-line)] bg-[rgba(10,17,25,0.85)] p-1" role="toolbar" aria-label="地图工具" aria-orientation="vertical">
      <button className={B} onClick={actions.resetScene} title="场景复位" aria-label="场景复位"><RotateCcw size={16} strokeWidth={1.75} /></button>
      <button className={B} aria-pressed={camera === "top"} onClick={() => actions.setCameraMode(camera === "top" ? "perspective" : "top")} title={camera === "top" ? "当前顶视，点击切换透视" : "当前透视，点击切换顶视"} aria-label="顶视 / 透视"><ScanSearch size={16} strokeWidth={1.75} /></button>
      <button className={B} disabled={!o} onClick={() => o && actions.flyTo(o.longitude, o.latitude, o.altitude, 260)} title={o ? "定位到选中目标" : "未选中目标"} aria-label="定位选中目标"><Locate size={16} strokeWidth={1.75} /></button>
      <button className={B} disabled={!isObj} aria-pressed={follow} onClick={() => actions.setFollow(!follow)} title={isObj ? "相机跟随选中目标" : "选中空地目标后可跟随"} aria-label="跟随"><Navigation size={16} strokeWidth={1.75} /></button>
    </div>
  );
}
