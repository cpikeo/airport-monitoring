"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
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
  Inbox,
  Search,
  X,
  type LucideProps,
} from "lucide-react";
import { cn } from "../utils/cn";

/* ------------------------------------------------------------------ */
/* Icon system — one library (lucide), one stroke, four sizes          */
/*   xs 12 : inline sort / tag glyphs                                  */
/*   sm 14 : table cells, secondary actions, input affordances         */
/*   md 16 : buttons, toolbar, row actions                             */
/*   lg 18 : navigation, section emphasis                              */
/* ------------------------------------------------------------------ */
export type IconType = ComponentType<LucideProps>;
const SIZE = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22 } as const;
export type IconSize = keyof typeof SIZE;

export function Icon({
  icon: C,
  size = "md",
  className,
}: {
  icon: IconType;
  size?: IconSize;
  className?: string;
}) {
  return (
    <C
      size={SIZE[size]}
      strokeWidth={1.75}
      absoluteStrokeWidth
      className={cn("shrink-0", className)}
      aria-hidden
    />
  );
}

/* ------------------------------------------------------------------ */
/* Tooltip — portal + fixed positioning so it is never clipped by a    */
/* scroll container and never creates phantom scrollbars.              */
/* ------------------------------------------------------------------ */
export function Tip({
  label,
  children,
  side = "top",
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom";
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);

  const show = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const below = side === "bottom" || r.top < 44;
      setPos({
        x: Math.min(Math.max(r.left + r.width / 2, 72), window.innerWidth - 72),
        y: below ? r.bottom + 6 : r.top - 6,
        below,
      });
    }, 180);
  }, [side]);
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setPos(null);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span
      ref={ref}
      className={cn("inline-flex", className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onMouseDown={hide}
    >
      {children}
      {pos &&
        createPortal(
          <span
            role="tooltip"
            style={{
              left: pos.x,
              top: pos.y,
              transform: pos.below ? "translateX(-50%)" : "translate(-50%, -100%)",
            }}
            className="pointer-events-none fixed z-[80] max-w-[240px] rounded-sm bg-navy-900 px-2 py-1 text-center text-[11px] leading-4 text-white shadow-pop"
          >
            {label}
          </span>,
          document.body,
        )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type BtnSize = "md" | "sm";

const btnVariants: Record<BtnVariant, string> = {
  primary:
    "bg-brand-600 text-white border border-brand-600 hover:bg-brand-700 hover:border-brand-700 active:bg-brand-700 disabled:bg-ink-200 disabled:border-ink-200 disabled:text-white",
  secondary:
    "bg-white text-ink-800 border border-line-strong hover:bg-paper-2 hover:border-ink-300 active:bg-wash disabled:bg-wash disabled:text-ink-300 disabled:border-line",
  ghost:
    "bg-transparent text-ink-700 border border-transparent hover:bg-wash active:bg-line disabled:text-ink-300",
  danger:
    "bg-white text-danger border border-danger-line hover:bg-danger-bg active:bg-danger-bg disabled:text-ink-300 disabled:border-line",
  soft: "bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 active:bg-brand-100",
};

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: BtnSize;
  icon?: IconType;
}) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors",
        size === "md" ? "h-8 px-3 text-[13px]" : "h-7 px-2.5 text-xs",
        btnVariants[variant],
        className,
      )}
    >
      {icon && <Icon icon={icon} size="md" />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  size = "md",
  active,
  tone,
  className,
  tipSide,
  reason,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconType;
  label: string;
  /** md = 32px hit area (default, table actions) · sm = 28px (dense chrome) */
  size?: "md" | "sm";
  active?: boolean;
  tone?: "danger";
  tipSide?: "top" | "bottom";
  /** shown in the tooltip when disabled */
  reason?: string;
}) {
  return (
    <Tip
      label={disabled && reason ? `${label} · ${reason}` : label}
      side={tipSide}
      className={disabled ? "cursor-not-allowed" : undefined}
    >
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        {...rest}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md border border-transparent text-ink-500 transition-colors",
          "hover:bg-brand-50 hover:text-brand-700",
          "disabled:pointer-events-none disabled:text-ink-200",
          size === "md" ? "size-8" : "size-7",
          active && "bg-brand-50 text-brand-700 hover:bg-brand-100",
          tone === "danger" && "hover:bg-danger-bg hover:text-danger",
          className,
        )}
      >
        <Icon icon={icon} size="md" />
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

export function toneDot(t: Tone) {
  return toneCls[t].dot;
}

export function Tag({
  tone = "mute",
  dot,
  icon,
  children,
  className,
}: {
  tone?: Tone;
  dot?: boolean;
  icon?: IconType;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-1.5 text-xs font-medium",
        toneCls[tone].tag,
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", toneCls[tone].dot)} />}
      {icon && <Icon icon={icon} size="xs" />}
      {children}
    </span>
  );
}

