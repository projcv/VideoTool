import type { Project } from '../../shared/schemas';
import { buildTimeline, makeLineKey } from '../../shared/timeline';
import type { SystemCapabilities } from '../services/apiClient';
import type { LocalTtsHealth } from '../services/ttsClient';

export type TabId = 'script' | 'characters' | 'preview' | 'export';

export type StepBadgeState = 'pending' | 'attention' | 'done';

export interface StepStatusSummary {
  stepId: TabId;
  state: StepBadgeState;
  badgeLabel: 'Chưa làm' | 'Cần chú ý' | 'Hoàn tất';
  reason: string;
  issueCount: number;
  hasBlockingErrors: boolean;
  warnings: string[];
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
 * Suy ra trạng thái 4 bước tinh gọn (Kịch bản -> Tài nguyên -> Xem trước -> Xuất video)
 * từ dữ liệu phiên làm việc hiện tại. Tách bạch rõ blocking errors (chấm đỏ) và warnings (hiện gọn trong bước 1).
 */
export function computeAllStepStatuses(input: StepStatusInput): Record<TabId, StepStatusSummary> {
  const { project, capabilities, hasExportedSuccessfully = false } = input;

  if (!project) {
    const empty = (stepId: TabId, reason: string): StepStatusSummary => ({
      stepId,
      state: 'pending',
      badgeLabel: 'Chưa làm',
      reason,
      issueCount: 0,
      hasBlockingErrors: false,
      warnings: [],
      canProceed: false,
    });
    return {
      script: empty('script', 'Nhập hoặc tạo kịch bản để bắt đầu.'),
      characters: empty('characters', 'Quản lý nhân vật, bối cảnh và đạo cụ dùng lại.'),
      preview: empty('preview', 'Chưa có timeline để xem trước.'),
      export: empty('export', 'Chưa đủ dữ liệu để xuất video.'),
    };
  }

  const shots = project.script.shots;
  const charIds = new Set(project.characters.map((c) => c.id));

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

  // 1. Kịch bản
  let scriptState: StepBadgeState = 'pending';
  let scriptReason = 'Nhập file .vscript.md / .json hoặc thêm cảnh đầu tiên.';
  let scriptIssues = 0;
  let scriptBlocking = false;
  const scriptWarnings: string[] = [];

  if (shots.length > 0) {
    const durationWarn = totalDurationMs < 30_000 ? 1 : 0;
    if (emptyLines > 0) {
      scriptBlocking = true;
      scriptWarnings.push(`Còn ${emptyLines} câu thoại đang bỏ trống nội dung.`);
    }
    if (missingSpeakers > 0) {
      scriptBlocking = true;
      scriptWarnings.push(`Có ${missingSpeakers} tham chiếu nhân vật chưa tồn tại trong danh sách diễn viên.`);
    }
    if (unverifiedClaims > 0) {
      scriptWarnings.push(`Còn ${unverifiedClaims} dữ kiện/số liệu chưa xác minh nguồn.`);
    }
    if (durationWarn > 0) {
      scriptWarnings.push('Tổng thời lượng ước tính đang ngắn dưới 30 giây.');
    }

    scriptIssues = emptyLines + missingSpeakers + unverifiedClaims + durationWarn;
    if (scriptIssues > 0) {
      scriptState = 'attention';
      scriptReason = scriptWarnings[0] ?? 'Có cảnh báo cần kiểm tra trong kịch bản.';
    } else {
      scriptState = 'done';
      scriptReason = `${shots.length} cảnh sẵn sàng, không có lỗi chặn.`;
    }
  }

  // 2. Tài nguyên (Nhân vật, Bối cảnh, Vật thể dùng lại)
  let charState: StepBadgeState = 'done';
  let charReason = `${project.characters.length} nhân vật trong phiên hiện tại.`;
  let charIssues = 0;
  let charBlocking = false;
  const charWarnings: string[] = [];

  if (missingSpeakers > 0) {
    charState = 'attention';
    charIssues = missingSpeakers;
    charBlocking = true;
    charReason = `Kịch bản đang gọi ${missingSpeakers} nhân vật chưa tồn tại.`;
    charWarnings.push(charReason);
  } else if (project.characters.length === 0) {
    charState = 'pending';
    charReason = 'Chưa có nhân vật trong phiên (hoặc dùng chế độ sơ đồ không nhân vật).';
  }

  // 3. Xem trước
  let previewState: StepBadgeState = 'pending';
  let previewReason = 'Cần ít nhất 1 cảnh trong kịch bản để xem trước.';
  let previewIssues = 0;
  const previewWarnings: string[] = [];
  if (shots.length > 0 && totalDurationMs > 0) {
    const missingWav = Math.max(0, totalLines - readyWavLines);
    if (totalLines > 0 && missingWav > 0) {
      previewState = 'attention';
      previewIssues = missingWav;
      previewReason = `Còn thiếu ${missingWav}/${totalLines} câu giọng đọc WAV.`;
      previewWarnings.push(previewReason);
    } else {
      previewState = 'done';
      previewReason = 'Sân khấu và giọng đọc WAV đã đồng bộ đầy đủ.';
    }
  }

  // 4. Xuất video
  let exportState: StepBadgeState = 'pending';
  let exportReason = 'Hoàn thiện kịch bản trước khi xuất video.';
  let exportIssues = 0;
  const exportWarnings: string[] = [];
  if (shots.length > 0) {
    const missingWav = Math.max(0, totalLines - readyWavLines);
    const missingFfmpeg = capabilities && !capabilities.ffmpegAvailable ? 1 : 0;
    exportIssues = (missingWav > 0 ? 1 : 0) + missingFfmpeg;

    if (hasExportedSuccessfully) {
      exportState = 'done';
      exportReason = 'Đã xuất video thành công và lưu kho product/.';
    } else if (exportIssues === 0) {
      exportState = 'done';
      exportReason = 'Sẵn sàng kết xuất MP4 + .vscript.md vào product/.';
    } else {
      exportState = 'attention';
      if (missingWav > 0) {
        exportReason = `Còn thiếu ${missingWav} câu giọng đọc WAV.`;
        exportWarnings.push(exportReason);
      } else {
        exportReason = 'Chưa có FFmpeg cục bộ — có thể xuất WebM trên trình duyệt.';
        exportWarnings.push(exportReason);
      }
    }
  }

  return {
    script: {
      stepId: 'script',
      state: scriptState,
      badgeLabel: makeBadgeLabel(scriptState),
      reason: scriptReason,
      issueCount: scriptIssues,
      hasBlockingErrors: scriptBlocking,
      warnings: scriptWarnings,
      canProceed: shots.length > 0,
    },
    characters: {
      stepId: 'characters',
      state: charState,
      badgeLabel: makeBadgeLabel(charState),
      reason: charReason,
      issueCount: charIssues,
      hasBlockingErrors: charBlocking,
      warnings: charWarnings,
      canProceed: true,
    },
    preview: {
      stepId: 'preview',
      state: previewState,
      badgeLabel: makeBadgeLabel(previewState),
      reason: previewReason,
      issueCount: previewIssues,
      hasBlockingErrors: false,
      warnings: previewWarnings,
      canProceed: shots.length > 0 && totalDurationMs > 0,
    },
    export: {
      stepId: 'export',
      state: exportState,
      badgeLabel: makeBadgeLabel(exportState),
      reason: exportReason,
      issueCount: exportIssues,
      hasBlockingErrors: false,
      warnings: exportWarnings,
      canProceed: shots.length > 0,
    },
  };
}
