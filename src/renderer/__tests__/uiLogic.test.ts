import { describe, expect, it } from 'vitest';
import { getPackById, PRODUCTION_PACK_LIST } from '../../packs';
import { compileInputScript } from '../../packs/scriptCompiler';
import { createStarterProject } from '../../shared/assets';
import { makeLineKey } from '../../shared/timeline';
import {
  ASSET_VAULT_FILTER_LABELS,
  filterVaultAssets,
  isAssetCompatibleWithPack,
  type FilterableVaultAsset,
} from '../features/assets/assetVaultFilter';
import { previewProductSlug } from '../features/export/ExportView';
import { buildCombinedAgentBundle } from '../features/launcher/PackSkillModal';
import {
  canConfirmCompiledImport,
  toggleQuickFixSelection,
} from '../features/script/ScriptImportReviewModal';
import { mapRuntimeErrorToFriendly, mapValidationIssueToFriendly } from '../lib/errorMapper';
import {
  formatBytesVietnamese,
  formatDurationVietnamese,
  formatEtaVietnamese,
  formatTimecodeShort,
} from '../lib/formatters';
import { canRedo, canUndo, createHistoryStack, pushHistory, redoHistory, undoHistory } from '../lib/history';
import { computeAllStepStatuses } from '../lib/stepStatus';
import type { CompilePackScriptResponse, PackContextResponse } from '../services/apiClient';

describe('UI Logic thuần (U1) — Formatters, History, ErrorMapper, StepStatus 4 bước', () => {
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

  it('suy ra đúng trạng thái 4 bước (Kịch bản, Tài nguyên, Xem trước, Xuất video) & không lỗi chặn giả', () => {
    // 1. Trạng thái khởi động sạch (Launcher, project = null)
    const freshLauncher = computeAllStepStatuses({ project: null });
    expect(Object.keys(freshLauncher).sort()).toEqual(['characters', 'export', 'preview', 'script']);
    expect(freshLauncher.script.state).toBe('pending');
    expect(freshLauncher.script.hasBlockingErrors).toBe(false);
    expect(freshLauncher.export.canProceed).toBe(false);

    // 2. Dự án đã có cảnh nhưng chưa có WAV -> Xem trước & Xuất video ở trạng thái "attention" (không blocking)
    const project = createStarterProject();
    const beforeWav = computeAllStepStatuses({
      project,
      capabilities: {
        ffmpegAvailable: true,
        ffmpegVersion: '7.0',
        ffprobeAvailable: true,
        serverLocalTtsConfigured: true,
      },
      localTtsHealth: { reachable: true, engine: 'vieneu-tts', sampleRate: 24000 },
    });

    expect(beforeWav.script.hasBlockingErrors).toBe(false);
    expect(beforeWav.characters.state).toBe('done');
    expect(beforeWav.preview.state).toBe('attention');
    expect(beforeWav.preview.hasBlockingErrors).toBe(false);
    expect(beforeWav.export.state).toBe('attention');

    // 3. Khi nạp đủ WAV cho mọi câu thoại -> Kịch bản, Xem trước & Xuất video đạt "done"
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
      },
      localTtsHealth: { reachable: true, engine: 'vieneu-tts', sampleRate: 24000 },
    });

    expect(afterWav.script.state).toBe('done');
    expect(afterWav.preview.state).toBe('done');
    expect(afterWav.export.state).toBe('done');

    // 4. Lỗi chặn thực sự (câu thoại trống) bật cờ hasBlockingErrors trên Bước 1
    project.script.shots[0]!.lines[0]!.text = '   ';
    const withEmptyLine = computeAllStepStatuses({ project });
    expect(withEmptyLine.script.hasBlockingErrors).toBe(true);
    expect(withEmptyLine.script.warnings.length).toBeGreaterThan(0);
  });
});

