import type { CameraMove, CharacterMotion, Emotion, Script, Shot } from '../shared/schemas';
import type { CameraAngle, ShotSize } from './cameraModel';

export interface AutoDirectDecision {
  shotId: string;
  cameraAngle: CameraAngle;
  shotSize: ShotSize;
  cameraMove: CameraMove;
  reason: string;
  wasOverriddenByUser: boolean;
  isDramaticBeat?: boolean;
  sanitizedCharacterMotions?: Record<string, CharacterMotion>;
}

export interface AutoDirectRuleTable {
  /** Số cảnh tối đa cho phép lặp liên tiếp cùng một cỡ cảnh */
  maxConsecutiveSameShotSize: number;
  /** Cảm xúc kích hoạt ưu tiên cận cảnh (close-up) */
  closeUpEmotions: readonly Emotion[];
  /** Độ dài câu thoại ngắn (từ) mang tính nhấn mạnh / câu chốt */
  punchlineMaxWords: number;
}

export const AUTO_DIRECT_RULES: AutoDirectRuleTable = {
  maxConsecutiveSameShotSize: 3,
  closeUpEmotions: ['surprised', 'angry', 'sad'],
  punchlineMaxWords: 12,
};

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

function getDominantEmotion(shot: Shot): Emotion {
  const counts = new Map<Emotion, number>();
  for (const line of shot.lines) {
    counts.set(line.emotion, (counts.get(line.emotion) ?? 0) + 1);
  }
  let best: Emotion = shot.lines[0]?.emotion ?? 'neutral';
  let bestScore = -1;
  for (const [emo, count] of counts.entries()) {
    if (count > bestScore) {
      bestScore = count;
      best = emo;
    }
  }
  return best;
}

function hasEmotionalPeak(shot: Shot): Emotion | null {
  for (const line of shot.lines) {
    if (AUTO_DIRECT_RULES.closeUpEmotions.includes(line.emotion)) {
      return line.emotion;
    }
  }
  for (const ch of shot.characters) {
    if (AUTO_DIRECT_RULES.closeUpEmotions.includes(ch.initialEmotion)) {
      return ch.initialEmotion;
    }
  }
  return null;
}

function isShortPunchlineShot(shot: Shot): boolean {
  if (shot.lines.length !== 1) return false;
  const line = shot.lines[0]!;
  const words = countWords(line.text);
  return words > 0 && words <= AUTO_DIRECT_RULES.punchlineMaxWords && (line.text.includes('!') || line.text.includes('?'));
}

/**
 * Bộ đạo diễn tự động hoàn toàn tất định (`autoDirect` — Mục 5.3).
 *
 * Quy tắc dữ liệu rõ ràng:
 * 1. Mọi trường người dùng đã ghi tường minh (`shot.cameraAngle`, `shot.shotSize`) luôn được tôn trọng 100%.
 * 2. Cảnh có `explainer` hoặc 0 nhân vật → `cameraMove: 'static'`, `shotSize: 'wide'`, `cameraAngle: 'eye-level'`.
 * 3. Cảnh mở đầu (SH001) hoặc đổi sang `backgroundId` mới → `establishing` (hoặc `wide` nếu có sẵn 2 nhân vật đối thoại ngay).
 * 4. Cảnh có cao trào cảm xúc (`surprised`, `angry`, `sad`) hoặc câu chốt ngắn nhấn mạnh → `close-up` (`low-angle` nhẹ nếu `angry` ở cảnh 1 nhân vật).
 * 5. Hội thoại bình thường → `medium`.
 * 6. Chống lặp nhàm chán: nếu cùng `shotSize` đã lặp liên tiếp ≥ `maxConsecutiveSameShotSize` (3 lần), tự đổi sang cỡ cảnh tương phản phù hợp.
 */
export interface AutoDirectPackTuning {
  maxConsecutiveSameShotSize?: number;
  defaultAngle?: CameraAngle;
  defaultMove?: CameraMove;
  preferStaticExplainer?: boolean;
  snappyCloseUps?: boolean;
  allowExplainerBoard?: boolean;
  forbidBouncyOnDramatic?: boolean;
  avgShotDurationSec?: readonly [number, number];
}

const BOUNCY_MOTIONS: ReadonlySet<CharacterMotion> = new Set(['bounce', 'hop', 'spin']);

export function isShotDramaticBeat(shot: Shot): boolean {
  return (
    shot.lines.some((l) => l.emotion === 'sad' || l.emotion === 'worried' || l.emotion === 'angry') ||
    shot.characters.some(
      (c) => c.initialEmotion === 'sad' || c.initialEmotion === 'worried' || c.initialEmotion === 'angry',
    )
  );
}

