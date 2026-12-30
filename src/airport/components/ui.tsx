import {
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  cloneElement,
  type ButtonHTMLAttributes,
  type ComponentType,
  type ReactNode,
  type SelectHTMLAttributes,
  type InputHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  Minus,
  Search,
  ShieldX,
  X,
  type LucideProps,
} from "lucide-react";
import { cn } from "../utils/cn";

/* ------------------------------------------------------------------ */
/* Icon system — one library (lucide), one stroke, five sizes          */
/* ------------------------------------------------------------------ */
export type IconType = ComponentType<LucideProps>;
const SIZE = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22 } as const;
export type IconSize = keyof typeof SIZE;

export function Icon({ icon: C, size = "md", className }: { icon: IconType; size?: IconSize; className?: string }) {
  return <C size={SIZE[size]} strokeWidth={1.75} absoluteStrokeWidth className={cn("shrink-0", className)} aria-hidden />;
}

/* ------------------------------------------------------------------ */
/* Tooltip — portal + fixed positioning so it is never clipped          */
/* ------------------------------------------------------------------ */
export function Tip({ label, children, side = "top", className }: { label: ReactNode; children: ReactNode; side?: "top" | "bottom"; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);

  const show = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const below = side === "bottom" || r.top < 44;
      setPos({ x: Math.min(Math.max(r.left + r.width / 2, 88), window.innerWidth - 88), y: below ? r.bottom + 6 : r.top - 6, below });
    }, 220);
  }, [side]);
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setPos(null);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span ref={ref} className={cn("inline-flex", className)} onMouseEnter={show} onMouseLeave={hide} onFocus={(e) => { if ((e.target as HTMLElement).matches?.(":focus-visible")) show(); }} onBlur={hide} onMouseDown={hide}>
      {children}
      {pos &&
        createPortal(
          <span role="tooltip" style={{ left: pos.x, top: pos.y, transform: pos.below ? "translateX(-50%)" : "translate(-50%, -100%)" }} className="pointer-events-none fixed z-[110] max-w-[260px] rounded-sm bg-navy-900 px-2.5 py-1.5 text-center text-xs leading-4 text-white shadow-pop">
            {label}
          </span>,
          document.body,
        )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons — semantic variants, loading state                          */
/* ------------------------------------------------------------------ */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "dangerSolid" | "soft" | "text";
type BtnSize = "md" | "sm";

const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-brand-600 text-white border border-brand-600 hover:bg-brand-700 hover:border-brand-700 active:bg-brand-700 disabled:bg-ink-200 disabled:border-ink-200 disabled:text-white",
  secondary: "bg-white text-ink-800 border border-line-strong hover:bg-paper-2 hover:border-ink-400 active:bg-wash disabled:bg-paper-2 disabled:text-ink-300 disabled:border-line",
  ghost: "bg-transparent text-ink-700 border border-transparent hover:bg-wash hover:text-ink-900 active:bg-line disabled:text-ink-300 disabled:hover:bg-transparent",
  danger: "bg-white text-danger border border-danger-line hover:bg-danger-bg active:bg-danger-bg disabled:text-ink-300 disabled:border-line disabled:bg-white",
  dangerSolid: "bg-danger-solid text-white border border-danger-solid hover:bg-danger hover:border-danger active:bg-danger disabled:bg-ink-200 disabled:border-ink-200 disabled:text-white",
  soft: "bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 active:bg-brand-100 disabled:opacity-60",
  text: "bg-transparent text-brand-700 border border-transparent hover:bg-brand-50 hover:text-brand-700 px-1 disabled:text-ink-300",
};

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; icon?: IconType; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn("inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors duration-150", size === "md" ? "h-8 px-3 text-[13px]" : "h-7 px-2.5 text-xs", btnVariants[variant], className)}
    >
      {loading ? <Icon icon={LoaderCircle} size={size === "sm" ? "sm" : "md"} className="animate-spin" /> : icon ? <Icon icon={icon} size={size === "sm" ? "sm" : "md"} /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  size = "md",
  iconSize = "md",
  active,
  tone,
  className,
  tipSide,
  reason,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconType; label: string; size?: "md" | "sm"; iconSize?: IconSize; active?: boolean; tone?: "danger"; tipSide?: "top" | "bottom"; reason?: string }) {
  return (
    <Tip label={disabled && reason ? `${label} · ${reason}` : label} side={tipSide} className={disabled ? "cursor-not-allowed" : undefined}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        {...rest}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md border border-transparent text-ink-600 transition-colors duration-150",
          "hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/35 disabled:pointer-events-none disabled:text-ink-300",
          size === "md" ? "size-8" : "size-7",
          active && "bg-brand-50 text-brand-700 hover:bg-brand-100",
          tone === "danger" && "text-ink-500 hover:bg-danger-bg hover:text-danger disabled:text-ink-300",
          className,
        )}
      >
        <Icon icon={icon} size={iconSize} />
      </button>
    </Tip>
  );
}

