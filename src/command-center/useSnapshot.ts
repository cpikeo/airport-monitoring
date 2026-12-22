"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AirportPlatformState } from "@/airport/types/domain";

export type SnapshotState = Pick<
  AirportPlatformState,
  "zones" | "baseStations" | "departments" | "personnel" | "badges" | "vehicles" | "terminals" | "authorizations" | "runwayAccessRecords" | "inspections" | "alerts"
>;
export interface Snapshot {
  version: number;
  serverTime: number;
  receivedAt: number;
  actor: { id: string; name: string };
  state: SnapshotState;
}
export type SyncStatus = "loading" | "ok" | "syncing" | "error" | "forbidden";

export const INTERVALS = [15, 30, 60] as const;

/**
 * 可取消、无重叠、带退避的轮询：
 *  - 单一 setTimeout 链（不会出现重复定时器）；每次请求前 abort 上一次，序号校验丢弃过期响应
 *  - 失败后退避 ×2（最多 ×4），成功即恢复
 *  - 页面隐藏时跳过请求，恢复可见立即刷新；卸载时清理定时器与请求，不再 setState
 *  - 暂停/恢复、手动刷新、15/30/60 秒间隔
 */
export function useSnapshot() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<SyncStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [fails, setFails] = useState(0);
  const [intervalSec, setIntervalSec] = useState<number>(30);
  const [paused, setPaused] = useState(false);
  const [lastOkAt, setLastOkAt] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const aliveRef = useRef(true);
  const failsRef = useRef(0);
  const entryRef = useRef(true);
  const hasDataRef = useRef(false);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const seq = ++seqRef.current;
    setStatus((s) => (hasDataRef.current ? "syncing" : s === "forbidden" ? s : "loading"));
    try {
      const url = `/api/command-center/snapshot${entryRef.current ? "?entry=1" : ""}`;
      const res = await fetch(url, { cache: "no-store", signal: ac.signal });
      const json = await res.json().catch(() => null);
      if (!aliveRef.current || seq !== seqRef.current) return;
      if (res.status === 403) {
        setStatus("forbidden");
        setError(json?.error ?? "无权限访问");
        return;
      }
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `数据服务异常（HTTP ${res.status}）`);
      entryRef.current = false;
      hasDataRef.current = true;
      failsRef.current = 0;
      setFails(0);
      setError(null);
      setSnapshot({
        version: json.version,
        serverTime: Date.parse(json.serverTime),
        receivedAt: Date.now(),
        actor: json.actor,
        state: json.state,
      });
      setLastOkAt(Date.now());
      setStatus("ok");
    } catch (e) {
      if ((e as Error).name === "AbortError" || !aliveRef.current || seq !== seqRef.current) return;
      failsRef.current += 1;
      setFails(failsRef.current);
      setError(e instanceof Error ? e.message : "刷新失败");
      setStatus("error");
    }
  }, []);

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  // 首次加载 + 卸载清理
  useEffect(() => {
    aliveRef.current = true;
    void loadRef.current();
    return () => {
      aliveRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  // 轮询（单链）
  useEffect(() => {
    if (paused) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      const factor = failsRef.current ? Math.min(4, 2 ** failsRef.current) : 1;
      timer = setTimeout(tick, intervalSec * 1000 * factor);
    };
    const tick = async () => {
      if (cancelled) return;
      if (!document.hidden) await loadRef.current();
      if (!cancelled) schedule();
    };
    schedule();
    const onVisible = () => {
      if (!document.hidden && !cancelled) void loadRef.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [paused, intervalSec]);

  return {
    snapshot, status, error, fails, lastOkAt, intervalSec, paused,
    setIntervalSec, setPaused, refresh: () => void load(),
  };
}
