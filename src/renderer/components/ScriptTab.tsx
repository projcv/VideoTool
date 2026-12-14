import {
  AlertTriangle,
  Download,
  FileText,
  Mic,
  Play,
  Plus,
  Save,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  BACKGROUND_MANIFEST,
  CAMERA_LABELS,
  EMOTION_LABELS,
  EXPLAINER_TYPE_LABELS,
  POSE_LABELS,
  PROP_MANIFEST,
  PROP_MOTION_LABELS,
  SCENE_TYPE_LABELS,
  TRANSITION_LABELS,
  WEATHER_FX_LABELS,
} from '../../shared/assets';
import {
  CameraMoveSchema,
  DEFAULT_PROJECT_STYLE,
  EmotionSchema,
  ExplainerTypeSchema,
  PoseSchema,
  PropMotionSchema,
  SceneTypeSchema,
  TransitionSchema,
  WeatherFxSchema,
  type Emotion,
  type ExplainerBlock,
  type ExplainerType,
  type Pose,
  type Project,
  type PropMotion,
  type SceneType,
  type Shot,
  type Timeline,
  type WeatherFx,
} from '../../shared/schemas';
import { buildScriptPromptSpec, SCRIPT_GUIDE_VERSION } from '../../shared/scriptSpec';
import { formatTimecode, makeLineKey } from '../../shared/timeline';
import { normalizeVietnameseForTts } from '../../shared/viNormalizer';
import {
  defaultStyleRegistry,
  inferSceneType,
  normalizeProjectStyleConfig,
  resolveProjectStyles,
  SAMPLE_SCRIPTS_V32,
  syncSettingsWithStyle,
} from '../../styles';
import { studioApi } from '../services/apiClient';
import { GEMINI_FALLBACK_VOICES, synthesizeSingleLine, type TtsVoiceOption } from '../services/ttsClient';

interface ScriptTabProps {
  project: Project;
  timeline: Timeline;
  localVoices: TtsVoiceOption[];
  busyAction: string | null;
  ttsProgress: { done: number; total: number; label: string } | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaveNow: () => Promise<void>;
  onImportScript: (
    rawText: string,
    sourceName?: string,
  ) => Promise<{ ok: boolean; errors: string[]; warnings: string[] }>;
  onAddBrollPause: () => void;
  onSynthesizeAll: () => Promise<void>;
  onCancelCurrent: () => void;
}

