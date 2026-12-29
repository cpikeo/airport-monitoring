import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useHashPath, navigateTo } from "./lib/router";
import { api, ApiError, setToken } from "./lib/api";
import { ROLE_DEFS, canWrite, type SessionUser } from "./lib/roles";
import type { Action, Form, Job, Member } from "./lib/runway-domain";
import Login from "./components/Login";
import { CircleCheck, CircleAlert, Info } from "lucide-react";
import {
  ALERT_TYPE_LABEL,
  type AlertItem,
  type AuthPlan,
  type Badge,
  type LogRec,
  type Holiday,
  type PatrolTask,
  type Person,
  type RunwayRec,
  type Terminal,
  type UserRec,
  type Vehicle,
} from "./data/mock";
import { COLLECTIONS, type CollectionName } from "./lib/collections";
import { Icon } from "./components/ui";
import { cn } from "./utils/cn";

type ToastTone = "ok" | "danger" | "info";

/** 集合名 → 记录类型 */
export interface RecordMap {
  alerts: AlertItem;
  runway: RunwayRec;
  patrol: PatrolTask;
  persons: Person;
  badges: Badge;
  vehicles: Vehicle;
  terminals: Terminal;
  authPlans: AuthPlan;
  users: UserRec;
  logs: LogRec;
  holidays: Holiday;
  grants: { id: string; value: Record<string, boolean> };
}
export type Data = { [K in CollectionName]: RecordMap[K][] };

/** 审计信息：每一次写操作都会同事务写入「系统日志」 */
export interface Audit {
  action: string;
  object: string;
  type?: LogRec["type"];
}

interface AppState {
  path: string;
  navigate: (p: string) => void;
  data: Data;
  mutate: <K extends CollectionName>(
    name: K,
    op: "create" | "update" | "delete",
    item: RecordMap[K],
    audit?: Audit,
  ) => Promise<boolean>;
  alerts: AlertItem[];
  updateAlert: (id: string, patch: Partial<AlertItem>, audit?: Audit) => void;
  addAlert: (v: Record<string, string>) => void;
  pending: number;
  focusAlert: string | null;
  openAlert: (id: string | null) => void;
  toast: (msg: string, tone?: ToastTone) => void;
  now: Date;
  fmtNow: string;
  resetDemo: () => Promise<void>;
  user: SessionUser;
  board: Board;
  online: boolean;
  can: (c: CollectionName) => boolean;
  runwayCommand: (cmd: RunwayInput) => Promise<string | null>;
  logout: () => void;
}

export interface Board {
  jobs: Job[];
  lock: Job | null;
  people: Member[];
  vehicles: Member[];
  report: { code: string; at: string } | null;
}
export interface RunwayInput { id?: string; version?: number; action: Action; form: Form; key: string }
interface Snapshot { version: number; now: string; unchanged?: boolean; user: SessionUser; data: Data; board: Board }


const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);

const pad = (n: number) => String(n).padStart(2, "0");
export const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export const PENDING_STATUS = ["待核实", "待复核", "已确认", "处置中"];

const parseStamp = (v: string) => new Date(v.replace(" ", "T")).getTime();

