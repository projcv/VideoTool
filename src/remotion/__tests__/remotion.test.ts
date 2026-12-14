import { describe, expect, it } from 'vitest';
import {
  colorNumToCss,
  computeRemotionTransitionProgress,
  computeSpringCameraShake,
  computeSpringEntrance,
  computeSpringPoseBlend,
} from '../motionPhysics';
import { CARTOON_VIDEO_COMPOSITION_ID, DEFAULT_COMPOSITION_PROPS } from '../Root';
import { SettingsSchema } from '../../shared/schemas';

describe('Remotion Mức 2 — motion physics & composition', () => {
  it('computeSpringPoseBlend is deterministic and monotonically settles from 0 to 1', () => {
    const a = computeSpringPoseBlend(0, 320);
    const mid1 = computeSpringPoseBlend(120, 320);
    const mid2 = computeSpringPoseBlend(120, 320);
    const end = computeSpringPoseBlend(320, 320);
    const beyond = computeSpringPoseBlend(600, 320);

    expect(a).toBe(0);
    expect(mid1).toBe(mid2);
    expect(mid1).toBeGreaterThan(0);
    expect(mid1).toBeLessThan(1);
    expect(end).toBeGreaterThan(0.95);
    expect(beyond).toBe(1);
  });

  it('computeSpringEntrance produces smooth spring progress with delay support', () => {
    const start = computeSpringEntrance({ localFrame: 0, fps: 30, delayFrames: 0 });
    const delayed = computeSpringEntrance({ localFrame: 3, fps: 30, delayFrames: 6 });
    const mid = computeSpringEntrance({ localFrame: 8, fps: 30, delayFrames: 0 });
    const settled = computeSpringEntrance({ localFrame: 30, fps: 30, delayFrames: 0, durationInFrames: 14 });

    expect(start).toBe(0);
    expect(delayed).toBe(0);
    expect(mid).toBeGreaterThan(0.1);
    expect(settled).toBeCloseTo(1, 2);
  });

  it('computeSpringCameraShake decays smoothly with bounded amplitude and deterministic output', () => {
    const p1 = computeSpringCameraShake({ shotLocalTimeMs: 100, fps: 30, seed: 42, shotId: 'SH003' });
    const p2 = computeSpringCameraShake({ shotLocalTimeMs: 100, fps: 30, seed: 42, shotId: 'SH003' });
    const settled = computeSpringCameraShake({ shotLocalTimeMs: 1500, fps: 30, seed: 42, shotId: 'SH003' });

    expect(p1).toEqual(p2);
    expect(Math.abs(p1.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(p1.y)).toBeLessThanOrEqual(5);
    expect(Math.abs(settled.x)).toBeLessThan(0.2);
    expect(Math.abs(settled.y)).toBeLessThan(0.2);
    expect(Math.abs(settled.rotation)).toBeLessThan(0.001);
  });

  it('computeRemotionTransitionProgress spans [0..1] cleanly and stays 1 on shot 0 or cut', () => {
    expect(
      computeRemotionTransitionProgress({ transition: 'fade', shotIndex: 0, shotLocalTimeMs: 0, fps: 30 }),
    ).toBe(1);
    expect(
      computeRemotionTransitionProgress({ transition: 'cut', shotIndex: 2, shotLocalTimeMs: 50, fps: 30 }),
    ).toBe(1);

    const start = computeRemotionTransitionProgress({
      transition: 'slide',
      shotIndex: 1,
      shotLocalTimeMs: 0,
      fps: 30,
    });
    const mid = computeRemotionTransitionProgress({
      transition: 'slide',
      shotIndex: 1,
      shotLocalTimeMs: 150,
      fps: 30,
    });
    const done = computeRemotionTransitionProgress({
      transition: 'slide',
      shotIndex: 1,
      shotLocalTimeMs: 450,
      fps: 30,
    });

    expect(start).toBe(0);
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(1.05);
    expect(done).toBe(1);
  });

  it('colorNumToCss converts 24-bit colors to CSS hex with fallback', () => {
    expect(colorNumToCss(0x38bdf8)).toBe('#38bdf8');
    expect(colorNumToCss(0x0b0e14)).toBe('#0b0e14');
    expect(colorNumToCss(undefined, '#123456')).toBe('#123456');
  });

  it('exposes valid Remotion composition metadata and SettingsSchema exportEngine', () => {
    expect(CARTOON_VIDEO_COMPOSITION_ID).toBe('CartoonStudioVideo');
    expect(DEFAULT_COMPOSITION_PROPS.timeline.totalFrames).toBeGreaterThan(0);

    const defSettings = SettingsSchema.parse({});
    expect(defSettings.exportEngine).toBe('ffmpeg-direct');
    const remotionSettings = SettingsSchema.parse({ exportEngine: 'remotion-renderer' });
    expect(remotionSettings.exportEngine).toBe('remotion-renderer');
  });
});
