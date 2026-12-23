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
import { CircleCheck, CircleAlert, Info } from "lucide-react";
import { ALERTS_SEED, ALERT_TYPE_LABEL, type AlertItem } from "./data/mock";
import { Icon } from "./components/ui";
import { cn } from "./utils/cn";

type ToastTone = "ok" | "danger" | "info";

interface AppState {
  path: string;
  navigate: (p: string) => void;
  alerts: AlertItem[];
  updateAlert: (id: string, patch: Partial<AlertItem>) => void;
  addAlert: (v: Record<string, string>) => void;
  pending: number;
  focusAlert: string | null;
  openAlert: (id: string | null) => void;
  toast: (msg: string, tone?: ToastTone) => void;
  now: Date;
  fmtNow: string;
}

const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);

const parse = () => (window.location.hash.replace(/^#/, "") || "/").split("?")[0];
const pad = (n: number) => String(n).padStart(2, "0");
export const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export const PENDING_STATUS = ["待核实", "待复核", "已确认", "处置中"];

export function AppProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(parse());
  const [alerts, setAlerts] = useState<AlertItem[]>(ALERTS_SEED);
  const [focusAlert, setFocus] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: ToastTone }[]>([]);
  const t0 = useRef({ real: Date.now(), demo: new Date(2026, 11, 23, 16, 25, 50).getTime() });
  const [now, setNow] = useState(new Date(t0.current.demo));

  useEffect(() => {
    const on = () => setPath(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  useEffect(() => {
    const id = setInterval(
      () => setNow(new Date(t0.current.demo + (Date.now() - t0.current.real))),
      1000,
    );
    return () => clearInterval(id);
  }, []);

  const navigate = useCallback((p: string) => {
    window.location.hash = p;
  }, []);

  const updateAlert = useCallback((id: string, patch: Partial<AlertItem>) => {
    setAlerts((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }, []);

  const addAlert = useCallback((v: Record<string, string>) => {
    const typeKey = Object.entries(ALERT_TYPE_LABEL).find(([, l]) => l === v.type)?.[0] ?? "unknown";
    const risk = v.risk === "高风险" ? "high" : v.risk === "中风险" ? "mid" : "low";
    const kind = ["drone", "bird", "unknown"].includes(typeKey) ? "air" : "ground";
    const d = new Date(t0.current.demo + (Date.now() - t0.current.real));
    setAlerts((xs) => [
      {
        id: `ALT-20261223-${String(100 + xs.length)}`,
        title: `${v.type}上报`,
        kind,
        type: typeKey,
        desc: v.desc || `${v.area} 发现${v.type}`,
        target: v.target || v.type,
        area: v.area,
        time: fmtDate(d),
        source: "人工上报",
        sourceCode: "MANUAL",
        risk,
        status: "待核实",
        owner: "未分配",
        closed: false,
        pos: [400, 206],
      } as AlertItem,
      ...xs,
    ]);
  }, []);

  const toast = useCallback((msg: string, tone: ToastTone = "ok") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      path,
      navigate,
      alerts,
      updateAlert,
      addAlert,
      pending: alerts.filter((a) => PENDING_STATUS.includes(a.status)).length,
      focusAlert,
      openAlert: setFocus,
      toast,
      now,
      fmtNow: fmtDate(now),
    }),
    [path, navigate, alerts, updateAlert, addAlert, focusAlert, toast, now],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex flex-col items-center gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="anim-toast pointer-events-auto flex items-center gap-2 rounded-md bg-navy-900 px-3.5 py-2.5 text-[13px] text-white shadow-pop"
          >
            <Icon
              icon={t.tone === "ok" ? CircleCheck : t.tone === "danger" ? CircleAlert : Info}
              size="md"
              className={cn(t.tone === "ok" && "text-[#7fc4a0]", t.tone === "danger" && "text-[#ef9a90]", t.tone === "info" && "text-navy-200")}
            />
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