/** 集合 Hook：页面只关心「读 + 增/改/删」，持久化与审计由 Provider 统一处理 */
export function useCollection<K extends CollectionName>(name: K) {
  const { data, mutate } = useApp();
  const rows = data[name] as RecordMap[K][];
  return useMemo(
    () => ({
      rows,
      create: (item: RecordMap[K], audit?: Audit) => mutate(name, "create", item, audit),
      update: (item: RecordMap[K], audit?: Audit) => mutate(name, "update", item, audit),
      remove: (item: RecordMap[K], audit?: Audit) => mutate(name, "delete", item, audit),
    }),
    [rows, mutate, name],
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [auth, setAuth] = useState<"loading" | "out" | "in">("loading");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const versionRef = useRef<number | null>(null);
  const clockRef = useRef({ real: Date.now(), demo: 0 });

  const refresh = useCallback(async (force = false) => {
    try {
      const since = !force && versionRef.current != null ? `?since=${versionRef.current}` : "";
      const next = await api<Snapshot>(`state${since}`);
      clockRef.current = { real: Date.now(), demo: parseStamp(next.now) };
      versionRef.current = next.version;
      if (!next.unchanged) setSnap(next);
      setAuth("in");
      setOnline(true);
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        versionRef.current = null;
        setSnap(null);
        setAuth("out");
      } else {
        setOnline(false);
        setError((e as Error).message);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 3000);
    return () => clearInterval(id);
  }, [refresh]);

  if (auth === "out") return <Login onDone={() => void refresh(true)} />;
  if (!snap)
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-paper text-[13px] text-ink-500">
        <span>{error || "正在载入运行数据…"}</span>
        {error && (
          <button className="rounded-md border border-line px-3 py-1.5" onClick={() => void refresh(true)}>
            重试
          </button>
        )}
      </div>
    );
  return (
    <Loaded
      snap={snap}
      setSnap={setSnap}
      refresh={refresh}
      clockRef={clockRef}
      online={online}
      signOut={() => {
        void api("logout", {}).finally(() => {
          setToken("");
          versionRef.current = null;
          setSnap(null);
          setAuth("out");
        });
      }}
    >
      {children}
    </Loaded>
  );
}

