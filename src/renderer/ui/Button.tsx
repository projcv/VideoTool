import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-fg border border-transparent hover:bg-primary-hover active:translate-y-[0.5px] shadow-[var(--shadow-sm)]',
  secondary:
    'bg-surface text-text border border-border-strong hover:bg-surface-subtle active:translate-y-[0.5px]',
  soft:
    'bg-primary-soft text-primary border border-primary/20 hover:bg-primary/15',
  ghost:
    'bg-transparent text-text-muted border border-transparent hover:bg-surface-subtle hover:text-text',
  danger:
    'bg-danger text-white border border-transparent hover:opacity-90 active:translate-y-[0.5px]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] sm:min-h-[34px] px-3 text-xs gap-1.5 rounded-[var(--radius-sm)]',
  md: 'min-h-[44px] lg:min-h-[38px] px-3.5 text-sm gap-2 rounded-[var(--radius-md)]',
  lg: 'min-h-[46px] px-5 text-sm gap-2 rounded-[var(--radius-md)]',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 select-none transition-colors duration-[var(--duration-fast)]',
        'disabled:opacity-50 disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.75} /> : leftIcon}
      {children && <span>{children}</span>}
      {!loading && rightIcon}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon: ReactNode;
}

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'w-9 h-9 lg:w-8 lg:h-8 rounded-[var(--radius-sm)]',
  md: 'w-11 h-11 lg:w-9 lg:h-9 rounded-[var(--radius-md)]',
  lg: 'w-11 h-11 rounded-[var(--radius-md)]',
};

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className = '',
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={rest.title ?? label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center shrink-0 select-none transition-colors duration-[var(--duration-fast)]',
        'disabled:opacity-50 disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        ICON_SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} /> : icon}
    </button>
  );
}