/* ------------------------------------------------------------------ */
/* Tags                                                                */
/* ------------------------------------------------------------------ */
export type Tone = "danger" | "warn" | "ok" | "info" | "mute" | "brand";
const toneCls: Record<Tone, { tag: string; dot: string }> = {
  danger: { tag: "bg-danger-bg text-danger border-danger-line", dot: "bg-danger" },
  warn: { tag: "bg-warn-bg text-warn border-warn-line", dot: "bg-warn-dot" },
  ok: { tag: "bg-ok-bg text-ok border-ok-line", dot: "bg-ok-dot" },
  info: { tag: "bg-info-bg text-info border-info-line", dot: "bg-info-dot" },
  mute: { tag: "bg-mute-bg text-mute border-mute-line", dot: "bg-ink-400" },
  brand: { tag: "bg-brand-50 text-brand-700 border-brand-200", dot: "bg-brand-500" },
};
export function toneDot(t: Tone) { return toneCls[t].dot; }

export function Tag({ tone = "mute", dot, icon, title, children, className }: { tone?: Tone; dot?: boolean; icon?: IconType; title?: string; children: ReactNode; className?: string }) {
  return (
    <span title={title} className={cn("inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-1.5 text-xs font-medium leading-none", toneCls[tone].tag, className)}>
      {dot && <span className={cn("size-1.5 rounded-full", toneCls[tone].dot)} aria-hidden />}
      {icon && <Icon icon={icon} size="xs" />}
      {children}
    </span>
  );
}

export function Chip({ icon, children, className }: { icon?: IconType; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-[20px] items-center gap-1 whitespace-nowrap rounded-sm bg-wash px-1.5 text-xs font-medium text-ink-600", className)}>
      {icon && <Icon icon={icon} size="xs" />}
      {children}
    </span>
  );
}

