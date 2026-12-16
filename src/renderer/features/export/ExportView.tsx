import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  Film,
  FolderOpen,
  Gauge,
  Grid2x2,
  Lock,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProductionPack } from '../../../packs';
import { CAPTION_STYLE_LABELS, MUSIC_MANIFEST } from '../../../shared/assets';
import type { GoldenWebGlBaseline } from '../../../shared/goldenFixtures';
import {
  auditProductionStandards,
  buildEpisodeMarkdown,
  buildShotPlanMarkdown,
} from '../../../shared/productionStandard';
import {
  CaptionStyleSchema,
  DEFAULT_PROJECT_STYLE,
  getStageDimensionsForAspectRatio,
  type AspectRatio,
  type CaptionStyle,
  type Project,
  type QaReport,
  type Timeline,
} from '../../../shared/schemas';
import { buildExtendedQaChecks, resolveProjectStyles } from '../../../styles';
import { ContactSheetDialog } from './ContactSheetDialog';
import { VI } from '../../i18n/vi';
import type { ErrorTargetSection, ErrorTargetTab } from '../../lib/errorMapper';
import { formatBytesVietnamese, formatDurationVietnamese } from '../../lib/formatters';
import {
  studioApi,
  type LocalMusicTrack,
  type PublishCapabilities,
  type PublishVideoResult,
  type SystemCapabilities,
} from '../../services/apiClient';
import {
  runClassicGoldenFramesInBrowser,
  runLookPerformanceBenchmark,
  verifyDeterminismOnProject,
  type ClassicGoldenRunReport,
  type ExportProgress,
  type ExportResult,
  type LookBenchmarkReport,
} from '../../services/exporter';
import {
  Accordion,
  Button,
  Card,
  Dialog,
  FormField,
  Input,
  Progress,
  Select,
  Slider,
  StatusPill,
  Switch,
} from '../../ui';

const GOLDEN_BASELINE_STORAGE_KEY = 'cartoon-studio-classic-golden-v1';

/**
 * Browser-safe mirror of server sanitizeProductSlug so the UI previews the exact
 * `product/<YYYYMMDD-HHmmss>_<slug>/` output structure before rendering.
 */
export function previewProductSlug(raw: string): string {
  const normalized = (raw || 'video')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return normalized || 'video';
}

export interface ExportViewProps {
  project: Project;
  activePack: ProductionPack;
  timeline: Timeline;
  capabilities: SystemCapabilities | null;
  exporting: boolean;
  exportProgress: ExportProgress | null;
  exportResult: ExportResult | null;
  exportError: string | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartExport: () => Promise<void>;
  onCancelExport: () => void;
  onSynthesizeAll: () => void;
  onCreateNewVideo: () => void;
  onJumpTo: (target: { tab: ErrorTargetTab; shotId?: string; section?: ErrorTargetSection }) => void;
  onNotify?: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

interface PreflightItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  actual: string;
  expected: string;
  explanation: string;
  fixAction?: { label: string; onClick: () => void };
}

