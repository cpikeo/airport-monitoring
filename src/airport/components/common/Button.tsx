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
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-[5px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#2457B8] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-auto';

  const sizeMap: Record<ButtonSize, string> = {
    sm: 'h-[30px] px-2.5 text-[12.5px]',
    md: 'h-[34px] px-3.5 text-[13px]',
    lg: 'h-[38px] px-4 text-[14px]',
  };

  const variantMap: Record<ButtonVariant, string> = {
    primary: 'bg-[#2457B8] text-white hover:bg-[#1B4698] active:bg-[#163A7F] border border-[#2457B8]',
    secondary: 'bg-[#EAF0FA] text-[#2457B8] hover:bg-[#D9E4F6] active:bg-[#C9D9F1] border border-[#C9D9F1]',
    outline: 'bg-white text-[#141F33] hover:bg-[#FAF9F6] hover:border-[#C7C2B6] active:bg-[#F3F2EE] border border-[#D6D2C8]',
    ghost: 'bg-transparent text-[#5A6578] hover:bg-[#F3F2EE] hover:text-[#141F33] active:bg-[#EBE8E1] border border-transparent',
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
