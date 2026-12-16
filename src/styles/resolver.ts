import { getPackById } from '../packs/registry';
import type { ProductionPack } from '../packs/types';
import {
  DEFAULT_PROJECT_STYLE,
  ProjectStyleConfigSchema,
  type CaptionStyle,
  type ProjectStyleConfig,
  type SceneType,
  type Script,
  type Shot,
  type Timeline,
  type TransitionType,
} from '../shared/schemas';
import { defaultStyleRegistry, normalizeStylePackId, type StylePackRegistry } from './registry';
import type { ResolvedProjectStyles, ResolvedShotStyle, StyleConsistencyWarning } from './types';

const SENTENCE_END_REGEX = /[.?!…]["'”’)\]]*\s*$/;

/**
 * Derive a deterministic ProjectStyleConfig baseline directly from a ProductionPack.
 * Keeps engine resolution data-driven with zero scattered packId conditionals.
 */
export function buildProjectStyleFromPack(
  pack: ProductionPack,
  overrides?: Partial<ProjectStyleConfig>,
): ProjectStyleConfig {
  const packLookId = normalizeStylePackId(pack.engine.lookId);
  const packCaptionId = pack.captions.presetId.startsWith('caption-')
    ? pack.captions.presetId
    : `caption-${pack.captions.presetId}`;
  const packMusicId =
    pack.audio.bgmMood === 'none'
      ? 'music-none'
      : pack.audio.bgmMood.startsWith('music-')
        ? pack.audio.bgmMood
        : `music-${pack.audio.bgmMood}`;
  const packSceneQuality = pack.engine.stageMode === 'three-25d' ? 'enhanced' : 'standard';

  const normalizedOverridePrimary = overrides?.primaryLook
    ? normalizeStylePackId(overrides.primaryLook)
    : undefined;
  const hasExplicitPrimaryLook = Boolean(
    normalizedOverridePrimary && normalizedOverridePrimary !== DEFAULT_PROJECT_STYLE.primaryLook,
  );
  const effectivePrimaryLook = hasExplicitPrimaryLook ? normalizedOverridePrimary! : packLookId;

  const normalizedOverrideAllowed = overrides?.allowedLooks?.map(normalizeStylePackId).filter(Boolean) ?? [];
  const hasExplicitAllowedLooks =
    normalizedOverrideAllowed.length > 1 ||
    (normalizedOverrideAllowed.length === 1 &&
      normalizedOverrideAllowed[0] !== DEFAULT_PROJECT_STYLE.primaryLook);
  const baseAllowed = hasExplicitAllowedLooks
    ? Array.from(new Set([effectivePrimaryLook, ...normalizedOverrideAllowed]))
    : [effectivePrimaryLook];

  const normalizedOverrideCamera = overrides?.camera ? normalizeStylePackId(overrides.camera) : undefined;
  const hasExplicitCamera = Boolean(
    normalizedOverrideCamera && normalizedOverrideCamera !== DEFAULT_PROJECT_STYLE.camera,
  );
  const effectiveCamera = hasExplicitCamera
    ? normalizedOverrideCamera!
    : pack.engine.cameraDefaults.cameraPackId || DEFAULT_PROJECT_STYLE.camera;

  const normalizedOverrideCaption = overrides?.caption ? normalizeStylePackId(overrides.caption) : undefined;
  const hasExplicitCaption = Boolean(
    normalizedOverrideCaption && normalizedOverrideCaption !== DEFAULT_PROJECT_STYLE.caption,
  );
  const effectiveCaption = hasExplicitCaption ? normalizedOverrideCaption! : packCaptionId;

  const normalizedOverrideMusicPack = overrides?.music?.pack
    ? normalizeStylePackId(overrides.music.pack)
    : undefined;
  const hasExplicitMusicPack = Boolean(
    normalizedOverrideMusicPack && normalizedOverrideMusicPack !== DEFAULT_PROJECT_STYLE.music.pack,
  );

  return normalizeProjectStyleConfig({
    ...DEFAULT_PROJECT_STYLE,
    ...overrides,
    primaryLook: effectivePrimaryLook,
    allowedLooks: baseAllowed,
    camera: effectiveCamera,
    caption: effectiveCaption,
    sceneQuality:
      overrides?.sceneQuality && overrides.sceneQuality !== DEFAULT_PROJECT_STYLE.sceneQuality
        ? overrides.sceneQuality
        : packSceneQuality,
    autoDirect:
      overrides?.autoDirect !== undefined && overrides.autoDirect !== DEFAULT_PROJECT_STYLE.autoDirect
        ? overrides.autoDirect
        : pack.engine.cameraDefaults.autoDirectEnabled,
    music: {
      ...DEFAULT_PROJECT_STYLE.music,
      ...overrides?.music,
      pack: hasExplicitMusicPack ? normalizedOverrideMusicPack! : packMusicId,
    },
  });
}

/**
 * Suy luận loại cảnh (sceneType) tất định khi kịch bản không khai báo tường minh.
 * Khi `allowExplainerBoard === false` (các gói kể chuyện), không tự gán cảnh thành
 * `'explainer'` hoặc `'data'` khi tác giả không chủ đích dùng bảng sơ đồ.
 */
export function inferSceneType(shot: Shot, allowExplainerBoard = true): SceneType {
  if (shot.sceneType) return shot.sceneType;
  if (allowExplainerBoard && shot.explainer) {
    if (shot.explainer.type === 'bar-chart' || shot.explainer.type === 'counter' || shot.explainer.type === 'compare') {
      return 'data';
    }
    return 'explainer';
  }
  if (allowExplainerBoard && shot.characters.length === 0) {
    return 'explainer';
  }
  return 'story';
}

function captionPackIdToStyle(packId: string, fallback: CaptionStyle): CaptionStyle {
  const norm = normalizeStylePackId(packId).replace(/^caption-/, '');
  const valid: CaptionStyle[] = [
    'classic-box',
    'bold-outline',
    'minimal-bar',
    'karaoke',
    'paper-tag',
    'math-plate',
  ];
  return (valid as string[]).includes(norm) ? (norm as CaptionStyle) : fallback;
}

/**
 * Chuẩn hóa cấu hình ProjectStyleConfig (đảm bảo primaryLook luôn nằm trong allowedLooks
 * và chuẩn hóa các bí danh dấu chấm nếu có).
 */
export function normalizeProjectStyleConfig(raw?: Partial<ProjectStyleConfig>): ProjectStyleConfig {
  const merged = ProjectStyleConfigSchema.parse({
    ...DEFAULT_PROJECT_STYLE,
    ...raw,
    primaryLook: normalizeStylePackId(raw?.primaryLook ?? DEFAULT_PROJECT_STYLE.primaryLook),
    allowedLooks: (raw?.allowedLooks ?? [raw?.primaryLook ?? DEFAULT_PROJECT_STYLE.primaryLook])
      .map(normalizeStylePackId)
      .filter(Boolean),
    topicPack: normalizeStylePackId(raw?.topicPack ?? DEFAULT_PROJECT_STYLE.topicPack),
    storyFormula: normalizeStylePackId(raw?.storyFormula ?? DEFAULT_PROJECT_STYLE.storyFormula),
    camera: normalizeStylePackId(raw?.camera ?? DEFAULT_PROJECT_STYLE.camera),
    caption: normalizeStylePackId(raw?.caption ?? DEFAULT_PROJECT_STYLE.caption),
    music: {
      ...DEFAULT_PROJECT_STYLE.music,
      ...raw?.music,
      pack: normalizeStylePackId(raw?.music?.pack ?? DEFAULT_PROJECT_STYLE.music.pack),
    },
  });

  const uniqueAllowed = Array.from(new Set([merged.primaryLook, ...merged.allowedLooks])).slice(
    0,
    merged.maxLooks,
  );

  return {
    ...merged,
    allowedLooks: uniqueAllowed,
  };
}

/**
 * Giải mã phong cách cuối cùng cho từng cảnh trong kịch bản, đồng thời kiểm tra các ràng buộc nhất quán:
 * 0. Nếu kịch bản gắn `packId` (ProductionPack), lấy thiết lập của Pack làm đường cơ sở ưu tiên cao nhất trước ghi đè theo cảnh.
 * 1. Mọi look ghi đè theo cảnh phải tồn tại trong registry và nằm trong allowedLooks.
 * 2. Giới hạn số lần đổi look trong một video.
 * 3. Cảnh báo nếu đổi look ngay giữa một câu thoại bị cắt dở.
 * 4. Cảnh báo xung đột giữa các gói (conflictsWith / requires / limitations).
 */
export function resolveProjectStyles(
  script: Script,
  projectStyle?: ProjectStyleConfig,
  registry: StylePackRegistry = defaultStyleRegistry,
): ResolvedProjectStyles {
  const activePack = script.packId ? getPackById(script.packId) : undefined;
  const rawStyle = script.style ?? projectStyle ?? DEFAULT_PROJECT_STYLE;
  const config = activePack
    ? buildProjectStyleFromPack(activePack, rawStyle)
    : normalizeProjectStyleConfig(rawStyle);
  const warnings: StyleConsistencyWarning[] = [];
  const errors: StyleConsistencyWarning[] = [];

  if (!registry.hasLook(config.primaryLook)) {
    errors.push({
      code: 'LOOK_NOT_FOUND',
      severity: 'error',
      packId: config.primaryLook,
      message: `Look chính "${config.primaryLook}" chưa được đăng ký trong hệ thống.`,
    });
  }

  for (const allowedId of config.allowedLooks) {
    if (!registry.hasLook(allowedId)) {
      errors.push({
        code: 'LOOK_NOT_FOUND',
        severity: 'error',
        packId: allowedId,
        message: `Look "${allowedId}" trong allowedLooks chưa được đăng ký trong hệ thống.`,
      });
    }
  }

  const allowedSet = new Set(config.allowedLooks);
  const packAllowExplainerBoard = activePack ? activePack.engine.allowExplainerBoard : true;
  const allowExplainerInference = packAllowExplainerBoard || allowedSet.has('diagram-math');
  const primaryAdapter = registry.getLook(config.primaryLook) ?? registry.getDefaultLook();
  const primaryAccentHex = primaryAdapter.manifest.preview.accentHex;
  const resolvedShots: ResolvedShotStyle[] = [];
  const usedLookSet = new Set<string>();
  let lookSwitchCount = 0;

  for (let i = 0; i < script.shots.length; i += 1) {
    const shot = script.shots[i]!;
    const sceneType = inferSceneType(shot, allowExplainerInference);
    const requestedLook = shot.look ? normalizeStylePackId(shot.look) : undefined;

    let chosenLookId = config.primaryLook;

    if (requestedLook) {
      if (!registry.hasLook(requestedLook)) {
        errors.push({
          code: 'LOOK_NOT_FOUND',
          severity: 'error',
          shotId: shot.id,
          packId: requestedLook,
          message: `Cảnh ${shot.id}: Look "${requestedLook}" không tồn tại trong thư viện phong cách.`,
        });
      } else if (!allowedSet.has(requestedLook)) {
        errors.push({
          code: 'LOOK_NOT_ALLOWED',
          severity: 'error',
          shotId: shot.id,
          packId: requestedLook,
          message: `Cảnh ${shot.id}: Look "${requestedLook}" không nằm trong danh sách allowedLooks (${config.allowedLooks.join(', ')}).`,
        });
      } else {
        chosenLookId = requestedLook;
      }
    } else if (
      allowExplainerInference &&
      (sceneType === 'data' || sceneType === 'explainer') &&
      allowedSet.has('diagram-math') &&
      registry.hasLook('diagram-math')
    ) {
      chosenLookId = 'diagram-math';
    } else if (
      (sceneType === 'title' || sceneType === 'transition') &&
      config.primaryLook !== 'riso' &&
      allowedSet.has('riso') &&
      registry.hasLook('riso')
    ) {
      chosenLookId = 'riso';
    }

    const lookAdapter = registry.getLook(chosenLookId) ?? registry.getDefaultLook();
    usedLookSet.add(lookAdapter.manifest.id);

    if (
      lookAdapter.manifest.sceneTypes.length > 0 &&
      !lookAdapter.manifest.sceneTypes.includes(sceneType)
    ) {
      warnings.push({
        code: 'PACK_LIMITATION',
        severity: 'warn',
        shotId: shot.id,
        packId: lookAdapter.manifest.id,
        message: `Cảnh ${shot.id}: Look "${lookAdapter.manifest.name}" không tối ưu cho loại cảnh "${sceneType}".`,
      });
    }

    const prevResolved = i > 0 ? resolvedShots[i - 1] : undefined;
    const isLookSwitch = Boolean(prevResolved && prevResolved.lookId !== lookAdapter.manifest.id);

    if (isLookSwitch) {
      lookSwitchCount += 1;

      // Kiểm tra ràng buộc: không đổi look giữa một câu thoại đang nói dở
      const prevShot = script.shots[i - 1]!;
      const prevLastLine = prevShot.lines[prevShot.lines.length - 1];
      const nextFirstLine = shot.lines[0];
      if (
        prevLastLine &&
        nextFirstLine &&
        prevLastLine.speaker === nextFirstLine.speaker &&
        !SENTENCE_END_REGEX.test(prevLastLine.text.trim())
      ) {
        warnings.push({
          code: 'LOOK_SWITCH_MID_SENTENCE',
          severity: 'warn',
          shotId: shot.id,
          packId: lookAdapter.manifest.id,
          message: `Cảnh ${shot.id}: Đổi look (${prevResolved!.lookId} → ${lookAdapter.manifest.id}) khi câu thoại ở cảnh ${prevShot.id} chưa kết thúc dấu câu.`,
        });
      }
    }

    const effectiveTransition: TransitionType =
      isLookSwitch && shot.transition === 'cut' && lookAdapter.defaultInterLookTransition
        ? lookAdapter.defaultInterLookTransition
        : shot.transition;

    const captionStyle = captionPackIdToStyle(config.caption, lookAdapter.defaultCaptionStyle);
    const transitionAccentHex =
      config.paletteHarmony === 'inherit-primary' && !isLookSwitch
        ? primaryAccentHex
        : lookAdapter.manifest.preview.accentHex;

    resolvedShots.push({
      shotId: shot.id,
      shotIndex: i,
      sceneType,
      lookId: lookAdapter.manifest.id,
      prevLookId: prevResolved?.lookId,
      lookAdapter,
      captionStyle,
      cameraPackId: config.camera,
      weather: shot.weather ?? 'none',
      showSpeechBubble: false,
      allowExplainerBoard: packAllowExplainerBoard || lookAdapter.manifest.id === 'diagram-math',
      isLookSwitch,
      effectiveTransition,
      transitionAccentHex,
    });
  }

  const maxRecommendedSwitches = Math.max(3, Math.floor(script.shots.length / 2));
  if (lookSwitchCount > maxRecommendedSwitches) {
    warnings.push({
      code: 'EXCESSIVE_LOOK_SWITCHES',
      severity: 'warn',
      message: `Video đổi look ${lookSwitchCount} lần (khuyến nghị ≤ ${maxRecommendedSwitches} lần để giữ mạch thị giác nhất quán).`,
    });
  }

  // Kiểm tra xung đột & giới hạn trên tập gói đang dùng
  const activePackIds = [
    config.primaryLook,
    ...config.allowedLooks,
    config.camera,
    config.caption,
    config.music.pack,
    config.topicPack,
    config.storyFormula,
  ];
  warnings.push(...registry.validatePackCombination(activePackIds));

  // Cảnh báo nếu kịch bản có dữ kiện chưa xác minh
  const unverifiedClaims = (script.claims ?? []).filter((c) => !c.verified);
  if (unverifiedClaims.length > 0) {
    warnings.push({
      code: 'UNVERIFIED_CLAIMS',
      severity: 'warn',
      message: `Có ${unverifiedClaims.length} dữ kiện/số liệu trong claims[] chưa được xác minh nguồn (verified: false).`,
    });
  }

  return {
    config,
    allowExplainerBoard: packAllowExplainerBoard,
    shots: resolvedShots,
    usedLookIds: Array.from(usedLookSet),
    lookSwitchCount,
    maxRecommendedSwitches,
    warnings,
    errors,
  };
}

export interface StyleQaCheckItem {
  id: string;
  label: string;
  passed: boolean;
  actual: string;
  expected: string;
}

/**
 * Chuyển kết quả phân giải đa Look thành danh sách kiểm tra QA tương thích QaReportSchema.
 */
export function buildStyleQaChecks(resolved: ResolvedProjectStyles): StyleQaCheckItem[] {
  const midSentenceSwitches = resolved.warnings.filter((w) => w.code === 'LOOK_SWITCH_MID_SENTENCE');
  const packConflicts = resolved.warnings.filter((w) => w.code === 'PACK_CONFLICT');

  return [
    {
      id: 'style-valid',
      label: 'Hợp lệ phong cách theo cảnh (allowedLooks)',
      passed: resolved.errors.length === 0,
      actual:
        resolved.errors.length === 0
          ? `${resolved.usedLookIds.join(', ')}`
          : `${resolved.errors.length} lỗi cấu hình Look`,
      expected: `Tất cả cảnh nằm trong [${resolved.config.allowedLooks.join(', ')}]`,
    },
    {
      id: 'look-switches',
      label: 'Tần suất đổi Look hợp lý',
      passed: resolved.lookSwitchCount <= resolved.maxRecommendedSwitches,
      actual: `${resolved.lookSwitchCount} lần đổi Look`,
      expected: `≤ ${resolved.maxRecommendedSwitches} lần đổi`,
    },
    {
      id: 'look-mid-sentence',
      label: 'Không đổi Look giữa câu thoại',
      passed: midSentenceSwitches.length === 0,
      actual:
        midSentenceSwitches.length === 0
          ? '0 lỗi ngắt câu'
          : `${midSentenceSwitches.length} cảnh đổi giữa câu (${midSentenceSwitches.map((w) => w.shotId).join(', ')})`,
      expected: '0 lỗi ngắt câu',
    },
    {
      id: 'pack-compatibility',
      label: 'Tương thích tổ hợp Style Pack',
      passed: packConflicts.length === 0,
      actual: packConflicts.length === 0 ? 'Tương thích tốt' : `${packConflicts.length} xung đột gói`,
      expected: '0 xung đột gói',
    },
  ];
}

/**
 * Bộ kiểm tra QA mở rộng (Giai đoạn 10):
 * - 4 hạng mục nhất quán Style Pack (style-valid, look-switches, look-mid-sentence, pack-compatibility)
 * - Nhịp đọc tiếng Việt WPM (reading-speed-wpm)
 * - Rà soát dữ kiện & số liệu (unverified-claims)
 */
export function buildExtendedQaChecks(
  script: Script,
  timeline: Timeline,
  resolved: ResolvedProjectStyles,
): StyleQaCheckItem[] {
  const baseChecks = buildStyleQaChecks(resolved);

  let totalWords = 0;
  let totalSpeechMs = 0;
  let maxLineWpm = 0;

  for (const shot of timeline.shots) {
    for (const line of shot.lines) {
      const words = line.text
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 0).length;
      const durMs = Math.max(1, line.durationMs);
      totalWords += words;
      totalSpeechMs += durMs;
      if (durMs >= 900 && words >= 4) {
        const lineWpm = Math.round((words / durMs) * 60000);
        if (lineWpm > maxLineWpm) maxLineWpm = lineWpm;
      }
    }
  }

  const avgWpm = totalSpeechMs > 0 ? Math.round((totalWords / totalSpeechMs) * 60000) : 0;
  const wpmPassed = totalWords === 0 || (avgWpm >= 85 && avgWpm <= 220 && maxLineWpm <= 260);

  const claims = script.claims ?? [];
  const unverified = claims.filter((c) => !c.verified);
  const claimsPassed = unverified.length === 0;

  return [
    ...baseChecks,
    {
      id: 'reading-speed-wpm',
      label: 'Nhịp đọc phụ đề tiếng Việt (từ/phút)',
      passed: wpmPassed,
      actual:
        totalWords === 0
          ? 'Không có lời thoại'
          : `${avgWpm} từ/phút${maxLineWpm > 0 ? ` (đỉnh ${maxLineWpm})` : ''}`,
      expected: '85–220 từ/phút (đỉnh ≤ 260)',
    },
    {
      id: 'unverified-claims',
      label: 'Kiểm duyệt dữ kiện & số liệu (claims[])',
      passed: claimsPassed,
      actual:
        claims.length === 0
          ? 'Không có số liệu cần duyệt'
          : claimsPassed
            ? `${claims.length}/${claims.length} đã xác minh`
            : `${unverified.length}/${claims.length} chưa xác minh`,
      expected: '0 dữ kiện chưa xác minh',
    },
  ];
}

