import { ArrowLeft, Bell, FolderOpen, Monitor, Moon, Play, Plus, Sparkles, Sun, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTheme, type ThemeMode } from '../../lib/theme';
import {
  Accordion,
  BottomSheet,
  Button,
  Card,
  ColorSwatchPicker,
  ConfirmDialog,
  Dialog,
  Drawer,
  EmptyState,
  FileDropzone,
  FormField,
  IconButton,
  Input,
  Kbd,
  Progress,
  SegmentedControl,
  Select,
  Skeleton,
  Slider,
  StatusPill,
  Stepper,
  Switch,
  Tabs,
  Textarea,
  Toast,
  Tooltip,
} from '../../ui';

export function UiKitPage({ onExit }: { onExit: () => void }) {
  const { mode, setMode } = useTheme();
  const [switchVal, setSwitchVal] = useState(true);
  const [sliderVal, setSliderVal] = useState(65);
  const [segVal, setSegVal] = useState<'a' | 'b' | 'c'>('a');
  const [tabVal, setTabVal] = useState<'form' | 'json'>('form');
  const [colorVal, setColorVal] = useState('#2563EB');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dropFileName, setDropFileName] = useState<string | null>(null);

  return (
    <div className="min-h-dvh bg-canvas text-text pb-16">
      <header className="sticky top-0 z-30 bg-surface border-b border-border px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />} onClick={onExit}>
            Quay lại Studio
          </Button>
          <span className="text-sm font-semibold truncate">Cartoon Studio — UI Kit (26 Component)</span>
        </div>
        <SegmentedControl<ThemeMode>
          ariaLabel="Chọn chế độ sáng tối"
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'light', label: 'Sáng', icon: <Sun className="w-3.5 h-3.5" /> },
            { value: 'dark', label: 'Tối', icon: <Moon className="w-3.5 h-3.5" /> },
            { value: 'system', label: 'Hệ thống', icon: <Monitor className="w-3.5 h-3.5" /> },
          ]}
        />
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <Card title="1. Nút hành động (Button & IconButton)" subtitle="Đủ biến thể, kích thước và trạng thái disabled / loading">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary" leftIcon={<Play className="w-4 h-4" />}>
              Chạy trọn quy trình
            </Button>
            <Button variant="secondary" leftIcon={<Plus className="w-4 h-4" />}>
              Thêm cảnh
            </Button>
            <Button variant="soft" leftIcon={<Sparkles className="w-4 h-4" />}>
              Chọn mẫu nhanh
            </Button>
            <Button variant="ghost">Hủy bỏ</Button>
            <Button variant="danger" leftIcon={<Trash2 className="w-4 h-4" />}>
              Xóa nhân vật
            </Button>
            <Button variant="primary" loading>
              Đang tổng hợp
            </Button>
            <Button variant="secondary" disabled>
              Không khả dụng
            </Button>
            <Tooltip content="Mở thông báo">
              <IconButton label="Thông báo" variant="secondary" icon={<Bell className="w-4 h-4" />} />
            </Tooltip>
          </div>
        </Card>

        <Card title="2. Nhập liệu & FormField" subtitle="Input, Textarea, Select, Switch, Slider, ColorSwatchPicker, FileDropzone">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FormField label="Chủ đề video" required hint="Gợi ý: 1 câu hỏi hoặc vấn đề đời sống cụ thể.">
              {({ id, describedBy, invalid }) => (
                <Input id={id} aria-describedby={describedBy} invalid={invalid} defaultValue="Lương 10 triệu có mua được nhà không?" />
              )}
            </FormField>

            <FormField label="Trường có lỗi (ví dụ)" error="Không thể dùng mã này vì bị trùng với nhân vật khác. Hãy chọn mã khác.">
              {({ id, describedBy, invalid }) => (
                <Input id={id} aria-describedby={describedBy} invalid={invalid} defaultValue="minh-nv" />
              )}
            </FormField>

            <FormField label="Phong cách hình ảnh">
              {({ id }) => (
                <Select
                  id={id}
                  options={[
                    { value: 'classic', label: 'Cổ điển (Classic)' },
                    { value: 'paper-cut', label: 'Giấy cắt thủ công (Paper-Cut)' },
                    { value: 'diagram-math', label: 'Bảng kỹ thuật (Diagram Math)' },
                  ]}
                />
              )}
            </FormField>

            <FormField label="Ghi chú đạo diễn">
              {({ id }) => <Textarea id={id} rows={2} placeholder="Ví dụ: Nhịp kể chuyện nhanh, gần gũi, dễ hiểu..." />}
            </FormField>

            <div className="space-y-4">
              <Switch
                checked={switchVal}
                onChange={setSwitchVal}
                label="Nhúng phụ đề Karaoke tiếng Việt"
                description="Tự động căn mốc từng từ trong vùng an toàn 9:16."
              />
              <Slider
                label="Cường độ hiệu ứng phong cách"
                min={0}
                max={100}
                value={sliderVal}
                onChange={setSliderVal}
                valueLabel={`${sliderVal}%`}
              />
            </div>

            <ColorSwatchPicker label="Màu áo nhân vật" value={colorVal} onChange={setColorVal} />
          </div>

          <div className="mt-5">
            <FileDropzone
              title={dropFileName ? `Đã chọn tệp: ${dropFileName}` : 'Kéo-thả file kịch bản .json vào đây hoặc bấm để chọn'}
              hint="Hỗ trợ Script JSON v3.1 và v3.2 (tối đa 30 cảnh)"
              onFileSelected={(file) => setDropFileName(file.name)}
            />
          </div>
        </Card>

        <Card title="3. Điều hướng, Stepper & Accordion">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <SegmentedControl
                ariaLabel="Chất lượng xem trước"
                value={segVal}
                onChange={setSegVal}
                options={[
                  { value: 'a', label: '50% (Nhanh)' },
                  { value: 'b', label: '100% (Full HD)' },
                  { value: 'c', label: 'So sánh A/B' },
                ]}
              />
              <div className="flex items-center gap-1.5 text-xs text-text-muted">
                <span>Phím tắt:</span>
                <Kbd>Space</Kbd>
                <Kbd>←</Kbd>
                <Kbd>→</Kbd>
                <Kbd>?</Kbd>
              </div>
            </div>

            <Tabs
              activeId={tabVal}
              onChange={setTabVal}
              items={[
                { id: 'form', label: 'Biểu mẫu trực quan', badge: 7 },
                { id: 'json', label: 'JSON nâng cao' },
              ]}
            />

            <Stepper
              orientation="horizontal"
              steps={[
                { id: '1', label: 'Kiểm tra', detail: '7 cảnh hợp lệ', status: 'done' },
                { id: '2', label: 'Giọng đọc', detail: '8/14 câu', status: 'running' },
                { id: '3', label: 'Timeline', detail: 'Chờ WAV', status: 'pending' },
                { id: '4', label: 'Render', detail: 'Chờ', status: 'pending' },
                { id: '5', label: 'QA', detail: 'Lỗi mẫu', status: 'error' },
              ]}
            />

            <Accordion title="Tùy chọn nâng cao (FPS, CRF, Loudness)" subtitle="Ẩn mặc định để giao diện tinh gọn">
              <p className="text-xs text-text-muted">Nội dung tùy chọn kỹ thuật chỉ mở khi người dùng cần tinh chỉnh sâu.</p>
            </Accordion>
          </div>
        </Card>

        <Card title="4. Phản hồi, Huy hiệu, Tiến độ, Skeleton & Lớp phủ">
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="neutral" dot>Chưa làm</StatusPill>
              <StatusPill tone="warning" dot>Cần chú ý</StatusPill>
              <StatusPill tone="success" dot>Hoàn tất</StatusPill>
              <StatusPill tone="danger" dot>Lỗi chặn</StatusPill>
              <StatusPill tone="info" dot>Thông tin</StatusPill>
              <StatusPill tone="primary" dot>Đang chạy</StatusPill>
            </div>

            <Progress value={64} label="Đang kết xuất khung hình 1080×1920" detail="1229 / 1920f" etaSeconds={24} />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5 p-3.5 rounded-[var(--radius-md)] border border-border">
                <p className="text-xs font-semibold text-text-muted">Skeleton tải dữ liệu</p>
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
              <Toast
                item={{ id: 'demo', tone: 'success', message: 'Đã lưu dự án và cập nhật 14 tệp giọng đọc WAV.' }}
                onDismiss={() => {}}
              />
            </div>

            <EmptyState
              icon={<FolderOpen className="w-5 h-5" />}
              title="Chưa có cảnh nào trong kịch bản"
              description="Nạp file JSON từ AI hoặc dùng dự án mẫu để bắt đầu ngay."
              action={<Button variant="primary">Thêm cảnh đầu tiên</Button>}
            />

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setDialogOpen(true)}>Mở Dialog</Button>
              <Button variant="secondary" onClick={() => setDrawerOpen(true)}>Mở Drawer</Button>
              <Button variant="secondary" onClick={() => setSheetOpen(true)}>Mở BottomSheet</Button>
              <Button variant="danger" onClick={() => setConfirmOpen(true)}>Mở ConfirmDialog</Button>
            </div>
          </div>
        </Card>
      </main>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Hộp thoại chuẩn (Dialog)"
        description="Tự chuyển thành BottomSheet trên điện thoại, bẫy focus và đóng bằng phím Esc."
        footer={<Button variant="primary" onClick={() => setDialogOpen(false)}>Đã hiểu</Button>}
      >
        <p className="text-sm text-text-muted">Thử bấm Tab để kiểm tra bẫy focus hoặc Esc để đóng hộp thoại.</p>
      </Dialog>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Ngăn kéo bên (Drawer)">
        <p className="text-sm text-text-muted">Dùng cho danh sách cảnh hoặc bảng thuộc tính trên máy tính bảng.</p>
      </Drawer>

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Bảng trượt đáy (BottomSheet)">
        <p className="text-sm text-text-muted">Tối ưu thao tác một tay trên màn hình cảm ứng điện thoại.</p>
      </BottomSheet>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
        title="Xóa cảnh SH002?"
        description="Cảnh này và 2 câu thoại bên trong sẽ bị xóa khỏi kịch bản. Bạn vẫn có thể Hoàn tác bằng Ctrl+Z."
        confirmLabel="Xóa cảnh"
      />
    </div>
  );
}