export function TypeTile({ icon, tone = "mute", size = 32 }: { icon: IconType; tone?: Tone | "navy"; size?: number }) {
  return (
    <span
      style={size !== 32 ? { width: size, height: size } : undefined}
      className={cn(
        "grid shrink-0 place-items-center rounded-md border",
        size === 32 ? "size-8" : "",
        tone === "navy" ? "border-navy-800 bg-navy-900 text-white" : "border-line bg-paper-2 text-ink-600",
        tone === "danger" && "border-danger-line bg-danger-bg text-danger",
        tone === "brand" && "border-brand-200 bg-brand-50 text-brand-600",
      )}
    >
      <Icon icon={icon} size="md" />
    </span>
  );
}

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span style={{ width: size, height: size, fontSize: size <= 24 ? 11 : 12 }} className="grid shrink-0 place-items-center rounded-full bg-navy-800 font-medium text-white" aria-hidden>
      {name.slice(0, 1)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs — WAI-ARIA roving tabindex + arrow key navigation              */
/* ------------------------------------------------------------------ */
export function Tabs<K extends string>({
  items,
  value,
  onChange,
  className,
  label,
  variant = "underline",
}: {
  items: { key: K; label: string; count?: number; risk?: "danger" | "warn" }[];
  value: K;
  onChange: (k: K) => void;
  className?: string;
  label?: string;
  variant?: "underline" | "pill";
}) {
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      btnRefs.current[next]?.focus();
      onChange(items[next].key);
    }
  };
  return (
    <div role="tablist" aria-label={label} className={cn(variant === "pill" ? "scroll-none flex h-full min-w-0 items-center gap-1.5 overflow-x-auto" : "scroll-none flex h-full min-w-0 items-stretch overflow-x-auto", className)}>
      {items.map((it, i) => {
        const active = it.key === value;
        const risk = it.count ? it.risk : undefined;
        return (
          <button
            key={it.key}
            ref={(el) => { btnRefs.current[i] = el; }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(it.key)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "relative flex shrink-0 items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              variant === "pill"
                ? cn("h-8 gap-1.5 rounded-md px-3.5 text-[13px]", active ? "bg-[#173e78] font-semibold text-white shadow-sm" : "font-medium text-ink-700 hover:bg-wash hover:text-ink-900")
                : cn("gap-1.5 px-3.5 text-[13px]", active ? "font-semibold text-brand-700" : "text-ink-600 hover:text-ink-900"),
            )}
          >
            {it.label}
            {it.count !== undefined && (
              variant === "pill" ? (
                <span className={cn("num inline-flex items-center text-xs leading-none", active ? "text-white/90" : risk === "danger" ? "font-semibold text-danger" : risk === "warn" ? "text-warn" : "text-ink-500")}>
                  {it.count}
                </span>
              ) : (
                <span className={cn("num inline-flex h-[18px] min-w-[20px] items-center justify-center rounded-full px-1.5 text-xs font-medium leading-none", risk === "danger" ? "bg-danger text-white" : risk === "warn" ? "bg-warn-bg text-warn" : active ? "bg-brand-100 text-brand-700" : "bg-wash text-ink-600")}>
                  {it.count}
                </span>
              )
            )}
            {variant !== "pill" && <span className={cn("absolute inset-x-3 bottom-0 h-[2px] rounded-t-full transition-colors", active ? "bg-brand-600" : "bg-transparent")} />}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<K extends string>({ items, value, onChange, label = "视图切换" }: { items: { key: K; icon?: IconType; label: string }[]; value: K; onChange: (k: K) => void; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md border border-line-strong bg-paper-2 p-[3px]">
      {items.map((it) => {
        const btn = (
          <button
            type="button"
            aria-label={it.icon ? it.label : undefined}
            aria-pressed={value === it.key}
            onClick={() => onChange(it.key)}
            className={cn(
              "flex h-[24px] items-center justify-center gap-1.5 rounded-[4px] px-2 text-xs font-medium transition-colors",
              value === it.key ? "bg-white text-brand-700 shadow-[0_1px_2px_rgba(11,31,58,0.12)] ring-1 ring-brand-200" : "text-ink-600 hover:bg-wash hover:text-ink-900",
            )}
          >
            {it.icon && <Icon icon={it.icon} size="md" />}
            {!it.icon && <span>{it.label}</span>}
          </button>
        );
        return it.icon ? <Tip key={it.key} label={it.label}>{btn}</Tip> : <span key={it.key} className="contents">{btn}</span>;
      })}
    </div>
  );
}

export function Breadcrumb({ items, tone = "default" }: { items: { label: string; icon?: IconType; onClick?: () => void }[]; tone?: "default" | "light" }) {
  const light = tone === "light";
  return (
    <nav aria-label="面包屑" className="flex min-w-0 items-center gap-1 text-xs">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <span key={i} className="flex min-w-0 items-center gap-1">
            {i > 0 && <Icon icon={ChevronRight} size="xs" className={cn("mx-0.5", light ? "text-white/55" : "text-ink-400")} />}
            {it.onClick && !last ? (
              <button type="button" onClick={it.onClick} className={cn("flex h-6 items-center gap-1.5 whitespace-nowrap rounded-sm px-1 transition-colors", light ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-ink-500 hover:bg-wash hover:text-brand-700")}>
                {it.icon && <Icon icon={it.icon} size="sm" />}
                {it.label}
              </button>
            ) : (
              <span aria-current={last ? "page" : undefined} className={cn("flex h-6 items-center gap-1.5 whitespace-nowrap px-1", light ? (last ? "font-medium text-white" : "text-white/75") : (last ? "font-medium text-ink-800" : "text-ink-500"))}>
                {it.icon && <Icon icon={it.icon} size="sm" className={light ? "text-white/70" : "text-ink-400"} />}
                {it.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** 页面主操作挂载点：页面通过 <PageActions> 将主操作投放到页头右侧，避免与表格页签争抢工具栏 */
export function PageActions({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setHost(document.getElementById("page-header-actions")));
    return () => cancelAnimationFrame(raf);
  }, []);
  return host ? createPortal(children, host) : null;
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */
export const controlCls =
  "h-8 w-full rounded-md border border-ctl-line bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 transition-colors hover:border-ink-600 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:border-line disabled:bg-wash disabled:text-ink-400 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger-bg";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(controlCls, props.className)} />;
}

export function Select({
  options,
  value,
  onChange,
  className,
  placeholder,
  ...rest
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange"> & { options: (string | { value: string; label: string })[]; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className={cn("relative", className)}>
      <select
        aria-label={rest["aria-label"] ?? placeholder ?? "选择项"}
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(controlCls, "cursor-pointer appearance-none pr-8")}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === "string" ? o : o.value;
          const l = typeof o === "string" ? o : o.label;
          return <option key={v} value={v}>{l}</option>;
        })}
      </select>
      <Icon icon={ChevronDown} size="sm" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, className, label }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; label?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Icon icon={Search} size="md" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
      <input type="search" aria-label={label ?? placeholder ?? "搜索"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(controlCls, "pl-8 [&::-webkit-search-cancel-button]:hidden", value ? "pr-8" : "pr-2.5")} />
      {value && (
        <button type="button" aria-label="清除搜索" onClick={() => onChange("")} className="absolute right-0.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-ink-500 hover:bg-wash hover:text-ink-900">
          <Icon icon={X} size="sm" />
        </button>
      )}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, disabled, indeterminate, ariaLabel }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean; indeterminate?: boolean; ariaLabel?: string }) {
  return (
    <button type="button" role="checkbox" aria-label={ariaLabel} aria-checked={indeterminate ? "mixed" : checked} disabled={disabled} onClick={() => onChange(!checked)} className="inline-flex min-h-6 items-center gap-2 rounded-sm text-left text-[13px] leading-5 text-ink-700 disabled:opacity-50">
      <span className={cn("grid size-4 shrink-0 place-items-center rounded-[3px] border transition-colors", checked || indeterminate ? "border-brand-600 bg-brand-600 text-white" : "border-ctl-line bg-white")}>
        {indeterminate ? <Icon icon={Minus} size="xs" className="[stroke-width:2.5]" /> : checked ? <Icon icon={Check} size="xs" className="[stroke-width:2.5]" /> : null}
      </span>
      {label && <span>{label}</span>}
    </button>
  );
}

export function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="relative h-6 w-11 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:opacity-50">
      <span className={cn("absolute inset-x-0 top-0.5 bottom-0.5 rounded-full transition-colors", checked ? "bg-brand-600" : "bg-ink-300")} aria-hidden />
      <span className={cn("absolute left-0.5 top-1 size-4 rounded-full bg-white shadow-sm transition-transform", checked && "translate-x-5")} aria-hidden />
    </button>
  );
}

