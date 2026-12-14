import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FileJson,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  buildEpisodeMarkdown,
  buildShotPlanMarkdown,
  PRODUCTION_PROFILE_LIST,
  resolveProductionProfile,
} from '../../../shared/productionStandard';
import type { Project } from '../../../shared/schemas';
import {
  buildScriptPromptSpec,
  parseAndValidateScriptJson,
  type ScriptImportValidationResult,
} from '../../../shared/scriptSpec';
import { buildTimeline, makeLineKey } from '../../../shared/timeline';
import { VI } from '../../i18n/vi';
import {
  mapRuntimeErrorToFriendly,
  mapValidationIssueToFriendly,
  type ErrorTargetSection,
  type ErrorTargetTab,
  type FriendlyIssue,
} from '../../lib/errorMapper';
import { formatDurationVietnamese, formatEtaVietnamese } from '../../lib/formatters';
import { studioApi, type SystemCapabilities } from '../../services/apiClient';
import {
  GEMINI_FALLBACK_VOICES,
  inferVoiceGender,
  synthesizeSingleLine,
  type LocalTtsHealth,
  type TtsVoiceOption,
} from '../../services/ttsClient';
import {
  Accordion,
  Button,
  Card,
  ConfirmDialog,
  FileDropzone,
  FormField,
  Input,
  Select,
  Slider,
  StatusPill,
  Stepper,
  Switch,
  Textarea,
  type StepperItem,
} from '../../ui';
import { StyleStudioSection } from './StyleStudioSection';

