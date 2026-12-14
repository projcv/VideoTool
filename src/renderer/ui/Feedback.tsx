import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { formatEtaVietnamese } from '../lib/formatters';

export interface CardProps {
  title?: string;
  subtitle?: string;
  badge?: ReactNode;
  headerAction?: ReactNode;
  stepNumber?: number;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function Card({
  title,
  subtitle,
  badge,
  headerAction,
  stepNumber,
  className = '',
  bodyClassName = '',
  children,
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || badge || headerAction || stepNumber !== undefined);
  return (
    <section
      className={`bg-surface border border-border rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] ${className}`}
    >
      {hasHeader && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-border">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {stepNumber !== undefined && (
              <span className="w-7 h-7 rounded-full bg-primary-soft text-primary border border-primary/25 text-xs font-bold font-mono tabular-nums inline-flex items-center justify-center shrink-0 mt-0.5">
                {stepNumber}
              </span>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {title && <h2 className="text-sm sm:text-[15px] font-semibold text-text leading-snug">{title}</h2>}
                {badge}
              </div>
              {subtitle && <p className="text-xs text-text-muted mt-0.5 leading-relaxed">{subtitle}</p>}
            </div>
          </div>
          {headerAction && <div className="flex items-center gap-2 shrink-0">{headerAction}</div>}
        </header>
      )}
      <div className={`p-4 sm:p-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export type StatusTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface StatusPillProps {
  tone?: StatusTone;
  children: ReactNode;
  dot?: boolean;
  icon?: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-surface-subtle text-text-muted border-border',
  primary: 'bg-primary-soft text-primary border-primary/25',
  success: 'bg-success-soft text-success border-success/25',
  warning: 'bg-warning-soft text-warning border-warning/30',
  danger: 'bg-danger-soft text-danger border-danger/30',
  info: 'bg-info-soft text-info border-info/25',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-text-subtle',
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

export function StatusPill({ tone = 'neutral', children, dot = false, icon, className = '' }: StatusPillProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded-[var(--radius-sm)] border whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      ].join(' ')}
    >
      {icon}
      {dot && !icon && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`} />}
      <span>{children}</span>
    </span>
  );
}

export const Badge = StatusPill;

export interface ProgressProps {
  value: number; // 0..100
  label?: string;
  detail?: string;
  etaSeconds?: number | null;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
}

export function Progress({ value, label, detail, etaSeconds, tone = 'primary' }: ProgressProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const barTone =
    tone === 'success'
      ? 'bg-success'
      : tone === 'warning'
        ? 'bg-warning'
        : tone === 'danger'
          ? 'bg-danger'
          : 'bg-primary';

  return (
    <div className="space-y-1.5" aria-live="polite">
      {(label || detail || etaSeconds !== undefined) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-text truncate">{label ?? 'Đang xử lý'}</span>
          <div className="flex items-center gap-2 text-text-muted font-mono tabular-nums shrink-0">
            {detail && <span>{detail}</span>}
            {etaSeconds !== undefined && etaSeconds !== null && (
              <span className="font-sans text-text-subtle">· {formatEtaVietnamese(etaSeconds)}</span>
            )}
            <span className="font-semibold text-text">{Math.round(clamped)}%</span>
          </div>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Tiến độ'}
        className="w-full h-2.5 rounded-full bg-surface-subtle border border-border overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-[var(--duration-base)] ${barTone}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-[var(--radius-sm)] bg-surface-subtle ${className}`} />;
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, secondaryAction, className = '' }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-6 py-10 rounded-[var(--radius-lg)] border border-dashed border-border-strong bg-surface-subtle/50 ${className}`}
    >
      <div className="w-11 h-11 rounded-full bg-surface border border-border text-text-muted inline-flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-text">{title}</h3>
      <p className="text-xs text-text-muted mt-1 max-w-md leading-relaxed">{description}</p>
      {(action || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 text-[11px] font-mono font-medium bg-surface-subtle text-text border border-border-strong rounded-[var(--radius-sm)] shadow-[inset_0_-1px_0_var(--cs-border-strong)]">
      {children}
    </kbd>
  );
}

export interface TooltipProps {
  content: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'right';
}

export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const posClass =
    side === 'bottom'
      ? 'top-full left-1/2 -translate-x-1/2 mt-1.5'
      : side === 'right'
        ? 'left-full top-1/2 -translate-y-1/2 ml-2'
        : 'bottom-full left-1/2 -translate-x-1/2 mb-1.5';

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-slate-800 rounded-[var(--radius-sm)] shadow-[var(--shadow-md)] whitespace-nowrap ${posClass}`}
        >
          {content}
        </span>
      )}
    </span>
  );
}

export interface ToastItem {
  id: string;
  tone: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

export function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const icon =
    item.tone === 'success' ? (
      <CheckCircle2 className="w-4 h-4 text-success shrink-0" strokeWidth={1.75} />
    ) : item.tone === 'error' ? (
      <XCircle className="w-4 h-4 text-danger shrink-0" strokeWidth={1.75} />
    ) : item.tone === 'warning' ? (
      <AlertTriangle className="w-4 h-4 text-warning shrink-0" strokeWidth={1.75} />
    ) : (
      <Info className="w-4 h-4 text-info shrink-0" strokeWidth={1.75} />
    );

  return (
    <div
      role={item.tone === 'error' ? 'alert' : 'status'}
      className="flex items-start gap-2.5 px-3.5 py-3 bg-surface-raised border border-border-strong rounded-[var(--radius-md)] shadow-[var(--shadow-md)] text-sm text-text max-w-sm w-full"
    >
      <span className="mt-0.5">{icon}</span>
      <p className="flex-1 text-xs sm:text-sm leading-snug">{item.message}</p>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => onDismiss(item.id)}
        className="text-text-muted hover:text-text p-1 -m-1 rounded"
      >
        <X className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}

export function ToastContainer({
  items,
  onDismiss,
}: {
  items: readonly ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-5 right-4 left-4 sm:left-auto z-50 flex flex-col items-end gap-2 pointer-events-none"
    >
      {items.map((item) => (
        <div key={item.id} className="pointer-events-auto w-full sm:w-auto flex justify-end">
          <Toast item={item} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}
