import type { Project } from '../../shared/schemas';
import { buildTimeline, makeLineKey } from '../../shared/timeline';
import { resolveProjectStyles } from '../../styles';
import type { SystemCapabilities } from '../services/apiClient';
import type { LocalTtsHealth } from '../services/ttsClient';

export type TabId = 'studio' | 'script' | 'characters' | 'preview' | 'export';

export type StepBadgeState = 'pending' | 'attention' | 'done';

export interface StepStatusSummary {
  stepId: TabId;
  state: StepBadgeState;
  badgeLabel: 'Chưa làm' | 'Cần chú ý' | 'Hoàn tất';
  reason: string;
  issueCount: number;
  canProceed: boolean;
}

export interface StepStatusInput {
  project: Project | null;
  capabilities?: SystemCapabilities | null;
  localTtsHealth?: LocalTtsHealth | null;
  hasExportedSuccessfully?: boolean;
}

function makeBadgeLabel(state: StepBadgeState): 'Chưa làm' | 'Cần chú ý' | 'Hoàn tất' {
  if (state === 'done') return 'Hoàn tất';
  if (state === 'attention') return 'Cần chú ý';
  return 'Chưa làm';
}

/**
 * Suy ra trạng thái 5 bước theo hành trình từ dữ liệu thật của dự án.
 * Hoàn toàn thuần TypeScript và tất định.
 */