export interface CreateViewProps {
  project: Project;
  capabilities: SystemCapabilities | null;
  localTtsHealth: LocalTtsHealth | null;
  localVoices: readonly TtsVoiceOption[];
  checkingTts: boolean;
  pipelineRunning: boolean;
  pipelineStages: readonly StepperItem[];
  pipelineError: { message: string; detail: string; failedStageId: string } | null;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onRefreshTts: (url: string) => void;
  onApplyImportedScript: (validation: ScriptImportValidationResult, replaceCharacters: boolean) => Promise<void>;
  onRunPipeline: () => void;
  onCancelPipeline: () => void;
  onJumpTo: (target: { tab: ErrorTargetTab; shotId?: string; section?: ErrorTargetSection }) => void;
  onNotify: (tone: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function CreateView({
  project,
  capabilities,
  localTtsHealth,
  localVoices,
  checkingTts,
  pipelineRunning,
  pipelineStages,
  pipelineError,
  onUpdateProject,
  onRefreshTts,
  onApplyImportedScript,
  onRunPipeline,
  onCancelPipeline,
  onJumpTo,
  onNotify,
}: CreateViewProps) {
  const [targetShotCount, setTargetShotCount] = useState(() =>
    Math.max(5, Math.min(30, project.script.shots.length || 10)),
  );
  const [directorNotes, setDirectorNotes] = useState('');
  const [jsonDraft, setJsonDraft] = useState('');
  const [validation, setValidation] = useState<ScriptImportValidationResult | null>(null);
  const [replaceChars, setReplaceChars] = useState(true);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [auditioningGender, setAuditioningGender] = useState<'male' | 'female' | null>(null);
  const [newPronFrom, setNewPronFrom] = useState('');
  const [newPronTo, setNewPronTo] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeProfile = useMemo(
    () => resolveProductionProfile(project.settings.productionProfileId),
    [project.settings.productionProfileId],
  );
  const pronunciationEntries = useMemo(
    () => Object.entries(project.settings.ttsPronunciationMap ?? {}),
    [project.settings.ttsPronunciationMap],
  );

  const timeline = useMemo(
    () => buildTimeline(project.script, project.audioMap, project.settings),
    [project.script, project.audioMap, project.settings],
  );

  const summaryStats = useMemo(() => {
    let totalLines = 0;
    let readyWav = 0;
    for (const shot of project.script.shots) {
      shot.lines.forEach((_, idx) => {
        totalLines += 1;
        if (project.audioMap[makeLineKey(shot.id, idx)]) readyWav += 1;
      });
    }
    const unverifiedClaims = (project.script.claims ?? []).filter((c) => !c.verified).length;
    const estRunSec = Math.max(15, Math.round((totalLines - readyWav) * 2.5 + (timeline.totalDurationMs / 1000) * 0.9));
    return {
      shotCount: project.script.shots.length,
      totalLines,
      readyWav,
      unverifiedClaims,
      estRunSec,
    };
  }, [project.script, project.audioMap, timeline.totalDurationMs]);

  const maleVoiceOptions = useMemo(() => {
    const locals = localVoices.filter((v) => inferVoiceGender(v) !== 'female');
    const geminis = GEMINI_FALLBACK_VOICES.filter((v) => v.gender === 'male');
    return [
      { value: 'auto', label: 'Tự động chọn giọng Nam phù hợp nhất' },
      ...locals.map((v) => ({ value: v.id, label: v.label })),
      ...geminis.map((v) => ({ value: v.id, label: v.label })),
    ];
  }, [localVoices]);

  const femaleVoiceOptions = useMemo(() => {
    const locals = localVoices.filter((v) => inferVoiceGender(v) !== 'male');
    const geminis = GEMINI_FALLBACK_VOICES.filter((v) => v.gender === 'female');
    return [
      { value: 'auto', label: 'Tự động chọn giọng Nữ phù hợp nhất' },
      ...locals.map((v) => ({ value: v.id, label: v.label })),
      ...geminis.map((v) => ({ value: v.id, label: v.label })),
    ];
  }, [localVoices]);

  const friendlyValidationIssues = useMemo<FriendlyIssue[]>(() => {
    if (!validation) return [];
    const shotIds = validation.script?.shots.map((s) => s.id) ?? project.script.shots.map((s) => s.id);
    return [
      ...validation.errors.map((e, i) => mapValidationIssueToFriendly(e, 'error', i, shotIds)),
      ...validation.warnings.map((w, i) => mapValidationIssueToFriendly(w, 'warning', i, shotIds)),
    ];
  }, [validation, project.script.shots]);

  const handleDownloadPrompt = () => {
    const promptText = buildScriptPromptSpec(project, {
      shotCount: targetShotCount,
      extraNotes: directorNotes,
    });
    const blob = new Blob([promptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yeu-cau-kich-ban-${targetShotCount}-canh.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', `Đã tải tệp yêu cầu (.txt) kèm chuẩn ${activeProfile.name}.`);
  };

  const handleDownloadShotPlan = () => {
    const episodeMd = buildEpisodeMarkdown(project, timeline, activeProfile.id);
    const shotPlanMd = buildShotPlanMarkdown(project, timeline, activeProfile.id);
    const combined = `${episodeMd}\n---\n\n${shotPlanMd}`;
    const blob = new Blob([combined], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shot-plan-${project.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'Đã tải bảng Shot Plan & Episode (.md) chuẩn Phụ lục E.');
  };

  const handleSelectProfile = (profileId: string) => {
    const nextProfile = resolveProductionProfile(profileId);
    onUpdateProject((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        productionProfileId: nextProfile.id,
        ttsPronunciationMap: {
          ...nextProfile.defaultPronunciationMap,
          ...(prev.settings.ttsPronunciationMap ?? {}),
        },
      },
      style: {
        ...prev.style,
        sceneQuality: nextProfile.recommendedSceneQuality,
        autoDirect: nextProfile.recommendedAutoDirect,
      },
    }));
    onNotify(
      'info',
      `Đã áp dụng hồ sơ "${nextProfile.name}" (bật 3D chiều sâu & đạo diễn góc máy tự động).`,
    );
  };

  const handleAddPronunciationPair = () => {
    const src = newPronFrom.trim();
    const dst = newPronTo.trim();
    if (!src || !dst) return;
    onUpdateProject((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ttsPronunciationMap: {
          ...(prev.settings.ttsPronunciationMap ?? {}),
          [src]: dst,
        },
      },
    }));
    setNewPronFrom('');
    setNewPronTo('');
    onNotify('success', `Đã thêm quy tắc phát âm TTS: "${src}" → "${dst}" (phụ đề vẫn giữ "${src}").`);
  };

  const handleRemovePronunciationPair = (key: string) => {
    onUpdateProject((prev) => {
      const next = { ...(prev.settings.ttsPronunciationMap ?? {}) };
      delete next[key];
      return {
        ...prev,
        settings: { ...prev.settings, ttsPronunciationMap: next },
      };
    });
  };

  const runValidateDraft = (rawText: string) => {
    setJsonDraft(rawText);
    if (!rawText.trim()) {
      setValidation(null);
      return;
    }
    const res = parseAndValidateScriptJson(rawText, project);
    setValidation(res);
  };

  const handleDropFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      runValidateDraft(content);
      onNotify('info', `Đã đọc tệp ${file.name}. Kiểm tra bảng kết quả bên dưới rồi bấm Nạp kịch bản.`);
    };
    reader.onerror = () => {
      onNotify('error', 'Không thể đọc tệp vừa chọn vì trình duyệt không truy cập được. Hãy thử chọn lại tệp.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const commitImport = async () => {
    if (!validation?.ok) return;
    setImporting(true);
    try {
      await onApplyImportedScript(validation, replaceChars);
      setConfirmImportOpen(false);
    } finally {
      setImporting(false);
    }
  };

  const handleClickImport = () => {
    const current = validation ?? parseAndValidateScriptJson(jsonDraft, project);
    setValidation(current);
    if (!current.ok) {
      onNotify('error', 'Không thể nạp kịch bản vì vẫn còn lỗi cần sửa trong bảng kiểm duyệt bên dưới.');
      return;
    }
    if (Object.keys(project.audioMap).length > 0) {
      setConfirmImportOpen(true);
    } else {
      void commitImport();
    }
  };

  const handleAuditionVoice = async (gender: 'male' | 'female') => {
    setAuditioningGender(gender);
    try {
      const sampleText =
        gender === 'female'
          ? 'Xin chào, đây là giọng đọc nữ thử nghiệm cho video hoạt hình Cartoon Studio.'
          : 'Xin chào, đây là giọng đọc nam thử nghiệm cho video hoạt hình Cartoon Studio.';
      const voiceOverride = gender === 'female' ? project.settings.ttsFemaleVoice : project.settings.ttsMaleVoice;
      const sampleChar = project.characters.find((c) => c.gender === gender);
      const res = await synthesizeSingleLine({
        project,
        shotId: 'AUDITION',
        lineIndex: gender === 'female' ? 1 : 0,
        text: sampleText,
        emotion: 'happy',
        speakerId: sampleChar?.id,
        localVoices,
        voiceOverride,
      });
      const url = studioApi.audioUrl(project.id, res.meta.fileName);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      await audio.play();
      onNotify('success', `Đang phát giọng ${gender === 'female' ? 'Nữ' : 'Nam'} (${res.meta.voice}).`);
    } catch (err) {
      const friendly = mapRuntimeErrorToFriendly(err, 'nghe thử giọng đọc');
      onNotify('error', friendly.message);
    } finally {
      setAuditioningGender(null);
    }
  };

  const ttsConnected = Boolean(localTtsHealth?.reachable);
  const geminiReady = Boolean(capabilities?.geminiConfigured);

  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-text">Tạo video từng bước</h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Hoàn thành 5 bước theo thứ tự bên dưới để đi từ ý tưởng đến video dọc 9:16 hoàn chỉnh.
          </p>
        </div>
        <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />} onClick={() => onJumpTo({ tab: 'script' })}>
          Mở trình sửa Kịch bản ({summaryStats.shotCount} cảnh)
        </Button>
      </div>

