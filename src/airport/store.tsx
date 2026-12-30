import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleCheck, CircleAlert, Info } from "lucide-react";
import { useHashPath, navigateTo } from "./lib/router";
import { api } from "./lib/api";
import type { AlertItem } from "./data/mock";
import type { Data, Me, Snapshot } from "@/domain/model";
import type { Board } from "@/domain/runway";
import { Icon } from "./components/ui";
import { cn } from "./utils/cn";

type ToastTone = "ok" | "danger" | "info";
export interface Audit { action: string; object: string }

interface AppState {
  path: string;
  navigate: (p: string) => void;
  /** undefined = 加载中；null = 未登录 */
  me: Me | null | undefined;
  data: Data;
  board: Board;
  has: (...rights: string[]) => boolean;
  /** 服务端业务操作：成功返回结果（或 true），失败提示并返回 false */
  op: <T = unknown>(name: string, args: unknown, okMsg?: string) => Promise<T | true | false>;
  refresh: (manual?: boolean) => Promise<void>;
  refreshing: boolean;
  logout: () => Promise<void>;
  offline: boolean;
  alerts: AlertItem[];
  updateAlert: (id: string, patch: Partial<AlertItem>, audit?: Audit) => void;
  pending: number;
  focusAlert: string | null;
  openAlert: (id: string | null) => void;
  toast: (msg: string, tone?: ToastTone) => void;
  now: Date;
  fmtNow: string;
}

const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);

const pad = (n: number) => String(n).padStart(2, "0");
export const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export const PENDING_STATUS = ["待核实", "待复核", "已确认", "处置中"];

const EMPTY_DATA: Data = { alerts: [], persons: [], badges: [], terminals: [], vehicles: [], reviews: [], grants: [], bindings: [], plans: [], users: [], roles: [], depts: [], logs: [], loginLogs: [], holidays: [], holidayVersions: [] };
const EMPTY_BOARD: Board = { people: [], vehicles: [], actor: { id: "", name: "", person: "", account: "", admin: false, rights: [] }, jobs: [], busy: "空闲", now: "", grants: [] };

export function AppProvider({ children }: { children: ReactNode }) {
  const pathname = useHashPath();
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [focusAlert, setFocus] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: ToastTone }[]>([]);
  const [now, setNow] = useState(() => new Date());
  const skew = useRef(0);
  const tag = useRef("");
  const seq = useRef(0);

  const refresh = useCallback(async (manual = false) => {
    const mine = ++seq.current;
    if (manual) setRefreshing(true);
    try {
      const res = await fetch(`/api/state?tag=${encodeURIComponent(tag.current)}`, { cache: "no-store" });
      if (mine !== seq.current) return; // 丢弃过期响应
      if (res.status === 401) {
        tag.current = "";
        setSnap(null);
        setOffline(false);
        return;
      }
      if (!res.ok) throw new Error();
      const body = await res.json();
      skew.current = new Date(body.now).getTime() - Date.now();
      setOffline(false);
      if (!body.unchanged) {
        tag.current = body.tag;
        setSnap(body);
      }
    } catch {
      setOffline(true);
      setSnap((s) => (s === undefined ? null : s));
    } finally {
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0);
    const poll = setInterval(() => !document.hidden && void refresh(), 3000);
    const clock = setInterval(() => setNow(new Date(Date.now() + skew.current)), 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [refresh]);

  const navigate = useCallback((p: string) => navigateTo(p), []);

  const toast = useCallback((msg: string, tone: ToastTone = "ok") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "ok" ? 2600 : 4200);
  }, []);

  const op = useCallback<AppState["op"]>(
    async (name, args, okMsg) => {
      try {
        const body = await api("/api/op", { op: name, args });
        tag.current = "";
        await refresh();
        if (okMsg) toast(okMsg);
        return body.result ?? true;
      } catch (e) {
        toast(`操作未生效：${(e as Error).message}`, "danger");
        void refresh();
        return false;
      }
    },
    [refresh, toast],
  );

  const logout = useCallback(async () => {
    try {
      await api("/api/auth", { action: "logout" });
    } catch (e) {
      toast((e as Error).message, "danger");
      return;
    }
    tag.current = "";
    setSnap(null);
    navigateTo("/login");
  }, [toast]);

  const updateAlert = useCallback<AppState["updateAlert"]>(
    (id, patch) => void op("alert.update", { id, status: patch.status, owner: patch.owner, falseReason: patch.falseReason, note: patch.note }),
    [op],
  );

  const data = snap?.data ?? EMPTY_DATA;
  const value = useMemo<AppState>(
    () => ({
      path: pathname,
      navigate,
      me: snap === undefined ? undefined : (snap?.me ?? null),
      data,
      board: snap?.board ?? EMPTY_BOARD,
      has: (...r) => r.some((x) => snap?.me.rights.includes(x)),
      op,
      refresh,
      refreshing,
      logout,
      offline,
      alerts: data.alerts,
      updateAlert,
      pending: data.alerts.filter((a) => PENDING_STATUS.includes(a.status)).length,
      focusAlert,
      openAlert: setFocus,
      toast,
      now,
      fmtNow: fmtDate(now),
    }),
    [pathname, navigate, snap, data, op, refresh, refreshing, logout, offline, updateAlert, focusAlert, toast, now],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {offline && (
        <div role="alert" className="fixed inset-x-0 top-0 z-[80] bg-[#82540f] px-4 py-2 text-center text-xs font-medium text-white shadow-sm">
          OFFLINE · 业务服务连接中断，当前展示 STALE 缓存数据，请勿据此执行现场判断
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex flex-col items-center gap-2 px-4 sm:bottom-8">
        {toasts.map((t) => (
          <div key={t.id} className="anim-toast pointer-events-auto flex max-w-md items-center gap-2 rounded-md bg-navy-900 px-4 py-2.5 text-[13px] text-white shadow-pop">
            <Icon icon={t.tone === "ok" ? CircleCheck : t.tone === "danger" ? CircleAlert : Info} size="md" className={cn(t.tone === "ok" && "text-[#7fc4a0]", t.tone === "danger" && "text-[#ef9a90]", t.tone === "info" && "text-navy-200")} />
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