export function resolveAutoDirectForScript(
  script: Script,
  enabled: boolean,
  packTuning?: AutoDirectPackTuning,
): ReadonlyMap<string, AutoDirectDecision> {
  const result = new Map<string, AutoDirectDecision>();
  const maxConsecutive = Math.max(
    1,
    packTuning?.maxConsecutiveSameShotSize ?? AUTO_DIRECT_RULES.maxConsecutiveSameShotSize,
  );
  const defaultAngle: CameraAngle = packTuning?.defaultAngle ?? 'eye-level';
  const preferStaticExplainer = packTuning?.preferStaticExplainer ?? false;
  const snappyCloseUps = packTuning?.snappyCloseUps ?? false;
  const allowExplainerBoard = packTuning?.allowExplainerBoard ?? true;
  const forbidBouncyOnDramatic = packTuning?.forbidBouncyOnDramatic ?? false;

  let prevBgId: string | null = null;
  let lastShotSize: ShotSize | null = null;
  let sameShotSizeStreak = 0;

  for (let i = 0; i < script.shots.length; i += 1) {
    const shot = script.shots[i]!;
    const explicitAngle = shot.cameraAngle;
    const explicitSize = shot.shotSize;

    if (!enabled) {
      const angle: CameraAngle = explicitAngle ?? defaultAngle;
      const size: ShotSize = explicitSize ?? 'wide';
      result.set(shot.id, {
        shotId: shot.id,
        cameraAngle: angle,
        shotSize: size,
        cameraMove: shot.camera,
        reason: explicitAngle || explicitSize ? 'Giữ nguyên góc máy/cỡ cảnh do người dùng chỉ định.' : 'Chế độ chuẩn (mặc định wide, eye-level).',
        wasOverriddenByUser: Boolean(explicitAngle || explicitSize),
      });
      prevBgId = shot.backgroundId;
      continue;
    }

    const hasActiveExplainer = allowExplainerBoard && Boolean(shot.explainer);
    const isExplainerOrEmpty = hasActiveExplainer || shot.characters.length === 0;
    const isNewLocation = i === 0 || shot.backgroundId !== prevBgId;
    const peakEmotion = hasEmotionalPeak(shot);
    const dominantEmotion = getDominantEmotion(shot);

    let suggestedAngle: CameraAngle = defaultAngle;
    let suggestedSize: ShotSize = 'medium';
    let suggestedMove: CameraMove =
      shot.camera === 'static' && packTuning?.defaultMove && !isExplainerOrEmpty
        ? packTuning.defaultMove
        : shot.camera;
    let reason = 'Hội thoại chuẩn chọn trung cảnh (medium) ngang tầm mắt.';

    if (isExplainerOrEmpty) {
      suggestedAngle = 'eye-level';
      suggestedSize = 'wide';
      suggestedMove = preferStaticExplainer ? 'static' : shot.camera === 'static' ? 'static' : shot.camera;
      reason = 'Cảnh sơ đồ/không có nhân vật giữ khung rộng ổn định để dễ đọc nội dung.';
    } else if (isNewLocation) {
      suggestedAngle = defaultAngle;
      suggestedSize = shot.characters.length >= 2 ? 'wide' : 'establishing';
      reason = 'Cảnh mở đầu bối cảnh mới dùng toàn cảnh (establishing/wide) để thiết lập không gian.';
    } else if (peakEmotion || isShortPunchlineShot(shot) || (snappyCloseUps && i % 2 === 1 && shot.characters.length === 1)) {
      suggestedSize = 'close-up';
      if ((peakEmotion === 'angry' || dominantEmotion === 'angry') && shot.characters.length === 1) {
        suggestedAngle = 'low-angle';
        reason = 'Cảm xúc bức xúc nhấn mạnh chọn cận cảnh (close-up) góc thấp.';
      } else if (peakEmotion === 'sad' && shot.characters.length === 1) {
        suggestedAngle = 'high-angle';
        reason = 'Cảm xúc trầm buồn chọn cận cảnh (close-up) góc hơi cao.';
      } else {
        suggestedAngle = defaultAngle;
        reason = 'Cao trào cảm xúc / câu nhấn mạnh chọn cận cảnh (close-up).';
      }
    } else {
      suggestedAngle = defaultAngle;
      suggestedSize = 'medium';
    }

    // Chống lặp cùng một cỡ cảnh quá maxConsecutive khi người dùng không ép cứng
    if (!explicitSize && !isExplainerOrEmpty && lastShotSize === suggestedSize && sameShotSizeStreak >= maxConsecutive) {
      if (suggestedSize === 'medium') {
        suggestedSize = shot.characters.length >= 2 ? 'wide' : 'close-up';
      } else if (suggestedSize === 'wide' || suggestedSize === 'establishing') {
        suggestedSize = 'medium';
      } else {
        suggestedSize = 'medium';
      }
      reason += ` Tự động đổi sang "${suggestedSize}" để tránh lặp quá ${maxConsecutive} cảnh liên tiếp.`;
    }

    const finalAngle: CameraAngle = explicitAngle ?? suggestedAngle;
    const finalSize: ShotSize = explicitSize ?? suggestedSize;

    if (finalSize === lastShotSize) {
      sameShotSizeStreak += 1;
    } else {
      lastShotSize = finalSize;
      sameShotSizeStreak = 1;
    }

    const dramaticBeat = isShotDramaticBeat(shot);
    let sanitizedCharacterMotions: Record<string, CharacterMotion> | undefined;
    if (forbidBouncyOnDramatic && dramaticBeat) {
      for (const ch of shot.characters) {
        if (BOUNCY_MOTIONS.has(ch.motion)) {
          if (!sanitizedCharacterMotions) sanitizedCharacterMotions = {};
          sanitizedCharacterMotions[ch.characterId] = 'none';
        }
      }
      if (suggestedMove === 'whip-pan') {
        suggestedMove = 'push-in';
      }
    }

    result.set(shot.id, {
      shotId: shot.id,
      cameraAngle: finalAngle,
      shotSize: finalSize,
      cameraMove: suggestedMove,
      reason: explicitAngle || explicitSize ? `Người dùng ghi đè (${finalAngle} · ${finalSize}).` : reason,
      wasOverriddenByUser: Boolean(explicitAngle || explicitSize),
      isDramaticBeat: dramaticBeat,
      ...(sanitizedCharacterMotions ? { sanitizedCharacterMotions } : {}),
    });

    prevBgId = shot.backgroundId;
  }

  return result;
}
