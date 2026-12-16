import { AlertTriangle, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button, IconButton } from './Button';
import { useFocusTrap } from './focusTrap';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
  children: ReactNode;
}

const DIALOG_WIDTH: Record<NonNullable<DialogProps['size']>, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
};

/**
 * Dialog đáp ứng tự động: BottomSheet toàn chiều rộng trên <640px,
 * hộp thoại căn giữa trên máy tính bảng & desktop. Có bẫy focus và đóng bằng Esc.
 */
export function Dialog({ open, onClose, title, description, size = 'md', footer, children }: DialogProps) {
  const titleId = useId();
  const descId = useId();
  const trapRef = useFocusTrap(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={[
          'w-full bg-surface-raised border border-border-strong shadow-[var(--shadow-lg)] flex flex-col max-h-[90dvh]',
          'rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-lg)]',
          DIALOG_WIDTH[size],
        ].join(' ')}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-border-strong" />
        </div>
        <header className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-border shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-text leading-snug">
              {title}
            </h2>
            {description && (
              <p id={descId} className="text-xs text-text-muted mt-0.5 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          <IconButton label="Đóng hộp thoại" icon={<X className="w-4 h-4" strokeWidth={1.75} />} onClick={onClose} size="sm" />
        </header>
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden flex-1">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-5 py-3.5 border-t border-border bg-surface-subtle/50 shrink-0 pb-safe sm:pb-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: 'left' | 'right';
  size?: 'sm' | 'md' | 'lg';
  footer?: ReactNode;
  children: ReactNode;
}

const DRAWER_WIDTH: Record<NonNullable<DrawerProps['size']>, string> = {
  sm: 'w-[min(92vw,360px)]',
  md: 'w-[min(94vw,440px)]',
  lg: 'w-[min(95vw,520px)]',
};

export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'right',
  size = 'md',
  footer,
  children,
}: DrawerProps) {
  const titleId = useId();
  const trapRef = useFocusTrap(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={[
          DRAWER_WIDTH[size],
          'h-dvh bg-surface-raised border-border-strong shadow-[var(--shadow-lg)] flex flex-col',
          side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r',
        ].join(' ')}
      >
        <header className="flex items-start justify-between gap-2 px-4 py-3.5 border-b border-border shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="text-sm font-semibold text-text truncate">
              {title}
            </h2>
            {description && (
              <p className="text-[11px] text-text-muted mt-0.5 leading-snug">{description}</p>
            )}
          </div>
          <IconButton label="Đóng ngăn kéo" icon={<X className="w-4 h-4" strokeWidth={1.75} />} onClick={onClose} size="sm" />
        </header>
        <div className="p-4 overflow-y-auto overscroll-contain flex-1">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-border bg-surface-subtle/50 shrink-0">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  const titleId = useId();
  const trapRef = useFocusTrap(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-2xl bg-surface-raised border-t border-border-strong rounded-t-[var(--radius-xl)] shadow-[var(--shadow-lg)] flex flex-col max-h-[85dvh]"
      >
        <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-border-strong" />
        </div>
        <header className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-border shrink-0">
          <h2 id={titleId} className="text-sm font-semibold text-text">
            {title}
          </h2>
          <IconButton label="Đóng bảng" icon={<X className="w-4 h-4" strokeWidth={1.75} />} onClick={onClose} size="sm" />
        </header>
        <div className="p-4 overflow-y-auto flex-1 pb-safe">{children}</div>
      </div>
    </div>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  tone = 'danger',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={loading}
            onClick={() => {
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        {tone === 'danger' && (
          <span className="w-9 h-9 rounded-full bg-danger-soft text-danger inline-flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" strokeWidth={1.75} />
          </span>
        )}
        <p className="text-sm text-text-muted leading-relaxed">{description}</p>
      </div>
    </Dialog>
  );
}