/** Neutral meta chip (category, type) */
export function Chip({ icon, children }: { icon?: IconType; children: ReactNode }) {
  return (
    <span className="inline-flex h-[18px] items-center gap-1 whitespace-nowrap rounded-sm bg-wash px-1.5 text-[11px] font-medium text-ink-600">
      {icon && <Icon icon={icon} size="xs" />}
      {children}
    </span>
  );
}

/** Square icon tile for business object types */
export function TypeTile({ icon, tone = "mute" }: { icon: IconType; tone?: Tone | "navy" }) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-md border",
        tone === "navy"
          ? "border-navy-800 bg-navy-900 text-white"
          : "border-line bg-white text-ink-600",
        tone === "danger" && "text-danger",
        tone === "brand" && "text-brand-600",
      )}
    >
      <Icon icon={icon} size="md" />
    </span>
  );
}

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center rounded-full bg-navy-900 text-[11px] font-medium text-white"
    >
      {name.slice(0, 1)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs — fills the 48px toolbar, 2px underline indicator sits on the  */
/* toolbar's bottom hairline. Badge is neutral unless `risk` is set.   */
/* ------------------------------------------------------------------ */
export function Tabs<K extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: { key: K; label: string; count?: number; risk?: "danger" | "warn" }[];
  value: K;
  onChange: (k: K) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("scroll-none flex h-full min-w-0 items-stretch overflow-x-auto", className)}>
      {items.map((it) => {
        const active = it.key === value;
        const risk = it.count ? it.risk : undefined;
        return (
          <button
            key={it.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.key)}
            className={cn(
              "relative flex shrink-0 items-center gap-1.5 px-3 text-[13px] transition-colors",
              active ? "font-semibold text-brand-700" : "text-ink-600 hover:text-ink-900",
            )}
          >
            {it.label}
            {it.count !== undefined && (
              <span
                className={cn(
                  "num inline-flex h-[18px] min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium",
                  risk === "danger"
                    ? "bg-danger-bg text-danger"
                    : risk === "warn"
                      ? "bg-warn-bg text-warn"
                      : active
                        ? "bg-brand-50 text-brand-700"
                        : "bg-wash text-ink-500",
                )}
              >
                {it.count}
              </span>
            )}
            <span
              className={cn(
                "absolute inset-x-3 bottom-0 h-0.5 rounded-full transition-colors",
                active ? "bg-brand-600" : "bg-transparent",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented icon control (view switch)                                */
/* ------------------------------------------------------------------ */
export function Segmented<K extends string>({
  items,
  value,
  onChange,
}: {
  items: { key: K; icon: IconType; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <div className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-md border border-line-strong bg-white p-[3px]">
      {items.map((it) => (
        <Tip key={it.key} label={it.label}>
          <button
            aria-label={it.label}
            aria-pressed={value === it.key}
            onClick={() => onChange(it.key)}
            className={cn(
              "grid h-[24px] w-7 place-items-center rounded-[4px] transition-colors",
              value === it.key
                ? "bg-brand-50 text-brand-700"
                : "text-ink-500 hover:bg-wash hover:text-ink-900",
            )}
          >
            <Icon icon={it.icon} size="md" />
          </button>
        </Tip>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Breadcrumb                                                          */
/* ------------------------------------------------------------------ */
export function Breadcrumb({
  items,
}: {
  items: { label: string; icon?: IconType; onClick?: () => void }[];
}) {
  return (
    <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <span key={i} className="flex min-w-0 shrink-0 items-center gap-1.5 last:shrink">
            {i > 0 && <Icon icon={ChevronRight} size="xs" className="mx-0.5 text-ink-300" />}
            {it.onClick && !last ? (
              <button
                onClick={it.onClick}
                className="flex h-6 items-center gap-1.5 whitespace-nowrap rounded-sm text-ink-500 transition-colors hover:text-brand-700"
              >
                {it.icon && <Icon icon={it.icon} size="sm" />}
                {it.label}
              </button>
            ) : (
              <span
                className={cn(
                  "flex h-6 items-center gap-1.5 whitespace-nowrap",
                  last ? "font-semibold text-ink-900" : "text-ink-500",
                )}
              >
                {it.icon && <Icon icon={it.icon} size="sm" />}
                {it.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */
export const controlCls =
  "h-8 w-full rounded-md border border-line-strong bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 transition-colors hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-wash disabled:text-ink-400";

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
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange"> & {
  options: (string | { value: string; label: string })[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(controlCls, "cursor-pointer appearance-none pr-8")}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === "string" ? o : o.value;
          const l = typeof o === "string" ? o : o.label;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
      <Icon
        icon={ChevronDown}
        size="sm"
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-400"
      />
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Icon
        icon={Search}
        size="md"
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400"
      />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(controlCls, "pl-8", value ? "pr-8" : "pr-2.5")}
      />
      {value && (
        <button
          aria-label="清除"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-sm text-ink-400 hover:bg-wash hover:text-ink-800"
        >
          <Icon icon={X} size="sm" />
        </button>
      )}
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-[13px] text-ink-700 disabled:opacity-50"
    >
      <span
        className={cn(
          "grid size-4 place-items-center rounded-[3px] border transition-colors",
          checked ? "border-brand-600 bg-brand-600 text-white" : "border-ink-300 bg-white",
        )}
      >
        {checked && <Icon icon={Check} size="xs" className="[stroke-width:2.5]" />}
      </span>
      {label}
    </button>
  );
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[18px] w-8 shrink-0 rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-brand-600" : "bg-ink-200",
      )}
    >
      <span
        className={cn(
          "absolute left-0.5 top-0.5 size-3.5 rounded-full bg-white shadow-sm transition-transform",
          checked && "translate-x-3.5",
        )}
      />
    </button>
  );
}

export function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-600">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-400">{hint}</span>}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Popover                                                             */
/* ------------------------------------------------------------------ */
export function Popover({
  trigger,
  children,
  align = "right",
  up,
  className,
}: {
  trigger: (open: boolean, toggle: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  up?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative inline-flex">
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <div
          className={cn(
            "anim-pop absolute z-40 min-w-[200px] rounded-md border border-line bg-white shadow-pop",
            up ? "bottom-full mb-1.5" : "top-full mt-1.5",
            align === "right" ? "right-0" : "left-0",
            className,
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Drawer & Modal                                                      */
/* ------------------------------------------------------------------ */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  width = 560,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  width?: number;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="anim-fade absolute inset-0 bg-navy-950/35" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal
        style={{ width }}
        className="anim-drawer relative flex h-full max-w-full flex-col bg-white shadow-drawer"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold text-ink-900">{title}</h2>
            {subtitle && <div className="mt-1 text-xs text-ink-500">{subtitle}</div>}
          </div>
          <IconButton icon={X} label="关闭" size="sm" onClick={onClose} tipSide="bottom" />
        </header>
        <div className="scroll-thin min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
        {footer && (
          <footer className="flex items-center justify-end gap-2 border-t border-line bg-paper-2 px-5 py-3">
            {footer}
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = 420,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div className="anim-fade absolute inset-0 bg-navy-950/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal
        style={{ width }}
        className="anim-pop relative max-w-full rounded-lg bg-white shadow-pop"
      >
        <div className="px-5 pb-1 pt-5 text-[15px] font-semibold">{title}</div>
        <div className="px-5 pb-5 pt-2 text-[13px] text-ink-600">{children}</div>
        {footer && (
          <div className="flex justify-end gap-2 border-t border-line bg-paper-2 px-5 py-3 rounded-b-lg">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Layout atoms                                                        */
/* ------------------------------------------------------------------ */
export function Panel({
  title,
  extra,
  children,
  className,
  bodyClass,
}: {
  title?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={cn("flex min-h-0 flex-col rounded-lg border border-line bg-white", className)}>
      {title && (
        <header className="flex h-[var(--toolbar-h)] shrink-0 items-center justify-between gap-3 border-b border-line px-4">
          <h3 className="text-[13px] font-semibold text-ink-900">{title}</h3>
          {extra && <div className="flex items-center gap-2 text-xs text-ink-500">{extra}</div>}
        </header>
      )}
      <div className={cn("min-h-0 flex-1", bodyClass)}>{children}</div>
    </section>
  );
}

export function Desc({
  items,
}: {
  items: { label: string; value: ReactNode; span?: 1 | 2 }[];
}) {
  return (
    <dl className="grid grid-cols-2 gap-x-6">
      {items.map((it, i) => (
        <div
          key={i}
          className={cn("border-b border-line py-2.5", it.span === 2 && "col-span-2")}
        >
          <dt className="text-xs text-ink-500">{it.label}</dt>
          <dd className="mt-0.5 text-[13px] text-ink-900">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-1 mt-5 flex items-center justify-between first:mt-0">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-500">{children}</h4>
      {extra}
    </div>
  );
}

export function Progress({ value, tone = "brand" }: { value: number; tone?: "brand" | "ok" | "warn" | "danger" }) {
  const color = {
    brand: "bg-brand-500",
    ok: "bg-ok-dot",
    warn: "bg-warn-dot",
    danger: "bg-danger",
  }[tone];
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-wash"
    >
      <div className={cn("h-full rounded-full", color)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

export function Empty({
  title = "暂无数据",
  desc = "调整筛选条件或稍后再试",
  icon = Inbox,
  action,
}: {
  title?: string;
  desc?: string;
  icon?: IconType;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-16 text-center">
      <span className="mb-2 grid size-10 place-items-center rounded-full border border-line bg-paper-2 text-ink-400">
        <Icon icon={icon} size="lg" />
      </span>
      <div className="text-[13px] font-medium text-ink-800">{title}</div>
      <div className="text-xs text-ink-500">{desc}</div>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
