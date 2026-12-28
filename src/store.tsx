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
import { applyMutation, loadAll, resetAll, STORAGE_KEY } from "./lib/records-api";
import { CircleCheck, CircleAlert, Info } from "lucide-react";
import {
  ALERT_TYPE_LABEL,
  type AlertItem,
  type AuthPlan,
  type Badge,
  type LogRec,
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
}

const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);

const pad = (n: number) => String(n).padStart(2, "0");
export const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export const PENDING_STATUS = ["待核实", "待复核", "已确认", "处置中"];

const CLOCK_KEY = "apm-demo-clock";
const DEMO_START = new Date(2026, 11, 23, 16, 25, 50).getTime();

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
  const pathname = useHashPath();
  const [data, setData] = useState<Data>(() => loadAll() as unknown as Data);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [focusAlert, setFocus] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: ToastTone }[]>([]);
  const t0 = useRef({ real: 0, demo: DEMO_START });
  const [now, setNow] = useState(new Date(DEMO_START));

  /* ---- 演示时钟：跨刷新保持单调，避免新记录时间早于既有记录 ---- */
  useEffect(() => {
    let saved = 0;
    try {
      saved = Number(localStorage.getItem(CLOCK_KEY)) || 0;
    } catch {}
    t0.current = { real: Date.now(), demo: Math.max(DEMO_START, saved) };
    const tick = () => {
      const t = t0.current.demo + (Date.now() - t0.current.real);
      setNow(new Date(t));
      try {
        localStorage.setItem(CLOCK_KEY, String(t));
      } catch {}
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const navigate = useCallback((p: string) => navigateTo(p), []);

  /* 跨窗口同步：大屏与后台分屏展示时，任一端的处置实时反映到另一端 */
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setData(loadAll() as unknown as Data);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toast = useCallback((msg: string, tone: ToastTone = "ok") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "danger" ? 4200 : 2600);
  }, []);

  const clock = () => new Date(t0.current.demo + (Date.now() - t0.current.real));

  /** 乐观更新 → 服务端事务写入（含审计日志）→ 失败回滚 */
  const mutate = useCallback<AppState["mutate"]>(
    async (name, op, item, audit) => {
      const keyField = COLLECTIONS[name].key;
      const key = String((item as Record<string, unknown>)[keyField]);
      const before = dataRef.current;
      const logs = before.logs;
      const log: LogRec | undefined = audit
        ? {
            id: logs.reduce((m, l) => Math.max(m, l.id), 9000) + 1,
            time: fmtDate(clock()),
            user: "chenwei",
            type: audit.type ?? "操作",
            action: audit.action,
            object: audit.object,
            ip: "10.12.0.21",
            result: "成功",
          }
        : undefined;

      const rows = before[name] as RecordMap[typeof name][];
      const nextRows =
        op === "create"
          ? [item, ...rows]
          : op === "update"
            ? rows.map((r) => ((r as Record<string, unknown>)[keyField] === key ? item : r))
            : rows.filter((r) => String((r as Record<string, unknown>)[keyField]) !== key);
      setData((d) => ({ ...d, [name]: nextRows, ...(log ? { logs: [log, ...d.logs] } : {}) }));

      try {
        applyMutation({
          op,
          collection: name,
          key,
          data: item as unknown as Record<string, unknown>,
          log: log as unknown as (Record<string, unknown> & { id: number }) | undefined,
        });
        // 同一事件循环内的连续写入需要读到最新值
        dataRef.current = loadAll() as unknown as Data;
        setData(dataRef.current);
        return true;
      } catch (e) {
        setData((d) => ({ ...d, [name]: before[name], logs: before.logs }));
        toast(`操作未生效：${(e as Error).message}`, "danger");
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toast],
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
    const fresh = resetAll() as unknown as Data;
    try {
      localStorage.removeItem(CLOCK_KEY);
    } catch {}
    t0.current = { real: Date.now(), demo: DEMO_START };
    setData(fresh);
    toast("演示数据已恢复为初始状态", "info");
  }, [toast]);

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
    }),
    [pathname, navigate, data, mutate, updateAlert, addAlert, focusAlert, toast, now, resetDemo],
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