function Loaded({
  children, snap, setSnap, refresh, clockRef, online, signOut,
}: {
  children: ReactNode;
  snap: Snapshot;
  setSnap: React.Dispatch<React.SetStateAction<Snapshot | null>>;
  refresh: (force?: boolean) => Promise<void>;
  clockRef: React.RefObject<{ real: number; demo: number }>;
  online: boolean;
  signOut: () => void;
}) {
  const pathname = useHashPath();
  const data = snap.data;
  const setData = useCallback((fn: (d: Data) => Data) => setSnap((s) => (s ? { ...s, data: fn(s.data) } : s)), [setSnap]);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [focusAlert, setFocus] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: ToastTone }[]>([]);
  const clock = useCallback(() => new Date(clockRef.current.demo + (Date.now() - clockRef.current.real)), [clockRef]);
  const [now, setNow] = useState(clock);

  useEffect(() => {
    const id = setInterval(() => setNow(clock()), 1000);
    return () => clearInterval(id);
  }, [clock]);

  const navigate = useCallback((p: string) => navigateTo(p), []);

  /* 本次事件内发生权限拒绝时，不再叠加调用方的“成功”提示 */
  const deniedRef = useRef(false);
  const toast = useCallback((msg: string, tone: ToastTone = "ok") => {
    if (tone === "ok" && deniedRef.current) return;
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "danger" ? 4200 : 2600);
  }, []);

  /** 乐观更新 → 服务端事务写入（含审计日志与权限校验）→ 以服务端结果为准 */
  const mutate = useCallback<AppState["mutate"]>(
    async (name, op, item, audit) => {
      const keyField = COLLECTIONS[name].key;
      const key = String((item as Record<string, unknown>)[keyField]);
      if (!canWrite(snap.user.role, name)) {
        toast(`${ROLE_DEFS[snap.user.role].label}无权执行此操作`, "danger");
        deniedRef.current = true;
        setTimeout(() => (deniedRef.current = false), 0);
        return false;
      }
      const rows = dataRef.current[name] as RecordMap[typeof name][];
      const nextRows =
        op === "create"
          ? [item, ...rows]
          : op === "update"
            ? rows.map((r) => (String((r as Record<string, unknown>)[keyField]) === key ? item : r))
            : rows.filter((r) => String((r as Record<string, unknown>)[keyField]) !== key);
      // 同一事件循环内的连续写入需要读到最新值
      dataRef.current = { ...dataRef.current, [name]: nextRows };
      setData((d) => ({ ...d, [name]: nextRows }));
      try {
        await api("records", { op, collection: name, key, data: item, audit });
        await refresh(true);
        return true;
      } catch (e) {
        await refresh(true);
        toast(`操作未生效：${(e as Error).message}`, "danger");
        return false;
      }
    },
    [toast, refresh, setData, snap.user.role],
  );

  const runwayCommand = useCallback(
    async (cmd: RunwayInput) => {
      try {
        const r = await api<{ id: string }>("runway", cmd);
        await refresh(true);
        return r.id;
      } catch (e) {
        toast((e as Error).message, "danger");
        await refresh(true);
        return null;
      }
    },
    [refresh, toast],
  );

  const updateAlert = useCallback<AppState["updateAlert"]>(
    (id, patch, audit) => {
      const cur = dataRef.current.alerts.find((x) => x.id === id);
      if (!cur) return;
      void mutate("alerts", "update", { ...cur, ...patch }, audit ?? { action: "更新告警", object: id });
    },
    [mutate],
  );

  const addAlert = useCallback<AppState["addAlert"]>(
    (v) => {
      const typeKey = Object.entries(ALERT_TYPE_LABEL).find(([, l]) => l === v.type)?.[0] ?? "unknown";
      const risk = v.risk === "高风险" ? "high" : v.risk === "中风险" ? "mid" : "low";
      const kind = ["drone", "bird", "unknown"].includes(typeKey) ? "air" : "ground";
      const xs = dataRef.current.alerts;
      const seq = xs.reduce((m, a) => Math.max(m, Number(a.id.slice(-3)) || 0), 0) + 1;
      const id = `ALT-20261223-${String(seq).padStart(3, "0")}`;
      void mutate(
        "alerts",
        "create",
        {
          id,
          title: `${v.type}上报`,
          kind,
          type: typeKey,
          desc: v.desc || `${v.area} 发现${v.type}`,
          target: v.target || v.type,
          area: v.area,
          time: fmtDate(clock()),
          source: "人工上报",
          sourceCode: "MANUAL",
          risk,
          status: "待核实",
          owner: "未分配",
          closed: false,
          pos: [400, 206],
        } as AlertItem,
        { action: "人工上报告警", object: id },
      );
    },
    [mutate],
  );

  const resetDemo = useCallback(async () => {
    try {
      await api("reset", {});
      await refresh(true);
      toast("演示数据已恢复为初始状态", "info");
    } catch (e) {
      toast((e as Error).message, "danger");
    }
  }, [refresh, toast]);

  const value = useMemo<AppState>(
    () => ({
      path: pathname,
      navigate,
      data,
      mutate,
      alerts: data.alerts,
      updateAlert,
      addAlert,
      pending: data.alerts.filter((a) => PENDING_STATUS.includes(a.status)).length,
      focusAlert,
      openAlert: setFocus,
      toast,
      now,
      fmtNow: fmtDate(now),
      resetDemo,
      user: snap.user,
      board: snap.board,
      online,
      can: (c: CollectionName) => canWrite(snap.user.role, c),
      runwayCommand,
      logout: signOut,
    }),
    [pathname, navigate, data, mutate, updateAlert, addAlert, focusAlert, toast, now, resetDemo, snap, online, runwayCommand, signOut],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex flex-col items-center gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="anim-toast pointer-events-auto flex items-center gap-2 rounded-md bg-navy-900 px-3.5 py-2.5 text-[13px] text-white shadow-pop"
          >
            <Icon
              icon={t.tone === "ok" ? CircleCheck : t.tone === "danger" ? CircleAlert : Info}
              size="md"
              className={cn(
                t.tone === "ok" && "text-[#7fc4a0]",
                t.tone === "danger" && "text-[#ef9a90]",
                t.tone === "info" && "text-navy-200",
              )}
            />
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
