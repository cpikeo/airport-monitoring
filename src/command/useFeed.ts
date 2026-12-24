"use client";

import { useEffect, useRef } from "react";
import { fmtDate, useApp } from "@/store";
import { parseLocal } from "@/spatial/sim";
import { actions, getState, set, subscribeCmd } from "./store";

export const REPLAY_SPAN_MS = 6 * 3600 * 1000;
/**
 * The legacy demo clock is a Date whose LOCAL fields are the airport business time (UTC+8 by definition of the business strings).
 * Convert via the same formatter the back office uses, so alert timestamps and the scene clock agree in any browser time zone.
 */
export const bizNowMs = (d: Date) => parseLocal(fmtDate(d));
const iso = (ms: number) => new Date(ms).toISOString();

/**
 * Feed controller: one polling loop for snapshots (live AND replay use the same endpoint with `at`),
 * a replay clock, and the selected object's track. The engines never fetch business data themselves.
 */
export function useFeed() {
  const { now } = useApp();
  const nowRef = useRef(bizNowMs(now));
  nowRef.current = bizNowMs(now);
  const tickRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    set({ replayT: nowRef.current });
    let inflight = false;
    const atOf = () => { const s = getState(); return s.timeMode === "live" ? nowRef.current : s.replayT; };
    const tick = async () => {
      if (inflight) return;
      inflight = true;
      const t0 = performance.now();
      try {
        const res = await fetch(`/api/command/snapshot?at=${encodeURIComponent(iso(atOf()))}`, { cache: "no-store" });
        if (!res.ok) throw new Error(`快照服务返回 ${res.status}`);
        const j = await res.json();
        set({ snapshot: j, snapshotPerf: performance.now(), feedError: null, feedLatencyMs: Math.round(performance.now() - t0) });
      } catch (e) {
        set({ feedError: (e as Error).message || "数据源不可达" });
      } finally { inflight = false; }
    };
    tickRef.current = tick;
    void tick();
    const poll = setInterval(tick, 1000);
    // replay clock: advances replayT by speed × 250 ms; stops at "now"
    const clock = setInterval(() => {
      const s = getState();
      if (s.timeMode !== "replay" || !s.playing) return;
      const next = s.replayT + 250 * s.speed;
      if (next >= nowRef.current) set({ replayT: nowRef.current, playing: false });
      else set({ replayT: next });
    }, 250);
    // scrubbing → fetch promptly (debounced)
    let deb: ReturnType<typeof setTimeout> | null = null;
    let lastKey = "";
    const unsub = subscribeCmd(() => {
      const s = getState();
      const key = `${s.timeMode}|${s.timeMode === "replay" ? Math.floor(s.replayT / 1000) : 0}`;
      if (key !== lastKey && !(s.playing && s.timeMode === "replay")) { lastKey = key; if (deb) clearTimeout(deb); deb = setTimeout(() => void tick(), 90); }
    });
    return () => { clearInterval(poll); clearInterval(clock); unsub(); if (deb) clearTimeout(deb); };
  }, []);

  // selected-object track (last 30 min before the scene time)
  useEffect(() => {
    let last = "";
    let lastAt = 0;
    const load = async () => {
      const s = getState();
      const id = s.selectedId;
      const o = s.snapshot?.objects.find((x) => x.object_id === id);
      if (!id || !o) { if (s.track) set({ track: null }); last = ""; return; }
      const at = Date.parse(s.snapshot!.at);
      if (id === last && Math.abs(at - lastAt) < 8000) return;
      last = id; lastAt = at;
      try {
        const r = await fetch(`/api/command/track?object_id=${encodeURIComponent(id)}&from=${encodeURIComponent(iso(at - 30 * 60000))}&to=${encodeURIComponent(iso(at))}&step=5`, { cache: "no-store" });
        if (r.ok && getState().selectedId === id) set({ track: await r.json() });
      } catch { /* track is optional; scene keeps working */ }
    };
    const unsub = subscribeCmd(() => void load());
    void load();
    return unsub;
  }, []);

  return { refresh: () => tickRef.current(), goLive: actions.goLive };
}
