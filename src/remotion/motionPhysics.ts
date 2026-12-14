import { Easing, interpolate, spring, type SpringConfig } from 'remotion';
import { hashStringToSeed } from '../shared/prng';
import type { TransitionType } from '../shared/schemas';

export type RemotionSpringPreset = 'snappy' | 'smooth' | 'bouncy' | 'gentle';

export const REMOTION_SPRING_PRESETS: Record<RemotionSpringPreset, Partial<SpringConfig>> = {
  snappy: { damping: 16, stiffness: 220, mass: 0.7 },
  smooth: { damping: 20, stiffness: 150, mass: 0.9 },
  bouncy: { damping: 12, stiffness: 190, mass: 0.75 },
  gentle: { damping: 26, stiffness: 120, mass: 1.0 },
};

/**
 * Nội suy chuyển tư thế nhân vật bằng vật lý lò xo Remotion `spring()` hoàn toàn tất định.
 * Giúp nhân vật chuyển giữa các tư thế (idle <-> talk <-> point <-> shrug <-> think) có quán tính mềm tự nhiên.
 */
export function computeSpringPoseBlend(elapsedMs: number, durationMs = 260, fps = 30): number {
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= durationMs) return 1;
  const frame = (elapsedMs / 1000) * fps;
  const durationInFrames = Math.max(2, Math.round((durationMs / 1000) * fps));
  return spring({
    frame,
    fps,
    durationInFrames,
    config: REMOTION_SPRING_PRESETS.smooth,
  });
}

/**
 * Tính toán chuyển động vào khung theo vật lý lò xo Remotion cho phụ đề, thẻ giải thích và đạo cụ.
 */
export function computeSpringEntrance(params: {
  localFrame: number;
  fps: number;
  delayFrames?: number;
  preset?: RemotionSpringPreset;
  durationInFrames?: number;
}): number {
  const { localFrame, fps, delayFrames = 0, preset = 'snappy', durationInFrames } = params;
  const effectiveFrame = localFrame - delayFrames;
  if (effectiveFrame <= 0) return 0;
  return spring({
    frame: effectiveFrame,
    fps,
    durationInFrames,
    config: REMOTION_SPRING_PRESETS[preset],
  });
}

/**
 * Rung chấn camera bằng xung lò xo tắt dần của Remotion (không giật khung hình ngẫu nhiên).
 */
export function computeSpringCameraShake(params: {
  shotLocalTimeMs: number;
  fps: number;
  seed: number;
  shotId: string;
}): { x: number; y: number; rotation: number } {
  const { shotLocalTimeMs, fps, seed, shotId } = params;
  const frame = Math.max(0, (shotLocalTimeMs / 1000) * fps);
  const tSec = shotLocalTimeMs / 1000;
  const phase = (hashStringToSeed(`remotion-shake:${seed}:${shotId}`) % 628) / 100;
  const envelope = interpolate(frame, [0, 3, Math.round(fps * 0.65)], [0.35, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.exp),
  });
  return {
    x: (Math.sin(tSec * 26 + phase) * 5.2 + Math.sin(tSec * 41 + phase * 1.6) * 2.1) * envelope,
    y: Math.cos(tSec * 22 + phase * 1.2) * 3.5 * envelope,
    rotation: Math.sin(tSec * 18 + phase) * 0.0034 * envelope,
  };
}

/**
 * Chuyển đổi tiến độ chuyển cảnh của Remotion (0 = vừa vào cảnh, 1 = đã ổn định hoàn toàn).
 */
export function computeRemotionTransitionProgress(params: {
  transition: TransitionType;
  shotIndex: number;
  shotLocalTimeMs: number;
  fps: number;
}): number {
  const { transition, shotIndex, shotLocalTimeMs, fps } = params;
  if (shotIndex === 0 || transition === 'cut') return 1;

  const durationMs =
    transition === 'paper-wipe'
      ? 420
      : transition === 'color-flash'
        ? 320
        : transition === 'whip-pan'
          ? 360
          : transition === 'wipe'
            ? 380
            : 340;

  if (shotLocalTimeMs >= durationMs) return 1;
  const frame = Math.max(0, (shotLocalTimeMs / 1000) * fps);
  const durationInFrames = Math.max(2, Math.round((durationMs / 1000) * fps));

  if (transition === 'fade' || transition === 'color-flash') {
    return interpolate(frame, [0, durationInFrames], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
  }

  return spring({
    frame,
    fps,
    durationInFrames,
    config: transition === 'whip-pan' ? REMOTION_SPRING_PRESETS.snappy : REMOTION_SPRING_PRESETS.smooth,
  });
}

/**
 * Quy đổi số màu 0xRRGGBB sang chuỗi hex CSS `#rrggbb`.
 */
export function colorNumToCss(colorNum: number | undefined, fallback = '#0f172a'): string {
  if (colorNum === undefined || !Number.isFinite(colorNum)) return fallback;
  return `#${Math.max(0, Math.min(0xffffff, Math.round(colorNum))).toString(16).padStart(6, '0')}`;
}
