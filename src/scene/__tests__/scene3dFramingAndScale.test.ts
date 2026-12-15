import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  detectAspectMode,
  getRemotionCaptionBoxStyle,
  getSafeZoneLayout,
  isBoxInsideViewport,
  rectsOverlap,
} from '../../layout/safeZones';
import { ScriptSchema } from '../../shared/schemas';
import { buildThreeScene } from '../threeScenes';
import {
  CAMERA_FRAMING_PRESETS,
  computeSafeThreeTargetSize,
  projectWorldToScreen,
  resolveEffectiveCameraPreset,
} from '../threeStageRenderer';
import { METER_SPEC_TABLE, validateSceneScale } from '../worldScale';

describe('P1: 3D Scene Framing, Safe Zones, Meter Scale & Living Room Geometry', () => {
  it('validates fixtures/bug-character-visibility.json against ScriptSchema', () => {
    const fixturePath = path.resolve(process.cwd(), 'fixtures/bug-character-visibility.json');
    expect(fs.existsSync(fixturePath)).toBe(true);
    const raw = JSON.parse(fs.readFileSync(fixturePath, 'utf-8'));
    const parsed = ScriptSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.shots.length).toBeGreaterThanOrEqual(1);
      expect(parsed.data.shots[0].backgroundId).toBe('living-room');
    }
  });

  it('preserves exact aspect ratio in computeSafeThreeTargetSize for both 9:16 and 16:9', () => {
    const portrait = computeSafeThreeTargetSize(1080, 1920);
    expect(portrait.width).toBe(540);
    expect(portrait.height).toBe(960);
    expect(Math.abs(portrait.width / portrait.height - 1080 / 1920)).toBeLessThan(0.01);

    const landscape = computeSafeThreeTargetSize(1920, 1080);
    expect(landscape.width).toBe(960);
    expect(landscape.height).toBe(540);
    expect(Math.abs(landscape.width / landscape.height - 1920 / 1080)).toBeLessThan(0.01);
  });

  it('guarantees zero overlap between character band and caption band on 9:16 and 16:9', () => {
    const portrait = getSafeZoneLayout(1080, 1920);
    expect(detectAspectMode(1080, 1920)).toBe('9:16');
    expect(rectsOverlap(portrait.characterBand, portrait.captionBand)).toBe(false);
    expect(isBoxInsideViewport(portrait.characterBand, 1080, 1920)).toBe(true);
    expect(isBoxInsideViewport(portrait.captionBand, 1080, 1920)).toBe(true);
    // 9:16 specification: character 20%–60%, captions 62%–80%
    expect(portrait.characterBand.y / 1920).toBeCloseTo(0.2, 2);
    expect((portrait.characterBand.y + portrait.characterBand.height) / 1920).toBeCloseTo(0.6, 2);
    expect(portrait.captionBand.y / 1920).toBeCloseTo(0.62, 2);
    expect((portrait.captionBand.y + portrait.captionBand.height) / 1920).toBeCloseTo(0.8, 2);

    const landscape = getSafeZoneLayout(1920, 1080);
    expect(detectAspectMode(1920, 1080)).toBe('16:9');
    expect(rectsOverlap(landscape.characterBand, landscape.captionBand)).toBe(false);
    expect(isBoxInsideViewport(landscape.characterBand, 1920, 1080)).toBe(true);
    expect(isBoxInsideViewport(landscape.captionBand, 1920, 1080)).toBe(true);
    // 16:9 specification: character 14%–75%, captions 78%–92%
    expect(landscape.captionBand.y / 1080).toBeCloseTo(0.78, 2);
    expect((landscape.captionBand.y + landscape.captionBand.height) / 1080).toBeCloseTo(0.92, 2);

    const remotionPortrait = getRemotionCaptionBoxStyle(1080, 1920);
    expect(remotionPortrait.bottomPct).toBe('20.0%');
    expect(remotionPortrait.leftPct).toBe('16.0%');
  });

  it('projects a 1.7m standing adult completely inside the camera frustum for 9:16 and 16:9', () => {
    const viewports = [
      { w: 1080, h: 1920, isLandscape: false },
      { w: 1920, h: 1080, isLandscape: true },
    ] as const;

    for (const presetId of ['wide', 'medium', 'two_shot'] as const) {
      const spec = CAMERA_FRAMING_PRESETS[presetId];
      for (const vp of viewports) {
        const fov = vp.isLandscape ? spec.fovLandscape : spec.fovPortrait;
        const distZ = spec.baseZIndoor;
        const camera = new THREE.PerspectiveCamera(fov, vp.w / vp.h, 0.1, 100);
        camera.position.set(0, spec.cameraHeightM, distZ);
        camera.lookAt(0, spec.targetHeightM, spec.targetZ);
        camera.updateMatrixWorld(true);
        camera.updateProjectionMatrix();

        const feet = projectWorldToScreen(new THREE.Vector3(0, 0, 0), camera, vp.w, vp.h);
        const head = projectWorldToScreen(
          new THREE.Vector3(0, METER_SPEC_TABLE.adult.heightM, 0),
          camera,
          vp.w,
          vp.h,
        );

        expect(feet.insideFrustum).toBe(true);
        expect(head.insideFrustum).toBe(true);
        expect(head.y).toBeGreaterThan(0);
        expect(feet.y).toBeLessThan(vp.h);
        expect(head.y).toBeLessThan(feet.y);
      }
    }

    expect(resolveEffectiveCameraPreset('closeup', 'medium', 'eye-level')).toBe('closeup');
    expect(resolveEffectiveCameraPreset(undefined, 'close-up', 'eye-level')).toBe('closeup');
    expect(resolveEffectiveCameraPreset(undefined, 'wide', 'top-down')).toBe('top_down');
  });

  it('validates real-world meter scale and catches >25% distortion or floating objects', () => {
    const okWarnings = validateSceneScale([
      { id: 'hero', specType: 'adult', actualHeightM: 1.7, bottomYM: 0, groundBound: true },
      { id: 'living_sofa', specType: 'sofa', actualHeightM: 0.85, actualWidthM: 2.1, actualDepthM: 0.9, bottomYM: 0, groundBound: true },
      { id: 'living_coffee_table', specType: 'coffee_table', actualHeightM: 0.45, actualWidthM: 1.15, actualDepthM: 0.62, bottomYM: 0, groundBound: true },
      { id: 'living_low_cabinet', specType: 'cabinet_low', actualHeightM: 0.58, actualWidthM: 1.5, actualDepthM: 0.42, bottomYM: 0, groundBound: true },
      { id: 'wall_clock', specType: 'wall_clock', actualHeightM: 0.38, actualWidthM: 0.38, bottomYM: 2.19, groundBound: false },
    ]);
    expect(okWarnings).toHaveLength(0);

    const badWarnings = validateSceneScale([
      { id: 'giant_sofa', specType: 'sofa', actualHeightM: 1.5, bottomYM: 0.25, groundBound: true },
    ]);
    expect(badWarnings.some((w) => w.axis === 'height')).toBe(true);
    expect(badWarnings.some((w) => w.axis === 'ground')).toBe(true);
  });

  it('builds living-room 3D scene with grounded furniture, clean window/curtains/clock, and opt-in dust only', () => {
    const cleanScene = buildThreeScene({
      backgroundId: 'living-room',
      timeOfDay: 'day',
      seed: 1234,
      includeForegroundDesk: false,
      maxAnisotropy: 1,
      enableShadows: false,
    });

    const names = new Set<string>();
    let pointsCount = 0;
    cleanScene.bgGroup.traverse((obj) => {
      if (obj.name) names.add(obj.name);
      if (obj instanceof THREE.Points) pointsCount += 1;
    });
    cleanScene.fgGroup.traverse((obj) => {
      if (obj.name) names.add(obj.name);
      if (obj instanceof THREE.Points) pointsCount += 1;
    });

    expect(names.has('wall_window')).toBe(true);
    expect(names.has('window_curtains')).toBe(true);
    expect(names.has('wall_clock')).toBe(true);
    expect(names.has('living_low_cabinet')).toBe(true);
    expect(names.has('living_sofa')).toBe(true);
    expect(names.has('living_coffee_table')).toBe(true);
    expect(names.has('living_bookshelf')).toBe(true);
    // Clean air by default: zero dust particle systems when enableDust is not enabled
    expect(pointsCount).toBe(0);

    // Grounded furniture check (Box3 min.y within ±0.03m of floor y = 0)
    cleanScene.bgGroup.updateMatrixWorld(true);
    for (const partName of ['living_sofa', 'living_coffee_table', 'living_low_cabinet', 'living_bookshelf']) {
      const part = cleanScene.bgGroup.getObjectByName(partName);
      expect(part).toBeDefined();
      const box = new THREE.Box3().setFromObject(part!);
      expect(Math.abs(box.min.y)).toBeLessThanOrEqual(0.03);
    }

    cleanScene.dispose();

    // Opt-in dust particles appear only when explicitly enabled
    const dustyScene = buildThreeScene({
      backgroundId: 'living-room',
      timeOfDay: 'day',
      seed: 1234,
      includeForegroundDesk: false,
      maxAnisotropy: 1,
      enableShadows: false,
      enableDust: true,
    });
    let dustyPointsCount = 0;
    dustyScene.bgGroup.traverse((obj) => {
      if (obj instanceof THREE.Points) dustyPointsCount += 1;
    });
    expect(dustyPointsCount).toBeGreaterThan(0);
    dustyScene.dispose();
  });
});
