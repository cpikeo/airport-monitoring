import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bell, ChevronDown, CornerDownLeft, PanelLeftClose, PanelLeftOpen, RotateCcw, Search, ShieldAlert, ShieldX, Check } from 'lucide-react';
import { useStore } from '../store';
import { NAV, NAV_SECTIONS, navOf } from '../nav';
import { cn } from '../lib/util';
import { Avatar, Dropdown, Ico, Tag } from '../ds/ui';
import { Modal } from '../ds/overlay';
import { isClosed, sortAlerts } from '../data/alertRules';
import { agoText } from '../lib/util';

function BrandMark() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/95">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M5 3.5v7M8.3 3.5v7M11.7 3.5v7M15 3.5v7M18.3 3.5v7" stroke="#0b1b33" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M12 14v2.6M12 19.4v1.8" stroke="#2457b8" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function Clock() {
  const { stamp } = useStore();
  const [t, setT] = useState(stamp());
  useEffect(() => { const i = setInterval(() => setT(stamp()), 1000); return () => clearInterval(i); }, [stamp]);
  return <span className="num text-[12.5px] text-ink-2">{t.slice(11)}</span>;
}

export function ModeSwitch() {
  const { route, navigate } = useStore();
  const cmd = route === 'command';
  return (
    <div className="flex rounded-lg bg-slate-100 p-0.5 text-[13px] font-medium">
      <button onClick={() => navigate('dashboard')} className={cn('h-8 rounded-[7px] px-3.5 transition-colors', !cmd ? 'bg-navy-900 text-white shadow-sm' : 'text-ink-3 hover:text-ink')}>运行管理</button>
      <button onClick={() => navigate('command')} className={cn('h-8 rounded-[7px] px-3.5 transition-colors', cmd ? 'bg-navy-900 text-white shadow-sm' : 'text-ink-3 hover:text-ink')}>指挥中心</button>
    </div>
  );
}

