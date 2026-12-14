import { Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { buildBackgroundLayer } from '../../scene/backgrounds';
import {
  BUILT_IN_SFX_CUES,
  collectTimelineSfxCues,
  computeDeterministicDuckingCurve,
  mixProjectAudioPcm48k,
  SHARED_AUDIO_SAMPLE_RATE,
  synthesizeDeterministicMusic,
  synthesizeSfxCue,
} from '../../shared/audio';
import {
  BACKGROUND_IDS,
  BACKGROUND_MANIFEST,
  createStarterProject,
  DEFAULT_SETTINGS,
  MUSIC_MANIFEST,
  PROP_IDS,
  STARTER_SCRIPT,
} from '../../shared/assets';
import {
  buildGoldenSceneSnapshot,
  compareRgbaFramesWithTolerance,
  createClassicGoldenFixtures,
  downsampleRgbaThumbnail,
} from '../../shared/goldenFixtures';
import {
  DEFAULT_PROJECT_STYLE,
  ProjectSchema,
  ScriptSchema,
  StylePackManifestSchema,
} from '../../shared/schemas';
import {
  buildScriptPromptSpec,
  parseAndValidateScriptJson,
  SCRIPT_GUIDE_VERSION,
} from '../../shared/scriptSpec';
import { buildSrt, buildTimeline, buildWordTimingsForLine } from '../../shared/timeline';
import { encodePcm16ToWav, parseWavHeader } from '../../shared/wav';
import {
  applyStyleComboPreset,
  applyTransitionEffect,
  buildExtendedQaChecks,
  buildKaraokeCaptionContainer,
  buildPaintedDepthStageLayers,
  buildStyleQaChecks,
  buildWeatherFxLayer,
  CLASSIC_LOOK_ADAPTER,
  computeCameraTransform,
  computeTransitionProgress,
  defaultStyleRegistry,
  getCaptionSafeHorizontalBounds,
  getTransitionDurationMs,
  inferSceneType,
  normalizeStylePackId,
  partitionKaraokePages,
  resolveProjectStyles,
  SAMPLE_SCRIPTS_V32,
  STYLE_COMBO_PRESETS,
  StylePackRegistry,
  StyleResourceCache,
  syncSettingsWithStyle,
} from '../index';

describe('Giai đoạn 2 — Nền tảng Style Pack, Schema v3.2 & Tương thích ngược v3.1', () => {
  it('đăng ký mặc định gói classic bất biến và kiểm duyệt manifest bằng Zod', () => {
    const classic = defaultStyleRegistry.getLook('classic');
    expect(classic).toBeDefined();
    expect(classic?.manifest.id).toBe('classic');
    expect(classic?.tier).toBe(0);
    expect(classic?.applyWorldPostProcess).toBeUndefined();

    expect(normalizeStylePackId('camera.dynamic-basic')).toBe('camera-dynamic-basic');
    expect(normalizeStylePackId('  Music.Warm_Ambient  ')).toBe('music-warm-ambient');

    // Manifest sai định dạng phải bị Zod từ chối
    const badManifest = StylePackManifestSchema.safeParse({
      id: 'Invalid ID!',
      kind: 'look',
      name: 'Sai',
      description: 'Sai',
      slot: 'exclusive',
      preview: { accentHex: '#38BDF8' },
      license: { spdx: 'MIT' },
    });
    expect(badManifest.success).toBe(false);
  });

  it('phát hiện xung đột (conflictsWith), thiếu phụ thuộc (requires) và giới hạn (limitations)', () => {
    const registry = new StylePackRegistry();
    registry.registerLook({
      manifest: StylePackManifestSchema.parse({
        id: 'pixel-test',
        kind: 'look',
        name: 'Pixel Thử Nghiệm',
        description: 'Gói kiểm thử xung đột và giới hạn.',
        slot: 'exclusive',
        conflictsWith: ['caption-karaoke'],
        requires: ['camera-dynamic-basic'],
        limitations: ['Chi tiết râu nhỏ có thể bị mờ ở độ phân giải pixel thấp.'],
        preview: { accentHex: '#F97316' },
        license: { spdx: 'MIT', attribution: 'Test fixture' },
      }),
      tier: 1,
      defaultCaptionStyle: 'classic-box',
    });

    const warnings = registry.validatePackCombination(['pixel-test', 'caption-karaoke']);
    expect(warnings.some((w) => w.code === 'PACK_CONFLICT')).toBe(true);
    expect(warnings.some((w) => w.code === 'PACK_MISSING_REQUIREMENT')).toBe(true);
    expect(warnings.some((w) => w.code === 'PACK_LIMITATION')).toBe(true);
  });

  it('tương thích ngược 100%: Project/Script v3.1 không có trường style vẫn nạp với mặc định classic', () => {
    const starter = createStarterProject();
    // Giả lập tệp project.json cũ từ v3.1 chưa hề có trường style
    const legacyRawProject = {
      id: starter.id,
      name: starter.name,
      createdAt: starter.createdAt,
      updatedAt: starter.updatedAt,
      settings: starter.settings,
      characters: starter.characters,
      script: STARTER_SCRIPT,
      audioMap: {},
    };

    const parsedProject = ProjectSchema.parse(legacyRawProject);
    expect(parsedProject.style).toEqual(DEFAULT_PROJECT_STYLE);
    expect(parsedProject.style.primaryLook).toBe('classic');
    expect(parsedProject.style.allowedLooks).toEqual(['classic']);
    expect(parsedProject.style.sfx).toBe(false);

    const resolved = resolveProjectStyles(parsedProject.script, parsedProject.style);
    expect(resolved.errors).toEqual([]);
    expect(resolved.lookSwitchCount).toBe(0);
    expect(resolved.shots.every((s) => s.lookId === 'classic')).toBe(true);
  });

  it('tự động suy luận sceneType chính xác theo nội dung cảnh (story / data / explainer)', () => {
    const storyShot = STARTER_SCRIPT.shots[0]!; // Có 2 nhân vật, không có explainer
    const dataShot = STARTER_SCRIPT.shots[1]!; // Có bar-chart
    const flowShot = STARTER_SCRIPT.shots[5]!; // Có flow-steps

    expect(inferSceneType(storyShot)).toBe('story');
    expect(inferSceneType(dataShot)).toBe('data');
    expect(inferSceneType(flowShot)).toBe('explainer');
  });

  it('resolver chặn look ngoài allowedLooks và cảnh báo khi đổi look giữa câu thoại', () => {
    const registry = new StylePackRegistry();
    registry.registerLook({
      ...CLASSIC_LOOK_ADAPTER,
      manifest: StylePackManifestSchema.parse({
        id: 'mock-paper',
        kind: 'look',
        name: 'Giấy cắt thử nghiệm',
        description: 'Look giả lập để kiểm thử resolver.',
        slot: 'exclusive',
        preview: { accentHex: '#F59E0B' },
        license: { spdx: 'INTERNAL', attribution: 'Test' },
      }),
      tier: 1,
      defaultInterLookTransition: 'paper-wipe',
    });

    const multiLookScript = ScriptSchema.parse({
      version: '3.2',
      meta: { topic: 'Kiểm thử đổi look', language: 'vi', targetDurationMs: 62000, seed: 99 },
      style: {
        primaryLook: 'classic',
        allowedLooks: ['classic', 'mock-paper'],
      },
      shots: [
        {
          id: 'SH001',
          backgroundId: 'living-room',
          characters: [],
          props: [],
          look: 'classic',
          lines: [{ speaker: 'minh-nv', text: 'Câu nói này chưa có dấu chấm kết thúc', emotion: 'neutral' }],
          camera: 'static',
          transition: 'cut',
        },
        {
          id: 'SH002',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          look: 'mock-paper',
          lines: [{ speaker: 'minh-nv', text: 'và bị nối sang cảnh khác luôn.', emotion: 'neutral' }],
          camera: 'static',
          transition: 'cut',
        },
      ],
    });

    const okResolved = resolveProjectStyles(multiLookScript, multiLookScript.style, registry);
    expect(okResolved.errors).toEqual([]);
    expect(okResolved.lookSwitchCount).toBe(1);
    expect(okResolved.shots[1]?.effectiveTransition).toBe('paper-wipe');
    expect(okResolved.warnings.some((w) => w.code === 'LOOK_SWITCH_MID_SENTENCE')).toBe(true);

    // Thử gọi look nằm ngoài allowedLooks -> phải báo lỗi chặn
    const disallowedScript = ScriptSchema.parse({
      ...multiLookScript,
      style: { primaryLook: 'classic', allowedLooks: ['classic'] },
    });
    const badResolved = resolveProjectStyles(disallowedScript, disallowedScript.style, registry);
    expect(badResolved.errors.some((e) => e.code === 'LOOK_NOT_ALLOWED')).toBe(true);
  });

  it('parseAndValidateScriptJson chấp nhận JSON v3.2 (kèm alias dấu chấm, claims, weather, sfx) và chặn look không hợp lệ', () => {
    expect(SCRIPT_GUIDE_VERSION).toBe('3.2');
    const project = createStarterProject();

    const validV32 = {
      version: '3.2',
      meta: { topic: 'Kiểm thử JSON v3.2', language: 'vi', targetDurationMs: 62000, seed: 303 },
      style: {
        primaryLook: 'classic',
        allowedLooks: ['classic'],
        topicPack: 'personal-finance',
        storyFormula: 'problem-agitate-solve',
        camera: 'camera.dynamic-basic',
        caption: 'caption.karaoke',
        music: { pack: 'music.warm-ambient', volume: 0.2, seed: 7 },
        sfx: true,
      },
      claims: [{ text: 'Lãi suất gửi tiết kiệm trung bình khoảng 5%/năm.', source: '', verified: false }],
      shots: [
        {
          id: 'SH001',
          backgroundId: 'living-room',
          look: 'classic',
          sceneType: 'story',
          weather: 'rain',
          sfx: [{ cue: 'swoosh', atMs: 0, volume: 0.7 }],
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Xin chào chuẩn kịch bản v3.2!', emotion: 'happy' }],
          camera: 'drift',
          transition: 'paper-wipe',
        },
      ],
    };

    const parsed = parseAndValidateScriptJson(JSON.stringify(validV32), project);
    expect(parsed.ok).toBe(true);
    expect(parsed.style?.camera).toBe('camera-dynamic-basic');
    expect(parsed.style?.caption).toBe('caption-karaoke');
    expect(parsed.style?.music.pack).toBe('music-warm-ambient');
    expect(parsed.warnings.some((w) => w.includes('claims[]'))).toBe(true);

    // File yêu cầu .txt phải nhúng đúng từ vựng style đang chọn
    const updatedProject = { ...project, style: parsed.style! };
    const specTxt = buildScriptPromptSpec(updatedProject, { shotCount: 8 });
    expect(specTxt).toContain('CARTOON STUDIO v3.2');
    expect(specTxt).toContain('camera-dynamic-basic');
    expect(specTxt).toContain('caption-karaoke');
    expect(specTxt).toContain('claims[]');

    // Look không tồn tại trong registry -> phải chặn nhập
    const invalidLook = {
      ...validV32,
      shots: [{ ...validV32.shots[0], look: 'nonexistent-look' }],
    };
    const rejected = parseAndValidateScriptJson(JSON.stringify(invalidLook), project);
    expect(rejected.ok).toBe(false);
    expect(rejected.errors.some((e) => e.includes('nonexistent-look'))).toBe(true);
  });

  it('StyleResourceCache tái sử dụng tài nguyên, tự thu hồi khi vượt trần và giải phóng sạch khi dispose', () => {
    const cache = new StyleResourceCache(8);
    let createdCount = 0;
    let destroyedCount = 0;

    const r1 = cache.getOrCreateCustom('res-1', () => {
      createdCount += 1;
      return {
        destroy: () => {
          destroyedCount += 1;
        },
      };
    });
    const r1Again = cache.getOrCreateCustom('res-1', () => {
      createdCount += 1;
      return {
        destroy: () => {
          destroyedCount += 1;
        },
      };
    });

    expect(r1).toBe(r1Again);
    expect(createdCount).toBe(1);
    expect(cache.size).toBe(1);

    cache.dispose();
    expect(destroyedCount).toBe(1);
    expect(cache.size).toBe(0);
  });
});

describe('Golden Frames (Phương án A+B) — Khóa tính bất biến của gói classic', () => {
  it('Lớp chính (Vitest): 3 kịch bản v3.1 mẫu sinh snapshot trạng thái & SRT tất định 100% ở look classic', () => {
    const fixtures = createClassicGoldenFixtures();
    expect(fixtures).toHaveLength(3);

    for (const fixture of fixtures) {
      const snapA = buildGoldenSceneSnapshot(fixture);
      const snapB = buildGoldenSceneSnapshot(fixture);

      expect(snapA).toEqual(snapB);
      expect(snapA.resolvedLooks.every((l) => l === 'classic')).toBe(true);
      expect(snapA.stateChecksum).toMatch(/^[0-9a-f]{8}$/);
      expect(snapA.srtChecksum).toMatch(/^[0-9a-f]{8}$/);
    }
  });

  it('Lớp phụ (WebGL pixel tolerance): dung sai nhỏ khi lệch GPU/driver đi qua, sai lệch hình ảnh thực sự bị chặn', () => {
    const srcW = 16;
    const srcH = 16;
    const base = new Uint8Array(srcW * srcH * 4);
    for (let i = 0; i < base.length; i += 4) {
      base[i] = 120;
      base[i + 1] = 160;
      base[i + 2] = 200;
      base[i + 3] = 255;
    }

    // Sai số làm tròn GPU nhẹ (+1/+2 kênh màu) -> phải đạt ngưỡng sai số nhỏ
    const slightGpuDrift = new Uint8Array(base);
    slightGpuDrift[0] = 122;
    slightGpuDrift[1] = 159;
    const driftRes = compareRgbaFramesWithTolerance(slightGpuDrift, base, {
      maxChannelDiff: 6,
      maxMeanAbsError: 1.5,
    });
    expect(driftRes.passed).toBe(true);
    expect(driftRes.maxChannelDiff).toBe(2);

    // Sai lệch hình ảnh thực sự (đổi màu 1 mảng lớn +60) -> phải báo lỗi
    const visualRegression = new Uint8Array(base);
    for (let i = 0; i < visualRegression.length; i += 4) {
      visualRegression[i] = 180;
    }
    const failRes = compareRgbaFramesWithTolerance(visualRegression, base, {
      maxChannelDiff: 6,
      maxMeanAbsError: 1.5,
    });
    expect(failRes.passed).toBe(false);
    expect(failRes.maxChannelDiff).toBe(60);

    // Kiểm tra downsample thumbnail giữ đúng kích thước đầu ra
    const thumb = downsampleRgbaThumbnail(base, srcW, srcH, 4, 4);
    expect(thumb.length).toBe(4 * 4 * 4);
    expect(thumb[0]).toBe(120);
    expect(thumb[1]).toBe(160);
    expect(thumb[2]).toBe(200);
  });
});

describe('Giai đoạn 3 — Thư viện Style Pack đầy đủ, Combo mẫu & Cảnh báo tương thích tức thì', () => {
  it('đăng ký đủ danh mục 9 chủ đề, 5 công thức, 4 camera, 6 caption, 6 nhạc và 6 thời tiết', () => {
    expect(defaultStyleRegistry.listByKind('topic')).toHaveLength(9);
    expect(defaultStyleRegistry.listByKind('storyFormula')).toHaveLength(5);
    expect(defaultStyleRegistry.listByKind('camera')).toHaveLength(4);
    expect(defaultStyleRegistry.listByKind('caption')).toHaveLength(6);
    expect(defaultStyleRegistry.listByKind('music')).toHaveLength(6);
    expect(defaultStyleRegistry.listByKind('fx')).toHaveLength(6);
  });

  it('áp dụng Combo mẫu và đồng bộ ngược ProjectSettings chính xác', () => {
    const project = createStarterProject();
    expect(STYLE_COMBO_PRESETS).toHaveLength(4);

    const applied = applyStyleComboPreset(project.style, 'combo-knowledge-explainer');
    expect(applied.primaryLook).toBe('diagram-math');
    expect(applied.allowedLooks).toEqual(['diagram-math', 'classic']);
    expect(applied.topicPack).toBe('bite-knowledge');
    expect(applied.storyFormula).toBe('myth-vs-fact');
    expect(applied.caption).toBe('caption-math-plate');
    expect(applied.music.pack).toBe('music-warm-ambient');

    const syncedSettings = syncSettingsWithStyle(project.settings, applied);
    expect(syncedSettings.captionStyle).toBe('math-plate');
    expect(syncedSettings.musicId).toBe('calm-finance');
    expect(syncedSettings.musicVolume).toBe(applied.music.volume);

    const silentStyle = { ...applied, music: { ...applied.music, pack: 'music-none' } };
    const silentSettings = syncSettingsWithStyle(project.settings, silentStyle);
    expect(silentSettings.musicId).toBe('none');
  });

  it('cảnh báo xung đột ngay khi chọn tổ hợp kém tương thích và cập nhật file yêu cầu .txt theo chủ đề/công thức', () => {
    const project = createStarterProject();
    const conflictingStyle = {
      ...project.style,
      topicPack: 'mental-wellness',
      storyFormula: 'true-process-beats',
      camera: 'camera-punchy-shorts',
      caption: 'caption-math-plate',
      music: { pack: 'music-upbeat-story', volume: 0.2, seed: 5 },
    };

    const resolved = resolveProjectStyles(project.script, conflictingStyle);
    expect(resolved.errors).toEqual([]);
    const conflictMessages = resolved.warnings.filter((w) => w.code === 'PACK_CONFLICT').map((w) => w.message);
    expect(conflictMessages.length).toBeGreaterThanOrEqual(2);
    expect(resolved.warnings.some((w) => w.code === 'PACK_LIMITATION')).toBe(true);

    // File yêu cầu .txt tự cập nhật đúng tên chủ đề, công thức và lưu ý chuyên môn y tế/tinh thần
    const specTxt = buildScriptPromptSpec({ ...project, style: conflictingStyle }, { shotCount: 8 });
    expect(specTxt).toContain('Sức khỏe tinh thần đời sống');
    expect(specTxt).toContain('KHÔNG chẩn đoán y khoa');
    expect(specTxt).toContain('Tiến trình thật → Biến cố → Kết nối');
  });
});

describe('Giai đoạn 4 — 3 Look Tầng 1 (paper-cut, diagram-math, riso)', () => {
  it('đăng ký đủ 6 look hoạt động với đúng tier, explainerTheme, shader hậu kỳ và bản quyền MIT', () => {
    const looks = defaultStyleRegistry.listLooks();
    expect(looks.map((l) => l.manifest.id)).toEqual([
      'classic',
      'paper-cut',
      'diagram-math',
      'riso',
      'painted-depth',
      'crosshatch',
    ]);

    const classic = defaultStyleRegistry.getLook('classic')!;
    expect(classic.tier).toBe(0);
    expect(classic.applyWorldPostProcess).toBeUndefined();
    expect(classic.explainerTheme).toBeUndefined();
    expect(classic.getDrawContext).toBeUndefined();

    const paperCut = defaultStyleRegistry.getLook('paper-cut')!;
    expect(paperCut.tier).toBe(1);
    expect(paperCut.defaultCaptionStyle).toBe('paper-tag');
    expect(paperCut.defaultInterLookTransition).toBe('paper-wipe');
    expect(typeof paperCut.applyWorldPostProcess).toBe('function');
    expect(typeof paperCut.getDrawContext).toBe('function');
    expect(paperCut.explainerTheme?.cardFill).toBe(0xfaf3e0);
    expect(paperCut.manifest.license.spdx).toBe('MIT');

    const diagramMath = defaultStyleRegistry.getLook('diagram-math')!;
    expect(diagramMath.tier).toBe(1);
    expect(diagramMath.defaultCaptionStyle).toBe('math-plate');
    expect(diagramMath.defaultInterLookTransition).toBe('color-flash');
    expect(typeof diagramMath.applyWorldPostProcess).toBe('function');
    expect(diagramMath.explainerTheme?.showGrid).toBe(true);
    expect(diagramMath.explainerTheme?.cardFill).toBe(0x0e0e10);
    expect(diagramMath.manifest.license.spdx).toBe('MIT');

    const riso = defaultStyleRegistry.getLook('riso')!;
    expect(riso.tier).toBe(1);
    expect(riso.defaultCaptionStyle).toBe('bold-outline');
    expect(riso.defaultInterLookTransition).toBe('color-flash');
    expect(typeof riso.applyWorldPostProcess).toBe('function');
    expect(riso.explainerTheme?.cardFill).toBe(0xf7f1e3);
    expect(riso.manifest.license.spdx).toBe('MIT');
  });

  it('tự động điều phối paper-cut cho cảnh kể chuyện và diagram-math cho cảnh số liệu, nâng cấp chuyển cảnh liên-look', () => {
    const project = createStarterProject();
    const paperCombo = applyStyleComboPreset(project.style, 'combo-paper-craft');
    expect(paperCombo.primaryLook).toBe('paper-cut');
    expect(paperCombo.allowedLooks).toEqual(['paper-cut', 'diagram-math']);

    const scriptWithCut = {
      ...project.script,
      shots: project.script.shots.map((s, idx) => (idx === 1 ? { ...s, transition: 'cut' as const } : s)),
    };

    const resolved = resolveProjectStyles(scriptWithCut, paperCombo);
    expect(resolved.errors).toEqual([]);
    // Shot 0 là cảnh story -> paper-cut; Shot 1 là cảnh bar-chart (data) -> tự động chọn diagram-math
    expect(resolved.shots[0]?.lookId).toBe('paper-cut');
    expect(resolved.shots[1]?.lookId).toBe('diagram-math');
    expect(resolved.lookSwitchCount).toBeGreaterThanOrEqual(1);
    // Khi đổi look sang diagram-math, hiệu ứng chuyển cảnh cut mặc định được nâng cấp lên color-flash
    expect(resolved.shots[1]?.effectiveTransition).toBe('color-flash');
  });

  it('chấp nhận JSON kịch bản v3.2 dùng 3 look Tầng 1 và cảnh báo khi diagram-math ghép camera-punchy-shorts', () => {
    const project = createStarterProject();
    const scriptV32 = {
      version: '3.2',
      meta: { topic: 'Thử nghiệm 3 Look Tầng 1', language: 'vi', targetDurationMs: 60000, seed: 42 },
      style: {
        primaryLook: 'diagram-math',
        allowedLooks: ['diagram-math', 'paper-cut', 'riso'],
        camera: 'camera-punchy-shorts',
        caption: 'caption-math-plate',
        music: { pack: 'music-warm-ambient', volume: 0.2, seed: 42 },
        sfx: false,
      },
      shots: [
        {
          id: 'SH001',
          backgroundId: 'studio-board',
          look: 'diagram-math',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Bắt đầu với sơ đồ sắc nét.', emotion: 'neutral' }],
          camera: 'static',
          transition: 'cut',
        },
        {
          id: 'SH002',
          backgroundId: 'living-room',
          look: 'paper-cut',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Chuyển sang giấy cắt thủ công ấm áp.', emotion: 'happy' }],
          camera: 'static',
          transition: 'paper-wipe',
        },
        {
          id: 'SH003',
          backgroundId: 'cafe',
          look: 'riso',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Chốt lại bằng in ấn Risograph nổi bật.', emotion: 'surprised' }],
          camera: 'static',
          transition: 'color-flash',
        },
      ],
    };

    const parsed = parseAndValidateScriptJson(JSON.stringify(scriptV32), project);
    expect(parsed.ok).toBe(true);
    expect(parsed.warnings.some((w) => w.includes('kém tương thích') && w.includes('diagram-math'))).toBe(true);
  });
});

describe('Giai đoạn 5 — Kết hợp đa Look theo cảnh, 3 chuyển cảnh liên-look, gói Camera & QA nhất quán', () => {
  it('computeCameraTransform giữ nguyên 100% công thức v3.1 với camera-static-clean và chạy tất định cho drift/push-in/whip-pan', () => {
    const legacyStatic = computeCameraTransform({
      camera: 'static',
      cameraPackId: 'camera-static-clean',
      shotProgress: 0.5,
      shotLocalTimeMs: 1500,
      seed: 101,
      shotId: 'SH001',
    });
    expect(legacyStatic).toEqual({ camX: 0, camY: 0, camScale: 1, camRotation: 0 });

    const legacyZoom = computeCameraTransform({
      camera: 'zoom-in',
      cameraPackId: 'camera-static-clean',
      shotProgress: 0.5,
      shotLocalTimeMs: 1500,
      seed: 101,
      shotId: 'SH001',
    });
    expect(legacyZoom.camScale).toBeCloseTo(1.04, 6);

    const driftA = computeCameraTransform({
      camera: 'drift',
      shotProgress: 0.4,
      shotLocalTimeMs: 1200,
      seed: 77,
      shotId: 'SH002',
    });
    const driftB = computeCameraTransform({
      camera: 'drift',
      shotProgress: 0.4,
      shotLocalTimeMs: 1200,
      seed: 77,
      shotId: 'SH002',
    });
    expect(driftA).toEqual(driftB);
    expect(driftA.camScale).toBeGreaterThan(1.04);

    const pushEnd = computeCameraTransform({
      camera: 'push-in',
      shotProgress: 1,
      shotLocalTimeMs: 3000,
      seed: 77,
      shotId: 'SH003',
    });
    expect(pushEnd.camScale).toBeCloseTo(1.13, 5);
    expect(pushEnd.camY).toBeCloseTo(-16, 5);

    const punchyPack = computeCameraTransform({
      camera: 'static',
      cameraPackId: 'camera-punchy-shorts',
      shotProgress: 0.02,
      shotLocalTimeMs: 30,
      seed: 77,
      shotId: 'SH004',
    });
    expect(punchyPack.camScale).toBeGreaterThan(1.04);
  });

  it('3 chuyển cảnh liên-look (paper-wipe, color-flash, whip-pan) + wipe hoạt động tất định và giữ cut/fade/slide v3.1', () => {
    expect(getTransitionDurationMs('paper-wipe')).toBe(420);
    expect(getTransitionDurationMs('color-flash')).toBe(320);
    expect(getTransitionDurationMs('whip-pan')).toBe(380);
    expect(computeTransitionProgress('paper-wipe', 0, 100)).toBe(1);
    expect(computeTransitionProgress('paper-wipe', 1, 210)).toBeCloseTo(0.5, 5);

    // Kiểm tra paper-wipe vẽ lớp phủ giấy xé khi đang chuyển cảnh và tự sạch khi hoàn tất
    const stagePaper = new Container();
    const worldPaper = new Container();
    stagePaper.addChild(worldPaper);
    const midPaper = applyTransitionEffect(stagePaper, worldPaper, {
      transition: 'paper-wipe',
      shotIndex: 1,
      shotLocalTimeMs: 180,
      legacyTransitionProgress: 0.5,
      stageWidth: 1080,
      stageHeight: 1920,
      seed: 42,
      shotId: 'SH002',
      accentHex: '#F59E0B',
    });
    expect(midPaper.progress).toBeGreaterThan(0);
    expect(midPaper.progress).toBeLessThan(1);
    expect(stagePaper.children.length).toBe(2);

    // Kiểm tra color-flash và whip-pan
    for (const tr of ['color-flash', 'whip-pan', 'wipe'] as const) {
      const st = new Container();
      const wd = new Container();
      st.addChild(wd);
      const res = applyTransitionEffect(st, wd, {
        transition: tr,
        shotIndex: 2,
        shotLocalTimeMs: 120,
        legacyTransitionProgress: 0.35,
        stageWidth: 1080,
        stageHeight: 1920,
        seed: 42,
        shotId: 'SH003',
        accentHex: '#29ABCA',
      });
      expect(res.progress).toBeGreaterThan(0);
      expect(st.children.length).toBe(2);
    }

    // Nhánh fade cũ không thêm overlay mới và chỉnh đúng world.alpha
    const stFade = new Container();
    const wdFade = new Container();
    stFade.addChild(wdFade);
    const fadeRes = applyTransitionEffect(stFade, wdFade, {
      transition: 'fade',
      shotIndex: 1,
      shotLocalTimeMs: 175,
      legacyTransitionProgress: 0.5,
      stageWidth: 1080,
      stageHeight: 1920,
      seed: 42,
      shotId: 'SH002',
    });
    expect(stFade.children.length).toBe(1);
    expect(wdFade.alpha).toBeCloseTo(fadeRes.alpha, 6);
  });

  it('điều phối đa Look thông minh (story/data/title) và xuất đủ 4 kiểm tra QA nhất quán', () => {
    const multiSceneScript = ScriptSchema.parse({
      version: '3.2',
      meta: { topic: 'Đa Look hoàn chỉnh', language: 'vi', targetDurationMs: 62000, seed: 88 },
      style: {
        primaryLook: 'classic',
        allowedLooks: ['classic', 'riso', 'diagram-math'],
        camera: 'camera-dynamic-basic',
        caption: 'caption-bold-outline',
        music: { pack: 'music-lofi-daily', volume: 0.18, seed: 88 },
        sfx: false,
      },
      shots: [
        {
          id: 'SH001',
          sceneType: 'title',
          backgroundId: 'living-room',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Mở đầu ấn tượng với tiêu đề!', emotion: 'happy' }],
          camera: 'push-in',
          transition: 'cut',
        },
        {
          id: 'SH002',
          sceneType: 'story',
          backgroundId: 'living-room',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Kể câu chuyện đời thường rõ ràng.', emotion: 'neutral' }],
          camera: 'drift',
          transition: 'cut',
        },
        {
          id: 'SH003',
          sceneType: 'data',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          lines: [{ speaker: 'minh-nv', text: 'Chuyển sang bảng số liệu minh họa.', emotion: 'thinking' }],
          camera: 'static',
          transition: 'cut',
        },
      ],
    });

    const resolved = resolveProjectStyles(multiSceneScript, multiSceneScript.style);
    expect(resolved.errors).toEqual([]);
    expect(resolved.shots[0]?.lookId).toBe('riso');
    expect(resolved.shots[1]?.lookId).toBe('classic');
    expect(resolved.shots[1]?.prevLookId).toBe('riso');
    expect(resolved.shots[2]?.lookId).toBe('diagram-math');
    expect(resolved.shots[2]?.effectiveTransition).toBe('color-flash');
    expect(resolved.shots[2]?.transitionAccentHex).toBe('#29ABCA');
    expect(resolved.usedLookIds).toEqual(['riso', 'classic', 'diagram-math']);

    const qaChecks = buildStyleQaChecks(resolved);
    expect(qaChecks).toHaveLength(4);
    expect(qaChecks.every((c) => c.passed)).toBe(true);
  });
});

describe('Giai đoạn 6 — Engine âm thanh 48kHz dùng chung, Auto-Ducking & SFX tất định', () => {
  it('tổng hợp nhạc nền 48kHz tất định giống hệt nhau trên cả 5 sắc thái âm nhạc', () => {
    const moods = ['lofi-daily', 'upbeat-story', 'warm-ambient', 'minimal-pulse', 'none'] as const;
    for (const mood of moods) {
      const a = synthesizeDeterministicMusic({
        musicPackId: `music-${mood}`,
        durationMs: 1200,
        seed: 2026,
        sampleRate: SHARED_AUDIO_SAMPLE_RATE,
      });
      const b = synthesizeDeterministicMusic({
        musicPackId: `music-${mood}`,
        durationMs: 1200,
        seed: 2026,
        sampleRate: SHARED_AUDIO_SAMPLE_RATE,
      });
      expect(a.length).toBe(Math.ceil(1.2 * SHARED_AUDIO_SAMPLE_RATE));
      expect(a).toEqual(b);
    }
  });

  it('auto-ducking giảm nhạc nền ≤ -6 dB khi có lời thoại và bộ trộn 48kHz cho ra WAV trùng khớp từng byte', () => {
    const project = createStarterProject();
    const tl = buildTimeline(project.script, {}, DEFAULT_SETTINGS);
    const resolved = resolveProjectStyles(project.script, {
      ...DEFAULT_PROJECT_STYLE,
      sfx: true,
    });

    // Tạo 1 đoạn WAV giọng mẫu 24kHz để kiểm tra resample -> 48kHz + trộn
    const voiceSamples = new Int16Array(24000);
    for (let i = 0; i < voiceSamples.length; i += 1) {
      voiceSamples[i] = Math.round(Math.sin((2 * Math.PI * 320 * i) / 24000) * 14000);
    }
    const voiceWav = encodePcm16ToWav(voiceSamples, 24000);
    const firstLine = tl.shots[0]!.lines[0]!;

    const ducking = computeDeterministicDuckingCurve({
      timeline: tl,
      totalSamples: Math.ceil((tl.totalDurationMs / 1000) * SHARED_AUDIO_SAMPLE_RATE),
      sampleRate: SHARED_AUDIO_SAMPLE_RATE,
    });
    expect(ducking.metrics.duckingPassed).toBe(true);
    expect(ducking.metrics.duckingDeltaDb).toBeLessThanOrEqual(-6);

    const shortScript = {
      ...project.script,
      shots: project.script.shots.slice(0, 2).map((s, idx) =>
        idx === 0 ? { ...s, sfx: [{ cue: 'pop' as const, atMs: 150, volume: 0.7 }] } : s,
      ),
    };
    const shortTl = buildTimeline(shortScript, {}, DEFAULT_SETTINGS);
    const shortResolved = resolveProjectStyles(shortScript, { ...DEFAULT_PROJECT_STYLE, sfx: true });

    const cues = collectTimelineSfxCues({
      script: shortScript,
      timeline: shortTl,
      resolvedShots: shortResolved.shots,
      sfxEnabled: true,
    });
    expect(cues.some((c) => c.cue === 'pop' && c.atMs === 150)).toBe(true);
    expect(cues.length).toBeGreaterThanOrEqual(2);

    const mixA = mixProjectAudioPcm48k({
      script: shortScript,
      timeline: shortTl,
      voiceClips: [{ startMs: firstLine.startMs, wavBytes: voiceWav }],
      musicPackId: 'music-lofi-daily',
      musicVolume: 0.22,
      musicSeed: 42,
      sfxEnabled: true,
      resolvedShots: shortResolved.shots,
    });
    const mixB = mixProjectAudioPcm48k({
      script: shortScript,
      timeline: shortTl,
      voiceClips: [{ startMs: firstLine.startMs, wavBytes: voiceWav }],
      musicPackId: 'music-lofi-daily',
      musicVolume: 0.22,
      musicSeed: 42,
      sfxEnabled: true,
      resolvedShots: shortResolved.shots,
    });

    expect(mixA.wavBytes).toEqual(mixB.wavBytes);
    expect(parseWavHeader(mixA.wavBytes).sampleRate).toBe(48000);
    expect(mixA.duckingMetrics.duckingPassed).toBe(true);
    expect(mixA.hasVoice).toBe(true);
    expect(mixA.hasMusic).toBe(true);
    expect(mixA.sfxEvents.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Giai đoạn 7 — Phụ đề Karaoke tiếng Việt từng từ theo Timeline', () => {
  it('buildWordTimingsForLine phân bổ mốc từ đơn điệu đúng biên [startMs, endMs], nhận diện từ khóa số liệu và giữ nguyên SRT', () => {
    const words = buildWordTimingsForLine(
      'Tiết kiệm 15% lương mỗi tháng giúp dư 10 triệu đồng sau một năm.',
      1000,
      4000,
      [],
    );
    expect(words.length).toBe(14);
    expect(words[0]!.startMs).toBe(1000);
    expect(words[words.length - 1]!.endMs).toBe(5000);
    for (let i = 1; i < words.length; i += 1) {
      expect(words[i]!.startMs).toBeGreaterThanOrEqual(words[i - 1]!.endMs);
      expect(words[i]!.endMs).toBeGreaterThan(words[i]!.startMs);
    }
    expect(words.some((w) => w.text.includes('15%') && w.emphasis)).toBe(true);
    expect(words.some((w) => w.text.toLowerCase().includes('triệu') && w.emphasis)).toBe(true);

    // Dựng container karaoke nằm gọn trong vùng an toàn 9:16
    const karaoke = buildKaraokeCaptionContainer({
      text: 'Tiết kiệm 15% lương mỗi tháng giúp dư 10 triệu đồng.',
      words,
      timeMs: 2400,
      stylePreset: 'karaoke',
      stageWidth: 1080,
      safeBottom: 1536,
    });
    expect(karaoke.overflow).toBe(false);
    expect(karaoke.container.children.length).toBeGreaterThanOrEqual(2);

    // Kiểm tra Timeline tự gắn words[] và buildSrt vẫn giữ định dạng chuẩn
    const tl = buildTimeline(STARTER_SCRIPT, {}, DEFAULT_SETTINGS);
    expect(tl.shots[0]!.lines[0]!.words.length).toBeGreaterThan(0);
    const srt = buildSrt(tl, createStarterProject().characters);
    expect(srt).toContain('-->');
  });
});

describe('Giai đoạn 8 — 4 kịch bản mẫu v3.2 hoàn chỉnh (≥ 60 giây · Đa Look · claims[])', () => {
  it('cả 4 kịch bản mẫu v3.2 đều nạp hợp lệ, giải mã 0 lỗi, có claims[] và đạt thời lượng ≥ 60 giây', () => {
    expect(SAMPLE_SCRIPTS_V32).toHaveLength(4);
    const baseProject = createStarterProject();

    for (const preset of SAMPLE_SCRIPTS_V32) {
      const parsed = parseAndValidateScriptJson(JSON.stringify(preset.script), baseProject);
      expect(parsed.ok, `Kịch bản mẫu ${preset.id} lỗi: ${parsed.errors.join('; ')}`).toBe(true);
      expect(parsed.script).toBeDefined();

      const resolved = resolveProjectStyles(parsed.script!, parsed.style);
      expect(resolved.errors).toEqual([]);
      expect(resolved.usedLookIds.length).toBeGreaterThanOrEqual(2);
      expect((parsed.script!.claims ?? []).length).toBeGreaterThanOrEqual(1);

      const tl = buildTimeline(parsed.script!, {}, DEFAULT_SETTINGS);
      expect(tl.totalDurationMs, `Kịch bản mẫu ${preset.id} dưới 60s (${tl.totalDurationMs}ms)`).toBeGreaterThanOrEqual(
        60000,
      );
    }
  });
});

describe('Giai đoạn 9 — Look Tầng 2–3 (painted-depth, crosshatch), 7 bối cảnh Việt Nam & 6 hiệu ứng thời tiết', () => {
  it('painted-depth (Tầng 3) và crosshatch (Tầng 2) có đầy đủ manifest, shader hậu kỳ và lớp 2.5D', () => {
    const painted = defaultStyleRegistry.getLook('painted-depth')!;
    expect(painted.tier).toBe(3);
    expect(typeof painted.applyWorldPostProcess).toBe('function');
    expect(painted.explainerTheme?.cardFill).toBe(0x1b1726);
    expect(painted.manifest.license.spdx).toBe('MIT');

    const depthLayers = buildPaintedDepthStageLayers({
      stageWidth: 1080,
      stageHeight: 1920,
      timeMs: 1500,
      seed: 42,
      shotId: 'SH001',
    });
    expect(depthLayers.floorAndHaze.children.length).toBeGreaterThanOrEqual(1);
    expect(depthLayers.lightMotes.children.length).toBeGreaterThanOrEqual(1);

    const crosshatch = defaultStyleRegistry.getLook('crosshatch')!;
    expect(crosshatch.tier).toBe(2);
    expect(typeof crosshatch.applyWorldPostProcess).toBe('function');
    expect(crosshatch.explainerTheme?.cardFill).toBe(0xfbf8f1);
    expect(crosshatch.manifest.license.spdx).toBe('MIT');
  });

  it('đủ 18 bối cảnh dựng sẵn (9 cũ + 7 bối cảnh Việt Nam + 2 bối cảnh lịch sử/phòng chế tạo) và vẽ sạch không lỗi', () => {
    expect(BACKGROUND_MANIFEST).toHaveLength(18);
    const vnIds = [
      'nha-cap-4',
      'cho-que',
      'tra-da-via-he',
      'cong-truong',
      'canh-dong-lua',
      'pho-co',
      'phong-tro',
    ];
    for (const id of vnIds) {
      expect(BACKGROUND_MANIFEST.some((b) => b.id === id)).toBe(true);
    }
    for (const bg of BACKGROUND_MANIFEST) {
      const layer = buildBackgroundLayer(bg.id, undefined, 1200);
      expect(layer.children.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('6 hiệu ứng thời tiết hoạt động tất định và weather="none" không thêm lớp phủ', () => {
    expect(
      buildWeatherFxLayer({
        weather: 'none',
        stageWidth: 1080,
        stageHeight: 1920,
        timeMs: 1000,
        seed: 42,
        shotId: 'SH001',
      }),
    ).toBeNull();

    const weathers = ['rain', 'snow', 'leaves', 'sunbeams', 'fireworks', 'night-vignette'] as const;
    for (const weather of weathers) {
      const layer = buildWeatherFxLayer({
        weather,
        stageWidth: 1080,
        stageHeight: 1920,
        timeMs: 1500,
        seed: 2026,
        shotId: 'SH001',
      });
      expect(layer).not.toBeNull();
      expect(layer!.children.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('Giai đoạn 10 — QA mở rộng (Nhịp đọc WPM & Kiểm duyệt claims[])', () => {
  it('buildExtendedQaChecks trả đủ 6 hạng mục và cảnh báo khi có dữ kiện chưa xác minh', () => {
    const base = createStarterProject();
    const unverifiedScript = ScriptSchema.parse({
      ...base.script,
      claims: [
        { text: 'Mức tiết kiệm trung bình tăng 12% trong quý này.', source: 'Báo cáo mẫu', verified: false },
      ],
    });
    const tl = buildTimeline(unverifiedScript, {}, DEFAULT_SETTINGS);
    const resolved = resolveProjectStyles(unverifiedScript, base.style);
    const checks = buildExtendedQaChecks(unverifiedScript, tl, resolved);

    expect(checks).toHaveLength(6);
    expect(checks.map((c) => c.id)).toEqual([
      'style-valid',
      'look-switches',
      'look-mid-sentence',
      'pack-compatibility',
      'reading-speed-wpm',
      'unverified-claims',
    ]);
    expect(checks.find((c) => c.id === 'reading-speed-wpm')?.passed).toBe(true);
    expect(checks.find((c) => c.id === 'unverified-claims')?.passed).toBe(false);

    // Sau khi người dùng đánh dấu đã xác minh -> QA đạt
    const firstClaim = unverifiedScript.claims![0]!;
    const verifiedScript = ScriptSchema.parse({
      ...unverifiedScript,
      claims: [{ ...firstClaim, verified: true }],
    });
    const verifiedChecks = buildExtendedQaChecks(verifiedScript, tl, resolveProjectStyles(verifiedScript, base.style));
    expect(verifiedChecks.find((c) => c.id === 'unverified-claims')?.passed).toBe(true);
  });

  it('mọi kịch bản mẫu v3.2 đều trỏ tới storyFormula, topicPack, music, backgroundId và propId hợp lệ trong hệ thống', () => {
    const bgSet = new Set(BACKGROUND_IDS);
    const propSet = new Set(PROP_IDS);

    for (const preset of SAMPLE_SCRIPTS_V32) {
      expect(defaultStyleRegistry.getManifest(preset.topicPack)?.kind).toBe('topic');
      expect(defaultStyleRegistry.getManifest(preset.storyFormula)?.kind).toBe('storyFormula');
      const style = preset.script.style!;
      expect(defaultStyleRegistry.getManifest(style.music.pack)?.kind).toBe('music');
      for (const shot of preset.script.shots) {
        expect(bgSet.has(shot.backgroundId)).toBe(true);
        for (const p of shot.props) {
          expect(propSet.has(p.propId)).toBe(true);
        }
      }
    }
  });

  it('nhạc dramatic-tension / minimal-pulse và 7 SFX (kể cả ding) tổng hợp tất định và khác biệt', () => {
    expect(MUSIC_MANIFEST.some((m) => m.id === 'dramatic-tension')).toBe(true);
    expect(MUSIC_MANIFEST.some((m) => m.id === 'minimal-pulse')).toBe(true);
    expect(defaultStyleRegistry.getManifest('music-minimal-pulse')?.kind).toBe('music');
    expect(defaultStyleRegistry.getManifest('music-dramatic-tension')?.kind).toBe('music');

    const tensionA = synthesizeDeterministicMusic({ musicPackId: 'music-dramatic-tension', durationMs: 2500, seed: 11 });
    const tensionB = synthesizeDeterministicMusic({ musicPackId: 'music-dramatic-tension', durationMs: 2500, seed: 11 });
    const lofi = synthesizeDeterministicMusic({ musicPackId: 'music-lofi-daily', durationMs: 2500, seed: 11 });
    expect(tensionA).toEqual(tensionB);
    let diff = 0;
    for (let i = 0; i < Math.min(tensionA.length, lofi.length); i += 1) {
      diff += Math.abs(tensionA[i]! - lofi[i]!);
    }
    expect(diff).toBeGreaterThan(50);

    expect(BUILT_IN_SFX_CUES).toContain('ding');
    for (const cue of BUILT_IN_SFX_CUES) {
      const pcm = synthesizeSfxCue(cue, 77);
      expect(pcm.length).toBeGreaterThan(1000);
      const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak).toBeGreaterThan(0.05);
    }
  });

  it('phụ đề Karaoke tiếng Việt tránh ngắt sau từ nối, giữ vùng an toàn 16% phải và nhận **từ khóa**', () => {
    const words = buildWordTimingsForLine(
      'Tiết kiệm **đều đặn** mỗi tháng và của gia đình luôn rất quan trọng',
      0,
      4200,
    );
    expect(words.some((w) => w.text === 'đều' && w.emphasis)).toBe(true);
    expect(words.some((w) => w.text === 'đặn' && w.emphasis)).toBe(true);
    expect(words.every((w) => !w.text.includes('**'))).toBe(true);

    const pages = partitionKaraokePages(words, 7);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    const firstPageLastWord = words[pages[0]!.endIdx - 1]!.text.toLowerCase();
    expect(['và', 'của', 'là', 'với', 'nhưng', 'để', 'tại', 'trong']).not.toContain(firstPageLastWord);

    const bounds = getCaptionSafeHorizontalBounds(1080);
    expect(bounds.rightX).toBeLessThanOrEqual(Math.round(1080 * 0.84));
    expect(bounds.centerX + bounds.maxBoxW / 2).toBeLessThanOrEqual(bounds.rightX);
  });

  it('buildScriptPromptSpec nhúng dàn nhịp công thức kể chuyện, hướng dẫn chủ đề và đủ 18 bối cảnh', () => {
    const project = createStarterProject();
    const spec = buildScriptPromptSpec(project, { shotCount: 8 });
    expect(spec).toContain('18 mã bối cảnh sẵn');
    expect(spec).toContain('Dàn nhịp công thức kể chuyện');
    expect(spec).toContain('Định hướng triển khai chủ đề');
    expect(spec).toContain('tra-da-via-he');
    expect(spec).toContain('"ding"');
  });

  it('nạp kịch bản mới không có khối style không bị ám look painted-depth từ video trước', () => {
    const prevProject = createStarterProject();
    prevProject.style = {
      ...prevProject.style,
      primaryLook: 'painted-depth',
      allowedLooks: ['painted-depth', 'diagram-math'],
      sceneQuality: 'enhanced',
      autoDirect: true,
    };

    const incomingSpaceScript = {
      version: '3.2',
      meta: { topic: 'Khám phá hệ Mặt Trời', language: 'vi', targetDurationMs: 20000, seed: 99 },
      backgrounds: [
        {
          id: 'deep-space',
          label: 'Vũ trụ sâu',
          style: 'space',
          skyTop: '#020617',
          skyBottom: '#0F172A',
          wall: '#1E1B4B',
          floor: '#020617',
          accent: '#38BDF8',
          timeOfDay: 'night',
        },
      ],
      shots: [
        {
          id: 'SH001',
          backgroundId: 'deep-space',
          characters: [],
          props: [{ propId: 'earth', x: 540, y: 900, scale: 1.4, motion: 'spin', layer: 'mid' }],
          lines: [{ speaker: 'minh-nv', text: 'Trái Đất quay quanh Mặt Trời mỗi năm một vòng.' }],
          camera: 'static',
          transition: 'cut',
        },
      ],
    };

    const parsed = parseAndValidateScriptJson(JSON.stringify(incomingSpaceScript), prevProject);
    expect(parsed.ok).toBe(true);
    expect(parsed.style?.primaryLook).toBe('classic');
    expect(parsed.style?.sceneQuality).toBe('enhanced');
    expect(parsed.style?.autoDirect).toBe(true);
  });
});



