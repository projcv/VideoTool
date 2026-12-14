import { ChevronDown } from 'lucide-react';
import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode | ((ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode);
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  required,
  className = '',
  children,
}: FormFieldProps) {
  const autoId = useId();
  const fieldId = htmlFor ?? autoId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-err` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={fieldId} className="block text-xs font-semibold text-text">
        {label}
        {required && (
          <span className="text-danger ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {typeof children === 'function'
        ? children({ id: fieldId, describedBy, invalid: Boolean(error) })
        : children}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger leading-snug">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="text-xs text-text-muted leading-snug">
          {hint}
        </p>
      )}
    </div>
  );
}

const CONTROL_BASE =
  'w-full bg-surface-subtle text-text placeholder:text-text-subtle border rounded-[var(--radius-md)] text-sm transition-colors duration-[var(--duration-fast)] focus:bg-surface disabled:opacity-50 disabled:cursor-not-allowed';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export function Input({ invalid, className = '', ...rest }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={[
        CONTROL_BASE,
        'min-h-[44px] lg:min-h-[38px] px-3',
        invalid ? 'border-danger focus:border-danger' : 'border-border hover:border-border-strong focus:border-primary',
        className,
      ].join(' ')}
      {...rest}
    />
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ invalid, className = '', ...rest }: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={[
        CONTROL_BASE,
        'px-3 py-2.5 leading-relaxed',
        invalid ? 'border-danger focus:border-danger' : 'border-border hover:border-border-strong focus:border-primary',
        className,
      ].join(' ')}
      {...rest}
    />
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  invalid?: boolean;
  options?: readonly SelectOption[];
  size?: 'sm' | 'md';
}

export function Select({ invalid, options, size = 'md', className = '', children, ...rest }: SelectProps) {
  return (
    <div className="relative w-full min-w-0 group">
      <select
        aria-invalid={invalid || undefined}
        className={[
          CONTROL_BASE,
          'appearance-none truncate shadow-[var(--shadow-sm)] hover:bg-surface-raised/60 focus:outline-none focus:ring-2',
          size === 'sm' ? 'h-9 min-h-[36px] pl-2.5 pr-8 text-xs font-medium' : 'min-h-[42px] lg:min-h-[38px] pl-3 pr-9 text-sm',
          invalid
            ? 'border-danger focus:border-danger focus:ring-danger/20'
            : 'border-border hover:border-border-strong focus:border-primary focus:ring-primary/20',
          className,
        ].join(' ')}
        {...rest}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={2}
        className={[
          'pointer-events-none absolute top-1/2 -translate-y-1/2 text-text-muted group-hover:text-text transition-colors',
          size === 'sm' ? 'right-2 w-3.5 h-3.5' : 'right-2.5 w-4 h-4',
        ].join(' ')}
      />
    </div>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export function Switch({ checked, onChange, label, description, disabled, id }: SwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  return (
    <div className={`flex items-start justify-between gap-3 ${disabled ? 'opacity-50' : ''}`}>
      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <label htmlFor={switchId} className="block text-sm font-medium text-text cursor-pointer">
              {label}
            </label>
          )}
          {description && <p className="text-xs text-text-muted mt-0.5 leading-snug">{description}</p>}
        </div>
      )}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={[
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors duration-[var(--duration-base)]',
          checked ? 'bg-primary' : 'bg-border-strong',
        ].join(' ')}
      >
        <span
          className={[
            'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-[var(--duration-base)]',
            checked ? 'translate-x-5' : 'translate-x-0.5',
          ].join(' ')}
        />
      </button>
    </div>
  );
}

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label?: string;
  valueLabel?: string;
  disabled?: boolean;
  id?: string;
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  valueLabel,
  disabled,
  id,
}: SliderProps) {
  const autoId = useId();
  const sliderId = id ?? autoId;
  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-50' : ''}`}>
      {(label || valueLabel) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label && (
            <label htmlFor={sliderId} className="font-semibold text-text">
              {label}
            </label>
          )}
          {valueLabel && <span className="font-mono tabular-nums text-text-muted">{valueLabel}</span>}
        </div>
      )}
      <input
        id={sliderId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 accent-primary bg-border rounded-full cursor-pointer disabled:cursor-not-allowed"
      />
    </div>
  );
}
