import { useMemo, useRef, useState } from "react";
import { ArrowRight, MonitorPlay } from "lucide-react";
import { NAV } from "../nav";
import { useApp } from "../store";
import { cn } from "../utils/cn";
import { Icon, Modal, controlCls } from "./ui";

interface NavTarget {
  path: string;
  label: string;
  group: string;
  desc: string;
  icon: Parameters<typeof Icon>[0]["icon"];
}

/** 全局快速跳转（Ctrl/⌘ + K）：仅列出当前账号有权访问的入口，纯客户端导航，不伪造业务数据。 */
export function QuickNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { has, navigate } = useApp();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const all = useMemo<NavTarget[]>(() => {
    const items = NAV.flatMap((g) => g.items.filter((i) => !i.right || has(...i.right)).map((i) => ({ path: i.path, label: i.label, group: g.group, desc: i.desc, icon: i.icon })));
    const extra: NavTarget[] = [{ path: "/portal", label: "系统首页", group: "门户与平台", desc: "返回统一门户系统首页", icon: NAV[0].items[0].icon }];
    if (has("monitor-viewer")) extra.push({ path: "/cockpit", label: "指挥大屏", group: "门户与平台", desc: "进入三维防侵入态势大屏", icon: MonitorPlay });
    return [...items, ...extra];
  }, [has]);

  const kw = q.trim().toLowerCase();
  const results = useMemo(() => {
    if (!kw) return all;
    const rank = (i: NavTarget): number => {
      const label = i.label.toLowerCase(), group = i.group.toLowerCase(), path = i.path.toLowerCase(), desc = i.desc.toLowerCase();
      if (label === kw) return 0;
      if (label.startsWith(kw)) return 1;
      if (label.includes(kw)) return 2;
      if (group.includes(kw)) return 3;
      if (path.includes(kw)) return 4;
      return desc.includes(kw) ? 5 : -1;
    };
    return all.map((i) => ({ i, r: rank(i) })).filter((x) => x.r >= 0).sort((a, b) => a.r - b.r).map((x) => x.i);
  }, [all, kw]);
  const curIdx = Math.min(active, Math.max(0, results.length - 1));

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); btnRefs.current[0]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); btnRefs.current[results.length - 1]?.focus(); }
    else if (e.key === "Enter" && results[curIdx]) { e.preventDefault(); go(results[curIdx].path); }
  };

  const onItemKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === "ArrowDown") { e.preventDefault(); btnRefs.current[(i + 1) % results.length]?.focus(); }
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (i === 0) inputRef.current?.focus();
      else btnRefs.current[i - 1]?.focus();
    } else if (e.key === "Home") { e.preventDefault(); btnRefs.current[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); btnRefs.current[results.length - 1]?.focus(); }
  };

  return (
    <Modal open={open} onClose={onClose} title="快速跳转页面" width={540}>
      <div className="space-y-3">
        <input
          ref={inputRef}
          data-autofocus
          className={controlCls}
          aria-label="搜索页面名称或路径"
          placeholder="输入页面名称、业务域或英文路径，如：告警、alerts…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={onInputKey}
        />
        {results.length ? (
          <div role="list" aria-label="可跳转页面" className="scroll-thin max-h-[52dvh] space-y-0.5 overflow-y-auto rounded-md border border-line p-1">
            {results.map((it, i) => (
              <button
                key={it.path}
                ref={(el) => { btnRefs.current[i] = el; }}
                type="button"
                onClick={() => go(it.path)}
                onFocus={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                onKeyDown={(e) => onItemKey(e, i)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors",
                  i === curIdx ? "bg-brand-50 text-brand-700" : "text-ink-800 hover:bg-wash",
                )}
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-md border", i === curIdx ? "border-brand-200 bg-white text-brand-600" : "border-line bg-paper-2 text-ink-600")}>
                  <Icon icon={it.icon} size="md" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[13px] font-medium">
                    <span>{it.label}</span>
                    <span className="text-xs font-normal text-ink-500">{it.group}</span>
                  </span>
                  <span className="block truncate text-xs text-ink-500">{it.desc}</span>
                </span>
                <span className="num shrink-0 text-xs text-ink-400">{it.path}</span>
                <Icon icon={ArrowRight} size="sm" className={i === curIdx ? "text-brand-600" : "text-ink-400"} />
              </button>
            ))}
          </div>
        ) : (
          <p role="status" className="rounded-md border border-dashed border-line-strong py-8 text-center text-xs text-ink-500">
            未找到匹配的页面，或当前账号无权访问相关功能。可尝试搜索「告警」「跑道」「权限」。
          </p>
        )}
        <div className="flex items-center justify-between text-[11px] text-ink-500">
          <span>仅显示当前账号有权限的入口</span>
          <span className="num">↑↓ 选择 · Enter 进入 · Esc 关闭</span>
        </div>
      </div>
    </Modal>
  );
}
