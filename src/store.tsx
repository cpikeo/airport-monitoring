import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { INITIAL_DATA } from './data/seed';
import type { AlertActionKey, AlertEvent, AppData, LogEntry, RouteKey, Role, SysUser } from './data/types';
import { STATUS_ACTIONS } from './data/alertRules';
import { NOW, nowStamp, uid } from './lib/util';

export type Route = RouteKey | 'command';
export type ToastTone = 'success' | 'error' | 'info' | 'warn';
export interface ToastItem { id: string; tone: ToastTone; text: string }
export interface ActionPayload { note?: string; assigneeId?: string; requirement?: string; measures?: string[]; dueAt?: string }

interface Store {
  data: AppData;
  mutate: (fn: (d: AppData) => AppData) => void;
  reset: () => void;
  user: SysUser;
  role: Role;
  can: (code: string) => boolean;
  switchUser: (id: string) => void;
  route: Route;
  navigate: (r: Route, focusId?: string) => void;
  focusId: string | null;
  clearFocus: () => void;
  toasts: ToastItem[];
  toast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
  stamp: () => string;
  log: (module: string, action: string, target: string, level?: LogEntry['level']) => void;
  alertAction: (id: string, key: AlertActionKey, p?: ActionPayload) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('Store missing');
  return s;
};

const VALID: Route[] = ['dashboard', 'runway-access', 'inspections', 'alerts', 'personnel', 'badges', 'vehicles', 'terminals', 'authorizations', 'sys-users', 'sys-departments', 'sys-roles', 'sys-permissions', 'sys-logs', 'command'];
function readRoute(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return VALID.includes(h) ? h : 'dashboard';
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(INITIAL_DATA);
  const [userId, setUserId] = useState('usr-01');
  const [route, setRoute] = useState<Route>(readRoute);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const t0 = useRef(Date.now());

  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const stamp = useCallback(() => nowStamp(NOW, Math.floor((Date.now() - t0.current) / 1000)), []);
  const user = data.users.find((u) => u.id === userId) ?? data.users[0];
  const role = data.roles.find((r) => r.id === user.roleIds[0]) ?? data.roles[0];
  const can = useCallback((code: string) => role.perms.includes(code), [role]);

  const navigate = useCallback((r: Route, fid?: string) => {
    setFocusId(fid ?? null);
    window.location.hash = `/${r}`;
    setRoute(r);
    document.getElementById('main-scroll')?.scrollTo({ top: 0 });
  }, []);

  const toast = useCallback((text: string, tone: ToastTone = 'success') => {
    const id = uid('t');
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const mutate = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);

  const log = useCallback((module: string, action: string, target: string, level: LogEntry['level'] = '审计') => {
    setData((d) => ({
      ...d,
      logs: [{ id: uid('log'), time: stamp(), operator: user.name, module, action, target, result: '成功', ip: '10.20.1.15', level }, ...d.logs],
    }));
  }, [stamp, user.name]);

  const alertAction = useCallback((id: string, key: AlertActionKey, p: ActionPayload = {}) => {
    setData((d) => {
      const alerts = d.alerts.map((a): AlertEvent => {
        if (a.id !== id) return a;
        const meta = STATUS_ACTIONS[a.status].find((m) => m.key === key);
        if (!meta) return a;
        const to = meta.to ?? a.status;
        const assignee = d.people.find((x) => x.id === (p.assigneeId ?? a.assigneeId));
        let note = p.note?.trim() || '';
        if (key === 'dispatch') note = `派发至 ${assignee?.name ?? '—'}：${p.requirement || '按预案处置'}${note ? `；${note}` : ''}`;
        if (key === 'transfer') note = `转交至 ${assignee?.name ?? '—'}${note ? `：${note}` : ''}`;
        if (key === 'submit-disposal') note = `措施：${(p.measures ?? []).join('、') || '—'}${note ? `；${note}` : ''}`;
        const item = { id: uid('tl'), time: stamp(), operator: user.name, action: meta.label, from: a.status, to, note: note || '—' };
        return {
          ...a, status: to,
          assigneeId: p.assigneeId ?? a.assigneeId,
          requirement: key === 'dispatch' ? p.requirement : a.requirement,
          dueAt: key === 'dispatch' ? p.dueAt : a.dueAt,
          measures: key === 'submit-disposal' ? p.measures : a.measures,
          resultNote: key === 'submit-disposal' ? p.note : a.resultNote,
          timeline: [...a.timeline, item],
        };
      });
      return { ...d, alerts };
    });
    const a = data.alerts.find((x) => x.id === id);
    const meta = a && STATUS_ACTIONS[a.status].find((m) => m.key === key);
    if (a && meta) {
      log('告警管理', meta.label, a.no);
      toast(`${a.no} 已${meta.label}${meta.to ? `，状态 → ${meta.to}` : ''}`);
    }
  }, [data.alerts, log, stamp, toast, user.name]);

  const value = useMemo<Store>(() => ({
    data, mutate, reset: () => { setData(INITIAL_DATA); toast('演示数据已重置', 'info'); },
    user, role, can, switchUser: (id) => { setUserId(id); toast('已切换演示身份', 'info'); },
    route, navigate, focusId, clearFocus: () => setFocusId(null),
    toasts, toast, dismissToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
    stamp, log, alertAction, collapsed, setCollapsed,
  }), [data, mutate, user, role, can, route, navigate, focusId, toasts, toast, stamp, log, alertAction, collapsed]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