export function ScriptTab({
  project,
  timeline,
  localVoices,
  busyAction,
  ttsProgress,
  onUpdateProject,
  onSaveNow,
  onImportScript,
  onAddBrollPause,
  onSynthesizeAll,
  onCancelCurrent,
}: ScriptTabProps) {
  const [lineBusyKey, setLineBusyKey] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allVoices: TtsVoiceOption[] = [
    ...localVoices,
    ...GEMINI_FALLBACK_VOICES,
  ];
  const shortWarning = timeline.warnings.find((w) => w.code === 'TOO_SHORT_UNDER_60S');
  const projectStyle = useMemo(
    () => normalizeProjectStyleConfig(project.style ?? DEFAULT_PROJECT_STYLE),
    [project.style],
  );
  const resolvedStyles = useMemo(
    () => resolveProjectStyles(project.script, projectStyle),
    [project.script, projectStyle],
  );

  const playLineAudio = (fileName: string) => {
    const url = studioApi.audioUrl(project.id, fileName);
    if (!audioPlayerRef.current) {
      audioPlayerRef.current = new Audio();
    }
    audioPlayerRef.current.src = `${url}?t=${Date.now()}`;
    audioPlayerRef.current.play().catch(() => {});
  };

  const synthOneLine = async (
    shotId: string,
    lineIndex: number,
    speakerId: string,
    text: string,
    emotion: string,
  ) => {
    const key = makeLineKey(shotId, lineIndex);
    setLineBusyKey(key);
    setLineError(null);
    try {
      const res = await synthesizeSingleLine({
        project,
        shotId,
        lineIndex,
        speakerId,
        localVoices,
        text,
        emotion,
      });
      onUpdateProject((prev) => ({
        ...prev,
        audioMap: { ...prev.audioMap, [key]: res.meta },
      }));
    } catch (err) {
      setLineError((err as Error).message);
    } finally {
      setLineBusyKey(null);
    }
  };

  const updateShot = (shotIndex: number, updater: (shot: Shot) => Shot) => {
    onUpdateProject((prev) => {
      const nextShots = prev.script.shots.map((s, idx) => (idx === shotIndex ? updater(s) : s));
      return { ...prev, script: { ...prev.script, shots: nextShots } };
    });
  };

  const addNewShot = () => {
    const nextCode = `SH${String(project.script.shots.length + 1).padStart(3, '0')}`;
    const firstChar = project.characters[0]?.id ?? 'minh-nv';
    const newShot: Shot = {
      id: nextCode,
      title: `Cảnh bổ sung ${nextCode}`,
      backgroundId: 'living-room',
      characters: [
        {
          characterId: firstChar,
          slot: 'center',
          facing: 'right',
          initialPose: 'talk',
          initialEmotion: 'neutral',
          scale: 1,
          motion: 'none',
          startAtMs: 0,
        },
      ],
      props: [],
      lines: [
        {
          speaker: firstChar,
          text: 'Hãy nhập nội dung thoại tiếng Việt cho cảnh mới tại đây.',
          emotion: 'neutral',
          pose: 'talk',
        },
      ],
      camera: 'static',
      transition: 'fade',
    };
    onUpdateProject((prev) => ({
      ...prev,
      script: { ...prev.script, shots: [...prev.script.shots, newShot] },
    }));
  };

  const removeShot = (shotIndex: number) => {
    if (project.script.shots.length <= 1) return;
    onUpdateProject((prev) => {
      const remaining = prev.script.shots
        .filter((_, idx) => idx !== shotIndex)
        .map((s, idx) => ({ ...s, id: `SH${String(idx + 1).padStart(3, '0')}` }));
      return { ...prev, script: { ...prev.script, shots: remaining } };
    });
  };

  const totalLines = project.script.shots.reduce((sum, s) => sum + s.lines.length, 0);
  const synthesizedCount = project.script.shots.reduce(
    (sum, s) => sum + s.lines.filter((_, lIdx) => Boolean(project.audioMap[makeLineKey(s.id, lIdx)])).length,
    0,
  );

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = await onImportScript(text, file.name);
    setImportErrors(res.errors);
  };

  const triggerDownload = (fileName: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Thanh điều khiển Nạp/Xuất kịch bản + TTS cân đối 2 hàng gọn gàng */}
      <div className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-6">
            <label className="block text-xs text-[#94A3B8] mb-1.5">Chủ đề kịch bản</label>
            <input
              value={project.script.meta.topic}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  script: { ...p.script, meta: { ...p.script.meta, topic: e.target.value } },
                }))
              }
              className="w-full h-10 px-3 text-sm bg-[#0F131C] border border-[#2B354B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="lg:col-span-6 flex flex-wrap items-center lg:justify-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563EB] text-white rounded-md whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Nạp kịch bản (.json)
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  'kich-ban-tron-goi.json',
                  JSON.stringify(
                    {
                      version: SCRIPT_GUIDE_VERSION,
                      meta: project.script.meta,
                      style: projectStyle,
                      ...(project.script.claims && project.script.claims.length > 0
                        ? { claims: project.script.claims }
                        : {}),
                      characters: project.characters,
                      backgrounds: project.script.customBackgrounds ?? [],
                      objects: project.script.customObjects ?? [],
                      shots: project.script.shots,
                    },
                    null,
                    2,
                  ),
                  'application/json;charset=utf-8',
                )
              }
              className="h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#E2E8F0] border border-[#334155] rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất .json
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `yeu-cau-kich-ban-${project.id}.txt`,
                  buildScriptPromptSpec(project, { shotCount: Math.max(5, Math.min(30, project.script.shots.length)) }),
                  'text/plain;charset=utf-8',
                )
              }
              className="h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#CBD5E1] border border-[#2B354B] rounded-md whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              File yêu cầu .txt
            </button>
            <button
              type="button"
              onClick={onSaveNow}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#CBD5E1] border border-[#2B354B] rounded-md whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu
            </button>
          </div>
        </div>

        {/* Hàng thiết lập giọng đọc TTS, nút đọc toàn bộ & Tổng thời lượng */}
        <div className="pt-3.5 border-t border-[#232B3D] grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs">
          <div className="md:col-span-4 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="text-[#94A3B8] whitespace-nowrap shrink-0">Giọng mặc định</span>
            <select
              value={project.settings.ttsVoice}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  settings: { ...p.settings, ttsVoice: e.target.value },
                }))
              }
              className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#F1F5F9]"
            >
              <option value="default">Mặc định (VieNeu local / Tự chọn)</option>
              {allVoices.map((v) => (
                <option key={`${v.source}-${v.id}`} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <span className="text-[#94A3B8] whitespace-nowrap shrink-0">Tốc độ</span>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={project.settings.ttsSpeed}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  settings: { ...p.settings, ttsSpeed: Number(e.target.value) },
                }))
              }
              className="flex-1 min-w-0 accent-[#3B82F6]"
            />
            <span className="font-mono tabular-nums text-[#F1F5F9] w-10 text-right shrink-0">
              {project.settings.ttsSpeed.toFixed(2)}x
            </span>
          </div>

          <div className="md:col-span-5 flex flex-wrap items-center justify-between md:justify-end gap-3">
            {busyAction ? (
              <button
                type="button"
                onClick={onCancelCurrent}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-md whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Hủy ({busyAction})
              </button>
            ) : (
              <button
                type="button"
                onClick={onSynthesizeAll}
                className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-medium bg-[#1E293B] hover:bg-[#273549] text-[#F1F5F9] border border-[#334155] rounded-md whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5 text-[#60A5FA]" />
                Tạo giọng đọc ({synthesizedCount}/{totalLines})
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums">
              <span className="text-[#94A3B8]">
                {project.script.shots.length} cảnh · {totalLines} câu
              </span>
              <span
                className={
                  timeline.totalDurationMs >= 60000
                    ? 'text-[#4ADE80] font-semibold'
                    : 'text-[#FBBF24] font-semibold'
                }
              >
                {formatTimecode(timeline.totalDurationMs)} ({timeline.totalFrames}f)
              </span>
            </div>
          </div>
        </div>

        {ttsProgress && (
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2 text-xs text-[#93C5FD]">
              <span className="truncate">{ttsProgress.label}</span>
              <span className="font-mono tabular-nums shrink-0">
                {ttsProgress.done}/{ttsProgress.total}
              </span>
            </div>
            <div className="h-1.5 bg-[#0F131C] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#3B82F6] transition-all duration-150"
                style={{ width: `${Math.round((ttsProgress.done / Math.max(1, ttsProgress.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {lineError && (
          <div className="p-3 bg-[#2A1215] border border-[#7F1D1D] rounded text-xs text-[#FCA5A5] break-words">
            {lineError}
          </div>
        )}

        {importErrors.length > 0 && (
          <div className="p-3 bg-[#2A1215] border border-[#7F1D1D] rounded text-xs text-[#FCA5A5] space-y-1">
            <div className="font-semibold">Lỗi khi nạp tệp kịch bản JSON:</div>
            <ul className="list-disc pl-4 space-y-0.5 font-mono break-words">
              {importErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {shortWarning && (
          <div className="p-3.5 bg-[#291D0B] border border-[#854D0E] rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2 text-xs text-[#FDE68A] min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5 sm:mt-0" />
              <span>{shortWarning.message}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onAddBrollPause}
                className="px-3 py-1.5 text-xs font-medium bg-[#151A26] hover:bg-[#1E293B] text-[#FDE68A] border border-[#854D0E] rounded whitespace-nowrap"
              >
                Thêm cảnh nghỉ / B-roll
              </button>
            </div>
          </div>
        )}
        {(resolvedStyles.usedLookIds.length > 1 ||
          resolvedStyles.errors.length > 0 ||
          resolvedStyles.warnings.some(
            (w) =>
              w.code === 'LOOK_SWITCH_MID_SENTENCE' ||
              w.code === 'EXCESSIVE_LOOK_SWITCHES' ||
              w.code === 'PACK_CONFLICT',
          )) && (
          <div className="p-3 bg-[#0F131C] border border-[#232B3D] rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-[#CBD5E1]">
              <span className="font-semibold text-[#F1F5F9]">Đa Look theo cảnh:</span>
              <span className="font-mono text-[#93C5FD]">{resolvedStyles.usedLookIds.join(' · ')}</span>
              <span className="text-[#64748B]">|</span>
              <span className="font-mono text-[#94A3B8]">
                {resolvedStyles.lookSwitchCount}/{resolvedStyles.maxRecommendedSwitches} lần đổi Look
              </span>
            </div>
            {resolvedStyles.errors.length > 0 ? (
              <span className="text-[#FCA5A5] font-medium">
                {resolvedStyles.errors.length} lỗi Look cần sửa
              </span>
            ) : resolvedStyles.warnings.some((w) => w.code === 'LOOK_SWITCH_MID_SENTENCE' || w.code === 'EXCESSIVE_LOOK_SWITCHES') ? (
              <span className="text-[#FDE68A]">Có cảnh báo chuyển Look</span>
            ) : (
              <span className="text-[#4ADE80]">Nhất quán đa Look đạt chuẩn</span>
            )}
          </div>
        )}
        {/* Nạp nhanh 3 kịch bản mẫu v3.2 (>=60s) theo 3 Combo & Chủ đề khác nhau */}
        <div className="pt-3 border-t border-[#232B3D] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#F1F5F9]">Kịch bản mẫu v3.2 (≥ 60s · Đa Look)</span>
            <span className="text-[11px] text-[#94A3B8]">
              Bấm để nạp thử ngay kèm Combo phong cách & danh sách dữ kiện cần kiểm chứng
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {SAMPLE_SCRIPTS_V32.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  const nextStyle = normalizeProjectStyleConfig(preset.script.style ?? DEFAULT_PROJECT_STYLE);
                  onUpdateProject((prev) => ({
                    ...prev,
                    style: nextStyle,
                    settings: syncSettingsWithStyle(prev.settings, nextStyle),
                    script: preset.script,
                  }));
                }}
                className="text-left p-2.5 rounded-md bg-[#0F131C] hover:bg-[#1B2232] border border-[#232B3D] hover:border-[#3B82F6] transition-colors space-y-0.5"
              >
                <div className="text-xs font-semibold text-[#F1F5F9] truncate">{preset.title}</div>
                <div className="text-[11px] text-[#94A3B8] line-clamp-2">{preset.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Danh sách dữ kiện / số liệu cần kiểm chứng (claims[]) */}
        <div className="pt-3 border-t border-[#232B3D] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#F1F5F9]">Kiểm duyệt dữ kiện & số liệu (claims[])</span>
              {(() => {
                const claims = project.script.claims ?? [];
                const unverified = claims.filter((c) => !c.verified).length;
                if (claims.length === 0) {
                  return <span className="text-[11px] text-[#64748B]">Chưa có dữ kiện</span>;
                }
                return unverified > 0 ? (
                  <span className="text-[11px] text-[#FDE68A]">
                    Còn {unverified}/{claims.length} mục chưa xác minh
                  </span>
                ) : (
                  <span className="text-[11px] text-[#4ADE80]">
                    Đã xác minh {claims.length}/{claims.length}
                  </span>
                );
              })()}
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateProject((prev) => ({
                  ...prev,
                  script: {
                    ...prev.script,
                    claims: [
                      ...(prev.script.claims ?? []),
                      { text: 'Nhập dữ kiện/số liệu cần đối chiếu nguồn...', source: '', verified: false },
                    ],
                  },
                }))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#0F131C] hover:bg-[#1E293B] text-[#93C5FD] border border-[#2B354B] rounded"
            >
              <Plus className="w-3 h-3" />
              Thêm dữ kiện
            </button>
          </div>

          {(project.script.claims ?? []).length > 0 && (
            <div className="space-y-2">
              {(project.script.claims ?? []).map((claim, cIdx) => (
                <div
                  key={cIdx}
                  className="p-2.5 bg-[#0F131C] border border-[#232B3D] rounded-md grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-xs"
                >
                  <label className="md:col-span-2 inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={claim.verified}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          script: {
                            ...prev.script,
                            claims: (prev.script.claims ?? []).map((c, idx) =>
                              idx === cIdx ? { ...c, verified: e.target.checked } : c,
                            ),
                          },
                        }))
                      }
                      className="accent-[#22C55E]"
                    />
                    <span className={claim.verified ? 'text-[#4ADE80]' : 'text-[#FDE68A]'}>
                      {claim.verified ? 'Đã kiểm' : 'Chưa kiểm'}
                    </span>
                  </label>
                  <input
                    value={claim.text}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        script: {
                          ...prev.script,
                          claims: (prev.script.claims ?? []).map((c, idx) =>
                            idx === cIdx ? { ...c, text: e.target.value } : c,
                          ),
                        },
                      }))
                    }
                    placeholder="Nội dung khẳng định / số liệu..."
                    className="md:col-span-5 h-8 px-2.5 bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                  />
                  <input
                    value={claim.source}
                    onChange={(e) =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        script: {
                          ...prev.script,
                          claims: (prev.script.claims ?? []).map((c, idx) =>
                            idx === cIdx ? { ...c, source: e.target.value } : c,
                          ),
                        },
                      }))
                    }
                    placeholder="Nguồn đối chiếu (không tự bịa nguồn)..."
                    className="md:col-span-4 h-8 px-2.5 bg-[#151A26] border border-[#2B354B] rounded text-[#CBD5E1]"
                  />
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          script: {
                            ...prev.script,
                            claims: (prev.script.claims ?? []).filter((_, idx) => idx !== cIdx),
                          },
                        }))
                      }
                      title="Xóa dữ kiện"
                      className="p-1.5 text-[#64748B] hover:text-[#F87171]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Danh sách từng cảnh SH001..SH030 */}
      <div className="space-y-4">
        {project.script.shots.map((shot, sIdx) => {
          const tShot = timeline.shots[sIdx];
          return (
            <div key={shot.id} className="bg-[#151A26] border border-[#232B3D] rounded-lg p-4 sm:p-5 space-y-4">
              {/* Tiêu đề cảnh + Thời lượng + Nút xóa */}
              <div className="space-y-3 pb-3.5 border-b border-[#232B3D]">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-sm font-semibold text-[#60A5FA] tabular-nums shrink-0">
                    {shot.id}
                  </span>
                  <input
                    value={shot.title ?? ''}
                    onChange={(e) => updateShot(sIdx, (s) => ({ ...s, title: e.target.value }))}
                    placeholder="Tiêu đề cảnh..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-sm font-medium bg-[#0F131C]/50 hover:bg-[#0F131C] border border-transparent hover:border-[#2B354B] focus:border-[#3B82F6] focus:bg-[#0F131C] rounded text-[#F1F5F9] focus:outline-none"
                  />
                  <span className="font-mono text-xs text-[#94A3B8] tabular-nums shrink-0">
                    {tShot ? `${(tShot.durationMs / 1000).toFixed(1)}s` : ''}
                  </span>
                  {project.script.shots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeShot(sIdx)}
                      title="Xóa cảnh này"
                      className="p-1.5 text-[#64748B] hover:text-[#F87171] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* 3 cột bằng nhau: Bối cảnh / Máy quay / Chuyển cảnh */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <select
                    value={shot.backgroundId}
                    onChange={(e) => updateShot(sIdx, (s) => ({ ...s, backgroundId: e.target.value }))}
                    className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                  >
                    {BACKGROUND_MANIFEST.map((bg) => (
                      <option key={bg.id} value={bg.id}>
                        Bối cảnh: {bg.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={shot.camera}
                    onChange={(e) =>
                      updateShot(sIdx, (s) => ({ ...s, camera: e.target.value as Shot['camera'] }))
                    }
                    className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                  >
                    {CameraMoveSchema.options.map((cam) => (
                      <option key={cam} value={cam}>
                        Máy quay: {CAMERA_LABELS[cam]}
                      </option>
                    ))}
                  </select>

                  <select
                    value={shot.transition}
                    onChange={(e) =>
                      updateShot(sIdx, (s) => ({ ...s, transition: e.target.value as Shot['transition'] }))
                    }
                    className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                  >
                    {TransitionSchema.options.map((tr) => (
                      <option key={tr} value={tr}>
                        Chuyển: {TRANSITION_LABELS[tr]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Hàng ghi đè phong cách theo cảnh (v3.2): Look / Loại cảnh / Thời tiết / Bong bóng thoại */}
                {(() => {
                  const inferredType = inferSceneType({ ...shot, sceneType: undefined });
                  const shotIssues = [...resolvedStyles.errors, ...resolvedStyles.warnings].filter(
                    (w) => w.shotId === shot.id,
                  );
                  const primaryLookName =
                    defaultStyleRegistry.getManifest(projectStyle.primaryLook)?.name ?? projectStyle.primaryLook;
                  const lookOutOfBounds =
                    Boolean(shot.look) && !projectStyle.allowedLooks.includes(shot.look!);

                  return (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                        <select
                          value={shot.look ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateShot(sIdx, (s) => {
                              if (!val) {
                                const { look: _removed, ...rest } = s;
                                return rest;
                              }
                              return { ...s, look: val };
                            });
                          }}
                          className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                        >
                          <option value="">Look: Theo dự án ({primaryLookName})</option>
                          {projectStyle.allowedLooks.map((lookId) => {
                            const manifest = defaultStyleRegistry.getManifest(lookId);
                            return (
                              <option key={lookId} value={lookId}>
                                Look: {manifest?.name ?? lookId}
                              </option>
                            );
                          })}
                          {lookOutOfBounds && shot.look && (
                            <option value={shot.look}>Look: {shot.look} (ngoài danh sách cho phép)</option>
                          )}
                        </select>

                        <select
                          value={shot.sceneType ?? ''}
                          onChange={(e) => {
                            const val = e.target.value as SceneType | '';
                            updateShot(sIdx, (s) => {
                              if (!val) {
                                const { sceneType: _removed, ...rest } = s;
                                return rest;
                              }
                              return { ...s, sceneType: val };
                            });
                          }}
                          className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                        >
                          <option value="">Loại cảnh: Tự động ({SCENE_TYPE_LABELS[inferredType]})</option>
                          {SceneTypeSchema.options.map((st) => (
                            <option key={st} value={st}>
                              Loại cảnh: {SCENE_TYPE_LABELS[st]}
                            </option>
                          ))}
                        </select>

                        <select
                          value={shot.weather ?? 'none'}
                          onChange={(e) => {
                            const val = e.target.value as WeatherFx;
                            updateShot(sIdx, (s) => ({
                              ...s,
                              weather: val === 'none' ? undefined : val,
                            }));
                          }}
                          className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                        >
                          {WeatherFxSchema.options.map((wf) => (
                            <option key={wf} value={wf}>
                              Thời tiết: {WEATHER_FX_LABELS[wf]}
                            </option>
                          ))}
                        </select>

                        <select
                          value={shot.showSpeechBubble === false ? 'hide' : 'show'}
                          onChange={(e) => {
                            const hide = e.target.value === 'hide';
                            updateShot(sIdx, (s) => ({
                              ...s,
                              showSpeechBubble: hide ? false : true,
                            }));
                          }}
                          className="w-full min-w-0 h-9 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#E2E8F0]"
                        >
                          <option value="show">Bong bóng thoại: Hiển thị</option>
                          <option value="hide">Bong bóng thoại: Ẩn (ưu tiên phụ đề)</option>
                        </select>
                      </div>

                      {(() => {
                        const resolvedShot = resolvedStyles.shots[sIdx];
                        if (!resolvedShot?.isLookSwitch) return null;
                        const prevName =
                          defaultStyleRegistry.getManifest(resolvedShot.prevLookId ?? '')?.name ??
                          resolvedShot.prevLookId;
                        const currName = resolvedShot.lookAdapter.manifest.name;
                        const autoUpgraded = shot.transition === 'cut' && resolvedShot.effectiveTransition !== 'cut';
                        return (
                          <div className="px-3 py-1.5 bg-[#0F131C] border border-[#2B354B] rounded text-[11px] text-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Chuyển Look: <strong className="text-[#94A3B8]">{prevName}</strong> →{' '}
                              <strong className="text-[#93C5FD]">{currName}</strong>
                            </span>
                            <span className="font-mono text-[#94A3B8]">
                              Chuyển cảnh: {TRANSITION_LABELS[resolvedShot.effectiveTransition]}
                              {autoUpgraded ? ' (tự nâng từ Cắt thẳng)' : ''}
                            </span>
                          </div>
                        );
                      })()}

                      {shotIssues.length > 0 && (
                        <div className="px-3 py-2 bg-[#291D0B] border border-[#854D0E] rounded text-[11px] text-[#FDE68A] space-y-0.5">
                          {shotIssues.map((iss, i) => (
                            <div key={`${iss.code}-${i}`}>{iss.message}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Chế độ nhân vật & Chọn đồ họa giải thích nguyên lý chia 2 cột đều */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 bg-[#0F131C]/70 border border-[#232B3D] rounded-md">
                  <span className="text-[#94A3B8] shrink-0">Hiển thị nhân vật</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateShot(sIdx, (s) => {
                        if (s.characters.length === 0) {
                          const defaultChar = s.lines[0]?.speaker ?? project.characters[0]?.id ?? 'minh-nv';
                          return {
                            ...s,
                            characters: [
                              {
                                characterId: defaultChar,
                                slot: 'center',
                                facing: 'right',
                                initialPose: 'talk',
                                initialEmotion: 'neutral',
                                scale: 1,
                                motion: 'none',
                                startAtMs: 0,
                              },
                            ],
                          };
                        }
                        return { ...s, characters: [] };
                      })
                    }
                    className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                      shot.characters.length === 0
                        ? 'bg-[#1D4ED8]/20 border-[#3B82F6] text-[#93C5FD]'
                        : 'bg-[#151A26] border-[#2B354B] text-[#CBD5E1] hover:border-[#3B82F6]'
                    }`}
                  >
                    {shot.characters.length === 0
                      ? 'Thuần minh họa (ẩn người)'
                      : `${shot.characters.length} nhân vật (nhấn để ẩn)`}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0F131C]/70 border border-[#232B3D] rounded-md">
                  <span className="text-[#94A3B8] shrink-0">Đồ họa nguyên lý</span>
                  <select
                    value={shot.explainer?.type ?? ''}
                    onChange={(e) => {
                      const val = e.target.value as ExplainerType | '';
                      if (!val) {
                        updateShot(sIdx, (s) => {
                          const { explainer: _removed, ...rest } = s;
                          return rest;
                        });
                        return;
                      }
                      const starterByType: Record<ExplainerType, ExplainerBlock> = {
                        counter: {
                          type: 'counter',
                          title: 'Chỉ số trọng tâm',
                          unit: '%',
                          items: [{ label: 'Hiệu suất đạt được', value: 85, color: '#38BDF8' }],
                        },
                        'bar-chart': {
                          type: 'bar-chart',
                          title: 'Phân bổ các thành phần',
                          unit: '%',
                          items: [
                            { label: 'Thành phần A', value: 50, color: '#38BDF8' },
                            { label: 'Thành phần B', value: 30, color: '#22C55E' },
                            { label: 'Thành phần C', value: 20, color: '#F59E0B' },
                          ],
                        },
                        'flow-steps': {
                          type: 'flow-steps',
                          title: 'Cơ chế 3 bước vận hành',
                          unit: '',
                          items: [
                            { label: 'Bước 1: Đầu vào năng lượng', value: 1, color: '#38BDF8' },
                            { label: 'Bước 2: Xử lý trung tâm', value: 2, color: '#F59E0B' },
                            { label: 'Bước 3: Tạo kết quả đầu ra', value: 3, color: '#22C55E' },
                          ],
                        },
                        compare: {
                          type: 'compare',
                          title: 'So sánh trực quan',
                          unit: 'đơn vị',
                          items: [
                            { label: 'Cách truyền thống', value: 40, color: '#F97316' },
                            { label: 'Cách tối ưu', value: 95, color: '#22C55E' },
                          ],
                        },
                      };
                      updateShot(sIdx, (s) => ({
                        ...s,
                        explainer: s.explainer ? { ...s.explainer, type: val } : starterByType[val],
                      }));
                    }}
                    className="min-w-0 max-w-[240px] flex-1 h-8 px-2 bg-[#151A26] border border-[#2B354B] rounded text-[#E2E8F0]"
                  >
                    <option value="">Không dùng đồ họa</option>
                    {ExplainerTypeSchema.options.map((et) => (
                      <option key={et} value={et}>
                        {EXPLAINER_TYPE_LABELS[et]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Bộ chỉnh sửa chi tiết khối đồ họa nguyên lý (nếu bật) */}
              {shot.explainer && (
                <div className="p-3.5 bg-[#0F131C] border border-[#23324D] rounded-md space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-8">
                      <label className="block text-[11px] text-[#94A3B8] mb-1">Tiêu đề bảng nguyên lý</label>
                      <input
                        value={shot.explainer.title}
                        onChange={(e) =>
                          updateShot(sIdx, (s) =>
                            s.explainer ? { ...s, explainer: { ...s.explainer, title: e.target.value } } : s,
                          )
                        }
                        className="w-full min-w-0 h-9 px-2.5 bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-[#94A3B8] mb-1">Đơn vị hiển thị (tuỳ chọn)</label>
                      <input
                        value={shot.explainer.unit}
                        placeholder="tr, %, năm..."
                        onChange={(e) =>
                          updateShot(sIdx, (s) =>
                            s.explainer ? { ...s, explainer: { ...s.explainer, unit: e.target.value } } : s,
                          )
                        }
                        className="w-full min-w-0 h-9 px-2.5 bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    {shot.explainer.items.map((item, iIdx) => (
                      <div key={iIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          value={item.label}
                          placeholder="Nhãn mục..."
                          onChange={(e) =>
                            updateShot(sIdx, (s) => {
                              if (!s.explainer) return s;
                              const nextItems = s.explainer.items.map((it, idx) =>
                                idx === iIdx ? { ...it, label: e.target.value } : it,
                              );
                              return { ...s, explainer: { ...s.explainer, items: nextItems } };
                            })
                          }
                          className="sm:col-span-6 h-8 px-2.5 bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                        />
                        <div className="sm:col-span-6 flex items-center gap-2">
                          <input
                            type="number"
                            value={item.value}
                            onChange={(e) =>
                              updateShot(sIdx, (s) => {
                                if (!s.explainer) return s;
                                const nextItems = s.explainer.items.map((it, idx) =>
                                  idx === iIdx ? { ...it, value: Number(e.target.value) || 0 } : it,
                                );
                                return { ...s, explainer: { ...s.explainer, items: nextItems } };
                              })
                            }
                            className="flex-1 min-w-0 h-8 px-2 font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                          />
                          <input
                            type="color"
                            value={item.color ?? '#38BDF8'}
                            onChange={(e) =>
                              updateShot(sIdx, (s) => {
                                if (!s.explainer) return s;
                                const nextItems = s.explainer.items.map((it, idx) =>
                                  idx === iIdx ? { ...it, color: e.target.value.toUpperCase() } : it,
                                );
                                return { ...s, explainer: { ...s.explainer, items: nextItems } };
                              })
                            }
                            className="w-12 h-8 bg-[#151A26] border border-[#2B354B] rounded cursor-pointer shrink-0"
                          />
                          {shot.explainer && shot.explainer.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateShot(sIdx, (s) => {
                                  if (!s.explainer) return s;
                                  return {
                                    ...s,
                                    explainer: {
                                      ...s.explainer,
                                      items: s.explainer.items.filter((_, idx) => idx !== iIdx),
                                    },
                                  };
                                })
                              }
                              className="text-[#64748B] hover:text-[#F87171] px-1.5 shrink-0"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {shot.explainer.items.length < 5 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateShot(sIdx, (s) => {
                            if (!s.explainer) return s;
                            return {
                              ...s,
                              explainer: {
                                ...s.explainer,
                                items: [
                                  ...s.explainer.items,
                                  { label: `Mục ${s.explainer.items.length + 1}`, value: 25, color: '#38BDF8' },
                                ],
                              },
                            };
                          })
                        }
                        className="text-[#60A5FA] hover:text-[#93C5FD]"
                      >
                        + Thêm mục số liệu / bước
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Đạo cụ & Vật thể chuyển động trong cảnh */}
              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#94A3B8]">
                  <span>Đạo cụ & vật thể động ({shot.props.length}/8):</span>
                  {shot.props.length < 8 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const pid = e.target.value;
                        if (!pid) return;
                        updateShot(sIdx, (s) => ({
                          ...s,
                          props: [
                            ...s.props,
                            { propId: pid, layer: 'mid', x: 540, y: 900, scale: 1.0, motion: 'float', startAtMs: 0 },
                          ],
                        }));
                      }}
                      className="h-8 px-2.5 bg-[#0F131C] border border-[#2B354B] rounded text-[#93C5FD]"
                    >
                      <option value="">+ Thêm vật thể / đạo cụ</option>
                      {PROP_MANIFEST.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {shot.props.length > 0 && (
                  <div className="space-y-1.5">
                    {shot.props.map((pr, pIdx) => (
                      <div
                        key={`${pr.propId}-${pIdx}`}
                        className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 bg-[#0F131C] border border-[#232B3D] rounded text-[#CBD5E1]"
                      >
                        <div className="md:col-span-3 flex items-center justify-between gap-2 min-w-0">
                          <span className="font-medium text-[#F1F5F9] truncate">
                            {PROP_MANIFEST.find((x) => x.id === pr.propId)?.label ?? pr.propId}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateShot(sIdx, (s) => ({ ...s, props: s.props.filter((_, idx) => idx !== pIdx) }))
                            }
                            title="Xóa đạo cụ"
                            className="md:hidden text-[#64748B] hover:text-[#F87171] px-1 shrink-0"
                          >
                            ×
                          </button>
                        </div>

                        <div className="md:col-span-3">
                          <select
                            value={pr.motion ?? 'none'}
                            onChange={(e) => {
                              const nextMotion = e.target.value as PropMotion;
                              updateShot(sIdx, (s) => ({
                                ...s,
                                props: s.props.map((item, idx) =>
                                  idx === pIdx
                                    ? {
                                        ...item,
                                        motion: nextMotion,
                                        ...(nextMotion === 'move-to'
                                          ? { toX: item.toX ?? Math.min(900, item.x + 260), toY: item.toY ?? item.y }
                                          : {}),
                                      }
                                    : item,
                                ),
                              }));
                            }}
                            className="w-full h-8 px-2 bg-[#151A26] border border-[#2B354B] rounded text-[#93C5FD]"
                          >
                            {PropMotionSchema.options.map((m) => (
                              <option key={m} value={m}>
                                {PROP_MOTION_LABELS[m]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-5 flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-[#94A3B8]">
                            X
                            <input
                              type="number"
                              min={0}
                              max={1080}
                              value={Math.round(pr.x)}
                              onChange={(e) =>
                                updateShot(sIdx, (s) => ({
                                  ...s,
                                  props: s.props.map((item, idx) =>
                                    idx === pIdx
                                      ? { ...item, x: Math.max(0, Math.min(1080, Number(e.target.value) || 0)) }
                                      : item,
                                  ),
                                }))
                              }
                              className="w-16 h-8 px-1.5 font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                            />
                          </label>

                          <label className="inline-flex items-center gap-1 text-[#94A3B8]">
                            Y
                            <input
                              type="number"
                              min={0}
                              max={1920}
                              value={Math.round(pr.y)}
                              onChange={(e) =>
                                updateShot(sIdx, (s) => ({
                                  ...s,
                                  props: s.props.map((item, idx) =>
                                    idx === pIdx
                                      ? { ...item, y: Math.max(0, Math.min(1920, Number(e.target.value) || 0)) }
                                      : item,
                                  ),
                                }))
                              }
                              className="w-16 h-8 px-1.5 font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                            />
                          </label>

                          {pr.motion === 'move-to' && (
                            <>
                              <label className="inline-flex items-center gap-1 text-[#94A3B8]">
                                → X
                                <input
                                  type="number"
                                  min={0}
                                  max={1080}
                                  value={Math.round(pr.toX ?? pr.x)}
                                  onChange={(e) =>
                                    updateShot(sIdx, (s) => ({
                                      ...s,
                                      props: s.props.map((item, idx) =>
                                        idx === pIdx
                                          ? { ...item, toX: Math.max(0, Math.min(1080, Number(e.target.value) || 0)) }
                                          : item,
                                      ),
                                    }))
                                  }
                                  className="w-16 h-8 px-1.5 font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                                />
                              </label>
                              <label className="inline-flex items-center gap-1 text-[#94A3B8]">
                                → Y
                                <input
                                  type="number"
                                  min={0}
                                  max={1920}
                                  value={Math.round(pr.toY ?? pr.y)}
                                  onChange={(e) =>
                                    updateShot(sIdx, (s) => ({
                                      ...s,
                                      props: s.props.map((item, idx) =>
                                        idx === pIdx
                                          ? { ...item, toY: Math.max(0, Math.min(1920, Number(e.target.value) || 0)) }
                                          : item,
                                      ),
                                    }))
                                  }
                                  className="w-16 h-8 px-1.5 font-mono tabular-nums bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9]"
                                />
                              </label>
                            </>
                          )}
                        </div>

                        <div className="hidden md:flex md:col-span-1 justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              updateShot(sIdx, (s) => ({ ...s, props: s.props.filter((_, idx) => idx !== pIdx) }))
                            }
                            title="Xóa đạo cụ"
                            className="text-[#64748B] hover:text-[#F87171] px-1.5"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Danh sách câu thoại */}
              <div className="space-y-3">
                {shot.lines.map((line, lIdx) => {
                  const key = makeLineKey(shot.id, lIdx);
                  const audioMeta = project.audioMap[key];
                  const normalized = normalizeVietnameseForTts(line.text);
                  const isSynth = lineBusyKey === key;

                  return (
                    <div
                      key={key}
                      className="p-3.5 bg-[#0F131C] border border-[#232B3D] rounded-md space-y-2.5"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:flex-wrap items-center gap-2">
                          <select
                            value={line.speaker}
                            onChange={(e) => {
                              const newSpeaker = e.target.value;
                              updateShot(sIdx, (s) => {
                                // Nếu đang ở chế độ thuần minh họa (0 nhân vật), giữ nguyên characters = [] và chỉ đổi giọng đọc
                                if (s.characters.length === 0) {
                                  return {
                                    ...s,
                                    lines: s.lines.map((ln, i) =>
                                      i === lIdx ? { ...ln, speaker: newSpeaker } : ln,
                                    ),
                                  };
                                }
                                const hasChar = s.characters.some((c) => c.characterId === newSpeaker);
                                const nextChars = hasChar
                                  ? s.characters
                                  : [
                                      ...s.characters,
                                      {
                                        characterId: newSpeaker,
                                        slot: 'right' as const,
                                        facing: 'left' as const,
                                        initialPose: 'idle' as const,
                                        initialEmotion: 'neutral' as const,
                                        scale: 1,
                                        motion: 'none' as const,
                                        startAtMs: 0,
                                      },
                                    ];
                                return {
                                  ...s,
                                  characters: nextChars,
                                  lines: s.lines.map((ln, i) =>
                                    i === lIdx ? { ...ln, speaker: newSpeaker } : ln,
                                  ),
                                };
                              });
                            }}
                            className="w-full lg:w-auto h-8 px-2 bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9] font-medium"
                          >
                            {project.characters.map((ch) => (
                              <option key={ch.id} value={ch.id}>
                                {ch.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={line.emotion}
                            onChange={(e) =>
                              updateShot(sIdx, (s) => ({
                                ...s,
                                lines: s.lines.map((ln, i) =>
                                  i === lIdx ? { ...ln, emotion: e.target.value as Emotion } : ln,
                                ),
                              }))
                            }
                            className="w-full lg:w-auto h-8 px-2 bg-[#151A26] border border-[#2B354B] rounded text-[#CBD5E1]"
                          >
                            {EmotionSchema.options.map((em) => (
                              <option key={em} value={em}>
                                Cảm xúc: {EMOTION_LABELS[em]}
                              </option>
                            ))}
                          </select>

                          <select
                            value={line.pose ?? 'talk'}
                            onChange={(e) =>
                              updateShot(sIdx, (s) => ({
                                ...s,
                                lines: s.lines.map((ln, i) =>
                                  i === lIdx ? { ...ln, pose: e.target.value as Pose } : ln,
                                ),
                              }))
                            }
                            className="w-full lg:w-auto h-8 px-2 bg-[#151A26] border border-[#2B354B] rounded text-[#CBD5E1]"
                          >
                            {PoseSchema.options.map((ps) => (
                              <option key={ps} value={ps}>
                                Tư thế: {POSE_LABELS[ps]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 font-mono tabular-nums shrink-0">
                          {audioMeta ? (
                            <span className="text-[#4ADE80]">
                              {(audioMeta.durationMs / 1000).toFixed(2)}s ·{' '}
                              {audioMeta.provider === 'vieneu-local' ? 'VieNeu' : 'Gemini'}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">Chưa đọc</span>
                          )}

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isSynth}
                              onClick={() => synthOneLine(shot.id, lIdx, line.speaker, line.text, line.emotion)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 bg-[#1E293B] hover:bg-[#273549] text-[#E2E8F0] rounded whitespace-nowrap"
                            >
                              <Volume2 className="w-3 h-3" />
                              {isSynth ? 'Đang tạo...' : 'Đọc câu'}
                            </button>

                            {audioMeta && (
                              <button
                                type="button"
                                onClick={() => playLineAudio(audioMeta.fileName)}
                                className="inline-flex items-center gap-1 h-8 px-2.5 bg-[#16A34A]/20 hover:bg-[#16A34A]/30 text-[#4ADE80] rounded whitespace-nowrap"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                Nghe
                              </button>
                            )}

                            {shot.lines.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateShot(sIdx, (s) => ({
                                    ...s,
                                    lines: s.lines.filter((_, i) => i !== lIdx),
                                  }))
                                }
                                className="text-[#64748B] hover:text-[#F87171] p-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={line.text}
                        onChange={(e) =>
                          updateShot(sIdx, (s) => ({
                            ...s,
                            lines: s.lines.map((ln, i) => (i === lIdx ? { ...ln, text: e.target.value } : ln)),
                          }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#151A26] border border-[#2B354B] rounded text-[#F1F5F9] focus:outline-none focus:border-[#3B82F6]"
                      />

                      {normalized !== line.text.trim() && (
                        <div className="text-[11px] text-[#94A3B8] break-words">
                          Chuẩn hóa TTS: <span className="text-[#CBD5E1]">{normalized}</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    updateShot(sIdx, (s) => ({
                      ...s,
                      lines: [
                        ...s.lines,
                        {
                          speaker: s.characters[0]?.characterId ?? project.characters[0]?.id ?? 'minh-nv',
                          text: 'Câu thoại tiếp theo...',
                          emotion: 'neutral',
                          pose: 'talk',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 text-xs text-[#60A5FA] hover:text-[#93C5FD]"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm câu thoại vào cảnh {shot.id}
                </button>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={addNewShot}
          className="w-full py-3 border border-dashed border-[#334155] hover:border-[#3B82F6] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] rounded-lg transition-colors"
        >
          + Thêm cảnh mới vào cuối kịch bản
        </button>
      </div>
    </div>
  );
}
