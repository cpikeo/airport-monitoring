import React from 'react';
import { AppIcon, AppIconName, StandardIconSize } from '../../design-system/icons';

interface TooltipProps {
  content: string;
  children: React.ReactElement;
  position?: 'top' | 'bottom';
  align?: 'center' | 'right' | 'left';
}

/**
 * Lightweight accessible hover/focus-visible tooltip wrapper.
 * Renders a crisp dark enterprise tooltip on hover or keyboard focus-visible.
 */
export const AppTooltip: React.FC<TooltipProps> = ({
  content,
  children,
  position = 'top',
  align = 'center',
}) => {
  if (!content) return children;
  const verticalCls = position === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5';
  const alignCls =
    align === 'right'
      ? 'right-0'
      : align === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className="relative inline-flex group/tip">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute ${verticalCls} ${alignCls} z-[80] whitespace-nowrap rounded-[6px] bg-[#1B2E48] px-2.5 py-1 text-[11px] font-medium text-white shadow-[0_6px_16px_rgba(16,24,40,0.2)] opacity-0 translate-y-0.5 transition-all duration-150 group-hover/tip:opacity-100 group-hover/tip:translate-y-0 group-has-[:focus-visible]/tip:opacity-100 group-has-[:focus-visible]/tip:translate-y-0`}
      >
        {content}
      </span>
    </span>
  );
};

export const Tooltip = AppTooltip;

export const AppTooltipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>{children}</>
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
    default: 'text-[#667085] hover:text-[#202938] hover:bg-[#F4F6F8] active:bg-[#EAEEF3]',
    primary: 'text-[#3867C9] hover:text-[#3158AD] hover:bg-[#EEF3FC] active:bg-[#E1EAFA]',
    danger: 'text-[#D14B4B] hover:text-[#BA3E3E] hover:bg-[#FCEEEE] active:bg-[#F9DFDF]',
    success: 'text-[#23866B] hover:text-[#1D6D57] hover:bg-[#EBF6F2] active:bg-[#DCF0E9]',
    warning: 'text-[#C68D32] hover:text-[#A47224] hover:bg-[#FBF4E8] active:bg-[#F5E6CD]',
  };

  return (
    <Tooltip content={resolvedTip} position={tooltipPosition}>
      <button
        type="button"
        aria-label={label ?? resolvedTip}
        disabled={disabled}
        className={`inline-flex items-center justify-center w-7 h-7 rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#3867C9] disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none ${toneCls[resolvedTone]} ${className}`}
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
        className={`inline-flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-[#3867C9] ${
          hasSurface ? `w-6 h-6 rounded-[6px] border ${surfaceClass}` : 'rounded-[4px]'
        } ${toneClass} ${className}`}
      >
        <AppIcon name={icon} size={size} />
      </span>
    </Tooltip>
  );
};