export function ExportView({
  project,
  activePack,
  timeline,
  capabilities,
  exporting,
  exportProgress,
  exportResult,
  exportError,
  onUpdateProject,
  onStartExport,
  onCancelExport,
  onSynthesizeAll,
  onCreateNewVideo,
  onJumpTo,
  onNotify,
}: ExportViewProps) {
  const [rawQaDialogOpen, setRawQaDialogOpen] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [testingDet, setTestingDet] = useState(false);
  const [detReport, setDetReport] = useState<{
    passed: boolean;
    samples: Array<{ frame: number; hashA: string; hashB: string; match: boolean }>;
  } | null>(null);
  const [testingGolden, setTestingGolden] = useState(false);
  const [goldenReport, setGoldenReport] = useState<ClassicGoldenRunReport | null>(null);
  const [testingPerf, setTestingPerf] = useState(false);
  const [perfReport, setPerfReport] = useState<LookBenchmarkReport | null>(null);
  const [publishCaps, setPublishCaps] = useState<PublishCapabilities | null>(null);
  const [publishingPlatform, setPublishingPlatform] = useState<'youtube' | 'tiktok' | null>(null);
  const [publishTitle, setPublishTitle] = useState(() => project.name || project.script.meta.topic);
  const [publishDescription, setPublishDescription] = useState(() => project.script.meta.topic || '');
  const [publishTagsText, setPublishTagsText] = useState('boongkechuyen, animation, vietnam');
  const [publishPrivacy, setPublishPrivacy] = useState<'private' | 'unlisted' | 'public'>('private');
  const [publishResult, setPublishResult] = useState<PublishVideoResult | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [suggestedPinComment, setSuggestedPinComment] = useState('');
  const [localMusicTracks, setLocalMusicTracks] = useState<LocalMusicTrack[]>([]);
  const [localMusicDir, setLocalMusicDir] = useState('');
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [musicUploadMsg, setMusicUploadMsg] = useState<string | null>(null);
  const musicFileInputRef = useRef<HTMLInputElement | null>(null);

  const applySuggestedMetadata = (target: 'youtube' | 'tiktok') => {
    const rawTopic = (project.script.meta.topic || project.name).trim();
    const isVert = project.settings.width < project.settings.height;
    const firstHook = project.script.shots[0]?.lines[0]?.text?.trim() ?? '';
    const shortBullets = project.script.shots
      .slice(0, 5)
      .map((s) => `• ${s.title || s.lines[0]?.text || s.id}`)
      .join('\n');

    if (target === 'youtube') {
      const suffix = isVert ? ' #Shorts' : '';
      const maxLen = Math.max(20, 96 - suffix.length);
      const cleanTitle = rawTopic.length > maxLen ? `${rawTopic.slice(0, maxLen - 1)}…` : rawTopic;
      setPublishTitle(`${cleanTitle}${suffix}`);
      setPublishDescription(
        `${rawTopic}\n\n${shortBullets}\n\nĐăng ký kênh để xem thêm các tập hoạt hình mới nhất!`,
      );
      setPublishTagsText(
        isVert
          ? 'boongkechuyen, shorts, hoathinhvietnam, kienthucthuvi, animation'
          : 'boongkechuyen, hoathinhvietnam, kechuyen, animation, top5',
      );
      setSuggestedPinComment('Bạn ấn tượng nhất với tình huống nào? Bình luận bên dưới nhé!');
    } else {
      const hookPreview = firstHook ? `${firstHook.slice(0, 72)}\n\n` : '';
      setPublishTitle(`${rawTopic.slice(0, 90)}`);
      setPublishDescription(
        `${hookPreview}${rawTopic}\n\n#boongkechuyen #hoathinhvietnam #chualanh #tamsu #kienthucthuvi #shorts`,
      );
      setPublishTagsText('boongkechuyen, chualanh, tamsu, hoathinhvietnam, animation');
      setSuggestedPinComment('Đêm nay bạn có đang thức vì một chuyện tương tự không? Chia sẻ cùng Boong nhé!');
    }
  };

  useEffect(() => {
    studioApi
      .getPublishCapabilities()
      .then(setPublishCaps)
      .catch(() => setPublishCaps({ youtube: { enabled: false }, tiktok: { enabled: false } }));
    studioApi
      .getLocalMusic()
      .then((res) => {
        setLocalMusicTracks(res.tracks);
        setLocalMusicDir(res.musicDir);
      })
      .catch(() => setLocalMusicTracks([]));
  }, []);

  const handleUploadLocalMusicFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingMusic(true);
    setMusicUploadMsg(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const comma = result.indexOf(',');
          resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(new Error('Không đọc được tệp âm thanh từ máy.'));
        reader.readAsDataURL(file);
      });
      const res = await studioApi.uploadLocalMusic({ fileName: file.name, dataBase64 });
      setLocalMusicTracks(res.tracks);
      setLocalMusicDir(res.musicDir);
      onUpdateProject((prev) => ({
        ...prev,
        settings: { ...prev.settings, musicId: res.track.id },
      }));
      setMusicUploadMsg(`Đã thêm và chọn nhạc máy: ${res.track.label}`);
    } catch (err) {
      setMusicUploadMsg(err instanceof Error ? err.message : 'Không tải được nhạc nền.');
    } finally {
      setUploadingMusic(false);
      if (musicFileInputRef.current) musicFileInputRef.current.value = '';
    }
  };

  const productionAudit = useMemo(
    () =>
      auditProductionStandards({
        script: project.script,
        characters: project.characters,
        timeline,
        style: project.style ?? DEFAULT_PROJECT_STYLE,
        profileId: project.settings.productionProfileId,
      }),
    [project.script, project.characters, project.style, project.settings.productionProfileId, timeline],
  );

  const preflightItems = useMemo<PreflightItem[]>(() => {
    const resolved = resolveProjectStyles(project.script, project.style ?? DEFAULT_PROJECT_STYLE);
    const extended = buildExtendedQaChecks(project.script, timeline, resolved);
    const totalLines = timeline.shots.reduce((sum, s) => sum + s.lines.length, 0);
    const voicedLines = timeline.shots.reduce((sum, s) => sum + s.lines.filter((l) => !l.isEstimated).length, 0);
    const overflowCount = project.script.shots.reduce(
      (sum, sh) => sum + sh.lines.filter((ln) => ln.text.trim().split(/\s+/).length > 24).length,
      0,
    );
    const ffmpegOk = Boolean(capabilities?.ffmpegAvailable);

    const list: PreflightItem[] = [
      {
        id: 'duration',
        label: 'Thời lượng tối thiểu ≥ 60 giây',
        status: timeline.totalDurationMs >= 60_000 ? 'pass' : 'warn',
        actual: formatDurationVietnamese(timeline.totalDurationMs),
        expected: '≥ 60 giây',
        explanation:
          timeline.totalDurationMs >= 60_000
            ? 'Đạt chuẩn độ dài video dọc kể chuyện hoàn chỉnh.'
            : 'Video đang ngắn hơn 60 giây; bạn vẫn có thể xuất nháp hoặc thêm cảnh ở bước Kịch bản.',
        fixAction:
          timeline.totalDurationMs < 60_000
            ? { label: 'Mở Kịch bản', onClick: () => onJumpTo({ tab: 'script' }) }
            : undefined,
      },
      {
        id: 'audio-wav',
        label: 'Độ phủ giọng đọc WAV đã tạo',
        status: totalLines > 0 && voicedLines === totalLines ? 'pass' : 'warn',
        actual: `${voicedLines}/${totalLines} câu có WAV`,
        expected: '100% câu thoại',
        explanation:
          voicedLines === totalLines
            ? 'Tất cả câu thoại đã có tệp giọng đọc WAV đồng bộ khẩu hình.'
            : 'Các câu thiếu WAV sẽ dùng khoảng lặng ước lượng. Hãy bấm Tạo giọng đọc trước khi xuất bản.',
        fixAction:
          voicedLines < totalLines ? { label: 'Tạo giọng đọc', onClick: onSynthesizeAll } : undefined,
      },
      {
        id: 'ffmpeg',
        label:
          project.settings.exportEngine === 'remotion-renderer'
            ? 'Trình kết xuất chất lượng cao (Đồ họa + 3D)'
            : 'Trình mã hóa MP4 cục bộ',
        status:
          project.settings.exportEngine === 'remotion-renderer'
            ? capabilities?.remotionAvailable
              ? 'pass'
              : 'warn'
            : ffmpegOk
              ? 'pass'
              : 'warn',
        actual:
          project.settings.exportEngine === 'remotion-renderer'
            ? capabilities?.remotionBrowserPath
              ? 'Sẵn sàng (trình duyệt cục bộ)'
              : 'Sẵn sàng (chế độ tự động)'
            : ffmpegOk
              ? 'Sẵn sàng'
              : 'Chưa phát hiện',
        expected:
          project.settings.exportEngine === 'remotion-renderer'
            ? 'MP4 H.264 · Chất lượng cao · 48kHz'
            : 'MP4 H.264 + AAC 48kHz',
        explanation:
          project.settings.exportEngine === 'remotion-renderer'
            ? 'Kết xuất chất lượng cao (tối ưu cho GPU 4GB VRAM) rồi trộn âm thanh 48kHz chuẩn -14 LUFS.'
            : ffmpegOk
              ? 'Video sẽ được đóng gói chuẩn MP4 H.264 với âm lượng -14 LUFS.'
              : 'Chưa có trình đóng gói MP4 cục bộ; hệ thống sẽ tự động xuất định dạng WebM ngay trên trình duyệt.',
      },
      {
        id: 'overflow',
        label: 'Kiểm tra tràn chữ phụ đề',
        status: overflowCount === 0 ? 'pass' : 'warn',
        actual: overflowCount === 0 ? 'Không có cảnh báo' : `${overflowCount} vị trí dễ tràn`,
        expected: '0 cảnh báo tràn chữ',
        explanation:
          overflowCount === 0
            ? 'Tất cả câu thoại có độ dài phù hợp với vùng an toàn 9:16.'
            : 'Một vài câu thoại dài có thể xuống nhiều dòng. Nên rút ngắn ở bước Kịch bản.',
        fixAction:
          overflowCount > 0 ? { label: 'Rà soát Kịch bản', onClick: () => onJumpTo({ tab: 'script' }) } : undefined,
      },
    ];

    // Gắn trực tiếp kết quả kiểm định 4 Luật Đạo diễn & Mục 7–8 (cartoon-studio-production)
    for (const audit of productionAudit.items) {
      let fixAction: PreflightItem['fixAction'];
      if (audit.fixAction === 'enable-3d') {
        fixAction = {
          label: 'Bật 3D Chiều sâu',
          onClick: () =>
            onUpdateProject((prev) => ({
              ...prev,
              style: { ...prev.style, sceneQuality: 'enhanced' },
            })),
        };
      } else if (audit.fixAction === 'enable-auto-direct') {
        fixAction = {
          label: 'Bật Auto-Direct',
          onClick: () =>
            onUpdateProject((prev) => ({
              ...prev,
              style: { ...prev.style, autoDirect: true },
            })),
        };
      } else if (audit.fixAction === 'open-script') {
        fixAction = {
          label: 'Mở Kịch bản',
          onClick: () => onJumpTo({ tab: 'script', shotId: audit.shotIds[0] }),
        };
      }
      list.push({
        id: `prod-${audit.id}`,
        label: `[${audit.law}] ${audit.title}`,
        status: audit.severity === 'pass' ? 'pass' : audit.severity === 'error' ? 'fail' : 'warn',
        actual: audit.severity === 'pass' ? 'Đạt chuẩn' : audit.severity === 'error' ? 'Cần sửa' : 'Khuyến nghị',
        expected: 'Chuẩn cartoon-studio-production',
        explanation: audit.details[0] ? `${audit.summary} ${audit.details[0]}` : audit.summary,
        fixAction,
      });
    }

    for (const ext of extended) {
      list.push({
        id: ext.id,
        label: ext.label,
        status: ext.passed ? 'pass' : ext.id.includes('claim') ? 'warn' : 'warn',
        actual: ext.actual,
        expected: ext.expected,
        explanation: ext.passed
          ? `Đạt chuẩn (${ext.actual}).`
          : `Hiện tại: ${ext.actual} (khuyến nghị: ${ext.expected}).`,
        fixAction:
          !ext.passed && ext.id.includes('claim')
            ? { label: 'Xác minh nguồn', onClick: () => onJumpTo({ tab: 'script', section: 'claims' }) }
            : undefined,
      });
    }

    return list;
  }, [
    project.script,
    project.style,
    project.settings.exportEngine,
    timeline,
    capabilities,
    productionAudit,
    onJumpTo,
    onSynthesizeAll,
    onUpdateProject,
  ]);

  const passedCount = preflightItems.filter((i) => i.status === 'pass').length;
  const qa: QaReport | null = exportResult?.qaReport ?? null;

  const downloadQaJson = () => {
    if (!qa) return;
    const blob = new Blob([JSON.stringify(qa, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qa-report.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadShotPlan = () => {
    const md = `${buildEpisodeMarkdown(project, timeline)}\n---\n\n${buildShotPlanMarkdown(project, timeline)}`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shot-plan-${project.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runDetCheck = async () => {
    setTestingDet(true);
    try {
      setDetReport(await verifyDeterminismOnProject(project, timeline));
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
          // ignore storage quota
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
      setPerfReport(await runLookPerformanceBenchmark(project, timeline, 36));
    } finally {
      setTestingPerf(false);
    }
  };

  const lockedAspectRatio: AspectRatio =
    project.settings.aspectRatio ?? activePack.meta.defaultAspectRatio;
  const lockedFps = activePack.engine.defaultFps || 30;
  const lockedLufs = activePack.audio.targetLufs || -14;
  const lockedDims = getStageDimensionsForAspectRatio(
    lockedAspectRatio,
    project.settings.exportPreset,
  );
  const destinationSlug = useMemo(
    () => previewProductSlug(project.script.meta.topic || project.name || activePack.id),
    [project.script.meta.topic, project.name, activePack.id],
  );

  // Đồng bộ tự động các thông số chuẩn bị khóa theo gói sản xuất đang chọn
  useEffect(() => {
    const fullDims = getStageDimensionsForAspectRatio(lockedAspectRatio, 'final-1080p');
    const needsSync =
      project.settings.fps !== lockedFps ||
      project.settings.loudnessTargetLufs !== lockedLufs ||
      project.settings.aspectRatio !== lockedAspectRatio ||
      project.settings.width !== fullDims.width ||
      project.settings.height !== fullDims.height;
    if (!needsSync) return;
    onUpdateProject((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        aspectRatio: lockedAspectRatio,
        width: fullDims.width,
        height: fullDims.height,
        fps: lockedFps,
        loudnessTargetLufs: lockedLufs,
      },
    }));
  }, [
    lockedAspectRatio,
    lockedFps,
    lockedLufs,
    project.settings.aspectRatio,
    project.settings.fps,
    project.settings.height,
    project.settings.loudnessTargetLufs,
    project.settings.width,
    onUpdateProject,
  ]);

  const handleCopyOutputPath = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPath(true);
      onNotify?.('success', 'Đã sao chép đường dẫn thư mục đầu ra.');
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      onNotify?.('error', 'Không thể sao chép đường dẫn vào clipboard.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text">
            Xuất video & Lưu hồ sơ thành phẩm
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Thông số kỹ thuật được tự động chuẩn hóa theo gói{' '}
            <span className="font-semibold text-text">{activePack.meta.name}</span>. Video và kịch bản sẽ được lưu cặp vào thư mục{' '}
            <code className="font-mono text-[11px] text-primary">product/</code>.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<PlusCircle className="w-4 h-4" />}
          disabled={exporting}
          onClick={onCreateNewVideo}
        >
          Tạo video mới
        </Button>
      </div>

      {/* Hàng 1: Preflight Checklist + Tùy chọn & Tiến độ xuất */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Cột trái: Preflight Checklist */}
        <Card
          title="Kiểm tra trước khi xuất (Preflight)"
          subtitle={`Đảm bảo video đạt chuẩn ${lockedAspectRatio} của gói ${activePack.meta.shortName}, đầy đủ giọng đọc và không tràn chữ.`}
          className="lg:col-span-6"
          badge={
            <StatusPill tone={passedCount === preflightItems.length ? 'success' : 'warning'} dot>
              {passedCount}/{preflightItems.length} đạt
            </StatusPill>
          }
        >
          <ul className="divide-y divide-border">
            {preflightItems.map((item) => (
              <li key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.status === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" strokeWidth={2} />
                  ) : item.status === 'fail' ? (
                    <XCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" strokeWidth={2} />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" strokeWidth={2} />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-text flex flex-wrap items-center gap-2">
                      <span>{item.label}</span>
                      <span className="font-mono tabular-nums text-[11px] font-normal text-text-muted">
                        ({item.actual})
                      </span>
                    </div>
                    <p className="text-xs text-text-muted mt-0.5 leading-relaxed">{item.explanation}</p>
                  </div>
                </div>
                {item.fixAction && (
                  <Button variant="ghost" size="sm" className="text-primary shrink-0" onClick={item.fixAction.onClick}>
                    {item.fixAction.label}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>

        {/* Cột phải: Tùy chọn Cơ bản / Nâng cao + Tiến độ & Thẻ tải xuống */}
        <div className="lg:col-span-6 space-y-5">
          <Card
            title="Tùy chọn xuất video"
            subtitle="Thiết lập cơ bản hiện sẵn; thông số mã hóa kỹ thuật nằm trong Nâng cao."
            badge={
              <StatusPill
                tone={
                  project.settings.exportEngine === 'remotion-renderer' || capabilities?.ffmpegAvailable
                    ? 'success'
                    : 'info'
                }
              >
                {project.settings.exportEngine === 'remotion-renderer'
                  ? 'MP4 (Chất lượng cao)'
                  : capabilities?.ffmpegAvailable
                    ? 'MP4 (Trực tiếp)'
                    : 'WebM (Trình duyệt)'}
              </StatusPill>
            }
          >
            <div className="space-y-4">
              {/* Dải thông số tự động khóa theo gói sản xuất */}
              <div className="p-3 rounded-[var(--radius-md)] border border-primary/25 bg-primary-soft/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-[var(--radius-sm)] bg-primary/15 text-primary inline-flex items-center justify-center shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-text truncate">
                      Thông số tự khóa theo gói: {activePack.meta.shortName}
                    </div>
                    <div className="text-[11px] text-text-muted font-mono tabular-nums">
                      {lockedAspectRatio} · {lockedDims.width}×{lockedDims.height} · {lockedFps} fps · {lockedLufs} LUFS · AAC 48kHz
                    </div>
                  </div>
                </div>
                <StatusPill tone="info">Chuẩn hóa tự động</StatusPill>
              </div>

              <FormField
                label="Chế độ kết xuất video"
                hint={
                  project.settings.exportEngine === 'remotion-renderer'
                    ? 'Chế độ chất lượng cao giúp lớp phụ đề, thẻ giải thích và chuyển cảnh sắc nét (tối ưu an toàn cho GPU 4GB VRAM).'
                    : 'Chế độ xuất MP4 trực tiếp nhanh nhất và tiết kiệm bộ nhớ đồ họa.'
                }
              >
                {({ id, describedBy }) => (
                  <Select
                    id={id}
                    aria-describedby={describedBy}
                    value={project.settings.exportEngine ?? 'ffmpeg-direct'}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          exportEngine: e.target.value as Project['settings']['exportEngine'],
                        },
                      }))
                    }
                    options={[
                      { value: 'ffmpeg-direct', label: 'Xuất MP4 trực tiếp (Nhanh · Nhẹ VRAM)' },
                      { value: 'remotion-renderer', label: 'Kết xuất chất lượng cao (MP4 · 2.5D/3D)' },
                    ]}
                  />
                )}
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormField label="Chất lượng & độ phân giải">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={project.settings.exportPreset}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            exportPreset: e.target.value as Project['settings']['exportPreset'],
                          },
                        }))
                      }
                      options={(() => {
                        const fullD = getStageDimensionsForAspectRatio(lockedAspectRatio, 'final-1080p');
                        const draftD = getStageDimensionsForAspectRatio(lockedAspectRatio, 'draft-540p');
                        return [
                          { value: 'final-1080p', label: `Chính thức ${fullD.width}×${fullD.height} (${lockedAspectRatio} · ${lockedFps}fps)` },
                          { value: 'draft-540p', label: `Bản nháp nhanh ${draftD.width}×${draftD.height} (${lockedAspectRatio} · 15fps)` },
                        ];
                      })()}
                    />
                  )}
                </FormField>

                <FormField label="Phụ đề trên video">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={project.settings.captionsEnabled ? project.settings.captionStyle : 'off'}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === 'off') {
                          onUpdateProject((prev) => ({
                            ...prev,
                            settings: { ...prev.settings, captionsEnabled: false },
                          }));
                          return;
                        }
                        const captionStyle = raw as CaptionStyle;
                        onUpdateProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, captionsEnabled: true, captionStyle },
                          style: { ...prev.style, caption: `caption-${captionStyle}` },
                        }));
                      }}
                      options={[
                        { value: 'off', label: 'Tắt phụ đề — Không hiển thị chữ trên video' },
                        ...CaptionStyleSchema.options.map((c) => ({
                          value: c,
                          label: CAPTION_STYLE_LABELS[c] ?? c,
                        })),
                      ]}
                    />
                  )}
                </FormField>
              </div>

              <div className="p-3 rounded-[var(--radius-md)] border border-border bg-surface-subtle/50">
                <Switch
                  checked={project.settings.captionsEnabled}
                  onChange={(checked) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, captionsEnabled: checked },
                    }))
                  }
                  label="Hiển thị phụ đề trực tiếp trên khung hình video"
                  description={
                    project.settings.captionsEnabled
                      ? 'Đang BẬT — nhúng phụ đề tiếng Việt vào video và xuất kèm tệp .srt rời.'
                      : 'Đang TẮT — video xuất ra sạch hoàn toàn, không hiển thị chữ phụ đề (vẫn xuất kèm tệp .srt rời).'
                  }
                />
              </div>

              {/* Tùy chọn nâng cao thu gọn mặc định */}
              <Accordion
                title="Tùy chọn nâng cao (FPS, CRF, Nhạc nền, Âm lượng LUFS)"
                subtitle={`FPS ${project.settings.fps} · CRF ${project.settings.crf} · ${project.settings.loudnessTargetLufs} LUFS`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FormField
                    label="Nhạc nền trộn cùng giọng đọc"
                    hint={
                      localMusicTracks.length > 0
                        ? `Đang nạp ${localMusicTracks.length} bản nhạc từ máy (${localMusicDir}).`
                        : 'Có thể chọn nhạc sẵn hoặc tải tệp .mp3/.wav từ máy tính (chỉ lưu local).'
                    }
                  >
                    {({ id }) => (
                      <div className="space-y-2">
                        <Select
                          id={id}
                          value={project.settings.musicId}
                          onChange={(e) => {
                            const musicId = e.target.value;
                            const packMap: Record<string, string> = {
                              none: 'music-none',
                              'lofi-daily': 'music-lofi-daily',
                              'upbeat-story': 'music-upbeat-story',
                              'calm-finance': 'music-warm-ambient',
                              'minimal-pulse': 'music-minimal-pulse',
                              'dramatic-tension': 'music-dramatic-tension',
                            };
                            onUpdateProject((prev) => ({
                              ...prev,
                              settings: { ...prev.settings, musicId },
                              style: {
                                ...prev.style,
                                music: {
                                  ...prev.style.music,
                                  pack: packMap[musicId] ?? prev.style.music.pack,
                                },
                              },
                            }));
                          }}
                          options={[
                            ...localMusicTracks.map((t) => ({
                              value: t.id,
                              label: `Nhạc máy: ${t.label}`,
                            })),
                            ...MUSIC_MANIFEST.map((m) => ({ value: m.id, label: m.label })),
                          ]}
                        />
                        <div className="flex items-center gap-2">
                          <input
                            ref={musicFileInputRef}
                            type="file"
                            accept=".mp3,.wav,.m4a,.ogg,.flac,audio/*"
                            className="hidden"
                            onChange={(e) => void handleUploadLocalMusicFile(e.target.files?.[0])}
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={uploadingMusic}
                            onClick={() => musicFileInputRef.current?.click()}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Tải nhạc từ máy (.mp3/.wav)
                          </Button>
                        </div>
                        {musicUploadMsg && (
                          <p className="text-[11px] text-slate-600">{musicUploadMsg}</p>
                        )}
                      </div>
                    )}
                  </FormField>

                  <Slider
                    label="Âm lượng nhạc nền"
                    min={0}
                    max={0.45}
                    step={0.01}
                    value={project.settings.musicVolume}
                    valueLabel={`${Math.round(project.settings.musicVolume * 100)}%`}
                    onChange={(v) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, musicVolume: v },
                        style: { ...prev.style, music: { ...prev.style.music, volume: v } },
                      }))
                    }
                  />

                  <FormField
                    label="Tốc độ khung hình (FPS)"
                    hint={`Tự động khóa ở ${lockedFps} fps theo chuẩn gói ${activePack.meta.shortName}.`}
                  >
                    {({ id }) => (
                      <Input
                        id={id}
                        readOnly
                        disabled
                        className="font-mono tabular-nums opacity-80"
                        value={`${lockedFps} fps (Khóa theo gói)`}
                      />
                    )}
                  </FormField>

                  <FormField label="Chất lượng nén H.264 (CRF 16–26)" hint="Số càng nhỏ video càng nét, dung lượng càng lớn.">
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        type="number"
                        min={16}
                        max={28}
                        aria-describedby={describedBy}
                        className="font-mono tabular-nums"
                        value={project.settings.crf}
                        onChange={(e) =>
                          onUpdateProject((prev) => ({
                            ...prev,
                            settings: {
                              ...prev.settings,
                              crf: Math.max(16, Math.min(28, Number(e.target.value) || 18)),
                            },
                          }))
                        }
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Chuẩn âm lượng đầu ra (LUFS)"
                    hint={`Tự động khóa ở ${lockedLufs} LUFS theo chuẩn gói ${activePack.meta.shortName}.`}
                  >
                    {({ id }) => (
                      <Input
                        id={id}
                        readOnly
                        disabled
                        className="font-mono tabular-nums opacity-80"
                        value={`${lockedLufs} LUFS (Khóa theo gói)`}
                      />
                    )}
                  </FormField>

                  <div className="sm:col-span-2 pt-1">
                    <Switch
                      checked={Boolean(project.settings.exportShowShotCodeHud)}
                      onChange={(checked) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, exportShowShotCodeHud: checked },
                        }))
                      }
                      label="Nhúng mã cảnh SH001 vào video xuất ra"
                      description="Mặc định tắt để video thành phẩm sạch mã debug (chỉ hiện mã cảnh lúc xem trước)."
                    />
                  </div>
                </div>
              </Accordion>

              {/* Cổng tiền sản xuất (Contact Sheet E.6 & Shot Plan) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <Button
                  variant="secondary"
                  leftIcon={<Grid2x2 className="w-4 h-4" />}
                  disabled={project.script.shots.length === 0 || exporting}
                  onClick={() => setContactSheetOpen(true)}
                >
                  Duyệt Contact Sheet (E.6)
                </Button>
                <Button
                  variant="secondary"
                  leftIcon={<ClipboardList className="w-4 h-4" />}
                  disabled={project.script.shots.length === 0}
                  onClick={downloadShotPlan}
                >
                  Tải Shot Plan (.md)
                </Button>
              </div>

              {/* Xem trước thư mục đích lưu cặp .mp4 + .vscript.md */}
              <div className="p-3 rounded-[var(--radius-md)] border border-border bg-surface-subtle/60 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  <FolderOpen className="w-3.5 h-3.5 text-primary" />
                  <span>Thư mục lưu thành phẩm tự động (2 tệp đồng bộ)</span>
                </div>
                <div className="font-mono text-xs text-text break-all">
                  product/&lt;YYYYMMDD-HHmmss&gt;_{destinationSlug}/
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-text-muted">
                  <span>├─ {destinationSlug}.mp4</span>
                  <span>└─ {destinationSlug}.vscript.md</span>
                </div>
              </div>

              {/* Hành động chính: Xuất video */}
              <div className="pt-1 flex flex-wrap items-center gap-3">
                {exporting ? (
                  <Button variant="danger" size="lg" leftIcon={<Square className="w-4 h-4" />} onClick={onCancelExport}>
                    Hủy xuất video
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    leftIcon={<Film className="w-4 h-4" />}
                    disabled={project.script.shots.length === 0}
                    onClick={() => void onStartExport()}
                  >
                    {VI.app.actions.exportVideo}
                  </Button>
                )}
              </div>

              {/* Tiến độ theo frame có ETA */}
              {exportProgress && (
                <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border">
                  <Progress
                    value={exportProgress.percent}
                    label={exportProgress.stageLabel}
                    detail={`${exportProgress.currentFrame}/${exportProgress.totalFrames}f (${exportProgress.fpsSpeed.toFixed(1)} fps)`}
                    etaSeconds={exporting ? exportProgress.etaSec : 0}
                    tone={exportProgress.stage === 'done' ? 'success' : 'primary'}
                  />
                </div>
              )}

              {/* Lỗi xuất video */}
              {exportError && (
                <div role="alert" className="p-3 rounded-[var(--radius-md)] bg-danger-soft border border-danger/30 text-xs text-danger">
                  {exportError}
                </div>
              )}

              {/* Thẻ tải kết quả MP4 / SRT / QA JSON & Thư mục product/ */}
              {exportResult && (
                <div className="p-4 rounded-[var(--radius-md)] bg-success-soft/60 border border-success/30 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-success flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Xuất video thành công!
                    </span>
                    <StatusPill tone="success">
                      {exportResult.mode === 'remotion-mp4'
                        ? 'MP4 Chất lượng cao'
                        : exportResult.mode === 'ffmpeg-mp4'
                          ? 'MP4 H.264'
                          : 'WebM'}
                    </StatusPill>
                  </div>

                  {exportResult.productOutput && (
                    <div className="p-3 rounded-[var(--radius-md)] bg-surface/90 border border-success/30 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-text flex items-center gap-1.5">
                          <FolderOpen className="w-3.5 h-3.5 text-success" />
                          Đã lưu bộ thành phẩm tại:
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={copiedPath ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleCopyOutputPath(
                              exportResult.productOutput?.outputDir || exportResult.productOutput?.relativeOutputDir || '',
                            )
                          }
                        >
                          {copiedPath ? 'Đã chép' : 'Chép đường dẫn'}
                        </Button>
                      </div>
                      <div className="font-mono text-xs text-primary break-all">
                        {exportResult.productOutput.relativeOutputDir}/
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-text-muted">
                        <span>• {exportResult.productOutput.videoFileName}</span>
                        <span>• {exportResult.productOutput.scriptFileName}</span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <a
                      href={exportResult.videoUrl}
                      download={exportResult.videoFileName}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-[var(--radius-md)] bg-primary text-primary-fg text-xs font-semibold hover:bg-primary-hover transition-colors"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Tải Video</span>
                    </a>
                    <a
                      href={exportResult.srtUrl}
                      download={exportResult.srtFileName}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-[var(--radius-md)] bg-surface text-text border border-border-strong text-xs font-semibold hover:bg-surface-subtle transition-colors"
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Tải phụ đề SRT</span>
                    </a>
                    <Button variant="secondary" size="md" leftIcon={<FileJson className="w-4 h-4" />} onClick={downloadQaJson}>
                      Tải QA JSON
                    </Button>
                  </div>

                  <div className="pt-2 border-t border-success/25 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-text-muted">
                      Phiên xuất đã hoàn tất. Bạn có thể bắt đầu phiên mới sạch sẽ với bất kỳ thể loại nào.
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                      onClick={onCreateNewVideo}
                    >
                      Tạo video mới
                    </Button>
                  </div>

                  {exportResult.mode !== 'browser-webm' &&
                    (publishCaps?.youtube.enabled || publishCaps?.tiktok.enabled) && (
                      <div className="pt-3 border-t border-success/30 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-text">
                            Đăng tự động qua công cụ cục bộ (.env riêng, không đưa lên Git)
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                              onClick={() => applySuggestedMetadata('youtube')}
                            >
                              Gợi ý YouTube
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                              onClick={() => applySuggestedMetadata('tiktok')}
                            >
                              Gợi ý TikTok
                            </Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={publishTitle}
                            onChange={(e) => setPublishTitle(e.target.value)}
                            placeholder="Tiêu đề video (<100 ký tự)"
                            className="h-9 px-2.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface text-xs text-text"
                          />
                          <select
                            value={publishPrivacy}
                            onChange={(e) =>
                              setPublishPrivacy(e.target.value as 'private' | 'unlisted' | 'public')
                            }
                            className="h-9 px-2.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface text-xs text-text"
                          >
                            <option value="private">YouTube: Riêng tư (Private)</option>
                            <option value="unlisted">YouTube: Không công khai (Unlisted)</option>
                            <option value="public">YouTube: Công khai (Public)</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          value={publishTagsText}
                          onChange={(e) => setPublishTagsText(e.target.value)}
                          placeholder="Tags ngăn cách bằng dấu phẩy"
                          className="w-full h-9 px-2.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface text-xs text-text"
                        />
                        <textarea
                          rows={2}
                          value={publishDescription}
                          onChange={(e) => setPublishDescription(e.target.value)}
                          placeholder="Mô tả video YouTube / Caption TikTok..."
                          className="w-full p-2.5 rounded-[var(--radius-sm)] border border-border-strong bg-surface text-xs text-text"
                        />
                        {suggestedPinComment && (
                          <div className="p-2 rounded-[var(--radius-sm)] bg-surface border border-border text-[11px] text-text-muted">
                            <strong>Gợi ý comment ghim:</strong> {suggestedPinComment}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {publishCaps?.youtube.enabled && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={publishingPlatform === 'youtube'}
                              disabled={Boolean(publishingPlatform)}
                              leftIcon={<Upload className="w-3.5 h-3.5" />}
                              onClick={async () => {
                                setPublishingPlatform('youtube');
                                setPublishError(null);
                                setPublishResult(null);
                                try {
                                  const res = await studioApi.publishVideo(project.id, {
                                    platform: 'youtube',
                                    videoFileName: exportResult.videoFileName,
                                    title: publishTitle,
                                    description: publishDescription,
                                    tags: publishTagsText.split(',').map((s) => s.trim()).filter(Boolean),
                                    privacyStatus: publishPrivacy,
                                  });
                                  setPublishResult(res);
                                } catch (err) {
                                  setPublishError(err instanceof Error ? err.message : 'Đẩy YouTube thất bại.');
                                } finally {
                                  setPublishingPlatform(null);
                                }
                              }}
                            >
                              Đẩy lên YouTube
                            </Button>
                          )}
                          {publishCaps?.tiktok.enabled && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={publishingPlatform === 'tiktok'}
                              disabled={Boolean(publishingPlatform)}
                              leftIcon={<Upload className="w-3.5 h-3.5" />}
                              onClick={async () => {
                                setPublishingPlatform('tiktok');
                                setPublishError(null);
                                setPublishResult(null);
                                try {
                                  const res = await studioApi.publishVideo(project.id, {
                                    platform: 'tiktok',
                                    videoFileName: exportResult.videoFileName,
                                  });
                                  setPublishResult(res);
                                } catch (err) {
                                  setPublishError(err instanceof Error ? err.message : 'Đẩy TikTok thất bại.');
                                } finally {
                                  setPublishingPlatform(null);
                                }
                              }}
                            >
                              Đẩy vào TikTok Nháp
                            </Button>
                          )}
                        </div>
                        {publishError && (
                          <div className="p-2.5 rounded-[var(--radius-sm)] bg-danger-soft text-danger text-xs">
                            {publishError}
                          </div>
                        )}
                        {publishResult && (
                          <div className="p-2.5 rounded-[var(--radius-sm)] bg-surface border border-success/40 text-xs space-y-1">
                            <p className="font-semibold text-success">
                              Đã đẩy xong lên {publishResult.platform === 'youtube' ? 'YouTube' : 'TikTok Inbox/Drafts'}!
                            </p>
                            {publishResult.studioUrl && (
                              <a
                                href={publishResult.studioUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-primary underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Mở YouTube Studio
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Hàng 2: Báo cáo QA dạng thẻ dễ đọc (khi đã có kết quả xuất) */}
      {qa && (
        <Card
          title="Báo cáo kiểm thử chất lượng (QA Report)"
          subtitle={`Tổng quan kỹ thuật cho tệp xuất ra (${formatBytesVietnamese(qa.fileSizeBytes)} · ${qa.width}×${qa.height} @ ${qa.fps} fps)`}
          badge={<StatusPill tone={qa.passed ? 'success' : 'warning'} dot>{qa.passed ? 'Đạt chuẩn' : 'Có cảnh báo'}</StatusPill>}
          headerAction={
            <Button variant="secondary" size="sm" leftIcon={<Code2 className="w-4 h-4" />} onClick={() => setRawQaDialogOpen(true)}>
              Xem JSON thô
            </Button>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {qa.checks.map((chk) => (
              <div
                key={chk.id}
                className={[
                  'p-3.5 rounded-[var(--radius-md)] border space-y-1.5',
                  chk.passed
                    ? 'bg-surface-subtle/50 border-border'
                    : 'bg-warning-soft/60 border-warning/35',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-text leading-snug">{chk.label}</span>
                  <StatusPill tone={chk.passed ? 'success' : 'warning'}>
                    {chk.passed ? 'Đạt' : 'Cảnh báo'}
                  </StatusPill>
                </div>
                <div className="text-xs font-mono tabular-nums text-text">
                  Thực tế: <strong>{chk.actual}</strong>
                </div>
                <div className="text-[11px] text-text-muted">Yêu cầu: {chk.expected}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Hàng 3: Kiểm chứng kỹ thuật chuyên sâu (thu gọn mặc định) */}
      <Accordion
        title="Kiểm chứng kỹ thuật (RGBA Tất định · Khung hình chuẩn · Benchmark 6 Look)"
        subtitle="Công cụ chuyên sâu để kiểm tra độ ổn định pixel và ngân sách hiệu năng GPU 4GB VRAM"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. RGBA Determinism */}
          <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Kiểm chứng tất định RGBA</span>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Render lặp 2 lần cùng khung hình trên Look hiện hành và so sánh mã băm pixel từng byte.
            </p>
            <Button variant="secondary" size="sm" loading={testingDet} onClick={() => void runDetCheck()}>
              Chạy kiểm chứng RGBA
            </Button>
            {detReport && (
              <div className="text-xs space-y-1 pt-1 border-t border-border">
                <StatusPill tone={detReport.passed ? 'success' : 'danger'}>
                  {detReport.passed ? 'Khớp 100% mọi khung mẫu' : 'Phát hiện sai lệch'}
                </StatusPill>
              </div>
            )}
          </div>

          {/* 2. Khung hình chuẩn */}
          <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Khung hình chuẩn (Classic)</span>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              So sánh sai số pixel Look classic với mốc chuẩn lưu trong trình duyệt để chống hồi quy đồ họa.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" loading={testingGolden} onClick={() => void runGoldenCheck(false)}>
                So mốc chuẩn
              </Button>
              <Button variant="ghost" size="sm" loading={testingGolden} onClick={() => void runGoldenCheck(true)}>
                Lưu mốc mới
              </Button>
            </div>
            {goldenReport && (
              <div className="text-xs space-y-1 pt-1 border-t border-border">
                <StatusPill tone={goldenReport.passed ? 'success' : 'warning'}>
                  {goldenReport.passed ? 'Đạt chuẩn Golden Frames' : 'Có sai khác nhỏ'}
                </StatusPill>
              </div>
            )}
          </div>

          {/* 3. Benchmark 6 Look */}
          <div className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <Gauge className="w-4 h-4 text-primary" />
              <span>Đo hiệu năng 6 Look (540×960)</span>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Đo FPS trung bình của từng Look trên GPU hiện tại (mục tiêu ≥ 24 fps trên GTX 1650).
            </p>
            <Button variant="secondary" size="sm" loading={testingPerf} onClick={() => void runPerfCheck()}>
              Đo hiệu năng 6 Look
            </Button>
            {perfReport && (
              <ul className="space-y-1 pt-1 border-t border-border text-[11px] font-mono tabular-nums">
                {perfReport.items.map((r) => (
                  <li key={r.lookId} className="flex items-center justify-between">
                    <span className="text-text-muted">{r.lookId}</span>
                    <span className={r.previewFps >= 24 ? 'text-success font-semibold' : 'text-warning font-semibold'}>
                      {r.previewFps.toFixed(1)} fps ({r.avgMsPerFrame.toFixed(1)} ms)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Accordion>

      {/* Dialog xem JSON thô của QA Report */}
      <Dialog
        open={rawQaDialogOpen}
        onClose={() => setRawQaDialogOpen(false)}
        title="Dữ liệu QA Report (JSON thô)"
        size="lg"
        footer={
          <>
            <Button variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={downloadQaJson}>
              Tải qa-report.json
            </Button>
            <Button variant="primary" onClick={() => setRawQaDialogOpen(false)}>
              Đóng
            </Button>
          </>
        }
      >
        <pre className="p-3.5 rounded-[var(--radius-md)] bg-surface-subtle border border-border text-xs font-mono overflow-x-auto max-h-[60dvh]">
          {qa ? JSON.stringify(qa, null, 2) : '{}'}
        </pre>
      </Dialog>

      {/* Cổng tiền sản xuất Contact Sheet (Phụ lục E.6) */}
      <ContactSheetDialog
        open={contactSheetOpen}
        onClose={() => setContactSheetOpen(false)}
        project={project}
        timeline={timeline}
        onJumpToShot={(shotId) => onJumpTo({ tab: 'script', shotId })}
      />
    </div>
  );
}