export function Field({ label, required, hint, error, children }: { label: string; required?: boolean; hint?: string; error?: string; children: ReactNode }) {
  const descId = useId();
  const control =
    isValidElement<{ "aria-invalid"?: boolean | "true" | "false"; "aria-describedby"?: string }>(children) && children.type !== "span"
      ? cloneElement(children, {
          ...(error ? { "aria-invalid": true } : {}),
          ...(error || hint ? { "aria-describedby": descId } : {}),
        })
      : children;
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-700">
        {label}
        {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
        {required && <span className="sr-only">（必填）</span>}
      </span>
      {control}
      {error ? (
        <span id={descId} role="alert" className="mt-1 flex items-start gap-1 text-xs leading-4 text-danger">
          {error}
        </span>
      ) : (
        hint && <span id={descId} className="mt-1 block text-xs leading-4 text-ink-500">{hint}</span>
      )}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Popover — portal to body with fixed positioning; never clipped by   */
/* table overflow or hidden under drawers/modals.                      */
/* ------------------------------------------------------------------ */
export function Popover({
  trigger,
  children,
  align = "right",
  up,
  className,
  menuClassName,
}: {
  trigger: (open: boolean, toggle: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  up?: boolean;
  className?: string;
  menuClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const updatePos = useCallback(() => {
    const t = ref.current?.getBoundingClientRect();
    const m = menuRef.current;
    if (!t) return;
    const mw = m?.offsetWidth ?? 240;
    const mh = m?.offsetHeight ?? 240;
    let left = align === "right" ? t.right - mw : t.left;
    left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
    let top = up ? t.top - mh - 6 : t.bottom + 6;
    if (!up && top + mh > window.innerHeight - 8 && t.top > mh + 12) top = t.top - mh - 6;
    if (up && top < 8) top = t.bottom + 6;
    top = Math.max(8, top);
    setPos((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }));
  }, [align, up]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        setOpen(false);
        ref.current?.querySelector<HTMLElement>("button")?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative inline-flex", className)}>
      {trigger(open, () => setOpen((o) => !o))}
      {open &&
        createPortal(
          <div ref={menuRef} style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }} className={cn("anim-pop fixed z-[80] min-w-[200px] rounded-md border border-line bg-white shadow-pop", menuClassName)}>
            {children(() => setOpen(false))}
          </div>,
          document.body,
        )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Process steps — status -> next action clarity                       */
/* ------------------------------------------------------------------ */
export function Steps({ items, className }: { items: { title: string; desc?: string; status: "done" | "current" | "todo" | "error" }[]; className?: string }) {
  return (
    <ol className={cn("flex w-full items-start", className)}>
      {items.map((it, i) => (
        <li key={`${it.title}-${i}`} className={cn("relative flex min-w-0 flex-1 flex-col items-start", i === items.length - 1 && "flex-none")}>
          <div className="flex w-full items-center">
            <span
              className={cn(
                "num grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                it.status === "done" && "border-brand-600 bg-brand-600 text-white",
                it.status === "current" && "border-brand-600 bg-white text-brand-700 ring-4 ring-brand-50",
                it.status === "error" && "border-danger bg-danger text-white",
                it.status === "todo" && "border-line-strong bg-white text-ink-500",
              )}
              aria-current={it.status === "current" ? "step" : undefined}
            >
              {it.status === "done" ? <Icon icon={Check} size="xs" /> : i + 1}
            </span>
            {i < items.length - 1 && <span className={cn("mx-2 h-px min-w-4 flex-1", it.status === "done" ? "bg-brand-500" : "bg-line-strong")} aria-hidden />}
          </div>
          <div className="mt-2 pr-2">
            <div className={cn("text-xs font-semibold leading-4", it.status === "current" ? "text-brand-700" : it.status === "todo" ? "text-ink-500" : "text-ink-900")}>{it.title}</div>
            {it.desc && <div className="mt-0.5 break-words text-xs leading-4 text-ink-500">{it.desc}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog focus management (shared by Drawer & Modal)                  */
/* ------------------------------------------------------------------ */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useDialogA11y(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement | HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const focusables = () => (el ? Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null) : []);
    const t = window.setTimeout(() => {
      if (!el || el.contains(document.activeElement)) return;
      const firstField = el.querySelector<HTMLElement>('[data-autofocus], main input:not([type="checkbox"]):not([type="radio"]), main select, main textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea');
      (firstField ?? el).focus({ preventScroll: true });
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      const top = all[all.length - 1] as HTMLElement | undefined;
      if (top && el && top !== el) return;
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        closeRef.current();
      } else if (e.key === "Tab" && el) {
        const list = focusables();
        if (!list.length) { e.preventDefault(); el.focus(); return; }
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey, true);
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
    };
  }, [open]);

  return ref;
}

export function Drawer({ open, onClose, title, subtitle, width = 560, footer, children, headerExtra, bodyClassName }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; width?: number; footer?: ReactNode; children: ReactNode; headerExtra?: ReactNode; bodyClassName?: string }) {
  const titleId = useId();
  const ref = useDialogA11y(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="anim-fade absolute inset-0 bg-navy-950/40" onClick={onClose} />
      <aside ref={ref as React.RefObject<HTMLElement>} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={{ width: `min(${width}px, 100vw)` }} className="anim-drawer relative flex h-full flex-col bg-white shadow-drawer outline-none">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line bg-white px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="break-words text-[16px] font-semibold leading-6 text-ink-900">{title}</h2>
            {subtitle && <div className="mt-1 break-words text-xs text-ink-500">{subtitle}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra}
            <IconButton icon={X} label="关闭" onClick={onClose} tipSide="bottom" />
          </div>
        </header>
        <div className={cn("scroll-thin min-h-0 flex-1 overflow-auto px-5 py-4", bodyClassName)}>
          {children}
        </div>
        {footer && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-paper-2 px-5 py-3 pb-safe">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

export function Modal({ open, onClose, title, children, footer, width = 440 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number }) {
  const titleId = useId();
  const ref = useDialogA11y(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6">
      <div className="anim-fade absolute inset-0 bg-navy-950/45" onClick={onClose} />
      <div ref={ref as React.RefObject<HTMLDivElement>} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={{ width: `min(${width}px, 100%)` }} className="anim-pop relative flex max-h-[90dvh] flex-col overflow-hidden rounded-lg bg-white shadow-pop outline-none">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-5 py-3.5">
          <h2 id={titleId} className="text-[16px] font-semibold leading-6 text-ink-900">{title}</h2>
          <IconButton icon={X} label="关闭对话框" size="sm" onClick={onClose} tipSide="bottom" />
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-auto px-5 py-4 text-[13px] leading-6 text-ink-700">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-paper-2 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Layout atoms                                                        */
/* ------------------------------------------------------------------ */
export function Panel({ title, extra, children, className, bodyClass }: { title?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("flex min-h-0 min-w-0 flex-col rounded-md border border-line bg-white", className)}>
      {title && (
        <header className="flex min-h-[44px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="text-[14px] font-semibold text-ink-900">{title}</h2>
          {extra && <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-ink-500">{extra}</div>}
        </header>
      )}
      <div className={cn("min-h-0 flex-1", bodyClass)}>{children}</div>
    </section>
  );
}

export function Desc({ items, cols = 2 }: { items: { label: string; value: ReactNode; span?: 1 | 2 }[]; cols?: 2 | 3 }) {
  return (
    <dl className={cn("grid grid-cols-1 sm:grid-cols-2", cols === 3 && "xl:grid-cols-3", "gap-x-6")}>
      {items.map((it, i) => (
        <div key={i} className={cn("min-w-0 border-b border-line py-2.5", it.span === 2 && "sm:col-span-2", it.span === 2 && cols === 3 && "xl:col-span-3")}>
          <dt className="text-xs text-ink-500">{it.label}</dt>
          <dd className="mt-1 break-words text-[13px] leading-5 text-ink-900">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-2.5 mt-6 flex items-center justify-between gap-2 first:mt-0">
      <h3 className="text-[13px] font-semibold text-ink-900">{children}</h3>
      {extra && <div className="text-xs text-ink-500">{extra}</div>}
    </div>
  );
}

export function Progress({ value, tone = "brand" }: { value: number; tone?: "brand" | "ok" | "warn" | "danger" }) {
  const color = { brand: "bg-brand-500", ok: "bg-ok-dot", warn: "bg-warn-dot", danger: "bg-danger" }[tone];
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-wash">
      <div className={cn("h-full rounded-full transition-[width]", color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Empty({
  title = "暂无数据",
  desc = "当前范围内暂无记录",
  icon,
  action,
  kind = "empty",
}: {
  title?: string;
  desc?: string;
  icon?: IconType;
  action?: ReactNode;
  kind?: "empty" | "filtered" | "forbidden" | "error";
}) {
  const defaults = {
    empty: { icon: Inbox, title: "暂无数据", desc: "当前范围内暂无记录" },
    filtered: { icon: Search, title: "没有符合条件的数据", desc: "尝试调整关键词或清除部分筛选条件" },
    forbidden: { icon: ShieldX, title: "没有访问权限", desc: "当前账号未被授予查看此内容的权限，请联系系统管理员" },
    error: { icon: CircleAlert, title: "数据加载失败", desc: "业务服务暂时不可用，请稍后重试" },
  }[kind];
  const I = icon ?? defaults.icon;
  const darkIcon = kind === "forbidden" ? LockKeyhole : I;
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-1.5 px-6 py-10 text-center" role={kind === "error" ? "alert" : undefined}>
      <span className="mb-2 grid size-11 place-items-center rounded-full bg-wash text-ink-500">
        <Icon icon={darkIcon} size="lg" />
      </span>
      <div className="text-[14px] font-semibold text-ink-900">{title}</div>
      <div className="max-w-sm text-xs leading-5 text-ink-500">{desc || defaults.desc}</div>
      {action && <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
