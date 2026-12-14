import { CheckCircle2, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import type { Claim } from '../../../shared/schemas';
import { Button, Dialog, FormField, IconButton, Input, StatusPill, Switch } from '../../ui';

export interface ClaimsDialogProps {
  open: boolean;
  onClose: () => void;
  claims: readonly Claim[];
  onChangeClaims: (next: Claim[]) => void;
}

export function ClaimsDialog({ open, onClose, claims, onChangeClaims }: ClaimsDialogProps) {
  const unverifiedCount = claims.filter((c) => !c.verified).length;

  const addClaim = () => {
    onChangeClaims([
      ...claims,
      {
        text: 'Nhập khẳng định số liệu hoặc thông tin cần kiểm chứng...',
        source: '',
        verified: false,
      },
    ]);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Kiểm duyệt khẳng định sự thật (claims)"
      description="Đánh dấu xác minh nguồn cho các số liệu, tỷ lệ hoặc dữ kiện khoa học trước khi xuất bản video."
      footer={
        <>
          <Button variant="soft" leftIcon={<Plus className="w-4 h-4" />} onClick={addClaim}>
            Thêm khẳng định
          </Button>
          <Button variant="primary" onClick={onClose}>
            Xong
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-text-muted">Tổng cộng {claims.length} mục kiểm chứng</span>
          <StatusPill tone={unverifiedCount > 0 ? 'warning' : 'success'} dot>
            {unverifiedCount > 0 ? `Còn ${unverifiedCount} mục chưa xác minh` : 'Đã xác minh đầy đủ'}
          </StatusPill>
        </div>

        {claims.length === 0 ? (
          <div className="p-6 text-center rounded-[var(--radius-md)] border border-dashed border-border-strong text-xs text-text-muted space-y-2">
            <ShieldAlert className="w-5 h-5 mx-auto text-text-subtle" />
            <p>Kịch bản hiện chưa khai báo mục số liệu nào cần kiểm chứng.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {claims.map((claim, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusPill
                      tone={claim.verified ? 'success' : 'warning'}
                      icon={claim.verified ? <CheckCircle2 className="w-3 h-3" /> : undefined}
                    >
                      Mục #{idx + 1}
                    </StatusPill>
                    <Switch
                      checked={claim.verified}
                      onChange={(checked) =>
                        onChangeClaims(claims.map((c, i) => (i === idx ? { ...c, verified: checked } : c)))
                      }
                      label={claim.verified ? 'Đã xác minh nguồn' : 'Chưa xác minh'}
                    />
                  </div>
                  <IconButton
                    label="Xóa khẳng định"
                    size="sm"
                    className="text-danger"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => onChangeClaims(claims.filter((_, i) => i !== idx))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <FormField label="Nội dung khẳng định">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={claim.text}
                        onChange={(e) =>
                          onChangeClaims(claims.map((c, i) => (i === idx ? { ...c, text: e.target.value } : c)))
                        }
                      />
                    )}
                  </FormField>
                  <FormField label="Nguồn kiểm chứng">
                    {({ id }) => (
                      <Input
                        id={id}
                        value={claim.source ?? ''}
                        placeholder="Ví dụ: Tổng cục Thống kê 2025..."
                        onChange={(e) =>
                          onChangeClaims(claims.map((c, i) => (i === idx ? { ...c, source: e.target.value } : c)))
                        }
                      />
                    )}
                  </FormField>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
