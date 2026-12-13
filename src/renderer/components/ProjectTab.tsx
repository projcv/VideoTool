import {
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Eye,
  FileCode2,
  FileText,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Upload,
  Users,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { MUSIC_MANIFEST } from '../../shared/assets';
import type { PipelineStageStatus, Project, QaReport, Timeline } from '../../shared/schemas';
import { buildScriptPromptSpec } from '../../shared/scriptSpec';
import { formatTimecode } from '../../shared/timeline';
import type { SystemCapabilities } from '../services/apiClient';
import {
  GEMINI_FALLBACK_VOICES,
  resolveVoiceForCharacter,
  type LocalTtsHealth,
  type TtsVoiceOption,
} from '../services/ttsClient';

export interface PipelineStageState {
  id: string;
  label: string;
  status: PipelineStageStatus;
  detail: string;
}

interface ProjectTabProps {
  project: Project;
  timeline: Timeline;
  capabilities: SystemCapabilities | null;
  localTtsHealth: LocalTtsHealth | null;
  localVoices: TtsVoiceOption[];
  checkingTts: boolean;
  pipelineRunning: boolean;
  pipelineStages: PipelineStageState[];
  pipelineError: { message: string; detail: string; failedStageId: string } | null;
  lastOutput: { videoUrl: string; videoFileName: string; srtUrl: string; srtFileName: string; qaReport: QaReport } | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onCheckLocalTts: () => Promise<void>;
  onImportScript: (
    rawText: string,
    sourceName?: string,
  ) => Promise<{ ok: boolean; errors: string[]; warnings: string[] }>;
  onRunPipeline: (startFromStageId?: string) => Promise<void>;
  onCancelPipeline: () => void;
  onOpenScriptTab: () => void;
  onOpenGuideModal: () => void;
}

const STATUS_LABELS: Record<PipelineStageStatus, { text: string; cls: string }> = {
  pending: { text: 'Chờ chạy', cls: 'text-[#64748B]' },
  running: { text: 'Đang xử lý', cls: 'text-[#60A5FA]' },
  done: { text: 'Hoàn tất', cls: 'text-[#4ADE80]' },
  cached: { text: 'Dùng cache', cls: 'text-[#34D399]' },
  failed: { text: 'Lỗi', cls: 'text-[#F87171]' },
  canceled: { text: 'Đã hủy', cls: 'text-[#FBBF24]' },
};

function triggerTextDownload(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ProjectTab({
  project,
  timeline,
  capabilities,
  localTtsHealth,
  localVoices,
  checkingTts,
  pipelineRunning,
  pipelineStages,
  pipelineError,
  lastOutput,
  onUpdateProject,
  onCheckLocalTts,
  onImportScript,
  onRunPipeline,
  onCancelPipeline,
  onOpenScriptTab,
  onOpenGuideModal,
}: ProjectTabProps) {
  const [shotCountInput, setShotCountInput] = useState(Math.max(6, Math.min(30, project.script.shots.length)));
  const [extraSpecNotes, setExtraSpecNotes] = useState('');
  const [showSpecPreview, setShowSpecPreview] = useState(false);
  const [copiedSpec, setCopiedSpec] = useState(false);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [lastImportedLabel, setLastImportedLabel] = useState<string | null>(null);
  const [showErrorDetail, setShowErrorDetail] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clampShots = (n: number) => Math.max(5, Math.min(30, Math.round(n) || 7));
  const totalLines = project.script.shots.reduce((sum, s) => sum + s.lines.length, 0);
  const allVoices = [...localVoices, ...GEMINI_FALLBACK_VOICES];

  const specText = buildScriptPromptSpec(project, {
    shotCount: shotCountInput,
    extraNotes: extraSpecNotes,
  });

  const handleDownloadSpecTxt = () => {
    triggerTextDownload('yeu-cau-kich-ban.txt', specText, 'text/plain;charset=utf-8');
  };

  const handleCopySpecTxt = async () => {
    try {
      await navigator.clipboard.writeText(specText);
      setCopiedSpec(true);
      window.setTimeout(() => setCopiedSpec(false), 2000);
    } catch {
      setShowSpecPreview(true);
    }
  };

  const handleDownloadCurrentBundleJson = () => {
    const bundle = {
      meta: project.script.meta,
      characters: project.characters,
      backgrounds: project.script.customBackgrounds ?? [],
      shots: project.script.shots,
    };
    triggerTextDownload(
      'kich-ban-tron-goi.json',
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = await onImportScript(text, file.name);
    setImportErrors(res.errors);
    setImportWarnings(res.warnings);
    if (res.ok) {
      setLastImportedLabel(file.name);
      setShowPasteBox(false);
      setPasteJsonText('');
    }
  };

  const handlePasteImport = async () => {
    const res = await onImportScript(pasteJsonText, 'JSON dán trực tiếp');
    setImportErrors(res.errors);
    setImportWarnings(res.warnings);
    if (res.ok) {
      setLastImportedLabel('JSON dán trực tiếp');
      setShowPasteBox(false);
      setPasteJsonText('');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Cột trái: Cấu hình VieNeu-TTS, gán giọng chuẩn giới tính & Danh sách nhân vật đang nạp */}
      <aside className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-5">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F1F5F9] truncate">Cấu hình TTS & Giọng theo giới tính</h2>
            <button
              type="button"
              onClick={onCheckLocalTts}
              disabled={checkingTts}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#93C5FD] hover:text-white bg-[#1E293B] border border-[#2B354B] rounded-md whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${checkingTts ? 'animate-spin' : ''}`} />
              Kiểm tra
            </button>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1.5">URL dịch vụ VieNeu-TTS FastAPI</label>
            <input
              value={project.settings.ttsBaseUrl}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  settings: { ...p.settings, ttsBaseUrl: e.target.value },
                }))
              }
              placeholder="http://127.0.0.1:8000"
              className="w-full min-w-0 h-9 px-3 text-xs font-mono bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Giọng Nam mặc định (khi nhân vật là Nam)</label>
              <select
                value={project.settings.ttsMaleVoice ?? 'auto'}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, ttsMaleVoice: e.target.value },
                  }))
                }
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                <option value="auto">Tự động nhận diện giọng Nam (VieNeu / Puck)</option>
                {allVoices.map((v) => (
                  <option key={`m-${v.source}-${v.id}`} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Giọng Nữ mặc định (khi nhân vật là Nữ)</label>
              <select
                value={project.settings.ttsFemaleVoice ?? 'auto'}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, ttsFemaleVoice: e.target.value },
                  }))
                }
                className="w-full h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
              >
                <option value="auto">Tự động nhận diện giọng Nữ (VieNeu / Kore)</option>
                {allVoices.map((v) => (
                  <option key={`f-${v.source}-${v.id}`} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2.5 text-xs pt-1">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#CBD5E1] leading-snug">Ưu tiên gọi VieNeu-TTS local</span>
              <input
                type="checkbox"
                checked={project.settings.ttsPreferLocal}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, ttsPreferLocal: e.target.checked },
                  }))
                }
                className="accent-[#3B82F6] w-4 h-4 shrink-0"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#CBD5E1] leading-snug">Tự động dự phòng Gemini TTS khi local tắt</span>
              <input
                type="checkbox"
                checked={project.settings.ttsFallbackGemini}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, ttsFallbackGemini: e.target.checked },
                  }))
                }
                className="accent-[#3B82F6] w-4 h-4 shrink-0"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-[#232B3D] space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[#94A3B8] inline-flex items-center gap-1.5 shrink-0">
                <Wifi className="w-3.5 h-3.5" /> Trạng thái local
              </span>
              {localTtsHealth?.reachable ? (
                <span className="text-[#4ADE80] font-medium text-right">
                  Đã kết nối ({localVoices.length} giọng)
                </span>
              ) : (
                <span className="text-[#FBBF24] text-right">
                  {localTtsHealth ? 'Chưa kết nối (dự phòng)' : 'Chưa kiểm tra'}
                </span>
              )}
            </div>
            {localTtsHealth && !localTtsHealth.reachable && localTtsHealth.error && (
              <p className="text-[11px] text-[#94A3B8] leading-relaxed break-words">{localTtsHealth.error}</p>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-[#94A3B8] shrink-0">Bộ mã hóa video</span>
              <span className="text-[#CBD5E1] font-mono text-[11px] text-right">
                {capabilities?.ffmpegAvailable ? 'FFmpeg Pipe (MP4)' : 'Trình duyệt (WebM)'}
              </span>
            </div>
          </div>
        </div>

        {/* Thẻ tổng quan Nhân vật & Giọng TTS đang áp dụng */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 flex flex-col gap-3.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F1F5F9] inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#60A5FA]" />
              Nhân vật & Giọng đọc ({project.characters.length})
            </h3>
          </div>

          <div className="divide-y divide-[#232B3D] -mx-1 px-1 max-h-[280px] overflow-y-auto">
            {project.characters.map((ch) => {
              const resolved = resolveVoiceForCharacter({
                character: ch,
                settings: project.settings,
                localVoices,
              });
              const voiceSummary = localTtsHealth?.reachable ? resolved.localVoice : `${resolved.localVoice} / ${resolved.geminiVoice}`;
              return (
                <div key={ch.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[#F1F5F9] truncate">{ch.name}</div>
                    <div className="text-[11px] text-[#64748B] font-mono truncate">
                      {ch.id} · {ch.gender === 'female' ? 'Nữ' : 'Nam'}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#93C5FD] truncate max-w-[140px]" title={voiceSummary}>
                    {voiceSummary}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Cột phải: Xưởng tạo 1 video duy nhất với 3 bước liền mạch */}
      <section className="xl:col-span-8 space-y-6 min-w-0">
        {/* BƯỚC 1: Chọn thông tin video & Tạo file yêu cầu (.txt) */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-[#232B3D]">
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold text-[#F1F5F9] tracking-tight">
                Bước 1 · Chọn thông tin & Tạo file yêu cầu (.txt)
              </h1>
              <p className="text-xs sm:text-sm text-[#94A3B8] mt-1 leading-relaxed">
                Thiết lập chủ đề và số cảnh, sau đó xuất file <span className="font-mono text-[#CBD5E1]">.txt</span> yêu cầu để tạo file kịch bản <span className="font-mono text-[#CBD5E1]">.json</span> trọn gói (gồm cả nhân vật, bối cảnh và chuyển động).
              </p>
            </div>
            <div className="text-left sm:text-right font-mono text-xs text-[#94A3B8] tabular-nums shrink-0">
              <div>{project.settings.exportPreset === 'draft-540p' ? '540×960 · 15fps' : '1080×1920 · 30fps'}</div>
              <div className="text-[#F1F5F9] font-medium mt-0.5">
                Đang nạp: {project.script.shots.length} cảnh ({formatTimecode(timeline.totalDurationMs)})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-7">
              <label className="block text-xs text-[#94A3B8] mb-1.5">Chủ đề video</label>
              <input
                value={project.script.meta.topic}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    script: { ...p.script, meta: { ...p.script.meta, topic: e.target.value } },
                  }))
                }
                placeholder="Ví dụ: Nguyên lý lãi kép hoạt động như thế nào?"
                className="w-full h-[42px] px-3.5 text-sm bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div className="md:col-span-5">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#94A3B8]">Số cảnh mục tiêu (5–30)</span>
                <span className="font-mono text-[#60A5FA] tabular-nums">{shotCountInput} cảnh</span>
              </div>
              <div className="h-[42px] px-3 bg-[#0F131C] border border-[#2B354B] rounded-md flex items-center gap-3">
                <input
                  type="range"
                  min={5}
                  max={30}
                  value={shotCountInput}
                  onChange={(e) => setShotCountInput(clampShots(Number(e.target.value)))}
                  className="flex-1 min-w-0 accent-[#3B82F6]"
                />
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={shotCountInput}
                  onChange={(e) => setShotCountInput(clampShots(Number(e.target.value)))}
                  className="w-14 px-2 py-1 text-xs text-center font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
                />
              </div>
            </div>

            <div className="md:col-span-6">
              <label className="block text-xs text-[#94A3B8] mb-1.5">Nhạc nền tích hợp</label>
              <select
                value={project.settings.musicId}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, musicId: e.target.value },
                  }))
                }
                className="w-full h-[42px] px-3 text-sm bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9]"
              >
                {MUSIC_MANIFEST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-6">
              <label className="block text-xs text-[#94A3B8] mb-1.5">Chất lượng xuất video</label>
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
                className="w-full h-[42px] px-3 text-sm bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9]"
              >
                <option value="final-1080p">Bản hoàn chỉnh (1080×1920 · 30 fps)</option>
                <option value="draft-540p">Bản nháp kiểm tra nhanh (540×960 · 15 fps)</option>
              </select>
            </div>

            <div className="md:col-span-12">
              <label className="block text-xs text-[#94A3B8] mb-1.5">
                Ghi chú nhân vật, bối cảnh hoặc phong cách mong muốn (tùy chọn)
              </label>
              <textarea
                rows={2}
                value={extraSpecNotes}
                onChange={(e) => setExtraSpecNotes(e.target.value)}
                placeholder="Ví dụ: Tạo 2 nhân vật (1 chuyên gia nam, 1 khách hàng nữ), dùng bối cảnh phòng khám hiện đại và 3 cảnh biểu đồ giải thích..."
                className="w-full px-3.5 py-2 text-sm bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-[#232B3D]">
            <button
              type="button"
              onClick={onOpenGuideModal}
              className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-medium text-[#93C5FD] hover:text-white bg-[#0F131C] border border-[#2B354B] rounded-md whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Mở hướng dẫn chuẩn SCRIPT_JSON_GUIDE.md
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSpecTxt}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Tải file yêu cầu (.txt)
              </button>
              <button
                type="button"
                onClick={handleCopySpecTxt}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#E2E8F0] border border-[#334155] rounded-md whitespace-nowrap"
              >
                {copiedSpec ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                {copiedSpec ? 'Đã sao chép' : 'Sao chép .txt'}
              </button>
              <button
                type="button"
                onClick={() => setShowSpecPreview((v) => !v)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#CBD5E1] border border-[#2B354B] rounded-md whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                {showSpecPreview ? 'Ẩn xem trước' : 'Xem trước'}
              </button>
            </div>
          </div>

          {showSpecPreview && (
            <pre className="p-3.5 bg-[#0B0E14] border border-[#232B3D] rounded-md text-[11px] font-mono text-[#CBD5E1] overflow-x-auto max-h-72 leading-relaxed whitespace-pre-wrap break-words">
              {specText}
            </pre>
          )}
        </div>

        {/* BƯỚC 2: Nạp file kịch bản JSON trọn gói (tự tạo nhân vật + bối cảnh + chuyển động) */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#F1F5F9]">
                Bước 2 · Nạp file kịch bản trọn gói (.json)
              </h2>
              <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
                Hệ thống tự tạo nhân vật (gắn giọng Nam/Nữ chuẩn TTS), nạp bối cảnh tùy biến, đạo cụ và chuyển động ngay từ 1 file <span className="font-mono text-[#CBD5E1]">.json</span>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold bg-[#1E293B] hover:bg-[#273549] text-white border border-[#334155] rounded-md whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-[#60A5FA]" />
                Chọn file (.json)
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#CBD5E1] border border-[#2B354B] rounded-md whitespace-nowrap"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {showPasteBox ? 'Đóng ô dán' : 'Dán JSON trực tiếp'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCurrentBundleJson}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#CBD5E1] border border-[#2B354B] rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Tải JSON hiện tại
              </button>
            </div>
          </div>

          <div className="p-3.5 bg-[#0F131C] border border-[#232B3D] rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[#F1F5F9] font-medium truncate">
                {project.script.meta.topic}
              </div>
              <div className="text-[#94A3B8] font-mono tabular-nums">
                {project.script.shots.length} cảnh · {project.characters.length} nhân vật · {totalLines} câu thoại ·{' '}
                {(project.script.customBackgrounds?.length ?? 0)} nền tùy biến · Ước tính{' '}
                {formatTimecode(timeline.totalDurationMs)}
                {lastImportedLabel ? ` · Nguồn: ${lastImportedLabel}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenScriptTab}
              className="text-xs font-medium text-[#60A5FA] hover:text-[#93C5FD] whitespace-nowrap shrink-0 text-left sm:text-right"
            >
              Chỉnh sửa từng cảnh →
            </button>
          </div>

          {showPasteBox && (
            <div className="space-y-2.5 p-3.5 bg-[#0F131C] border border-[#2B354B] rounded-md">
              <label className="block text-xs text-[#94A3B8]">
                Dán nội dung file JSON trọn gói (hỗ trợ cả khối ```json ... ```)
              </label>
              <textarea
                rows={8}
                value={pasteJsonText}
                onChange={(e) => setPasteJsonText(e.target.value)}
                placeholder='{ "meta": { ... }, "characters": [ ... ], "backgrounds": [ ... ], "shots": [ ... ] }'
                className="w-full p-3 text-xs font-mono bg-[#0B0E14] border border-[#232B3D] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasteBox(false);
                    setPasteJsonText('');
                  }}
                  className="px-3 py-1.5 text-xs text-[#94A3B8] hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!pasteJsonText.trim()}
                  onClick={handlePasteImport}
                  className="px-4 py-2 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white rounded-md whitespace-nowrap"
                >
                  Kiểm tra & Nạp trọn gói
                </button>
              </div>
            </div>
          )}

          {importErrors.length > 0 && (
            <div className="p-3.5 bg-[#2A1215] border border-[#7F1D1D] rounded-md space-y-1.5">
              <div className="text-xs font-semibold text-[#FCA5A5]">
                Không thể nạp kịch bản — phát hiện {importErrors.length} lỗi định dạng:
              </div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[#FECACA] font-mono break-words">
                {importErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {importWarnings.length > 0 && (
            <div className="p-3 bg-[#291D0B] border border-[#854D0E] rounded-md text-xs text-[#FDE68A] space-y-1">
              {importWarnings.map((w, idx) => (
                <div key={idx}>{w}</div>
              ))}
            </div>
          )}
        </div>

        {/* BƯỚC 3: Chạy quy trình xuất video 1 nút bấm */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#F1F5F9]">
                Bước 3 · Xuất video hoàn chỉnh
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Tự động kiểm tra dữ liệu → tạo giọng đọc TTS chuẩn giới tính → dựng timeline → kết xuất video MP4/WebM & phụ đề .SRT.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {pipelineRunning ? (
                <button
                  type="button"
                  onClick={onCancelPipeline}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Hủy quy trình
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onRunPipeline()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Xuất video ngay
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#232B3D] border border-[#232B3D] rounded-md bg-[#0F131C]">
            {pipelineStages.map((stage, idx) => {
              const st = STATUS_LABELS[stage.status];
              return (
                <div
                  key={stage.id}
                  className="px-3.5 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4 text-xs"
                >
                  <div className="flex items-baseline sm:items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[#64748B] tabular-nums shrink-0 w-5">0{idx + 1}</span>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2.5 min-w-0">
                      <span className="font-medium text-[#F1F5F9]">{stage.label}</span>
                      {stage.detail && <span className="text-[#94A3B8] truncate">{stage.detail}</span>}
                    </div>
                  </div>
                  <span className={`font-medium whitespace-nowrap shrink-0 pl-7 sm:pl-0 ${st.cls}`}>{st.text}</span>
                </div>
              );
            })}
          </div>

          {pipelineError && (
            <div className="p-4 bg-[#2A1215] border border-[#7F1D1D] rounded-md space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#FCA5A5] min-w-0">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                  <span className="break-words">{pipelineError.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onRunPipeline(pipelineError.failedStageId)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Thử lại từ bước này
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowErrorDetail((v) => !v)}
                className="text-xs text-[#FCA5A5]/80 hover:text-white underline"
              >
                {showErrorDetail ? 'Ẩn chi tiết kỹ thuật' : 'Xem chi tiết kỹ thuật'}
              </button>
              {showErrorDetail && (
                <pre className="text-[11px] font-mono text-[#FECACA] bg-[#1A0B0D] p-3 rounded overflow-x-auto max-h-40">
                  {pipelineError.detail}
                </pre>
              )}
            </div>
          )}

          {lastOutput && (
            <div className="p-4 bg-[#0D2118] border border-[#166534] rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-[#BBF7D0] min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5 sm:mt-0" />
                <span className="break-words">
                  Đã xuất xong <strong className="font-mono">{lastOutput.videoFileName}</strong> (
                  {(lastOutput.qaReport.durationMs / 1000).toFixed(1)}s · QA:{' '}
                  {lastOutput.qaReport.passed ? 'Đạt chuẩn' : 'Cần lưu ý'})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={lastOutput.videoUrl}
                  download={lastOutput.videoFileName}
                  className="px-3.5 py-2 text-xs font-medium bg-[#16A34A] hover:bg-[#15803D] text-white rounded whitespace-nowrap"
                >
                  Tải video
                </a>
                <a
                  href={lastOutput.srtUrl}
                  download={lastOutput.srtFileName}
                  className="px-3.5 py-2 text-xs font-medium bg-[#151A26] hover:bg-[#1E293B] text-[#E2E8F0] border border-[#2B354B] rounded whitespace-nowrap"
                >
                  Tải phụ đề .SRT
                </a>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