describe('Phase 2 Studio UX — 7-Pack Launcher, Pack-Filtered Asset Vault & Manual Import Quick-Fix', () => {
  it('cung cấp đúng 7 gói sản xuất độc lập và đóng gói chuẩn Skill + Tài sản cho Agent', () => {
    expect(PRODUCTION_PACK_LIST).toHaveLength(7);
    const ids = new Set(PRODUCTION_PACK_LIST.map((p) => p.id));
    expect(ids.has('sticker-diorama-25d')).toBe(true);
    expect(ids.has('classic-2d-cartoon')).toBe(true);
    expect(ids.has('motion-diagram')).toBe(true);

    const pack = getPackById('sticker-diorama-25d')!;
    const mockCtx: PackContextResponse = {
      pack,
      skillMarkdown: '# Sticker Diorama Skill',
      assetCatalog: {
        packId: pack.id,
        packName: pack.meta.name,
        stageMode: pack.engine.stageMode,
        scenes: [],
        props: [],
        characters: [],
        voices: [],
        overlayFx: [...pack.assets.allowedOverlayFx],
        transitions: [...pack.assets.allowedTransitions],
        cameraRigs: [...pack.assets.allowedCameraRigs],
        poses: [...pack.character.allowedPoses],
        expressions: [...pack.character.allowedExpressions],
      },
      assetCatalogMarkdown: '## Danh mục tài nguyên',
      sampleScript: '---\npack: sticker-diorama-25d\n---',
    };

    const bundle = buildCombinedAgentBundle(mockCtx);
    expect(bundle).toContain('# Sticker Diorama Skill');
    expect(bundle).toContain('## Danh mục tài nguyên');
    expect(bundle).toContain('pack: sticker-diorama-25d');
  });

  it('lọc Kho tài nguyên dùng lại theo gói đang chọn, giữ nhãn lọc đầy đủ không cắt cụt và luôn hiện tài sản tự lưu', () => {
    expect(ASSET_VAULT_FILTER_LABELS).toEqual({
      all: 'Tất cả',
      builtin: 'Dựng sẵn',
      saved: 'Tự lưu dùng lại',
    });

    const motionPack = getPackById('motion-diagram')!;
    const sampleAssets: FilterableVaultAsset[] = [
      {
        id: 'living-room',
        label: 'Phòng khách chung cư',
        source: 'builtin',
        compatiblePacks: ['classic-2d-cartoon', 'sticker-diorama-25d'],
        tags: ['phong khach'],
      },
      {
        id: 'diagram-grid-dark',
        label: 'Bảng lưới sơ đồ tối',
        source: 'builtin',
        compatiblePacks: ['motion-diagram'],
        tags: ['so do', 'data'],
      },
      {
        id: 'custom-studio-bg',
        label: 'Phòng thu tự lưu',
        source: 'saved',
        tags: ['podcast'],
      },
    ];

    expect(isAssetCompatibleWithPack(sampleAssets[0]!, 'scene', motionPack)).toBe(false);
    expect(isAssetCompatibleWithPack(sampleAssets[2]!, 'scene', motionPack)).toBe(true);

    // Khi khóa theo activePack (showOtherPacks = false): ẩn bối cảnh chỉ thuộc gói khác, vẫn giữ tài sản tự lưu
    const lockedToPack = filterVaultAssets(sampleAssets, {
      sourceFilter: 'all',
      query: '',
      kind: 'scene',
      activePack: motionPack,
      showOtherPacks: false,
    });
    expect(lockedToPack.map((a) => a.id)).not.toContain('living-room');
    expect(lockedToPack.map((a) => a.id)).toContain('custom-studio-bg');

    // Khi bật "Hiện cả phong cách khác" -> hiện đủ
    const allPacks = filterVaultAssets(sampleAssets, {
      sourceFilter: 'all',
      query: '',
      kind: 'scene',
      activePack: motionPack,
      showOtherPacks: true,
    });
    expect(allPacks.map((a) => a.id)).toContain('living-room');

    // Lọc nguồn "Tự lưu dùng lại" + từ khóa tìm kiếm
    const savedOnly = filterVaultAssets(sampleAssets, {
      sourceFilter: 'saved',
      query: 'podcast',
      kind: 'scene',
      activePack: motionPack,
      showOtherPacks: false,
    });
    expect(savedOnly.map((a) => a.id)).toEqual(['custom-studio-bg']);
  });

  it('kiểm duyệt nhập kịch bản thủ công không tự sửa ngầm và chỉ cho nạp sau khi người dùng chọn Quick-Fix hợp lệ', () => {
    // 1. Kiểm thử bật/tắt checkbox Quick-Fix bất biến
    let selected: string[] = [];
    selected = toggleQuickFixSelection(selected, 'fix-1');
    expect(selected).toEqual(['fix-1']);
    selected = toggleQuickFixSelection(selected, 'fix-2');
    expect(selected).toEqual(['fix-1', 'fix-2']);
    selected = toggleQuickFixSelection(selected, 'fix-1');
    expect(selected).toEqual(['fix-2']);

    // 2. Biên dịch kịch bản .vscript.md có lỗi gõ nhầm mã bối cảnh ("living-rom" -> gợi ý "living-room")
    const pack = getPackById('classic-2d-cartoon')!;
    const rawWithTypo = `---
pack: classic-2d-cartoon
title: Kiểm thử Quick-Fix thủ công
ratio: 9:16
---

## SH001 | Cảnh mở đầu
- scene: living-rom
- actor [center]: minh-nv (pose: talk, mood: happy)
> Xin chào các bạn, hôm nay chúng ta cùng kiểm tra quy trình kiểm duyệt thủ công cực kỳ rõ ràng!
`;

    // Chưa đánh dấu Quick-Fix -> còn lỗi chặn -> nút "Nạp vào phiên làm việc" phải bị khóa
    const beforeAccept = compileInputScript(rawWithTypo, pack.id, {
      acceptedFixIds: [],
    });
    expect(beforeAccept.quickFixes.length).toBeGreaterThan(0);
    expect(canConfirmCompiledImport(beforeAccept as unknown as CompilePackScriptResponse)).toBe(false);

    // Người dùng chủ động tích chọn Quick-Fix rồi biên dịch lại -> hết lỗi chặn -> cho phép nạp
    const acceptedIds = beforeAccept.quickFixes.map((q) => q.id);
    const afterAccept = compileInputScript(rawWithTypo, pack.id, {
      acceptedFixIds: acceptedIds,
    });
    expect(canConfirmCompiledImport(afterAccept as unknown as CompilePackScriptResponse)).toBe(true);
    expect(afterAccept.script?.shots[0]?.backgroundId).toBe('living-room');
  });

  it('tạo slug tên thư mục đầu ra product/ sạch dấu tiếng Việt và ký tự đặc biệt', () => {
    expect(previewProductSlug('Vì sao ngủ trưa 20 phút lại tốt?')).toBe('vi-sao-ngu-trua-20-phut-lai-tot');
    expect(previewProductSlug('Đầu tư tài chính #1!')).toBe('dau-tu-tai-chinh-1');
    expect(previewProductSlug('   ')).toBe('video');
  });
});
