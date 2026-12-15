import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FileJson,
  Play,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildEpisodeMarkdown,
  buildShotPlanMarkdown,
  PRODUCTION_PROFILE_LIST,
  resolveProductionProfile,
} from '../../../shared/productionStandard';
import {
  getStageDimensionsForAspectRatio,
  type AspectRatio,
  type Project,
} from '../../../shared/schemas';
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
import { type SystemCapabilities } from '../../services/apiClient';
import {
  type LocalTtsHealth,
  type TtsVoiceOption,
} from '../../services/ttsClient';
import {
  Button,
  Card,
  ConfirmDialog,
  FileDropzone,
  FormField,
  Input,
  Select,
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
  pipelineRunning,
  pipelineStages,
  pipelineError,
  onUpdateProject,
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

  const activeProfile = useMemo(
    () => resolveProductionProfile(project.settings.productionProfileId),
    [project.settings.productionProfileId],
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
            <FormField
              label="Tỷ lệ khung hình & Nền tảng (Aspect Ratio)"
              hint="Chọn 9:16 cho Shorts / TikTok hoặc 16:9 ngang cho YouTube dài."
            >
              {() => {
                const currentRatio: AspectRatio =
                  project.settings.aspectRatio ?? (project.settings.width > project.settings.height ? '16:9' : '9:16');
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          value: '9:16' as const,
                          title: '9:16 Dọc (Shorts / TikTok)',
                          desc: '1080×1920 · Diễn hoạt dọc tập trung nhân vật & phụ đề đáy',
                        },
                        {
                          value: '16:9' as const,
                          title: '16:9 Ngang (YouTube Long-form)',
                          desc: '1920×1080 · Bối cảnh rộng điện ảnh & thẻ giải thích ngang',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = currentRatio === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onUpdateProject((prev) => {
                              const fullDims = getStageDimensionsForAspectRatio(opt.value, 'final-1080p');
                              return {
                                ...prev,
                                settings: {
                                  ...prev.settings,
                                  aspectRatio: opt.value,
                                  width: fullDims.width,
                                  height: fullDims.height,
                                },
                              };
                            })
                          }
                          className={`text-left p-3 rounded-[var(--radius-md)] border transition-colors ${
                            active
                              ? 'border-primary bg-primary-soft/40'
                              : 'border-border bg-surface-subtle/40 hover:border-border-strong'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-text">{opt.title}</span>
                            <span className="text-[10px] font-mono text-primary">{opt.value}</span>
                          </div>
                          <p className="text-[11px] text-text-muted mt-1">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                );
              }}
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

      {/* BƯỚC 3: Lấy & nạp kịch bản JSON */}
      <Card
        stepNumber={3}
        title="Lấy & nạp kịch bản JSON"
        subtitle="Tải tệp yêu cầu cho AI, sau đó kéo-thả tệp .json hoặc dán trực tiếp (hỗ trợ cả khối ```json)."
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
                  placeholder='Dán nguyên nội dung JSON kịch bản vào đây (có hoặc không có ```json ... ```)...'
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

      {/* BƯỚC 4: Chạy trọn quy trình */}
      <Card
        stepNumber={4}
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
