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
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-[6px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1A5FD0] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-auto';

  const sizeMap: Record<ButtonSize, string> = {
    sm: 'h-[30px] px-2.5 text-[12.5px]',
    md: 'h-[34px] px-3.5 text-[13px]',
    lg: 'h-[38px] px-4 text-[14px]',
  };

  const variantMap: Record<ButtonVariant, string> = {
    primary: 'bg-[#1A5FD0] text-white hover:bg-[#144EB0] active:bg-[#0F3E8F] border border-[#1A5FD0]',
    secondary: 'bg-[#EAF2FE] text-[#1A5FD0] hover:bg-[#D8E7FC] active:bg-[#C6DAF8] border border-[#C6DAF8]',
    outline: 'bg-white text-[#141F33] hover:bg-[#F8FAFC] hover:border-[#BEC7D6] active:bg-[#F4F6FA] border border-[#D5DCE8]',
    ghost: 'bg-transparent text-[#5A6578] hover:bg-[#F4F6FA] hover:text-[#141F33] active:bg-[#EBEFF5] border border-transparent',
    danger: 'bg-[#C13A3A] text-white hover:bg-[#A52F2F] active:bg-[#8C2626] border border-[#C13A3A]',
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
