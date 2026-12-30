import {
  Bird,
  Box,
  Car,
  CircleAlert,
  CircleHelp,
  Drone,
  Fence,
  Layers,
  Plane,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Risk, AlertItem } from "../data/mock";
import { Chip, Icon, Tag, TypeTile, type IconType, type Tone } from "./ui";
import { cn } from "../utils/cn";

export const RISK_META: Record<Risk, { label: string; tone: Tone; order: number }> = {
  high: { label: "严重", tone: "danger", order: 3 },
  mid: { label: "一般", tone: "warn", order: 2 },
  low: { label: "一般", tone: "info", order: 1 },
};

export function RiskTag({ risk }: { risk: Risk }) {
  const m = RISK_META[risk];
  return (
    <Tag tone={m.tone} dot>
      {m.label}
    </Tag>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  // completed / healthy
  在线: "ok", 生效中: "ok", 在岗: "ok", 启用: "ok", 使用中: "ok", 已完成: "ok", 成功: "ok", 已离开: "ok",
  在职: "ok", 已准入: "ok", 有效: "ok", 已发布: "ok", 已同步: "ok", 已处置: "ok", 空闲: "ok", 已绑定: "ok",
  // in-flight (not yet closed → never green)
  执行中: "info", 处置中: "info", 待生效: "info", 待执行: "info", 进行中: "info", 已确认: "info", 占用中: "info",
  // attention required
  待核实: "warn", 待复核: "warn", 授权到期: "warn", 超时滞留: "warn", 未激活: "warn", 异常: "warn", 有异常: "warn",
  同步失败: "danger", 无法判定: "warn", 未处置: "danger", 占用超时: "danger", 随上级停用: "warn",
  // neutral / terminal / draft
  离职: "mute", 未准入: "mute", 未绑定: "mute", 无待办: "mute", 草稿: "mute", 误报: "mute", 禁用: "mute",
  离线: "mute", 已过期: "mute", 已停用: "mute", 停用: "mute", 已关闭: "mute", 离岗: "mute", 已结束: "mute",
  // critical
  告警: "danger", 锁定: "danger", 已挂失: "danger", 未授权: "danger", 失败: "danger", 越权: "danger",
};

export function StatusTag({ s }: { s: string }) {
  return (
    <Tag tone={STATUS_TONE[s] ?? "mute"} dot>
      {s}
    </Tag>
  );
}

export const ALERT_ICON: Record<string, IconType> = {
  drone: Drone,
  person: UserRound,
  unknown: CircleHelp,
  fod: Box,
  anomaly: CircleAlert,
  bird: Bird,
  vehicle: Car,
  fence: Fence,
};

export function KindChip({ kind }: { kind: AlertItem["kind"] }) {
  return kind === "air" ? <Chip icon={Plane}>空中</Chip> : <Chip icon={Layers}>地面</Chip>;
}

export function AlertTile({ type }: { type: string }) {
  return <TypeTile icon={ALERT_ICON[type] ?? CircleAlert} />;
}

/** Primary + secondary line cell */
export function TwoLine({
  title,
  sub,
  mono,
  subMono,
}: {
  title: ReactNode;
  sub?: ReactNode;
  mono?: boolean;
  subMono?: boolean;
}) {
  return (
    <div className="min-w-0 leading-[18px]">
      <div className={cn("truncate text-[13px] font-medium text-ink-900", mono && "num font-normal")} title={typeof title === "string" ? title : undefined}>{title}</div>
      {sub !== undefined && (
        <div title={typeof sub === "string" ? sub : undefined} className={cn("mt-0.5 truncate text-xs text-ink-500", subMono && "num")}>{sub}</div>
      )}
    </div>
  );
}

export function IconText({ icon, children }: { icon: IconType; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-ink-700">
      <Icon icon={icon} size="sm" className="text-ink-400" />
      {children}
    </span>
  );
}

export const Mono = ({ children }: { children: ReactNode }) => (
  <span className="num text-[12px] text-ink-700">{children}</span>
);

/**
 * The one timestamp format of the product: YYYY-MM-DD HH:mm:ss.
 * `minute` drops seconds for scheduled (planned) times where seconds carry no meaning.
 */
export function DateTime({ v, minute }: { v: string; minute?: boolean }) {
  if (!v || v === "—") return <span className="text-ink-500"><span className="sr-only">无</span><span aria-hidden>—</span></span>;
  const [d, t = ""] = v.split(" ");
  return (
    <span className="num whitespace-nowrap text-[12px]">
      <span className="text-ink-500">{d}</span> <span className="text-ink-800">{minute ? t.slice(0, 5) : t}</span>
    </span>
  );
}

export const Muted = ({ children }: { children: ReactNode }) => <span className="text-ink-400">{children}</span>;

export function Timeline({ items }: { items: { time: string; text: string; by: string }[] }) {
  return (
    <ol className="relative ml-1.5 mt-3 border-l border-line-strong pl-5">
      {items.map((it, i) => (
        <li key={i} className="relative pb-4 last:pb-0">
          <span
            className={cn(
              "absolute -left-[25px] top-1 size-2 rounded-full border-2 border-white ring-1",
              i === items.length - 1 ? "bg-brand-600 ring-brand-600" : "bg-ink-300 ring-ink-300",
            )}
          />
          <div className="text-[13px] text-ink-900">{it.text}</div>
          <div className="mt-0.5 text-xs text-ink-500">
            <span className="num">{it.time}</span> · {it.by}
          </div>
        </li>
      ))}
    </ol>
  );
}
