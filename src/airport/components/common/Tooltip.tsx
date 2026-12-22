import React from 'react';
import * as RadixTooltip from '@radix-ui/react-tooltip';
import { AppIcon, AppIconName, StandardIconSize } from '../../design-system/icons';

interface TooltipProps {
  content: string;
  children: React.ReactElement;
  position?: 'top' | 'bottom';
  align?: 'center' | 'right' | 'left';
  /** 显式指定弹出方向（侧栏折叠态使用 right）；优先级高于 position */
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** 触发器包裹层样式：默认 inline-flex；侧栏中使用 flex w-full，避免折叠态图标并排 */
  wrapperClassName?: string;
}

/**
 * 基于 Radix Tooltip 的无障碍提示：经 Portal 渲染，不会被 overflow 容器（侧栏、表格、抽屉）裁切；
 * 包裹层保证禁用按钮同样可以展示“为何不可用”的说明。
 */
export const AppTooltip: React.FC<TooltipProps> = ({
  content,
  children,
  position = 'top',
  align = 'center',
  side,
  wrapperClassName = 'inline-flex',
}) => {
  if (!content) return children;
  const resolvedSide = side ?? position;
  const resolvedAlign = side === 'right' || side === 'left' ? 'center' : align === 'right' ? 'end' : align === 'left' ? 'start' : 'center';
  return (
    <RadixTooltip.Root delayDuration={250}>
      <RadixTooltip.Trigger asChild>
        <span className={wrapperClassName}>{children}</span>
      </RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side={resolvedSide}
          align={resolvedAlign}
          sideOffset={6}
          collisionPadding={8}
          className="z-[120] max-w-[320px] rounded-[6px] bg-[#0A1F37] px-2.5 py-1.5 text-[11.5px] font-medium leading-snug text-white shadow-[0_6px_16px_rgba(16,24,40,0.22)] anim-fade"
        >
          {content}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
};

export const Tooltip = AppTooltip;

export const AppTooltipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <RadixTooltip.Provider delayDuration={250} skipDelayDuration={300}>
    {children}
  </RadixTooltip.Provider>
);

type IconButtonTone = 'default' | 'primary' | 'danger' | 'success' | 'warning';

interface IconActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: AppIconName;
  label?: string;
  tooltip?: string;
  tone?: IconButtonTone;
  variant?: IconButtonTone;
  size?: StandardIconSize;
  tooltipPosition?: 'top' | 'bottom';
}

/**
 * Canonical icon-only action button (`IconButton` / `IconActionButton`).
 * Guarantees unified hitbox, hover/active/focus-visible/disabled states, ARIA label, and tooltip.
 */
export const IconActionButton: React.FC<IconActionButtonProps> = ({
  icon,
  label,
  tooltip,
  tone,
  variant,
  size = 16,
  tooltipPosition = 'top',
  className = '',
  disabled,
  ...rest
}) => {
  const resolvedTone: IconButtonTone = tone ?? variant ?? 'default';
  const resolvedTip = tooltip ?? label ?? '';

  const toneCls: Record<IconButtonTone, string> = {
    default: 'text-[#5A6578] hover:text-[#141F33] hover:bg-[#F3F2EE] active:bg-[#EAEEF3]',
    primary: 'text-[#2457B8] hover:text-[#1B4698] hover:bg-[#EAF0FA] active:bg-[#D9E4F6]',
    danger: 'text-[#C13A3A] hover:text-[#A52F2F] hover:bg-[#FBEBE8] active:bg-[#F9DFDF]',
    success: 'text-[#1D7A5C] hover:text-[#1D6D57] hover:bg-[#E7F2ED] active:bg-[#DCF0E9]',
    warning: 'text-[#B97A16] hover:text-[#A47224] hover:bg-[#FAF1DF] active:bg-[#F5E6CD]',
  };

  return (
    <Tooltip content={resolvedTip} position={tooltipPosition}>
      <button
        type="button"
        aria-label={label ?? resolvedTip}
        disabled={disabled}
        className={`inline-flex items-center justify-center w-7 h-7 rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#2457B8] disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none ${toneCls[resolvedTone]} ${className}`}
        {...rest}
      >
        <AppIcon name={icon} size={size} />
      </button>
    </Tooltip>
  );
};

export const IconButton = IconActionButton;

interface SemanticIconProps {
  icon: AppIconName;
  tooltip?: string;
  label?: string;
  description?: string;
  toneClass?: string;
  surfaceClass?: string;
  size?: StandardIconSize;
  className?: string;
  position?: 'top' | 'bottom';
}

/**
 * Semantic inline icon with accessible tooltip + ARIA label for compact table/card cells.
 */
export const SemanticIcon: React.FC<SemanticIconProps> = ({
  icon,
  tooltip,
  label,
  description,
  toneClass = '',
  surfaceClass = '',
  size = 14,
  className = '',
  position = 'top',
}) => {
  const tip = tooltip || (description && label ? `${label} · ${description}` : label || description || '');
  const hasSurface = Boolean(surfaceClass);
  return (
    <Tooltip content={tip} position={position}>
      <span
        tabIndex={0}
        aria-label={label || tip}
        className={`inline-flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-[#2457B8] ${
          hasSurface ? `w-6 h-6 rounded-[6px] border ${surfaceClass}` : 'rounded-[4px]'
        } ${toneClass} ${className}`}
      >
        <AppIcon name={icon} size={size} />
      </span>
    </Tooltip>
  );
};
