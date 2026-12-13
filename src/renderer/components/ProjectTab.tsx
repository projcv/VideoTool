import {
  CheckCircle2,
  Copy,
  FolderPlus,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { MUSIC_MANIFEST } from '../../shared/assets';
import type { PipelineStageStatus, Project, QaReport, Timeline } from '../../shared/schemas';
import { formatTimecode } from '../../shared/timeline';
import type { ProjectSummary, SystemCapabilities } from '../services/apiClient';
import type { LocalTtsHealth, TtsVoiceOption } from '../services/ttsClient';

export interface PipelineStageState {
  id: string;
  label: string;
  status: PipelineStageStatus;
  detail: string;
}

export interface BatchQueueItem {
  id: string;
  topic: string;
  shotCount: number;
  status: 'queued' | 'running' | 'done' | 'failed';
  outputFile?: string;
  error?: string;
}

interface ProjectTabProps {
  project: Project;
  timeline: Timeline;
  projects: ProjectSummary[];
  capabilities: SystemCapabilities | null;
  localTtsHealth: LocalTtsHealth | null;
  localVoices: TtsVoiceOption[];
  checkingTts: boolean;
  pipelineRunning: boolean;
  pipelineStages: PipelineStageState[];
  pipelineError: { message: string; detail: string; failedStageId: string } | null;
  lastOutput: { videoUrl: string; videoFileName: string; srtUrl: string; srtFileName: string; qaReport: QaReport } | null;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, topic: string) => Promise<void>;
  onDuplicateProject: (id: string, name: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onCheckLocalTts: () => Promise<void>;
  onRunPipeline: (startFromStageId?: string, overrideTopic?: string, overrideShotCount?: number) => Promise<void>;
  onCancelPipeline: () => void;
}

const STATUS_LABELS: Record<PipelineStageStatus, { text: string; cls: string }> = {
  pending: { text: 'Chờ chạy', cls: 'text-[#64748B]' },
  running: { text: 'Đang xử lý', cls: 'text-[#60A5FA]' },
  done: { text: 'Hoàn tất', cls: 'text-[#4ADE80]' },
  cached: { text: 'Dùng cache', cls: 'text-[#34D399]' },
  failed: { text: 'Lỗi', cls: 'text-[#F87171]' },
  canceled: { text: 'Đã hủy', cls: 'text-[#FBBF24]' },
};

export function ProjectTab({
  project,
  timeline,
  projects,
  capabilities,
  localTtsHealth,
  localVoices,
  checkingTts,
  pipelineRunning,
  pipelineStages,
  pipelineError,
  lastOutput,
  onSelectProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onUpdateProject,
  onCheckLocalTts,
  onRunPipeline,
  onCancelPipeline,
}: ProjectTabProps) {
  const [newName, setNewName] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shotCountInput, setShotCountInput] = useState(Math.max(6, project.script.shots.length));
  const [showErrorDetail, setShowErrorDetail] = useState(false);

  // Hàng đợi chạy hàng loạt nhiều chủ đề
  const [batchTopicInput, setBatchTopicInput] = useState('');
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    await onCreateProject(newName.trim(), newTopic.trim());
    setNewName('');
    setNewTopic('');
    setShowCreateForm(false);
  };

  const addBatchTopic = () => {
    const t = batchTopicInput.trim();
    if (!t) return;
    setBatchQueue((prev) => [
      ...prev,
      { id: `b_${Date.now()}`, topic: t, shotCount: shotCountInput, status: 'queued' },
    ]);
    setBatchTopicInput('');
  };

  const runBatchQueue = async () => {
    if (batchRunning || pipelineRunning || batchQueue.length === 0) return;
    setBatchRunning(true);
    for (const item of batchQueue) {
      if (item.status === 'done') continue;
      setBatchQueue((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: 'running', error: undefined } : x)));
      try {
        await onRunPipeline(undefined, item.topic, item.shotCount);
        setBatchQueue((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: 'done' } : x)));
      } catch (err) {
        setBatchQueue((prev) =>
          prev.map((x) =>
            x.id === item.id ? { ...x, status: 'failed', error: (err as Error).message } : x,
          ),
        );
        break;
      }
    }
    setBatchRunning(false);
  };

  const clampShots = (n: number) => Math.max(5, Math.min(30, Math.round(n) || 7));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Cột trái trên desktop (xl), tự dàn 2 cột ngang cân đối trên tablet (md..lg) */}
      <aside className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-5">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#F1F5F9] truncate">Dự án của bạn</h2>
              <p className="text-xs text-[#94A3B8] mt-0.5 tabular-nums">{projects.length} dự án lưu cục bộ</p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#F1F5F9] border border-[#334155] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Dự án mới
            </button>
          </div>

          {showCreateForm && (
            <div className="p-3.5 bg-[#0F131C] border border-[#232B3D] rounded-md space-y-3">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Tên dự án</label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ví dụ: Tiết kiệm tuổi 25"
                  className="w-full min-w-0 px-3 py-2 text-sm bg-[#151A26] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Chủ đề video (tùy chọn)</label>
                <input
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Chủ đề chính cho kịch bản..."
                  className="w-full min-w-0 px-3 py-2 text-sm bg-[#151A26] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3 py-1.5 text-xs text-[#94A3B8] hover:text-white"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={!newName.trim()}
                  className="px-3.5 py-1.5 text-xs font-medium bg-[#3B82F6] hover:bg-[#2563EB] disabled:opacity-40 text-white rounded-md whitespace-nowrap"
                >
                  Tạo dự án
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-[#232B3D] max-h-[340px] overflow-y-auto -mx-2 px-2">
            {projects.map((item) => {
              const isActive = item.id === project.id;
              return (
                <div
                  key={item.id}
                  className={`py-3 px-2.5 flex items-start justify-between gap-2.5 transition-colors rounded-md ${
                    isActive ? 'bg-[#1B2232]/85' : 'hover:bg-[#1B2232]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectProject(item.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="text-sm font-medium text-[#F1F5F9] truncate">{item.name}</div>
                    <div className="text-xs text-[#94A3B8] truncate mt-0.5">{item.topic}</div>
                    <div className="text-[11px] text-[#64748B] mt-1 font-mono tabular-nums truncate">
                      {item.shotCount} cảnh · {item.characterCount} nhân vật · {item.id}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    <button
                      type="button"
                      title="Nhân bản dự án"
                      onClick={() => onDuplicateProject(item.id, `${item.name} bản sao`)}
                      className="p-1.5 text-[#94A3B8] hover:text-white rounded hover:bg-[#232B3D]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {projects.length > 1 &&
                      (confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteProject(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 text-[11px] font-medium bg-[#DC2626] text-white rounded whitespace-nowrap"
                        >
                          Xóa?
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Xóa dự án"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="p-1.5 text-[#94A3B8] hover:text-[#F87171] rounded hover:bg-[#232B3D]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cấu hình VieNeu-TTS Local & Hệ thống */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F1F5F9] truncate">Kết nối VieNeu-TTS Local</h3>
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
              className="w-full min-w-0 px-3 py-2 text-xs font-mono bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="space-y-2.5 text-xs">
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

          <div className="pt-3 border-t border-[#232B3D] space-y-2.5 text-xs">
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
            <div className="space-y-1.5 pt-1">
              <label className="block text-[#94A3B8]">Mô hình kịch bản Gemini</label>
              <input
                value={project.settings.geminiModel}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    settings: { ...p.settings, geminiModel: e.target.value },
                  }))
                }
                className="w-full min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Cột phải: Pipeline một nút bấm & Hàng đợi hàng loạt */}
      <section className="xl:col-span-8 space-y-6 min-w-0">
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-[#232B3D]">
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold text-[#F1F5F9] tracking-tight">
                Sản xuất video tự động một nút bấm
              </h1>
              <p className="text-xs sm:text-sm text-[#94A3B8] mt-1 leading-relaxed">
                Nhập chủ đề để tự động viết kịch bản Gemini (tới 30 cảnh), đọc thoại VieNeu-TTS, dựng cảnh 9:16 và xuất tệp kèm báo cáo QA.
              </p>
            </div>
            <div className="text-left sm:text-right font-mono text-xs text-[#94A3B8] tabular-nums shrink-0">
              <div>{project.settings.exportPreset === 'draft-540p' ? '540×960 · 15fps' : '1080×1920 · 30fps'}</div>
              <div className="text-[#F1F5F9] font-medium mt-0.5">
                Thời lượng: {formatTimecode(timeline.totalDurationMs)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-7">
              <label className="block text-xs text-[#94A3B8] mb-1.5">Chủ đề video hoạt hình</label>
              <input
                value={project.script.meta.topic}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    script: { ...p.script, meta: { ...p.script.meta, topic: e.target.value } },
                  }))
                }
                placeholder="Ví dụ: Lương 10 triệu có mua được nhà ở thành phố không?"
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
              <label className="block text-xs text-[#94A3B8] mb-1.5">Chế độ xuất mặc định</label>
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
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-[#232B3D]">
            <div className="text-xs text-[#94A3B8] min-w-0">
              <span>Nhân vật tham gia: </span>
              <span className="text-[#F1F5F9] font-medium">
                {project.characters.map((c) => c.name).join(' · ')}
              </span>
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
                  onClick={() => onRunPipeline(undefined, project.script.meta.topic, shotCountInput)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Chạy quy trình tạo video
                </button>
              )}
            </div>
          </div>

          {/* Tiến trình 6 công đoạn Pipeline */}
          <div className="pt-1 space-y-2">
            <div className="text-xs font-medium text-[#94A3B8]">Tiến trình từng công đoạn</div>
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

        {/* Hàng đợi sản xuất hàng loạt (Batch Mode) */}
        <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#F1F5F9] inline-flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#60A5FA] shrink-0" />
                Hàng đợi sản xuất hàng loạt (Batch Queue)
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Xếp sẵn nhiều chủ đề (dùng số cảnh mục tiêu hiện tại: {shotCountInput} cảnh) để tự động chạy tuần tự.
              </p>
            </div>
            <button
              type="button"
              disabled={batchRunning || pipelineRunning || batchQueue.length === 0}
              onClick={runBatchQueue}
              className="px-3.5 py-2 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] disabled:opacity-40 text-white border border-[#334155] rounded-md whitespace-nowrap shrink-0"
            >
              {batchRunning ? 'Đang chạy hàng đợi...' : 'Chạy hàng đợi'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={batchTopicInput}
              onChange={(e) => setBatchTopicInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addBatchTopic()}
              placeholder="Nhập thêm chủ đề vào hàng đợi (ví dụ: Nguyên lý hoạt động của động cơ điện?)..."
              className="flex-1 min-w-0 h-10 px-3 text-xs bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
            <button
              type="button"
              onClick={addBatchTopic}
              disabled={!batchTopicInput.trim()}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] disabled:opacity-40 text-white border border-[#334155] rounded-md whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm
            </button>
          </div>

          {batchQueue.length > 0 && (
            <div className="divide-y divide-[#232B3D] border border-[#232B3D] rounded-md bg-[#0F131C]">
              {batchQueue.map((item, idx) => (
                <div key={item.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="truncate text-[#E2E8F0] min-w-0">
                    <span className="font-mono text-[#64748B] mr-2">#{idx + 1}</span>
                    {item.topic}
                    <span className="font-mono text-[#64748B] ml-2">({item.shotCount} cảnh)</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={
                        item.status === 'done'
                          ? 'text-[#4ADE80]'
                          : item.status === 'failed'
                            ? 'text-[#F87171]'
                            : item.status === 'running'
                              ? 'text-[#60A5FA]'
                              : 'text-[#64748B]'
                      }
                    >
                      {item.status === 'done'
                        ? 'Xong'
                        : item.status === 'failed'
                          ? 'Lỗi'
                          : item.status === 'running'
                            ? 'Đang chạy'
                            : 'Chờ'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBatchQueue((prev) => prev.filter((x) => x.id !== item.id))}
                      className="text-[#64748B] hover:text-[#F87171]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