export function computeAllStepStatuses(input: StepStatusInput): Record<TabId, StepStatusSummary> {
  const { project, capabilities, localTtsHealth, hasExportedSuccessfully = false } = input;

  if (!project) {
    const empty = (stepId: TabId, reason: string): StepStatusSummary => ({
      stepId,
      state: 'pending',
      badgeLabel: 'Chưa làm',
      reason,
      issueCount: 0,
      canProceed: false,
    });
    return {
      studio: empty('studio', 'Đang tải dự án.'),
      script: empty('script', 'Chưa có kịch bản.'),
      characters: empty('characters', 'Chưa có nhân vật.'),
      preview: empty('preview', 'Chưa có timeline để xem trước.'),
      export: empty('export', 'Chưa đủ dữ liệu để xuất video.'),
    };
  }

  const shots = project.script.shots;
  const charIds = new Set(project.characters.map((c) => c.id));
  const styleWarnings = shots.length > 0 ? resolveProjectStyles(project.script, project.style).warnings : [];
  const ttsReady = Boolean(localTtsHealth?.reachable || (project.settings.ttsFallbackGemini && capabilities?.geminiConfigured));

  // Đếm tổng câu thoại và tỷ lệ phủ WAV
  let totalLines = 0;
  let readyWavLines = 0;
  let emptyLines = 0;
  let missingSpeakers = 0;
  for (const shot of shots) {
    for (const c of shot.characters) {
      if (!charIds.has(c.characterId)) missingSpeakers += 1;
    }
    shot.lines.forEach((line, idx) => {
      totalLines += 1;
      if (!line.text.trim()) emptyLines += 1;
      if (!charIds.has(line.speaker)) missingSpeakers += 1;
      const key = makeLineKey(shot.id, idx);
      if (project.audioMap[key]) readyWavLines += 1;
    });
  }

  const timeline = shots.length > 0 ? buildTimeline(project.script, project.audioMap, project.settings) : null;
  const totalDurationMs = timeline?.totalDurationMs ?? 0;
  const unverifiedClaims = (project.script.claims ?? []).filter((c) => !c.verified).length;
  const topicFilled = project.script.meta.topic.trim().length > 0;

  // 1. Tạo video
  let studioState: StepBadgeState = 'pending';
  let studioReason = 'Nhập chủ đề, chọn phong cách và nạp kịch bản để bắt đầu.';
  let studioIssues = 0;
  if (topicFilled && shots.length > 0) {
    const ttsProblem = capabilities !== undefined && localTtsHealth !== undefined && !ttsReady ? 1 : 0;
    studioIssues = styleWarnings.length + ttsProblem;
    if (studioIssues > 0) {
      studioState = 'attention';
      studioReason =
        ttsProblem > 0
          ? 'Chưa kết nối giọng đọc cục bộ hoặc dịch vụ giọng đọc dự phòng.'
          : `Có ${styleWarnings.length} cảnh báo cần lưu ý trong cấu hình Phong cách.`;
    } else {
      studioState = 'done';
      studioReason = 'Chủ đề, phong cách và cấu hình đầu vào đã sẵn sàng.';
    }
  } else if (topicFilled) {
    studioState = 'attention';
    studioIssues = 1;
    studioReason = 'Đã có chủ đề nhưng chưa có cảnh nào trong kịch bản.';
  }

  // 2. Kịch bản
  let scriptState: StepBadgeState = 'pending';
  let scriptReason = 'Chưa có cảnh nào trong kịch bản.';
  let scriptIssues = 0;
  if (shots.length > 0) {
    const durationWarn = totalDurationMs < 60_000 ? 1 : 0;
    scriptIssues = emptyLines + missingSpeakers + unverifiedClaims + durationWarn;
    if (scriptIssues > 0) {
      scriptState = 'attention';
      if (emptyLines > 0) scriptReason = `Còn ${emptyLines} câu thoại đang bỏ trống.`;
      else if (missingSpeakers > 0) scriptReason = `Có ${missingSpeakers} tham chiếu nhân vật chưa khớp danh sách.`;
      else if (unverifiedClaims > 0) scriptReason = `Còn ${unverifiedClaims} khẳng định số liệu chưa xác minh nguồn.`;
      else scriptReason = 'Tổng thời lượng hiện dưới mức khuyến nghị 60 giây.';
    } else {
      scriptState = 'done';
      scriptReason = `${shots.length} cảnh hợp lệ, không còn cảnh báo chặn.`;
    }
  }

  // 3. Nhân vật
  let charState: StepBadgeState = 'pending';
  let charReason = 'Chưa có nhân vật nào trong dự án.';
  let charIssues = 0;
  if (project.characters.length > 0) {
    if (missingSpeakers > 0) {
      charState = 'attention';
      charIssues = missingSpeakers;
      charReason = `Kịch bản đang gọi ${missingSpeakers} mã nhân vật chưa tồn tại.`;
    } else {
      charState = 'done';
      charReason = `${project.characters.length} nhân vật đã khớp 100% với kịch bản.`;
    }
  }

  // 4. Xem trước
  let previewState: StepBadgeState = 'pending';
  let previewReason = 'Cần có ít nhất 1 cảnh trong kịch bản để dựng timeline.';
  let previewIssues = 0;
  if (shots.length > 0 && totalDurationMs > 0) {
    const missingWav = Math.max(0, totalLines - readyWavLines);
    if (totalLines > 0 && missingWav > 0) {
      previewState = 'attention';
      previewIssues = missingWav;
      previewReason = `Đã dựng hình nhưng còn thiếu ${missingWav}/${totalLines} câu giọng đọc WAV.`;
    } else {
      previewState = 'done';
      previewReason = 'Timeline và giọng đọc WAV đã đồng bộ đầy đủ để xem trước.';
    }
  }

  // 5. Xuất video
  let exportState: StepBadgeState = 'pending';
  let exportReason = 'Hoàn thiện kịch bản và giọng đọc trước khi xuất video.';
  let exportIssues = 0;
  if (shots.length > 0) {
    const missingWav = Math.max(0, totalLines - readyWavLines);
    const shortDuration = totalDurationMs < 60_000 ? 1 : 0;
    const missingFfmpeg = capabilities && !capabilities.ffmpegAvailable ? 1 : 0;
    exportIssues = (missingWav > 0 ? 1 : 0) + shortDuration + missingFfmpeg + (unverifiedClaims > 0 ? 1 : 0);

    if (hasExportedSuccessfully) {
      exportState = 'done';
      exportReason = 'Đã xuất video thành công. Bạn có thể tải tệp hoặc xuất lại.';
    } else if (exportIssues === 0) {
      exportState = 'done';
      exportReason = 'Đạt đủ toàn bộ kiểm tra trước khi xuất (Preflight).';
    } else {
      exportState = 'attention';
      if (missingWav > 0) exportReason = `Còn thiếu ${missingWav} câu giọng đọc WAV trước khi xuất.`;
      else if (shortDuration > 0) exportReason = 'Thời lượng video hiện dưới 60 giây.';
      else if (missingFfmpeg > 0) exportReason = 'Chưa có trình đóng gói MP4 cục bộ — có thể xuất tạm định dạng WebM.';
      else exportReason = `Còn ${unverifiedClaims} thông tin số liệu chưa xác minh.`;
    }
  }

  return {
    studio: {
      stepId: 'studio',
      state: studioState,
      badgeLabel: makeBadgeLabel(studioState),
      reason: studioReason,
      issueCount: studioIssues,
      canProceed: true,
    },
    script: {
      stepId: 'script',
      state: scriptState,
      badgeLabel: makeBadgeLabel(scriptState),
      reason: scriptReason,
      issueCount: scriptIssues,
      canProceed: shots.length > 0,
    },
    characters: {
      stepId: 'characters',
      state: charState,
      badgeLabel: makeBadgeLabel(charState),
      reason: charReason,
      issueCount: charIssues,
      canProceed: true,
    },
    preview: {
      stepId: 'preview',
      state: previewState,
      badgeLabel: makeBadgeLabel(previewState),
      reason: previewReason,
      issueCount: previewIssues,
      canProceed: shots.length > 0 && totalDurationMs > 0,
    },
    export: {
      stepId: 'export',
      state: exportState,
      badgeLabel: makeBadgeLabel(exportState),
      reason: exportReason,
      issueCount: exportIssues,
      canProceed: shots.length > 0,
    },
  };
}
