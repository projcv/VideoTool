import { describe, expect, it } from 'vitest';
import { createStarterProject } from '../../shared/assets';
import { makeLineKey } from '../../shared/timeline';
import { mapRuntimeErrorToFriendly, mapValidationIssueToFriendly } from '../lib/errorMapper';
import {
  formatBytesVietnamese,
  formatDurationVietnamese,
  formatEtaVietnamese,
  formatTimecodeShort,
} from '../lib/formatters';
import { canRedo, canUndo, createHistoryStack, pushHistory, redoHistory, undoHistory } from '../lib/history';
import { computeAllStepStatuses } from '../lib/stepStatus';

describe('UI Logic thuần (U1) — Formatters, History, ErrorMapper, StepStatus', () => {
  it('định dạng thời gian, ETA và dung lượng chính xác theo chuẩn tiếng Việt', () => {
    expect(formatTimecodeShort(0)).toBe('00:00');
    expect(formatTimecodeShort(64_500)).toBe('01:04');
    expect(formatTimecodeShort(12_450, true)).toBe('00:12.4');

    expect(formatEtaVietnamese(null)).toBe('Đang ước lượng…');
    expect(formatEtaVietnamese(1)).toBe('Sắp xong');
    expect(formatEtaVietnamese(28.2)).toBe('Còn khoảng 29 giây');
    expect(formatEtaVietnamese(120)).toBe('Còn khoảng 2 phút');
    expect(formatEtaVietnamese(75)).toBe('Còn khoảng 1 phút 15 giây');

    expect(formatBytesVietnamese(512)).toBe('512 B');
    expect(formatBytesVietnamese(2048)).toBe('2,0 KB');
    expect(formatBytesVietnamese(18.4 * 1024 * 1024)).toBe('18,4 MB');

    expect(formatDurationVietnamese(12_400)).toBe('12,4 giây');
    expect(formatDurationVietnamese(64_000)).toBe('1 phút 04 giây');
  });

  it('vận hành stack Undo/Redo bất biến và tôn trọng giới hạn lịch sử', () => {
    let stack = createHistoryStack('v1', 3);
    expect(canUndo(stack)).toBe(false);
    expect(canRedo(stack)).toBe(false);

    stack = pushHistory(stack, 'v2');
    stack = pushHistory(stack, 'v3');
    stack = pushHistory(stack, 'v4');
    stack = pushHistory(stack, 'v5'); // quá limit 3 -> cắt v1
    expect(stack.past).toEqual(['v2', 'v3', 'v4']);
    expect(stack.present).toBe('v5');

    stack = undoHistory(stack);
    expect(stack.present).toBe('v4');
    expect(canRedo(stack)).toBe(true);

    stack = redoHistory(stack);
    expect(stack.present).toBe('v5');
    expect(canRedo(stack)).toBe(false);

    // Push nhánh mới sau khi undo sẽ xóa future
    stack = undoHistory(stack);
    stack = pushHistory(stack, 'v4-branch');
    expect(stack.present).toBe('v4-branch');
    expect(stack.future).toEqual([]);
  });

  it('ánh xạ lỗi kiểm duyệt & vận hành sang công thức "Không thể… vì…. Hãy…" kèm đích nhảy', () => {
    const syntax = mapValidationIssueToFriendly('SyntaxError: Unexpected token } in JSON', 'error', 0);
    expect(syntax.message).toMatch(/^Không thể .+ vì .+\. Hãy /);
    expect(syntax.jumpTo?.section).toBe('json');

    const bg = mapValidationIssueToFriendly('SH003: backgroundId "unknown-bg" không tồn tại', 'error', 1);
    expect(bg.message).toContain('SH003');
    expect(bg.jumpTo?.shotId).toBe('SH003');
    expect(bg.jumpTo?.section).toBe('background');

    const speaker = mapValidationIssueToFriendly('shots.1.lines.0.speaker không khớp nhân vật', 'error', 2, ['SH001', 'SH002']);
    expect(speaker.jumpTo?.shotId).toBe('SH002');
    expect(speaker.jumpTo?.section).toBe('lines');

    const ttsErr = mapRuntimeErrorToFriendly(new Error('Không kết nối được tới VieNeu-TTS 127.0.0.1:8000'), 'tạo giọng đọc');
    expect(ttsErr.message).toMatch(/^Không thể .+ vì .+\. Hãy /);
    expect(ttsErr.jumpTo?.section).toBe('tts');
  });

  it('suy ra đúng huy hiệu trạng thái 5 bước từ dữ liệu dự án thực', () => {
    const project = createStarterProject();
    // Dự án khởi tạo chưa có WAV -> Xem trước & Xuất video phải ở trạng thái "attention"
    const beforeWav = computeAllStepStatuses({
      project,
      capabilities: {
        ffmpegAvailable: true,
        ffmpegVersion: '7.0',
        ffprobeAvailable: true,
        serverLocalTtsConfigured: true,
        geminiConfigured: true,
      },
      localTtsHealth: { reachable: true, engine: 'vieneu-tts', sampleRate: 24000 },
    });

    expect(beforeWav.studio.state).toBe('done');
    expect(beforeWav.characters.state).toBe('done');
    expect(beforeWav.preview.state).toBe('attention');
    expect(beforeWav.export.state).toBe('attention');

    // Khi nạp đủ WAV cho mọi câu thoại và tổng thời lượng ≥ 60s -> Xem trước & Xuất video đạt "done"
    for (const shot of project.script.shots) {
      shot.lines.forEach((_, idx) => {
        const key = makeLineKey(shot.id, idx);
        project.audioMap[key] = {
          key,
          shotId: shot.id,
          lineIndex: idx,
          normalizedText: 'mau',
          voice: 'default',
          speed: 1,
          provider: 'vieneu-local',
          cacheHash: `h-${shot.id}-${idx}`,
          fileName: `${shot.id}_${idx}.wav`,
          durationMs: 4800,
          sampleRate: 24000,
          envelope: [0.2, 0.5, 0.3],
          envelopeWindowMs: 50,
        };
      });
    }

    const afterWav = computeAllStepStatuses({
      project,
      capabilities: {
        ffmpegAvailable: true,
        ffmpegVersion: '7.0',
        ffprobeAvailable: true,
        serverLocalTtsConfigured: true,
        geminiConfigured: true,
      },
      localTtsHealth: { reachable: true, engine: 'vieneu-tts', sampleRate: 24000 },
    });

    expect(afterWav.script.state).toBe('done');
    expect(afterWav.preview.state).toBe('done');
    expect(afterWav.export.state).toBe('done');
  });
});