export function NotifyBell({ dark }: { dark?: boolean }) {
  const { data, navigate } = useStore();
  const open = data.alerts.filter((a) => !isClosed(a.status));
  const top = sortAlerts(open).slice(0, 5);
  return (
    <Dropdown width={380} trigger={(_, t) => (
      <button onClick={t} aria-label="告警通知" className={cn('relative flex h-9 items-center gap-1.5 rounded-lg border px-2.5', dark ? 'border-white/15 text-white/80 hover:bg-white/10' : 'border-line text-ink-2 hover:bg-hover')}>
        <Ico icon={Bell} size={18} />
        <span className="num flex h-5 min-w-5 items-center justify-center rounded-full bg-bad-600 px-1.5 text-[11px] font-semibold text-white">{open.length}</span>
      </button>
    )}>
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-2.5 py-2">
            <span className="text-[13px] font-semibold text-ink">未闭环告警</span>
            <button className="text-[12px] text-brand-600 hover:underline" onClick={() => { close(); navigate('alerts'); }}>查看全部</button>
          </div>
          {top.map((a) => (
            <button key={a.id} onClick={() => { close(); navigate('alerts', a.id); }} className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-hover">
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.risk === '高' ? 'bg-bad-600' : a.risk === '中' ? 'bg-warn-600' : 'bg-ok-600')} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink">{a.title}<span className="text-[12px] font-normal text-ink-3">{a.target}</span></span>
                <span className="block truncate text-[12px] text-ink-3">{a.desc}</span>
              </span>
              <span className="shrink-0 text-[11.5px] text-ink-3">{agoText(a.at)}</span>
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
}

export function UserMenu({ dark }: { dark?: boolean }) {
  const { user, role, data, switchUser, reset } = useStore();
  return (
    <Dropdown width={280} trigger={(_, t) => (
      <button onClick={t} className={cn('flex h-9 items-center gap-2 rounded-lg border pl-1.5 pr-2.5', dark ? 'border-white/15 text-white hover:bg-white/10' : 'border-line text-ink hover:bg-hover')}>
        <Avatar name={user.name} size={26} />
        <span className="text-[13px] font-medium">{user.name}<span className={cn('ml-1 font-normal', dark ? 'text-white/60' : 'text-ink-3')}>（{role.name}）</span></span>
        <Ico icon={ChevronDown} size={14} className={dark ? 'text-white/60' : 'text-ink-3'} />
      </button>
    )}>
      {(close) => (
        <div>
          <div className="px-2.5 pb-1 pt-2 text-[11.5px] font-medium uppercase tracking-wide text-ink-3">切换演示身份（权限随角色变化）</div>
          {data.users.filter((u) => u.status === '启用').map((u) => {
            const r = data.roles.find((x) => x.id === u.roleIds[0])!;
            return (
              <button key={u.id} onClick={() => { switchUser(u.id); close(); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-hover">
                <Avatar name={u.name} size={28} />
                <span className="flex-1 text-[13px] text-ink">{u.name}<span className="block text-[12px] text-ink-3">{r.name}</span></span>
                {u.id === user.id && <Ico icon={Check} size={16} className="text-brand-600" />}
              </button>
            );
          })}
          <div className="my-1 border-t border-line-soft" />
          <button onClick={() => { reset(); close(); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-ink-2 hover:bg-hover"><Ico icon={RotateCcw} size={16} />重置演示数据</button>
        </div>
      )}
    </Dropdown>
  );
}

function CommandPalette({ onClose }: { onClose: () => void }) {
  const { navigate, data, can } = useStore();
  const [q, setQ] = useState('');
  const items = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const pages = NAV.filter((n) => can(`menu:${n.key}`)).map((n) => ({ id: n.key, label: n.label, sub: n.section, go: () => navigate(n.key), icon: n.icon }));
    const alerts = kw ? data.alerts.filter((a) => `${a.no}${a.title}${a.target}${a.desc}`.toLowerCase().includes(kw)).slice(0, 5).map((a) => ({ id: a.id, label: `${a.title} · ${a.target}`, sub: a.no, go: () => navigate('alerts', a.id), icon: ShieldAlert })) : [];
    return [...pages.filter((p) => !kw || p.label.includes(kw)), ...alerts];
  }, [q, data.alerts, can, navigate]);
  return (
    <Modal title="快速跳转" description="搜索页面、告警编号或目标" size="md" onClose={onClose}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="输入页面名称、告警编号、目标…" className="mb-3 h-10 w-full rounded-ctl border border-line px-3 text-[14px] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100" />
      <div className="flex max-h-[320px] flex-col gap-0.5 overflow-y-auto">
        {items.length === 0 && <div className="py-8 text-center text-ink-3">无匹配结果</div>}
        {items.map((it) => (
          <button key={it.id} onClick={() => { it.go(); onClose(); }} className="flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-hover">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-ink-2"><Ico icon={it.icon} size={16} /></span>
            <span className="flex-1 text-[13px] font-medium text-ink">{it.label}</span>
            <span className="num text-[12px] text-ink-3">{it.sub}</span>
            <Ico icon={CornerDownLeft} size={14} className="text-ink-4" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { route, navigate, collapsed, setCollapsed, data, can } = useStore();
  const [palette, setPalette] = useState(false);
  const openAlerts = data.alerts.filter((a) => !isClosed(a.status));
  const high = openAlerts.filter((a) => a.risk === '高').length;

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);

  const current = route === 'command' ? null : navOf(route);
  return (
    <div className="flex h-full bg-canvas">
      {/* ───── Sidebar ───── */}
      <aside className={cn('flex shrink-0 flex-col bg-navy-900 text-white transition-[width] duration-200', collapsed ? 'w-[68px]' : 'w-[248px]')}>
        <div className="flex h-14 items-center gap-3 border-b border-white/[0.07] px-4">
          <BrandMark />
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[15px] font-semibold">保山机场</div>
              <div className="truncate text-[11.5px] text-white/55">5G-A 防侵入监测平台</div>
            </div>
          )}
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {NAV_SECTIONS.map((s) => {
            const keys = s.keys.filter((k) => can(`menu:${k}`));
            if (!keys.length) return null;
            return (
              <div key={s.label} className="mb-3">
                {!collapsed ? <div className="px-3 pb-1.5 pt-1 text-[11px] font-medium tracking-[0.08em] text-white/40">{s.label}</div> : <div className="mx-3 my-2 border-t border-white/10" />}
                {keys.map((k) => {
                  const n = navOf(k);
                  const on = route === k;
                  return (
                    <button key={k} onClick={() => navigate(k)} title={collapsed ? n.label : undefined}
                      className={cn('group relative mb-0.5 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-[13.5px] transition-colors', on ? 'bg-white/[0.09] font-medium text-white' : 'text-white/70 hover:bg-white/[0.05] hover:text-white')}>
                      {on && <span className="absolute -left-3 top-2 h-6 w-[3px] rounded-r bg-brand-500" />}
                      <Ico icon={n.icon} size={18} className={on ? 'text-white' : 'text-white/55 group-hover:text-white/80'} />
                      {!collapsed && <span className="flex-1 truncate text-left">{n.label}</span>}
                      {k === 'alerts' && openAlerts.length > 0 && (collapsed
                        ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-bad-600" />
                        : <span className="num flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bad-600 px-1.5 text-[11px] font-semibold">{openAlerts.length}</span>)}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
        {!collapsed && (
          <div className="border-t border-white/[0.07] px-4 py-3 text-[11.5px] leading-[18px] text-white/50">
            <div className="mb-0.5 flex items-center gap-1.5 font-medium text-amber-300"><i className="h-1.5 w-1.5 rounded-full bg-amber-300" />演示环境</div>
            数据由模拟适配器生成，未接入真实设备与 GIS。
          </div>
        )}
      </aside>

      {/* ───── Main ───── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
          <button onClick={() => setCollapsed(!collapsed)} aria-label="折叠侧栏" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 hover:bg-slate-100"><Ico icon={collapsed ? PanelLeftOpen : PanelLeftClose} size={20} /></button>
          <button onClick={() => setPalette(true)} className="hidden h-9 w-[280px] items-center gap-2 rounded-lg border border-line bg-sunken px-3 text-[13px] text-ink-3 hover:border-ink-4 md:flex">
            <Ico icon={Search} size={16} />快速跳转 / 搜索告警…<kbd className="num ml-auto rounded border border-line bg-surface px-1.5 text-[11px]">⌘K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden items-center gap-3 text-[12.5px] xl:flex">
              <span className="flex items-center gap-1.5 text-warn-600"><i className="h-1.5 w-1.5 rounded-full bg-warn-600" />演示数据</span>
              <span className="flex items-center gap-1.5 text-ink-2"><i className="h-1.5 w-1.5 rounded-full bg-ok-600" />已同步 <Clock /></span>
            </div>
            {high > 0 && <span className="hidden lg:block"><Tag tone="bad" icon={ShieldAlert} className="!h-8 !px-3 !text-[12.5px]">一级预警 · {high} 起高风险</Tag></span>}
            <ModeSwitch />
            <NotifyBell />
            <UserMenu />
          </div>
        </header>
        <main id="main-scroll" className="min-h-0 flex-1 overflow-y-auto">
          {current && !can(`menu:${current.key}`) ? <NoAccess /> : children}
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}

function NoAccess() {
  const { navigate, role } = useStore();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-bad-50 text-bad-600"><Ico icon={ShieldX} size={28} /></span>
      <h2 className="text-[18px] font-semibold">无访问权限</h2>
      <p className="max-w-sm text-ink-3">当前角色「{role.name}」未被授予此页面的菜单权限，请联系系统管理员，或切换演示身份。</p>
      <button onClick={() => navigate('dashboard')} className="text-brand-600 hover:underline">返回首页</button>
    </div>
  );
}
