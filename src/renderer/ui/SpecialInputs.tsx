import { Check, Upload } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';

export interface FileDropzoneProps {
  accept?: string;
  title: string;
  hint?: string;
  onFileSelected: (file: File) => void;
  disabled?: boolean;
}

export function FileDropzone({ accept = '.json,application/json', title, hint, onFileSelected, disabled }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={[
        'flex flex-col items-center justify-center text-center px-4 py-6 rounded-[var(--radius-md)] border-2 border-dashed transition-colors',
        dragging
          ? 'border-primary bg-primary-soft/60'
          : 'border-border-strong bg-surface-subtle/60 hover:border-primary/60 hover:bg-surface-subtle',
        disabled ? 'opacity-50 pointer-events-none' : 'cursor-pointer',
      ].join(' ')}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFileSelected(f);
          e.target.value = '';
        }}
      />
      <div className="w-10 h-10 rounded-full bg-surface border border-border text-primary inline-flex items-center justify-center mb-2">
        <Upload className="w-5 h-5" strokeWidth={1.75} />
      </div>
      <p className="text-sm font-medium text-text">{title}</p>
      {hint && <p className="text-xs text-text-muted mt-1">{hint}</p>}
    </div>
  );
}

export const DEFAULT_SWATCHES = [
  '#F3C6A5',
  '#F7D2B6',
  '#E0AC84',
  '#1F2937',
  '#3B2314',
  '#94A3B8',
  '#2563EB',
  '#E11D48',
  '#16A34A',
  '#D97706',
  '#7C3AED',
  '#0F172A',
] as const;

export interface ColorSwatchPickerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  swatches?: readonly string[];
}

export function ColorSwatchPicker({
  label,
  value,
  onChange,
  swatches = DEFAULT_SWATCHES,
}: ColorSwatchPickerProps) {
  const inputId = useId();
  const upper = value.toUpperCase();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-semibold text-text">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={inputId}
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#2563EB'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={`Chọn màu tùy chỉnh cho ${label}`}
            className="w-7 h-7 rounded-[var(--radius-sm)] border border-border-strong bg-transparent cursor-pointer p-0.5"
          />
          <span className="text-[11px] font-mono tabular-nums text-text-muted">{upper}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((hex) => {
          const selected = hex.toUpperCase() === upper;
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex)}
              aria-label={`${label}: ${hex}`}
              aria-pressed={selected}
              className={[
                'w-7 h-7 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-transform',
                selected ? 'border-primary ring-2 ring-primary/40 scale-105' : 'border-border-strong hover:scale-105',
              ].join(' ')}
              style={{ backgroundColor: hex }}
            >
              {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" strokeWidth={2.5} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
