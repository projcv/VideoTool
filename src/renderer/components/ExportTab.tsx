import {
  CheckCircle2,
  Download,
  FileText,
  Film,
  Gauge,
  ShieldCheck,
  Square,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CAPTION_STYLE_LABELS, MUSIC_MANIFEST } from '../../shared/assets';
import {
  CaptionStyleSchema,
  DEFAULT_PROJECT_STYLE,
  type Project,
  type QaReport,
  type Timeline,
} from '../../shared/schemas';
import { formatTimecode } from '../../shared/timeline';
import { buildExtendedQaChecks, resolveProjectStyles } from '../../styles';
import type { SystemCapabilities } from '../services/apiClient';
import {
  runClassicGoldenFramesInBrowser,
  runLookPerformanceBenchmark,
  verifyDeterminismOnProject,
  type ClassicGoldenRunReport,
  type ExportProgress,
  type ExportResult,
  type LookBenchmarkReport,
} from '../services/exporter';
import type { GoldenWebGlBaseline } from '../../shared/goldenFixtures';

const GOLDEN_BASELINE_STORAGE_KEY = 'cartoon-studio-classic-golden-v1';

interface ExportTabProps {
  project: Project;
  timeline: Timeline;
  capabilities: SystemCapabilities | null;
  exporting: boolean;
  exportProgress: ExportProgress | null;
  exportResult: ExportResult | null;
  exportError: string | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartExport: () => Promise<void>;
  onCancelExport: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportTab({
  project,
  timeline,
  capabilities,
  exporting,
  exportProgress,
  exportResult,
  exportError,
  onUpdateProject,
  onStartExport,
  onCancelExport,
}: ExportTabProps) {
  const [testingDet, setTestingDet] = useState(false);
  const [detReport, setDetReport] = useState<{
    passed: boolean;
    samples: Array<{ frame: number; hashA: string; hashB: string; match: boolean }>;
  } | null>(null);
  const [testingGolden, setTestingGolden] = useState(false);
  const [goldenReport, setGoldenReport] = useState<ClassicGoldenRunReport | null>(null);
  const [testingPerf, setTestingPerf] = useState(false);
  const [perfReport, setPerfReport] = useState<LookBenchmarkReport | null>(null);

  const runDetCheck = async () => {
    setTestingDet(true);
    try {
      const res = await verifyDeterminismOnProject(project, timeline);
      setDetReport(res);
    } finally {
      setTestingDet(false);
    }
  };

  const runGoldenCheck = async (overwriteBaseline: boolean) => {
    setTestingGolden(true);
    try {
      let saved: GoldenWebGlBaseline | null = null;
      if (!overwriteBaseline) {
        try {
          const raw = window.localStorage.getItem(GOLDEN_BASELINE_STORAGE_KEY);
          if (raw) saved = JSON.parse(raw) as GoldenWebGlBaseline;
        } catch {
          saved = null;
        }
      }
      const res = await runClassicGoldenFramesInBrowser(saved);
      if (!saved || overwriteBaseline) {
        try {
          window.localStorage.setItem(GOLDEN_BASELINE_STORAGE_KEY, JSON.stringify(res.baseline));
        } catch {
          // Bỏ qua nếu bộ nhớ trình duyệt bị hạn chế
        }
      }
      setGoldenReport(res);
    } finally {
      setTestingGolden(false);
    }
  };

  const runPerfCheck = async () => {
    setTestingPerf(true);
    try {
      const res = await runLookPerformanceBenchmark(project, timeline, 36);
      setPerfReport(res);
    } finally {
      setTestingPerf(false);
    }
  };

  const qa: QaReport | null = exportResult?.qaReport ?? null;
  const preExportChecks = useMemo(() => {
    const resolved = resolveProjectStyles(project.script, project.style ?? DEFAULT_PROJECT_STYLE);
    const extended = buildExtendedQaChecks(project.script, timeline, resolved);
    return [
      {
        id: 'duration-pre',
        label: 'Thời lượng tối thiểu 60 giây',
        passed: timeline.totalDurationMs >= 60000,
        actual: `${(timeline.totalDurationMs / 1000).toFixed(1)}s`,
        expected: '≥ 60.0s',
      },
      ...extended,
    ];
  }, [project.script, project.style, timeline]);
  const allPreExportPassed = preExportChecks.every((c) => c.passed);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Cột trái: Thiết lập xuất video, âm thanh và phụ đề */}
      <div className="lg:col-span-5 space-y-5 min-w-0">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F1F5F9]">Cấu hình xuất video</h2>
            <span className="text-xs font-mono text-[#94A3B8]">
              {capabilities?.ffmpegAvailable ? 'Sẵn sàng xuất MP4' : 'Chế độ trình duyệt'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Chế độ độ phân giải & tốc độ khung hình</label>
              <select
                value={project.settings.exportPreset}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      exportPreset: e.target.value as 'final-1080p' | 'draft-540p',
                    },
                  }))
                }
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                <option value="final-1080p">Bản chuẩn xuất bản — 1080×1920 · 30 fps</option>
                <option value="draft-540p">Bản nháp kiểm tra nhanh — 540×960 · 15 fps</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[#94A3B8] mb-1.5">Bộ mã hóa video</label>
                <select
                  value={project.settings.encoder}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      settings: {
                        ...p.settings,
                        encoder: e.target.value as Project['settings']['encoder'],
                      },
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9] font-mono"
                >
                  <option value="libx264">libx264 (Mặc định)</option>
                  <option value="h264_nvenc">NVENC (NVIDIA GPU)</option>
                  <option value="h264_videotoolbox">VideoToolbox (macOS)</option>
                  <option value="h264_qsv">QuickSync (Intel)</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[#94A3B8]">Chất lượng CRF</span>
                  <span className="font-mono tabular-nums text-[#F1F5F9]">{project.settings.crf}</span>
                </div>
                <div className="h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded flex items-center">
                  <input
                    type="range"
                    min={15}
                    max={28}
                    value={project.settings.crf}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        settings: { ...p.settings, crf: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-[#3B82F6]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[#232B3D] space-y-3 text-xs">
            <h3 className="font-semibold text-[#E2E8F0]">Âm thanh, Nhạc nền & Chuẩn hóa độ lớn</h3>
            <div>
              <label className="block text-[#94A3B8] mb-1.5">Nhạc nền (tự giảm âm khi có lời thoại)</label>
              <select
                value={project.settings.musicId}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, musicId: e.target.value },
                  }))
                }
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {MUSIC_MANIFEST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.license})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[#94A3B8]">Âm lượng nhạc</span>
                  <span className="font-mono tabular-nums text-[#F1F5F9]">
                    {Math.round(project.settings.musicVolume * 100)}%
                  </span>
                </div>
                <div className="h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded flex items-center">
                  <input
                    type="range"
                    min={0}
                    max={0.6}
                    step={0.02}
                    value={project.settings.musicVolume}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        settings: { ...p.settings, musicVolume: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-[#3B82F6]"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[#94A3B8]">Chuẩn độ lớn</span>
                  <span className="font-mono tabular-nums text-[#F1F5F9]">
                    {project.settings.loudnessTargetLufs} LUFS
                  </span>
                </div>
                <div className="h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded flex items-center">
                  <input
                    type="range"
                    min={-20}
                    max={-10}
                    step={1}
                    value={project.settings.loudnessTargetLufs}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        settings: { ...p.settings, loudnessTargetLufs: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-[#3B82F6]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[#232B3D] space-y-3 text-xs">
            <h3 className="font-semibold text-[#E2E8F0]">Phụ đề nhúng & Tệp .SRT</h3>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#CBD5E1]">Nhúng phụ đề tiếng Việt vào khung hình</span>
              <input
                type="checkbox"
                checked={project.settings.captionsEnabled}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, captionsEnabled: e.target.checked },
                  }))
                }
                className="accent-[#3B82F6] w-4 h-4 shrink-0"
              />
            </label>

            <div>
              <label className="block text-[#94A3B8] mb-1.5">Kiểu hiển thị phụ đề</label>
              <select
                value={project.settings.captionStyle}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      captionStyle: e.target.value as Project['settings']['captionStyle'],
                    },
                  }))
                }
                className="w-full h-9 px-3 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                {CaptionStyleSchema.options.map((cs) => (
                  <option key={cs} value={cs}>
                    {CAPTION_STYLE_LABELS[cs]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Công cụ kiểm chứng tất định (Golden-frame hash) */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Kiểm chứng kết xuất tất định</h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Vẽ 4 khung hình mẫu 2 lần độc lập và đối chiếu mã băm RGBA.
              </p>
            </div>
            <button
              type="button"
              onClick={runDetCheck}
              disabled={testingDet || exporting}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#F1F5F9] border border-[#334155] rounded-md whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
              {testingDet ? 'Đang đối chiếu...' : 'Chạy kiểm chứng'}
            </button>
          </div>

          {detReport && (
            <div className="p-3 bg-[#0F131C] border border-[#232B3D] rounded text-xs space-y-2">
              <div className={detReport.passed ? 'text-[#4ADE80] font-medium' : 'text-[#F87171] font-medium'}>
                {detReport.passed
                  ? 'Đạt 100% — Hai lần kết xuất cho ra mã băm điểm ảnh giống hệt nhau.'
                  : 'Phát hiện sai khác giữa hai lần kết xuất.'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                {detReport.samples.map((s) => (
                  <div key={s.frame} className="flex items-center justify-between gap-2 bg-[#151A26] px-2.5 py-1.5 rounded">
                    <span className="shrink-0">F{s.frame}</span>
                    <span className={`truncate ${s.match ? 'text-[#4ADE80]' : 'text-[#F87171]'}`}>
                      {s.hashA} = {s.hashB}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bộ khung hình vàng classic (lớp phụ WebGL: lưu GPU/driver + so sai số pixel) */}
          <div className="pt-3 border-t border-[#232B3D] space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#E2E8F0]">Golden Frames (`classic` · 3 kịch bản v3.1)</div>
                <p className="text-[11px] text-[#94A3B8]">
                  Lưu mã băm kèm tên GPU/driver; nếu lệch hash sẽ so pixel theo ngưỡng sai số nhỏ.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => runGoldenCheck(false)}
                  disabled={testingGolden || exporting}
                  className="h-8 px-2.5 text-[11px] font-medium bg-[#1E293B] hover:bg-[#273549] text-[#F1F5F9] border border-[#334155] rounded whitespace-nowrap"
                >
                  {testingGolden ? 'Đang chạy...' : 'Đối chiếu Golden'}
                </button>
                <button
                  type="button"
                  onClick={() => runGoldenCheck(true)}
                  disabled={testingGolden || exporting}
                  className="h-8 px-2.5 text-[11px] font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#94A3B8] hover:text-[#F1F5F9] border border-[#2B354B] rounded whitespace-nowrap"
                >
                  Lưu mốc mới
                </button>
              </div>
            </div>

            {goldenReport && (
              <div className="p-2.5 bg-[#0F131C] border border-[#232B3D] rounded text-[11px] space-y-1.5">
                <div className={goldenReport.passed ? 'text-[#4ADE80] font-medium' : 'text-[#F87171] font-medium'}>
                  {goldenReport.passed
                    ? `Đạt (${goldenReport.items.length}/${goldenReport.items.length} khung hình classic ổn định)`
                    : 'Phát hiện lệch điểm ảnh vượt ngưỡng cho phép!'}
                </div>
                <div className="text-[#94A3B8] font-mono truncate" title={goldenReport.gpuLabel}>
                  GPU: {goldenReport.gpuLabel}
                </div>
                {goldenReport.gpuChanged && (
                  <div className="text-[#FBBF24]">
                    Lưu ý: GPU/driver khác mốc cũ ({goldenReport.baselineGpuLabel}) — đã áp dụng so sánh sai số pixel.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Đo hiệu năng & kiểm chứng tất định các Look Tầng 1 trên GPU thật */}
          <div className="pt-3 border-t border-[#232B3D] space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#E2E8F0]">
                  Đo hiệu năng 6 Look (540×960 · ≥ 24 fps, T1–2 ≤ 1.5x, T3 ≤ 2.5x)
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  Đo tốc độ vẽ & kiểm tra băm tất định cho classic, paper-cut, diagram-math, riso, painted-depth và crosshatch.
                </p>
              </div>
              <button
                type="button"
                onClick={runPerfCheck}
                disabled={testingPerf || exporting}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium bg-[#1E293B] hover:bg-[#273549] text-[#F1F5F9] border border-[#334155] rounded whitespace-nowrap shrink-0"
              >
                <Gauge className="w-3.5 h-3.5 text-[#38BDF8]" />
                {testingPerf ? 'Đang đo...' : 'Đo hiệu năng Look'}
              </button>
            </div>

            {perfReport && (
              <div className="p-2.5 bg-[#0F131C] border border-[#232B3D] rounded text-[11px] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={
                      perfReport.allWithinBudget && perfReport.allDeterministic
                        ? 'text-[#4ADE80] font-medium'
                        : 'text-[#FBBF24] font-medium'
                    }
                  >
                    {perfReport.allWithinBudget && perfReport.allDeterministic
                      ? 'Đạt ngân sách hiệu năng & tất định 100%'
                      : 'Hoàn tất đo — có hạng mục vượt ngưỡng mục tiêu'}
                  </span>
                  <span className="font-mono text-[#94A3B8] tabular-nums">
                    {perfReport.resolution} · {perfReport.framesTested}f/look
                  </span>
                </div>
                <div className="text-[#94A3B8] font-mono truncate" title={perfReport.gpuLabel}>
                  GPU: {perfReport.gpuLabel}
                </div>
                <div className="divide-y divide-[#232B3D] border border-[#232B3D] rounded bg-[#151A26]">
                  {perfReport.items.map((item) => (
                    <div
                      key={item.lookId}
                      className="px-2.5 py-1.5 flex items-center justify-between gap-2 font-mono tabular-nums"
                    >
                      <span className="text-[#E2E8F0] truncate">
                        {item.lookId} <span className="text-[#64748B]">(T{item.tier})</span>
                      </span>
                      <span className="text-right whitespace-nowrap">
                        <span className={item.previewFps >= 24 ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                          {item.previewFps.toFixed(0)} fps
                        </span>
                        <span className="text-[#64748B]"> · </span>
                        <span className={item.withinBudget ? 'text-[#CBD5E1]' : 'text-[#FBBF24]'}>
                          {item.ratioVsClassic.toFixed(2)}x
                        </span>
                        <span className="text-[#64748B]"> · </span>
                        <span className={item.deterministicMatch ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                          {item.deterministicMatch ? item.sampleHash : 'LỆCH'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cột phải: Tiến trình xuất & Báo cáo QA */}
      <div className="lg:col-span-7 space-y-5 min-w-0">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-[#F1F5F9]">Xuất tệp video hoàn chỉnh</h2>
              <p className="text-xs text-[#94A3B8] mt-1 font-mono tabular-nums break-words">
                Thời lượng: {formatTimecode(timeline.totalDurationMs)} · {timeline.shots.length} cảnh ·{' '}
                {project.settings.exportPreset === 'draft-540p'
                  ? `540×960 @ 15fps (${Math.round((timeline.totalDurationMs * 15) / 1000)} khung)`
                  : `1080×1920 @ 30fps (${timeline.totalFrames} khung)`}
              </p>
            </div>

            {exporting ? (
              <button
                type="button"
                onClick={onCancelExport}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-md whitespace-nowrap shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
                Hủy xuất
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartExport}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md whitespace-nowrap shrink-0"
              >
                <Film className="w-4 h-4" />
                Bắt đầu xuất video
              </button>
            )}
          </div>

          {exportProgress && (
            <div className="p-4 bg-[#0F131C] border border-[#232B3D] rounded-md space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#E2E8F0] font-medium truncate">{exportProgress.stageLabel}</span>
                <span className="font-mono tabular-nums text-[#60A5FA] shrink-0">{exportProgress.percent}%</span>
              </div>
              <div className="h-2 bg-[#151A26] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#3B82F6] transition-all duration-150"
                  style={{ width: `${exportProgress.percent}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#94A3B8] tabular-nums">
                <span>
                  Khung hình: {exportProgress.currentFrame} / {exportProgress.totalFrames}
                </span>
                <span>Tốc độ: {exportProgress.fpsSpeed} fps</span>
                <span>Còn khoảng: {exportProgress.etaSec}s</span>
              </div>
            </div>
          )}

          {exportError && (
            <div className="p-4 bg-[#2A1215] border border-[#7F1D1D] rounded-md text-xs text-[#FCA5A5] flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
              <span className="break-words">{exportError}</span>
            </div>
          )}

          {exportResult && (
            <div className="space-y-4">
              <div className="p-4 bg-[#0D2118] border border-[#166534] rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-sm text-[#BBF7D0] min-w-0">
                  <div className="font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
                    Xuất video thành công
                  </div>
                  <div className="text-xs font-mono text-[#86EFAC] mt-1 tabular-nums truncate">
                    {exportResult.videoFileName} · {formatBytes(exportResult.qaReport.fileSizeBytes)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={exportResult.videoUrl}
                    download={exportResult.videoFileName}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-md whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải video
                  </a>
                  <a
                    href={exportResult.srtUrl}
                    download={exportResult.srtFileName}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#151A26] hover:bg-[#1E293B] text-[#E2E8F0] border border-[#2B354B] rounded-md whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Tải phụ đề .SRT
                  </a>
                </div>
              </div>

              {/* Trình phát xem lại ngay tệp vừa xuất */}
              <div className="bg-[#0F131C] border border-[#232B3D] rounded-lg p-4 flex justify-center">
                <video
                  src={exportResult.videoUrl}
                  controls
                  className="max-h-[380px] max-w-full rounded border border-[#2B354B]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Kiểm tra nhanh trước khi xuất (Style · Nhịp đọc · Dữ kiện) */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Kiểm tra QA trước khi xuất (Style · Nhịp đọc · Dữ kiện)
            </h3>
            <span className={`text-xs font-semibold ${allPreExportPassed ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}`}>
              {allPreExportPassed
                ? `Sẵn sàng (${preExportChecks.length}/${preExportChecks.length} đạt)`
                : `${preExportChecks.filter((c) => !c.passed).length} mục cần lưu ý`}
            </span>
          </div>
          <div className="divide-y divide-[#232B3D] border border-[#232B3D] rounded bg-[#0F131C]">
            {preExportChecks.map((c) => (
              <div key={c.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#E2E8F0]">{c.label}</span>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
                  <span className="text-[#CBD5E1]">{c.actual}</span>
                  <span className={c.passed ? 'text-[#4ADE80] font-semibold' : 'text-[#FBBF24] font-semibold'}>
                    {c.passed ? 'Đạt' : 'Lưu ý'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Báo cáo kiểm tra chất lượng (QA Report) */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Báo cáo kiểm tra chất lượng (QA Report)</h3>
            {qa && (
              <span className={`text-xs font-semibold ${qa.passed ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}`}>
                {qa.passed ? 'Đạt tất cả tiêu chí' : 'Có hạng mục cần lưu ý'}
              </span>
            )}
          </div>

          {qa ? (
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
              <table className="w-full min-w-[480px] text-xs text-left">
                <thead>
                  <tr className="border-b border-[#232B3D] text-[#94A3B8]">
                    <th className="py-2 pr-3 font-medium">Tiêu chí kiểm tra</th>
                    <th className="py-2 px-3 font-medium">Kết quả đo</th>
                    <th className="py-2 px-3 font-medium">Chuẩn yêu cầu</th>
                    <th className="py-2 pl-3 text-right font-medium">Đánh giá</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232B3D]">
                  {qa.checks.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 text-[#E2E8F0]">{c.label}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#F1F5F9] whitespace-nowrap">{c.actual}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">{c.expected}</td>
                      <td className="py-2.5 pl-3 text-right font-medium whitespace-nowrap">
                        <span className={c.passed ? 'text-[#4ADE80]' : 'text-[#F87171]'}>
                          {c.passed ? 'Đạt' : 'Chưa đạt'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Báo cáo QA sẽ tự động xuất hiện sau khi hoàn tất một lượt xuất video (xác minh độ phân giải 1080×1920, tốc độ khung hình, thời lượng ≥ 60s, âm thanh và lỗi tràn chữ).
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
