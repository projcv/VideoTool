import {
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  Grid2x2,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DeterministicFrameRenderer } from '../../../render/frameRenderer';
import {
  buildReviewLogMarkdown,
  type ContactSheetReviewEntry,
} from '../../../shared/productionStandard';
import { DEFAULT_PROJECT_STYLE, type Project, type Timeline } from '../../../shared/schemas';
import { resolveProjectStyles } from '../../../styles';
import { Button, Dialog, Input, StatusPill } from '../../ui';

export interface ContactSheetDialogProps {
  open: boolean;
  onClose: () => void;
  project: Project;
  timeline: Timeline;
  onJumpToShot: (shotId: string) => void;
}

interface ShotThumb {
  shotId: string;
  title: string;
  dialogue: string;
  framing: string;
  timeRange: string;
  dataUrl: string;
}

function fmtSec(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function ContactSheetDialog({
  open,
  onClose,
  project,
  timeline,
  onJumpToShot,
}: ContactSheetDialogProps) {
  const [thumbs, setThumbs] = useState<ShotThumb[]>([]);
  const [rendering, setRendering] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [runNonce, setRunNonce] = useState(0);

  const [reviews, setReviews] = useState<Record<string, ContactSheetReviewEntry>>({});
  const [checklist, setChecklist] = useState({
    readableWithoutAudio: false,
    threeLayersClear: false,
    variedCompositions: false,
    scaleConsistent: false,
    lightingDistinct: false,
  });

  // Đồng bộ danh sách review theo shots hiện hành
  useEffect(() => {
    setReviews((prev) => {
      const next: Record<string, ContactSheetReviewEntry> = {};
      for (const shot of project.script.shots) {
        next[shot.id] = prev[shot.id] ?? { shotId: shot.id, status: 'pending', note: '' };
      }
      return next;
    });
  }, [project.script.shots]);

  // Render tất định toàn bộ khung đại diện của từng cảnh ở cỡ điện thoại (270×480)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const run = async () => {
      setRendering(true);
      setRenderError(null);
      setThumbs([]);
      const renderer = new DeterministicFrameRenderer();
      const thumbW = 270;
      const thumbH = 480;

      try {
        await renderer.init({ width: thumbW, height: thumbH });
        if (cancelled) {
          renderer.destroy();
          return;
        }
        const styleCfg = project.style ?? DEFAULT_PROJECT_STYLE;
        const resolved = resolveProjectStyles(project.script, styleCfg);
        const sceneQuality = styleCfg.sceneQuality ?? 'standard';
        const captured: ShotThumb[] = [];

        for (let i = 0; i < project.script.shots.length; i += 1) {
          if (cancelled) break;
          const shot = project.script.shots[i]!;
          const tShot = timeline.shots[i];
          const sampleMs = tShot
            ? Math.min(tShot.endMs - 40, tShot.startMs + Math.round(tShot.durationMs * 0.35))
            : 450;
          const frameIndex = Math.max(0, Math.round((sampleMs / 1000) * timeline.fps));

          setProgressText(`Đang dựng khung ${shot.id} (${i + 1}/${project.script.shots.length})...`);
          renderer.renderAtTime(sampleMs, timeline, project.script, project.characters, {
            showSafeArea: false,
            captionsEnabled: project.settings.captionsEnabled,
            captionStyle: project.settings.captionStyle,
            showShotCodeHud: true,
            seed: project.script.meta.seed,
            frameIndex,
            resolvedShotStyle: resolved.shots[i],
            sceneQuality,
          });

          const canvas = renderer.getCanvas();
          const dataUrl = canvas ? canvas.toDataURL('image/png') : '';
          captured.push({
            shotId: shot.id,
            title: shot.title || shot.backgroundId,
            dialogue: shot.lines[0]?.text ?? '',
            framing: `${shot.shotSize ?? (styleCfg.autoDirect ? 'auto' : 'wide')} · ${shot.cameraAngle ?? 'eye-level'} · ${shot.camera}`,
            timeRange: tShot ? `${fmtSec(tShot.startMs)}–${fmtSec(tShot.endMs)}` : '—',
            dataUrl,
          });
          // Nhường main thread 1 nhịp ngắn để giao diện cập nhật mượt mà
          await new Promise((r) => window.setTimeout(r, 12));
        }

        if (!cancelled) {
          setThumbs(captured);
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Không thể dựng Contact Sheet.');
        }
      } finally {
        renderer.destroy();
        if (!cancelled) {
          setRendering(false);
          setProgressText('');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [open, project, timeline, runNonce]);

  const stats = useMemo(() => {
    const entries = Object.values(reviews);
    const pass = entries.filter((e) => e.status === 'pass').length;
    const fix = entries.filter((e) => e.status === 'fix').length;
    const checkedGate = Object.values(checklist).filter(Boolean).length;
    return { total: project.script.shots.length, pass, fix, checkedGate };
  }, [reviews, checklist, project.script.shots.length]);

  const handleDownloadContactSheetPng = async () => {
    if (thumbs.length === 0) return;
    const cols = Math.min(4, Math.max(2, thumbs.length));
    const rows = Math.ceil(thumbs.length / cols);
    const cardW = 270;
    const cardH = 480;
    const footerH = 54;
    const gap = 18;
    const pad = 28;
    const headerH = 58;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = pad * 2 + cols * cardW + (cols - 1) * gap;
    outCanvas.height = pad * 2 + headerH + rows * (cardH + footerH) + (rows - 1) * gap;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(`CONTACT SHEET — ${project.name} (${thumbs.length} cảnh)`, pad, pad + 24);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillText(
      `Pass: ${stats.pass}/${stats.total} · Cần sửa: ${stats.fix} · Cổng E.6: ${stats.checkedGate}/5`,
      pad,
      pad + 46,
    );

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    for (let i = 0; i < thumbs.length; i += 1) {
      const th = thumbs[i]!;
      const rev = reviews[th.shotId];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cardW + gap);
      const y = pad + headerH + row * (cardH + footerH + gap);

      const img = await loadImg(th.dataUrl);
      ctx.drawImage(img, x, y, cardW, cardH);

      ctx.fillStyle = '#1E293B';
      ctx.fillRect(x, y + cardH, cardW, footerH);

      ctx.fillStyle =
        rev?.status === 'pass' ? '#22C55E' : rev?.status === 'fix' ? '#EF4444' : '#E2E8F0';
      ctx.font = '700 13px ui-monospace, monospace';
      const badge =
        rev?.status === 'pass' ? 'PASS' : rev?.status === 'fix' ? 'FIX' : 'CHƯA DUYỆT';
      ctx.fillText(`${th.shotId} (${th.timeRange}) · ${badge}`, x + 10, y + cardH + 20);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '400 11px system-ui, sans-serif';
      const lineSnippet = th.dialogue.length > 36 ? `${th.dialogue.slice(0, 35)}…` : th.dialogue;
      ctx.fillText(lineSnippet, x + 10, y + cardH + 40);
    }

    const url = outCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `contact-sheet-${project.id}.png`;
    a.click();
  };

  const handleDownloadReviewLog = () => {
    const entries = project.script.shots.map(
      (s) => reviews[s.id] ?? { shotId: s.id, status: 'pending' as const, note: '' },
    );
    const md = buildReviewLogMarkdown({
      project,
      timeline,
      entries,
      checklist,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `review-log-${project.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const checklistRows: Array<{ key: keyof typeof checklist; label: string }> = [
    {
      key: 'readableWithoutAudio',
      label: 'Nhận ra địa điểm, hành động chính, vật thể quan trọng, phản ứng nhân vật không cần lời dẫn.',
    },
    { key: 'threeLayersClear', label: 'Tiền cảnh / trung cảnh / hậu cảnh tách bạch rõ chiều sâu.' },
    {
      key: 'variedCompositions',
      label: 'Các nhịp liên tiếp đổi bố cục thật sự (không chỉ dịch nhẹ X/Y hay giữ nguyên góc máy).',
    },
    { key: 'scaleConsistent', label: 'Tỷ lệ nhân vật–nhà–cây–cửa hợp lý; đường chân trời nhất quán.' },
    { key: 'lightingDistinct', label: 'Bảng màu và ánh sáng mang bản sắc riêng cho câu chuyện này.' },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title="Kiểm tra Contact Sheet trước khi render (Chuẩn E.6)"
      description="Duyệt nhanh toàn bộ khung hình từng cảnh ở cỡ điện thoại theo bộ kỹ năng cartoon-studio-production trước khi xuất MP4 đầy đủ."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2">
            <StatusPill tone={stats.fix > 0 ? 'danger' : stats.pass === stats.total && stats.total > 0 ? 'success' : 'info'}>
              Pass {stats.pass}/{stats.total} · Cần sửa {stats.fix}
            </StatusPill>
            <StatusPill tone={stats.checkedGate === 5 ? 'success' : 'neutral'}>
              Cổng E.6: {stats.checkedGate}/5
            </StatusPill>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              disabled={rendering}
              onClick={() => setRunNonce((n) => n + 1)}
            >
              Dựng lại
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ClipboardList className="w-3.5 h-3.5" />}
              onClick={handleDownloadReviewLog}
            >
              Tải review-log.md
            </Button>
            <Button
              variant="soft"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              disabled={rendering || thumbs.length === 0}
              onClick={() => void handleDownloadContactSheetPng()}
            >
              Tải ảnh PNG
            </Button>
            <Button variant="primary" size="sm" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Danh sách kiểm tra Contact Sheet E.6 */}
        <div className="p-3.5 rounded-[var(--radius-md)] border border-border bg-surface-subtle/60 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-text">
            <Grid2x2 className="w-4 h-4 text-primary" />
            <span>5 tiêu chí bắt buộc trước khi render đầy đủ (Phụ lục E.6)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {checklistRows.map((row) => (
              <label
                key={row.key}
                className="flex items-start gap-2 text-xs text-text-muted cursor-pointer hover:text-text select-none"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 rounded border-border-strong accent-primary"
                  checked={checklist[row.key]}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, [row.key]: e.target.checked }))
                  }
                />
                <span>{row.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Trạng thái dựng hoặc lỗi */}
        {rendering && (
          <div className="flex items-center justify-center gap-2.5 py-10 text-xs text-text-muted">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>{progressText || 'Đang dựng khung hình các cảnh...'}</span>
          </div>
        )}

        {renderError && (
          <div className="p-3 rounded-[var(--radius-md)] bg-danger-soft border border-danger/30 text-xs text-danger">
            {renderError}
          </div>
        )}

        {/* Lưới Contact Sheet từng cảnh */}
        {!rendering && thumbs.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {thumbs.map((th) => {
              const rev = reviews[th.shotId] ?? { shotId: th.shotId, status: 'pending', note: '' };
              const borderClass =
                rev.status === 'pass'
                  ? 'border-success/50'
                  : rev.status === 'fix'
                    ? 'border-danger/60'
                    : 'border-border';

              return (
                <div
                  key={th.shotId}
                  className={`rounded-[var(--radius-md)] border ${borderClass} bg-surface overflow-hidden flex flex-col`}
                >
                  <div className="relative aspect-[9/16] bg-surface-subtle overflow-hidden">
                    <img
                      src={th.dataUrl}
                      alt={`Khung hình ${th.shotId}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white font-mono text-[10px] font-semibold">
                      {th.shotId} · {th.timeRange}
                    </div>
                  </div>

                  <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-text truncate" title={th.title}>
                        {th.title}
                      </div>
                      <div className="text-[10px] font-mono text-text-muted truncate" title={th.framing}>
                        {th.framing}
                      </div>
                      <p className="text-[11px] text-text-muted line-clamp-2 leading-snug">
                        {th.dialogue || '—'}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-border">
                      <div className="flex items-center gap-1">
                        <Button
                          variant={rev.status === 'pass' ? 'primary' : 'secondary'}
                          size="sm"
                          className="flex-1 !px-2 !py-1 !min-h-[28px] !text-[11px]"
                          leftIcon={<CheckCircle2 className="w-3 h-3" />}
                          onClick={() =>
                            setReviews((prev) => ({
                              ...prev,
                              [th.shotId]: { ...rev, status: 'pass' },
                            }))
                          }
                        >
                          Pass
                        </Button>
                        <Button
                          variant={rev.status === 'fix' ? 'danger' : 'secondary'}
                          size="sm"
                          className="flex-1 !px-2 !py-1 !min-h-[28px] !text-[11px]"
                          leftIcon={<XCircle className="w-3 h-3" />}
                          onClick={() =>
                            setReviews((prev) => ({
                              ...prev,
                              [th.shotId]: { ...rev, status: 'fix' },
                            }))
                          }
                        >
                          Fix
                        </Button>
                        <button
                          type="button"
                          title="Mở cảnh này trong tab Kịch bản"
                          onClick={() => {
                            onClose();
                            onJumpToShot(th.shotId);
                          }}
                          className="p-1.5 rounded-[var(--radius-sm)] border border-border text-text-muted hover:text-primary hover:border-primary/40 transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                      <Input
                        value={rev.note}
                        onChange={(e) =>
                          setReviews((prev) => ({
                            ...prev,
                            [th.shotId]: { ...rev, note: e.target.value },
                          }))
                        }
                        placeholder="Ghi chú sửa (nếu có)..."
                        className="!text-[11px] !py-1 !px-2 !min-h-[28px]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
