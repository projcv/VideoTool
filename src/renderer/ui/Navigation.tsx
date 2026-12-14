import { Check, ChevronDown, AlertTriangle, Loader2 } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  ariaLabel?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = 'md',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (idx + dir + options.length) % options.length;
    const next = options[nextIdx];
    if (next && !next.disabled) onChange(next.value);
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={[
        'inline-flex items-center p-1 bg-surface-subtle border border-border rounded-[var(--radius-md)] gap-1',
        fullWidth ? 'w-full' : '',
      ].join(' ')}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={[
              'inline-flex items-center justify-center gap-1.5 font-medium rounded-[var(--radius-sm)] transition-colors duration-[var(--duration-fast)] whitespace-nowrap min-w-0',
              fullWidth ? 'flex-1' : '',
              size === 'sm' ? 'min-h-[32px] px-2.5 text-xs' : 'min-h-[38px] lg:min-h-[34px] px-3 text-xs',
              active
                ? 'bg-surface text-text shadow-[var(--shadow-sm)] border border-border'
                : 'text-text-muted hover:text-text border border-transparent',
              'disabled:opacity-40 disabled:pointer-events-none',
            ].join(' ')}
          >
            {opt.icon}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  activeId: T;
  onChange: (id: T) => void;
  items: readonly TabItem<T>[];
  ariaLabel?: string;
}

export function Tabs<T extends string>({ activeId, onChange, items, ariaLabel }: TabsProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex items-center gap-1 border-b border-border w-full overflow-x-auto">
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={[
              'inline-flex items-center gap-1.5 px-3.5 min-h-[42px] text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors',
              active
                ? 'border-primary text-primary'
                : 'border-transparent text-text-muted hover:text-text hover:border-border-strong',
              'disabled:opacity-40 disabled:pointer-events-none',
            ].join(' ')}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded bg-surface-subtle text-text-muted">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface StepperItem {
  id: string;
  label: string;
  detail?: string;
  status: 'pending' | 'running' | 'done' | 'error';
}

export interface StepperProps {
  steps: readonly StepperItem[];
  orientation?: 'vertical' | 'horizontal';
}

export function Stepper({ steps, orientation = 'vertical' }: StepperProps) {
  if (orientation === 'horizontal') {
    return (
      <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2">
        {steps.map((step, i) => (
          <li
            key={step.id}
            className={[
              'flex items-start gap-2.5 p-2.5 rounded-[var(--radius-md)] border text-xs',
              step.status === 'done'
                ? 'bg-success-soft/60 border-success/30 text-text'
                : step.status === 'running'
                  ? 'bg-primary-soft border-primary/40 text-text'
                  : step.status === 'error'
                    ? 'bg-danger-soft border-danger/40 text-text'
                    : 'bg-surface-subtle border-border text-text-muted',
            ].join(' ')}
          >
            <StepMarker index={i + 1} status={step.status} />
            <div className="min-w-0">
              <div className="font-semibold leading-snug truncate">{step.label}</div>
              {step.detail && <div className="text-[11px] text-text-muted mt-0.5 line-clamp-2">{step.detail}</div>}
            </div>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className="space-y-2">
      {steps.map((step, i) => (
        <li
          key={step.id}
          className={[
            'flex items-start gap-3 p-3 rounded-[var(--radius-md)] border text-sm',
            step.status === 'done'
              ? 'bg-success-soft/50 border-success/30'
              : step.status === 'running'
                ? 'bg-primary-soft border-primary/40'
                : step.status === 'error'
                  ? 'bg-danger-soft border-danger/40'
                  : 'bg-surface-subtle border-border',
          ].join(' ')}
        >
          <StepMarker index={i + 1} status={step.status} />
          <div className="min-w-0 flex-1">
            <div className="font-medium text-text leading-snug">{step.label}</div>
            {step.detail && <p className="text-xs text-text-muted mt-0.5 leading-snug">{step.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function StepMarker({ index, status }: { index: number; status: StepperItem['status'] }) {
  if (status === 'done') {
    return (
      <span className="w-6 h-6 rounded-full bg-success text-white inline-flex items-center justify-center shrink-0">
        <Check className="w-3.5 h-3.5" strokeWidth={2.25} />
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="w-6 h-6 rounded-full bg-primary text-primary-fg inline-flex items-center justify-center shrink-0">
        <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="w-6 h-6 rounded-full bg-danger text-white inline-flex items-center justify-center shrink-0">
        <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-full bg-surface border border-border-strong text-text-muted text-xs font-mono tabular-nums inline-flex items-center justify-center shrink-0">
      {index}
    </span>
  );
}

export interface AccordionProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  className?: string;
}

export function Accordion({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  children,
  className = '',
}: AccordionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? internalOpen;
  const panelId = useId();

  const toggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <div className={`border border-border rounded-[var(--radius-md)] bg-surface overflow-hidden ${className}`}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={toggle}
        className="w-full flex items-center justify-between gap-3 px-4 min-h-[46px] text-left hover:bg-surface-subtle/70 transition-colors"
      >
        <div className="min-w-0 flex-1 py-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-text">{title}</span>
            {badge}
          </div>
          {subtitle && <p className="text-xs text-text-muted mt-0.5 truncate">{subtitle}</p>}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-text-muted shrink-0 transition-transform duration-[var(--duration-base)] ${
            isOpen ? 'rotate-180' : ''
          }`}
          strokeWidth={1.75}
        />
      </button>
      {isOpen && (
        <div id={panelId} className="px-4 pb-4 pt-3 border-t border-border">
          {children}
        </div>
      )}
    </div>
  );
}