      {/* BƯỚC 1: Chủ đề & số cảnh */}
      <Card
        stepNumber={1}
        title="Chủ đề & số cảnh"
        subtitle="Mô tả ý tưởng chính của video và độ dài mong muốn (5–30 cảnh)."
        badge={
          <StatusPill tone={project.script.meta.topic.trim() ? 'success' : 'warning'} dot>
            {project.script.meta.topic.trim() ? 'Đã nhập' : 'Cần nhập'}
          </StatusPill>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-9">
            <FormField label="Chủ đề video" required hint="Nêu câu hỏi hoặc tình huống cụ thể để AI tạo kịch bản hấp dẫn hơn.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  value={project.script.meta.topic}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      script: { ...prev.script, meta: { ...prev.script.meta, topic: e.target.value } },
                    }))
                  }
                  placeholder="Ví dụ: Lương 10 triệu một tháng có mua được nhà ở thành phố không?"
                />
              )}
            </FormField>
          </div>
          <div className="md:col-span-3">
            <FormField label="Số cảnh mục tiêu (5–30)" hint="Khuyên dùng 8–12 cảnh cho 60–90s.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  type="number"
                  min={5}
                  max={30}
                  aria-describedby={describedBy}
                  className="font-mono tabular-nums"
                  value={targetShotCount}
                  onChange={(e) => setTargetShotCount(Math.max(5, Math.min(30, Number(e.target.value) || 5)))}
                />
              )}
            </FormField>
          </div>
          <div className="md:col-span-12">
            <FormField
              label="Hồ sơ chuẩn sản xuất (cartoon-studio-production)"
              hint="Tự động bơm 4 Luật Đạo diễn, chuẩn nhịp cảnh và kiểm định trước khi xuất vào quy trình tạo video."
            >
              {() => (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {PRODUCTION_PROFILE_LIST.map((profile) => {
                    const active = profile.id === activeProfile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => handleSelectProfile(profile.id)}
                        className={`text-left p-3 rounded-[var(--radius-md)] border transition-colors ${
                          active
                            ? 'border-primary bg-primary-soft/40'
                            : 'border-border bg-surface-subtle/40 hover:border-border-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-text">{profile.name}</span>
                          <span className="text-[10px] font-mono text-primary">{profile.badge}</span>
                        </div>
                        <p className="text-[11px] text-text-muted mt-1 leading-relaxed line-clamp-2">
                          {profile.shortDescription}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </FormField>
          </div>
          <div className="md:col-span-12">
            <FormField label="Ghi chú đạo diễn (tùy chọn)" hint="Sẽ tự động đính kèm vào tệp yêu cầu AI (.txt) ở Bước 4.">
              {({ id, describedBy }) => (
                <Textarea
                  id={id}
                  rows={2}
                  aria-describedby={describedBy}
                  value={directorNotes}
                  onChange={(e) => setDirectorNotes(e.target.value)}
                  placeholder="Ví dụ: Kể theo giọng gần gũi đời thường, có 1 biểu đồ so sánh rõ ràng ở giữa video..."
                />
              )}
            </FormField>
          </div>
        </div>
      </Card>

      {/* BƯỚC 2: Phong cách */}
      <Card
        stepNumber={2}
        title="Phong cách & Không khí"
        subtitle="Chọn tổ hợp 1-chạm hoặc tinh chỉnh Look hình ảnh, chủ đề, công thức kể chuyện và phụ đề."
        badge={<StatusPill tone="info">{project.style.primaryLook}</StatusPill>}
      >
        <StyleStudioSection project={project} onUpdateProject={onUpdateProject} />
      </Card>

      {/* BƯỚC 3 & BƯỚC 4: 2 cột cân đối trên desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* BƯỚC 3: Giọng đọc */}
        <Card
          stepNumber={3}
          title="Giọng đọc tiếng Việt"
          subtitle="Chọn giọng Nam / Nữ mặc định và bấm Nghe thử trước khi chạy hàng loạt."
          className="lg:col-span-5"
          badge={
            <StatusPill tone={ttsConnected ? 'success' : geminiReady ? 'info' : 'warning'} dot>
              {ttsConnected ? 'VieNeu cục bộ' : geminiReady ? 'Gemini dự phòng' : 'Chưa kết nối'}
            </StatusPill>
          }
        >
          <div className="space-y-4">
            <div className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-text">
                  {ttsConnected
                    ? `VieNeu-TTS đang chạy (${localVoices.length} giọng)`
                    : 'VieNeu-TTS cục bộ đang tắt'}
                </p>
                <p className="text-text-muted mt-0.5 truncate">
                  {ttsConnected
                    ? `${localTtsHealth?.engine ?? 'vieneu-tts'} · ${localTtsHealth?.sampleRate ?? 24000} Hz`
                    : geminiReady
                      ? 'Tự động chuyển sang Gemini TTS khi tạo giọng.'
                      : 'Chạy start-tts.bat để bật giọng đọc cục bộ miễn phí.'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={checkingTts}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => onRefreshTts(project.settings.ttsBaseUrl)}
              >
                Kiểm tra
              </Button>
            </div>

            {/* Giọng Nam + Nghe thử */}
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <FormField label="Giọng Nam mặc định">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={project.settings.ttsMaleVoice}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, ttsMaleVoice: e.target.value },
                        }))
                      }
                      options={maleVoiceOptions}
                    />
                  )}
                </FormField>
              </div>
              <Button
                variant="secondary"
                loading={auditioningGender === 'male'}
                leftIcon={<Volume2 className="w-4 h-4" />}
                onClick={() => void handleAuditionVoice('male')}
              >
                {VI.app.actions.audition}
              </Button>
            </div>

            {/* Giọng Nữ + Nghe thử */}
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <FormField label="Giọng Nữ mặc định">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={project.settings.ttsFemaleVoice}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, ttsFemaleVoice: e.target.value },
                        }))
                      }
                      options={femaleVoiceOptions}
                    />
                  )}
                </FormField>
              </div>
              <Button
                variant="secondary"
                loading={auditioningGender === 'female'}
                leftIcon={<Volume2 className="w-4 h-4" />}
                onClick={() => void handleAuditionVoice('female')}
              >
                {VI.app.actions.audition}
              </Button>
            </div>

            {/* Cấu hình kỹ thuật TTS trong Nâng cao */}
            <Accordion title="Cấu hình máy chủ TTS & tốc độ đọc" subtitle={`Tốc độ ${project.settings.ttsSpeed.toFixed(2)}× · ${project.settings.ttsBaseUrl}`}>
              <div className="space-y-4">
                <FormField label="Địa chỉ máy chủ VieNeu-TTS cục bộ" hint="Mặc định: http://127.0.0.1:8000 hoặc :8123">
                  {({ id, describedBy }) => (
                    <Input
                      id={id}
                      aria-describedby={describedBy}
                      className="font-mono text-xs"
                      value={project.settings.ttsBaseUrl}
                      onChange={(e) =>
                        onUpdateProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, ttsBaseUrl: e.target.value },
                        }))
                      }
                    />
                  )}
                </FormField>

                <Slider
                  label="Tốc độ đọc mặc định"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={project.settings.ttsSpeed}
                  valueLabel={`${project.settings.ttsSpeed.toFixed(2)}×`}
                  onChange={(v) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ttsSpeed: v },
                    }))
                  }
                />

                <Switch
                  checked={project.settings.ttsPreferLocal}
                  onChange={(checked) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ttsPreferLocal: checked },
                    }))
                  }
                  label="Ưu tiên VieNeu-TTS cục bộ"
                />
                <Switch
                  checked={project.settings.ttsFallbackGemini}
                  onChange={(checked) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ttsFallbackGemini: checked },
                    }))
                  }
                  label="Tự động dùng Gemini TTS khi máy chủ cục bộ tắt"
                />

                {/* Bản đồ phát âm TTS (Mục 9 cartoon-studio-production) */}
                <div className="pt-2 border-t border-border space-y-2">
                  <div className="text-xs font-semibold text-text">
                    Bản đồ phát âm TTS ({pronunciationEntries.length} từ)
                  </div>
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    Chỉ thay đổi cách đọc khi gửi sang giọng TTS (ví dụ <span className="font-mono">Boong → Bong</span>),
                    giữ nguyên chính tả gốc trên phụ đề và file SRT.
                  </p>
                  {pronunciationEntries.length > 0 && (
                    <div className="space-y-1.5">
                      {pronunciationEntries.map(([src, dst]) => (
                        <div
                          key={src}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-surface border border-border text-xs"
                        >
                          <span className="font-mono text-text truncate">
                            {src} <span className="text-text-muted">→</span> {dst}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePronunciationPair(src)}
                            className="text-text-muted hover:text-danger transition-colors"
                            title="Xóa quy tắc này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-12 gap-1.5 items-center">
                    <div className="col-span-5">
                      <Input
                        value={newPronFrom}
                        onChange={(e) => setNewPronFrom(e.target.value)}
                        placeholder="Từ gốc (vd: Boong)"
                        className="!text-xs !py-1.5"
                      />
                    </div>
                    <div className="col-span-5">
                      <Input
                        value={newPronTo}
                        onChange={(e) => setNewPronTo(e.target.value)}
                        placeholder="Đọc TTS (vd: Bong)"
                        className="!text-xs !py-1.5"
                      />
                    </div>
                    <div className="col-span-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        disabled={!newPronFrom.trim() || !newPronTo.trim()}
                        onClick={handleAddPronunciationPair}
                        aria-label="Thêm quy tắc phát âm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Accordion>
          </div>
        </Card>

        {/* BƯỚC 4: Lấy & nạp kịch bản JSON */}
        <Card
          stepNumber={4}
          title="Lấy & nạp kịch bản JSON"
          subtitle="Tải tệp yêu cầu cho AI, sau đó kéo-thả tệp .json hoặc dán trực tiếp (hỗ trợ cả khối ```json)."
          className="lg:col-span-7"
          headerAction={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ClipboardList className="w-4 h-4" />}
                onClick={handleDownloadShotPlan}
              >
                Shot Plan (.md)
              </Button>
              <Button variant="soft" size="sm" leftIcon={<Download className="w-4 h-4" />} onClick={handleDownloadPrompt}>
                Tải yêu cầu (.txt)
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <FileDropzone
              title="Kéo-thả tệp kịch bản .json vào đây hoặc bấm để chọn"
              hint="Tự động nhận diện định dạng Script JSON v3.1 & v3.2"
              onFileSelected={handleDropFile}
            />

            <FormField label="Hoặc dán trực tiếp nội dung JSON từ AI">
              {({ id }) => (
                <Textarea
                  id={id}
                  rows={5}
                  className="font-mono text-xs"
                  value={jsonDraft}
                  onChange={(e) => runValidateDraft(e.target.value)}
                  placeholder='Dán nguyên phản hồi từ ChatGPT / Gemini (có hoặc không có ```json ... ```)...'
                />
              )}
            </FormField>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Switch
                checked={replaceChars}
                onChange={setReplaceChars}
                label="Cập nhật cả danh sách nhân vật đi kèm JSON"
              />
              <Button
                variant="secondary"
                leftIcon={<FileJson className="w-4 h-4" />}
                disabled={!jsonDraft.trim()}
                loading={importing}
                onClick={handleClickImport}
              >
                {VI.app.actions.importScript}
              </Button>
            </div>

            {/* Bảng Lỗi / Cảnh báo thân thiện có nút Đến chỗ lỗi */}
            {validation && (
              <div className="rounded-[var(--radius-md)] border border-border bg-surface-subtle/50 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border bg-surface-subtle">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text">
                    {validation.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-success" strokeWidth={2} />
                    ) : (
                      <XCircle className="w-4 h-4 text-danger" strokeWidth={2} />
                    )}
                    <span>
                      {validation.ok
                        ? `Hợp lệ: ${validation.script?.shots.length ?? 0} cảnh sẵn sàng nạp`
                        : `Phát hiện ${validation.errors.length} lỗi cần sửa trước khi nạp`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusPill tone={validation.errors.length > 0 ? 'danger' : 'success'}>
                      {validation.errors.length} lỗi
                    </StatusPill>
                    <StatusPill tone={validation.warnings.length > 0 ? 'warning' : 'neutral'}>
                      {validation.warnings.length} cảnh báo
                    </StatusPill>
                  </div>
                </div>

                {friendlyValidationIssues.length > 0 && (
                  <ul className="divide-y divide-border max-h-64 overflow-y-auto">
                    {friendlyValidationIssues.map((issue) => (
                      <li key={issue.id} className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 text-xs">
                        <div className="flex items-start gap-2 min-w-0">
                          {issue.severity === 'error' ? (
                            <XCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-0.5 min-w-0">
                            <span className="font-semibold text-text">{issue.locationLabel}</span>
                            <p className="text-text-muted leading-relaxed">{issue.message}</p>
                          </div>
                        </div>
                        {issue.jumpTo && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="self-start sm:self-center text-primary"
                            onClick={() => onJumpTo(issue.jumpTo!)}
                          >
                            {issue.jumpTo.actionLabel}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* BƯỚC 5: Chạy trọn quy trình */}
      <Card
        stepNumber={5}
        title="Chạy trọn quy trình tạo video"
        subtitle="Kiểm tra nhanh tóm tắt bên dưới rồi bấm chạy 1 chạm để tự động tạo giọng đọc, dựng timeline, kết xuất và kiểm thử QA."
        badge={
          <StatusPill tone={pipelineRunning ? 'primary' : summaryStats.shotCount > 0 ? 'success' : 'neutral'} dot>
            {pipelineRunning ? 'Đang chạy' : 'Sẵn sàng'}
          </StatusPill>
        }
      >
        <div className="space-y-4">
          {/* Tóm tắt trước khi chạy */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <SummaryStat label="Số cảnh" value={`${summaryStats.shotCount}`} />
            <SummaryStat label="Thời lượng ước tính" value={formatDurationVietnamese(timeline.totalDurationMs)} />
            <SummaryStat label="Giọng đọc đã có" value={`${summaryStats.readyWav}/${summaryStats.totalLines}`} />
            <SummaryStat
              label="Ước lượng chạy"
              value={formatEtaVietnamese(summaryStats.estRunSec).replace('Còn khoảng ', '~')}
              warn={summaryStats.unverifiedClaims > 0 ? `${summaryStats.unverifiedClaims} claims chưa duyệt` : undefined}
            />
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
              label="Hiển thị phụ đề trực tiếp trên video khi xuất"
              description={
                project.settings.captionsEnabled
                  ? 'Đang BẬT — video xuất ra sẽ có phụ đề tiếng Việt ở phần dưới khung hình (kèm tệp .srt rời).'
                  : 'Đang TẮT — xuất video sạch không hiển thị chữ phụ đề trên khung hình (vẫn xuất kèm tệp .srt rời).'
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {pipelineRunning ? (
              <Button variant="danger" size="lg" leftIcon={<X className="w-4 h-4" />} onClick={onCancelPipeline}>
                Hủy quy trình đang chạy
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                leftIcon={<Play className="w-4 h-4" />}
                disabled={summaryStats.shotCount === 0}
                onClick={onRunPipeline}
              >
                {VI.app.actions.runPipeline}
              </Button>
            )}
            <Button variant="secondary" onClick={() => onJumpTo({ tab: 'preview' })}>
              Xem trước khung hình 9:16
            </Button>
          </div>

          <Stepper steps={pipelineStages} orientation="horizontal" />

          {pipelineError && (
            <div role="alert" className="p-3.5 rounded-[var(--radius-md)] bg-danger-soft border border-danger/30 space-y-1.5 text-xs">
              <div className="font-semibold text-danger flex items-center gap-1.5">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{pipelineError.message}</span>
              </div>
              {pipelineError.detail && <p className="text-text-muted leading-relaxed">{pipelineError.detail}</p>}
            </div>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmImportOpen}
        onClose={() => setConfirmImportOpen(false)}
        onConfirm={() => void commitImport()}
        loading={importing}
        tone="primary"
        title="Nạp kịch bản mới vào dự án?"
        description="Dự án hiện đang có tệp giọng đọc WAV của kịch bản cũ. Khi nạp kịch bản mới, các câu thoại thay đổi sẽ cần tổng hợp lại giọng đọc (những câu giống hệt vẫn dùng lại cache)."
        confirmLabel="Nạp kịch bản mới"
      />
    </div>
  );
}

function SummaryStat({ label, value, warn }: { label: string; value: string; warn?: string }) {
  return (
    <div className="p-3 rounded-[var(--radius-md)] bg-surface-subtle border border-border">
      <div className="text-[11px] font-medium text-text-muted">{label}</div>
      <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-text mt-0.5">{value}</div>
      {warn && <div className="text-[11px] text-warning mt-0.5">{warn}</div>}
    </div>
  );
}
