import { AlertTriangle, CheckCircle2, KeyRound, Laptop, RefreshCw, ShieldCheck, Unplug, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { studioApi, type LicenseStatusSnapshot } from '../../services/apiClient';
import { Button } from '../../ui';

export interface LicenseDialogProps {
  open: boolean;
  blocking?: boolean;
  status: LicenseStatusSnapshot | null;
  onClose: () => void;
  onStatusChange: (next: LicenseStatusSnapshot) => void;
  onNotify?: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Không giới hạn';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function stateBadge(status: LicenseStatusSnapshot | null): {
  label: string;
  toneClass: string;
} {
  if (!status) {
    return { label: 'Đang kiểm tra...', toneClass: 'bg-surface-subtle text-text-muted border-border' };
  }
  switch (status.state) {
    case 'ACTIVE':
      return { label: `Đang hoạt động (${status.plan ?? 'PRO'})`, toneClass: 'bg-success/15 text-success border-success/30' };
    case 'DEV_UNRESTRICTED':
      return { label: 'Chế độ nội bộ (chưa bật bắt buộc)', toneClass: 'bg-primary-soft text-primary border-primary/30' };
    case 'CLOCK_ROLLBACK':
      return { label: 'Cảnh báo lệch đồng hồ', toneClass: 'bg-danger/15 text-danger border-danger/30' };
    case 'UPDATE_REQUIRED':
      return { label: 'Cần cập nhật ứng dụng', toneClass: 'bg-warning/15 text-warning border-warning/30' };
    case 'EXPIRED':
      return { label: 'Hết hạn phiên ngoại tuyến', toneClass: 'bg-danger/15 text-danger border-danger/30' };
    default:
      return { label: 'Chưa kích hoạt bản quyền', toneClass: 'bg-warning/15 text-warning border-warning/30' };
  }
}

/**
 * Hộp thoại quản lý và kích hoạt bản quyền phía khách hàng.
 * Lưu ý bảo mật: Giao diện chỉ hiển thị trạng thái do máy chủ xác minh, không tự kiểm tra hay lưu key tại trình duyệt.
 */
export function LicenseDialog({
  open,
  blocking = false,
  status,
  onClose,
  onStatusChange,
  onNotify,
}: LicenseDialogProps) {
  const [licenseKey, setLicenseKey] = useState('');
  const [busyAction, setBusyAction] = useState<'activate' | 'sync' | 'deactivate' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setConfirmDeactivate(false);
    }
  }, [open]);

  if (!open) return null;

  const badge = stateBadge(status);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = licenseKey.trim();
    if (!cleaned) {
      setErrorMsg('Vui lòng nhập mã bản quyền.');
      return;
    }
    setBusyAction('activate');
    setErrorMsg(null);
    try {
      const next = await studioApi.activateLicense(cleaned);
      onStatusChange(next);
      setLicenseKey('');
      onNotify?.('success', 'Kích hoạt bản quyền thành công trên thiết bị này.');
      if (!blocking) onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kích hoạt bản quyền thất bại.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSync = async () => {
    setBusyAction('sync');
    setErrorMsg(null);
    try {
      const next = await studioApi.validateLicense();
      onStatusChange(next);
      onNotify?.('success', 'Đã đồng bộ trạng thái bản quyền mới nhất.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đồng bộ bản quyền thất bại.';
      setErrorMsg(msg);
      const fresh = await studioApi.getLicenseStatus().catch(() => null);
      if (fresh) onStatusChange(fresh);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) {
      setConfirmDeactivate(true);
      return;
    }
    setBusyAction('deactivate');
    setErrorMsg(null);
    try {
      const next = await studioApi.deactivateLicense();
      onStatusChange(next);
      setConfirmDeactivate(false);
      onNotify?.('info', 'Đã hủy kích hoạt thiết bị này.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể hủy kích hoạt thiết bị.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="license-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-lg)] bg-surface border border-border-strong shadow-[var(--shadow-lg)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-[var(--radius-md)] bg-primary-soft text-primary inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 id="license-dialog-title" className="text-sm font-bold text-text truncate">
                Bản quyền Cartoon Studio
              </h2>
              <p className="text-xs text-text-muted truncate">
                Kích hoạt trực tuyến, gắn định danh thiết bị & đồng bộ định kỳ
              </p>
            </div>
          </div>
          {!blocking && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ bản quyền"
              className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-text-muted hover:bg-surface-subtle hover:text-text"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4 max-h-[80dvh] overflow-y-auto">
          {/* Status summary card */}
          <div className="rounded-[var(--radius-md)] bg-surface-subtle border border-border p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-medium text-text-muted">Trạng thái hiện tại</span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold rounded-[var(--radius-sm)] border ${badge.toneClass}`}>
                {status?.state === 'ACTIVE' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {badge.label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 border-t border-border/70">
              <div>
                <div className="text-text-subtle">Thiết bị</div>
                <div className="font-medium text-text flex items-center gap-1.5 mt-0.5 truncate" title={status?.deviceLabel}>
                  <Laptop className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span className="truncate">{status?.deviceLabel || '—'}</span>
                </div>
              </div>
              <div>
                <div className="text-text-subtle">Mã định danh thiết bị</div>
                <div className="font-mono text-[11px] text-text mt-0.5 truncate" title={status?.deviceId}>
                  {status?.deviceId ? `${status.deviceId.slice(0, 18)}…` : '—'} (v{status?.fingerprintVersion ?? 1})
                </div>
              </div>
              {status?.state === 'ACTIVE' && (
                <>
                  <div>
                    <div className="text-text-subtle">Hạn bản quyền</div>
                    <div className="font-medium text-text mt-0.5">
                      {formatDateTime(status.licenseExpiresAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-text-subtle">Hạn dùng ngoại tuyến</div>
                    <div className="font-medium text-text mt-0.5">
                      {formatDateTime(status.leaseExpiresAt)}
                    </div>
                  </div>
                </>
              )}
            </div>

            {status?.features && status.features.length > 0 && (
              <div className="pt-2 border-t border-border/70">
                <div className="text-[11px] text-text-subtle mb-1">Tính năng được cấp phép</div>
                <div className="flex flex-wrap gap-1.5">
                  {status.features.map((feat) => (
                    <span
                      key={feat}
                      className="px-2 py-0.5 text-[11px] font-mono rounded-[var(--radius-sm)] bg-surface border border-border text-text-muted"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Warnings */}
          {status?.clockRollbackDetected && (
            <div className="rounded-[var(--radius-md)] bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-xs text-danger">
              Phát hiện đồng hồ hệ thống bị điều chỉnh lùi. Hãy chỉnh lại giờ chính xác và bấm <strong>Đồng bộ ngay</strong>.
            </div>
          )}

          {status?.needsRefresh && status.state === 'ACTIVE' && (
            <div className="rounded-[var(--radius-md)] bg-warning/10 border border-warning/30 px-3.5 py-2.5 text-xs text-warning">
              Phiên bản quyền ngoại tuyến sắp tới hạn làm mới. Vui lòng kết nối mạng và đồng bộ để không gián đoạn quá trình xuất video.
            </div>
          )}

          {(errorMsg || (status?.lastMessage && status.state !== 'ACTIVE' && status.state !== 'DEV_UNRESTRICTED')) && (
            <div className="rounded-[var(--radius-md)] bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-xs text-danger">
              {errorMsg || status?.lastMessage}
            </div>
          )}

          {/* Activate form */}
          <form onSubmit={(e) => void handleActivate(e)} className="space-y-2.5">
            <label htmlFor="license-key-input" className="block text-xs font-semibold text-text">
              Nhập mã bản quyền (License Key)
            </label>
            <div className="flex gap-2">
              <input
                id="license-key-input"
                type="text"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                placeholder="CS-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-X"
                autoComplete="off"
                spellCheck={false}
                disabled={busyAction !== null}
                className="flex-1 h-9 px-3 text-xs font-mono bg-surface-subtle border border-border-strong rounded-[var(--radius-sm)] text-text placeholder:text-text-subtle focus:outline-none focus:border-primary"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                disabled={busyAction !== null || !licenseKey.trim()}
              >
                {busyAction === 'activate' ? 'Đang kích hoạt...' : 'Kích hoạt'}
              </Button>
            </div>
            {!status?.serverConfigured && (
              <p className="text-[11px] text-text-subtle leading-relaxed">
                Máy chủ bản quyền (<code className="font-mono">LICENSE_SERVER_URL</code>) chưa được cấu hình trong môi trường hiện tại. Chế độ nội bộ vẫn cho phép làm việc bình thường.
              </p>
            )}
          </form>

          {/* Actions footer */}
          <div className="pt-3 border-t border-border flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`} />}
                disabled={busyAction !== null || !status?.serverConfigured}
                onClick={() => void handleSync()}
              >
                Đồng bộ ngay
              </Button>
              {status?.state === 'ACTIVE' && (
                <Button
                  type="button"
                  variant={confirmDeactivate ? 'danger' : 'ghost'}
                  size="sm"
                  leftIcon={<Unplug className="w-3.5 h-3.5" />}
                  disabled={busyAction !== null}
                  onClick={() => void handleDeactivate()}
                >
                  {confirmDeactivate ? 'Xác nhận hủy thiết bị' : 'Hủy thiết bị'}
                </Button>
              )}
            </div>
            {!blocking && (
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Đóng
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
