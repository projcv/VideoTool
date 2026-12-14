import { Button, Dialog, Kbd } from '../ui';

const SHORTCUT_GROUPS = [
  {
    title: 'Toàn ứng dụng',
    items: [
      { keys: ['?'], desc: 'Mở hoặc đóng bảng phím tắt này' },
      { keys: ['Ctrl', 'S'], desc: 'Lưu ngay dự án hiện tại' },
      { keys: ['Esc'], desc: 'Đóng hộp thoại, ngăn kéo hoặc bảng đang mở' },
    ],
  },
  {
    title: 'Kịch bản & Nhân vật',
    items: [
      { keys: ['Ctrl', 'Z'], desc: 'Hoàn tác thao tác chỉnh sửa gần nhất' },
      { keys: ['Ctrl', 'Shift', 'Z'], desc: 'Làm lại thao tác vừa hoàn tác' },
    ],
  },
  {
    title: 'Xem trước (9:16)',
    items: [
      { keys: ['Space'], desc: 'Phát hoặc tạm dừng video xem trước' },
      { keys: ['←', '→'], desc: 'Lùi / tiến từng khung hình (giữ Shift để nhảy 1 giây)' },
      { keys: ['[', ']'], desc: 'Nhảy về cảnh trước / cảnh kế tiếp' },
    ],
  },
] as const;

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Phím tắt nhanh"
      description="Thao tác nhanh bằng bàn phím khi soạn kịch bản, tùy chỉnh nhân vật và kiểm tra khung hình."
      size="md"
      footer={
        <Button variant="primary" onClick={onClose}>
          Đã hiểu
        </Button>
      }
    >
      <div className="space-y-5">
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.title} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{group.title}</h3>
            <div className="divide-y divide-border rounded-[var(--radius-md)] border border-border bg-surface-subtle/40">
              {group.items.map((item) => (
                <div key={item.desc} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <span className="text-text">{item.desc}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
