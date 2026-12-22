import React from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: AppIconName;
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-[6px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3867C9] disabled:opacity-50 disabled:cursor-not-allowed';

  const sizeMap: Record<ButtonSize, string> = {
    sm: 'h-[30px] px-2.5 text-[12px]',
    md: 'h-[34px] px-3.5 text-[13px]',
    lg: 'h-[38px] px-4 text-[14px]',
  };

  const variantMap: Record<ButtonVariant, string> = {
    primary: 'bg-[#3867C9] text-white hover:bg-[#3158AD] border border-[#3867C9]',
    secondary: 'bg-[#EEF3FC] text-[#3867C9] hover:bg-[#E1EAFA] border border-[#D4E0F7]',
    outline: 'bg-white text-[#202938] hover:bg-[#F8FAFC] border border-[#E6EAF0]',
    ghost: 'bg-transparent text-[#667085] hover:bg-[#F4F6F8] hover:text-[#202938] border border-transparent',
    danger: 'bg-[#D14B4B] text-white hover:bg-[#BA3E3E] border border-[#D14B4B]',
  };

  return (
    <button
      type={rest.type || 'button'}
      disabled={disabled || loading}
      className={`${base} ${sizeMap[size]} ${variantMap[variant]} ${className}`}
      {...rest}
    >
      {loading ? (
        <AppIcon name="refresh" size={14} className="animate-spin" />
      ) : icon ? (
        <AppIcon name={icon} size={size === 'sm' ? 14 : 16} />
      ) : null}
      {children}
    </button>
  );
};
