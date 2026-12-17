import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  computeCharacterLightingTint,
  computeProportionalStickerOutlinePx,
  STICKER_OUTLINE_SAMPLE_COUNT,
} from '../../character/stickerFilter';
import { compileInputScript } from '../index';
import { STICKER_DIORAMA_25D_PACK } from '../sticker-diorama-25d';
import {
  computeDynamicStickerExtractSize,
  computeStickerPoseDirtyHash,
} from '../../render/frameRenderer';
import { resolveAutoDirectForScript } from '../../scene/autoDirect';
import {
  computeDesiredThreeShortSide,
  computeDirectionalContactShadow,
  computeGroundedCameraFraming,
  createStickerBillboardMesh,
  ThreeStageRenderer,
} from '../../scene/threeStageRenderer';
import { resolvePackLightingPreset } from '../../scene3d/core/LightingPresets';
import { getScenePlacementContract } from '../../scene3d/core/PlacementContract';
import { ScriptSchema } from '../../shared/schemas';

describe('2.5D Sticker Diorama Visual Quality & Performance Upgrade (Phases 1–5)', () => {
  it('Phase 1: reuses billboard meshes across consecutive frames (0 rebuilds) and skips >= 40% GPU texture uploads via dirty-check', () => {
    const stage = new ThreeStageRenderer();
    const internal = stage as unknown as {
      stickerScene: THREE.Scene | null;
      syncStickerBillboards: (
        specs: Array<{
          id: string;
          worldPosition: [number, number, number];
          widthM: number;
          heightM: number;
          canvas?: HTMLCanvasElement | null;
          textureDirty?: boolean;
          isSeated?: boolean;
          seatHeightM?: number;
        }>,
        keyPosition?: [number, number, number],
      ) => void;
    };
    internal.stickerScene = new THREE.Scene();

    // Simulate two different canvas object references with identical physical dimensions
    // to prove syncStickerBillboards NEVER rebuilds geometry/material on canvas identity alone
    const canvasA = { width: 693, height: 768 } as unknown as HTMLCanvasElement;
    const canvasB = { width: 693, height: 768 } as unknown as HTMLCanvasElement;

    stage.resetStickerBillboardStats();
    let lastHash = '';
    const totalFrames = 60;
    for (let f = 0; f < totalFrames; f += 1) {
      const timeMs = Math.round((f * 1000) / 30);
      // Speaking changes mouth shape every 8 frames (~4Hz cadence)
      const mouthShape = (['closed', 'small', 'medium', 'open'] as const)[Math.floor(f / 8) % 4];
      const poseHash = computeStickerPoseDirtyHash({
        characterId: 'minh',
        pose: 'talk',
        emotion: 'neutral',
        mouthShape,
        isSpeaking: true,
        isListening: false,
        facing: 'right',
        isSeated: false,
        timeMs,
        outlinePx: 7.5,
        bodyTintHex: 0xfff6ea,
        rimColorHex: 0x38bdf8,
        rimIntensity: 0.15,
        rimDirX: 1,
        extractW: 693,
        extractH: 768,
      });
      const isDirty = poseHash !== lastHash;
      lastHash = poseHash;

      internal.syncStickerBillboards(
        [
          {
            id: 'minh',
            worldPosition: [0, 0, -0.75],
            widthM: 1.535,
            heightM: 1.7,
            canvas: f % 2 === 0 ? canvasA : canvasB,
            textureDirty: isDirty,
          },
        ],
        [4, 6, 3],
      );
    }

    const stats = stage.getStickerBillboardStats();
    // Exactly 1 mesh creation on frame 0 and 0 disposals/rebuilds across 60 consecutive frames
    expect(stats.meshCreations).toBe(1);
    expect(stats.meshDisposals).toBe(0);
    // Dirty-check skips >= 40% of GPU texture uploads (typically ~65%–75% skipped)
    const uploadReductionPct = ((totalFrames - stats.textureUploads) / totalFrames) * 100;
    expect(uploadReductionPct).toBeGreaterThanOrEqual(40);
    expect(stats.dirtySkips).toBeGreaterThanOrEqual(24);
  });

  it('Phase 2: scales sticker extract resolution dynamically (~512 wide -> 1024-1120 close-up), uses 24+ sample outline, proportional thickness (1.0%-1.2%), and smooth alpha + mipmaps', () => {
    const wideSize = computeDynamicStickerExtractSize(460);
    const medSize = computeDynamicStickerExtractSize(720);
    const closeupSize = computeDynamicStickerExtractSize(960);
    const extremeCloseupSize = computeDynamicStickerExtractSize(1150);

    expect(wideSize.height).toBe(512);
    expect(medSize.height).toBe(768);
    expect(closeupSize.height).toBe(1024);
    expect(extremeCloseupSize.height).toBe(1120);
    expect(closeupSize.rigScale).toBeGreaterThan(wideSize.rigScale);

    // Outline filter uses >= 24 samples (36 total: 24 outer + 12 staggered mid-ring)
    expect(STICKER_OUTLINE_SAMPLE_COUNT).toBeGreaterThanOrEqual(24);

    // Proportional outline thickness stays within 1.0%–1.2% of rendered character height
    for (const charH of [440, 660, 880, 1080]) {
      const px = computeProportionalStickerOutlinePx(charH);
      const ratio = px / charH;
      expect(ratio).toBeGreaterThanOrEqual(0.0095);
      expect(ratio).toBeLessThanOrEqual(0.0125);
    }

    // Billboard material uses smooth alpha blending + mipmaps instead of jagged alphaTest: 0.42
    const fakeCanvas = { width: 924, height: 1024 } as unknown as HTMLCanvasElement;
    const built = createStickerBillboardMesh(
      {
        id: 'minh',
        worldPosition: [0, 0, -0.8],
        widthM: 1.535,
        heightM: 1.7,
        canvas: fakeCanvas,
        isSeated: true,
        seatHeightM: 0.45,
      },
      { maxAnisotropy: 8, useMsaa: true },
    );
    const mat = built.planeMesh.material as THREE.MeshBasicMaterial;
    expect(mat.transparent).toBe(true);
    expect(mat.alphaTest).toBeLessThanOrEqual(0.05);
    expect(mat.alphaToCoverage).toBe(true);
    expect(mat.depthTest).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(built.texture?.generateMipmaps).toBe(true);
    expect(built.texture?.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(built.texture?.anisotropy).toBe(8);
    // Secondary seated cushion shadow is active at seat height
    expect(built.seatShadowMesh.visible).toBe(true);
    expect(built.seatShadowMesh.position.y).toBeGreaterThan(0.45);
    built.dispose();
  });

  it('Phase 3: resolves context-aware lighting by scene + timeOfDay + vscript light override, computes subtle body tint + prop rim light, and shifts directional contact shadow', () => {
    // Pack default is indoor_warm (NOT dark candlelight)
    expect(STICKER_DIORAMA_25D_PACK.engine.lightingPreset).toBe('indoor_warm');

    // Daytime outdoor -> daylight; Daytime indoor -> indoor_warm (NEVER dark candlelight!)
    expect(resolvePackLightingPreset('indoor_warm', 'day', false).id).toBe('day');
    expect(resolvePackLightingPreset('indoor_warm', 'day', true).id).toBe('indoor_warm');
    expect(resolvePackLightingPreset('candlelight', 'day', false).id).toBe('day');
    expect(resolvePackLightingPreset('candlelight', 'day', true).id).toBe('indoor_warm');

    // Nighttime indoor warm -> cozy candlelight; Nighttime outdoor -> moonlight night
    expect(resolvePackLightingPreset('indoor_warm', 'night', true).id).toBe('candlelight');
    expect(resolvePackLightingPreset('indoor_warm', 'night', false).id).toBe('night');

    // Explicit per-shot `light:` override in .vscript.md always wins
    expect(resolvePackLightingPreset('indoor_warm', 'day', true, 'studio').id).toBe('studio');
    expect(resolvePackLightingPreset('indoor_warm', 'day', true, 'neon').id).toBe('neon');

    // Verify compiler preserves per-shot `light:` into Shot.lightingPreset
    const vscript = `---
pack: sticker-diorama-25d
title: "Light Override Check"
ratio: 9:16
cast:
  - minh: Anh Minh (male)
---

## SH001 | scene: living-room | cam: push-in | light: studio
- minh [center]: pose=talk, mood=neutral, facing=right
> minh: Ánh sáng ban ngày rõ nét và sắc sảo trong phòng khách!
`;
    const compiled = compileInputScript(vscript, 'sticker-diorama-25d');
    expect(compiled.ok).toBe(true);
    expect(compiled.script?.shots[0]?.lightingPreset).toBe('studio');

    // Subtle body tint stays bright (high RGB, never muddy) while shifting slightly toward warm/cool key light
    const warmTint = computeCharacterLightingTint({
      keyColorHex: 0xffb36b,
      lightingPresetId: 'candlelight',
      actorScreenXNorm: 0.4,
      actorScreenYNorm: 0.65,
      glowLights: [{ xNorm: 0.72, yNorm: 0.62, colorHex: '#38BDF8', intensity: 1.5 }],
    });
    expect((warmTint.bodyTintHex >> 16) & 0xff).toBeGreaterThanOrEqual(240);
    expect((warmTint.bodyTintHex >> 16) & 0xff).toBeGreaterThan(warmTint.bodyTintHex & 0xff);
    expect(warmTint.rimIntensity).toBeGreaterThan(0.1);
    expect(warmTint.rimColorHex).toBe(0x38bdf8);
    expect(warmTint.rimDirX).toBe(1);

    // Directional contact shadow shifts opposite the key light azimuth and softens with elevation
    const groundShadow = computeDirectionalContactShadow({
      keyLightPosition: [4, 6, 3],
      feetElevationM: 0,
      baseAlpha: 0.36,
    });
    const liftedShadow = computeDirectionalContactShadow({
      keyLightPosition: [4, 6, 3],
      feetElevationM: 0.45,
      baseAlpha: 0.36,
    });
    expect(groundShadow.offsetX).toBeLessThan(0); // key at +X -> shadow leans -X
    expect(groundShadow.offsetZ).toBeLessThan(0); // key at +Z -> shadow leans -Z
    expect(liftedShadow.opacity).toBeLessThan(groundShadow.opacity);
    expect(liftedShadow.scaleX).toBeGreaterThan(groundShadow.scaleX);
  });

  it('Phase 4: applies telephoto fovDeg=38 diorama framing (40%-55% height ratio), 1080p export vs 720p preview resolution with VRAM fallback, and forbidBouncyOnDramatic', () => {
    const contract = getScenePlacementContract('living-room');
    const standAnchor = contract.anchors.find((a) => a.kind === 'stand')!;

    const framing = computeGroundedCameraFraming({
      anchorWorldPos: [...standAnchor.position],
      characterHeightM: 1.7,
      stageWidth: 1080,
      stageHeight: 1920,
      screenHeightRatio: STICKER_DIORAMA_25D_PACK.character.screenHeightRatio,
      safeZoneBottomPct: STICKER_DIORAMA_25D_PACK.captions.safeZoneBottomPct,
      shotSize: 'medium',
      cameraAngle: 'eye-level',
      isIndoor: true,
      packFovDeg: STICKER_DIORAMA_25D_PACK.engine.cameraDefaults.fovDeg,
    });
    expect(framing.fov).toBe(38);
    expect(framing.screenHeightRatioActual).toBeGreaterThanOrEqual(0.4);
    expect(framing.screenHeightRatioActual).toBeLessThanOrEqual(0.55);

    // Preview uses 720p short side, export uses 1080p short side, software WebGL caps at 540p, constrained VRAM falls back to 720p
    expect(computeDesiredThreeShortSide({ width: 1080, height: 1920, isSoftwareGl: false, renderMode: 'preview' })).toBe(720);
    expect(computeDesiredThreeShortSide({ width: 1080, height: 1920, isSoftwareGl: false, renderMode: 'export' })).toBe(1080);
    expect(computeDesiredThreeShortSide({ width: 1080, height: 1920, isSoftwareGl: true, renderMode: 'export' })).toBe(540);
    expect(
      computeDesiredThreeShortSide({
        width: 1080,
        height: 1920,
        isSoftwareGl: false,
        renderMode: 'export',
        maxTextureSize: 2048,
      }),
    ).toBe(720);

    // forbidBouncyOnDramatic strips bouncy motions (bounce/hop/spin) & whip-pan on dramatic beats
    const dramaticScript = ScriptSchema.parse({
      version: '3.1',
      packId: 'sticker-diorama-25d',
      meta: { title: 'Dramatic Beat Test', topic: 'Safety tension', seed: 42 },
      shots: [
        {
          id: 'SH001',
          backgroundId: 'inventor-workshop',
          camera: 'static',
          characters: [
            {
              characterId: 'minh',
              slot: 'center',
              facing: 'right',
              motion: 'bounce',
            },
          ],
          lines: [
            {
              speaker: 'minh',
              text: 'Cẩn thận! Mạch điện sắp phát nổ vì quá tải!',
              emotion: 'angry',
              pose: 'point',
            },
          ],
          props: [],
        },
      ],
    });
    const decisions = resolveAutoDirectForScript(dramaticScript, true, {
      forbidBouncyOnDramatic: STICKER_DIORAMA_25D_PACK.scriptRules.forbidBouncyOnDramatic,
      avgShotDurationSec: STICKER_DIORAMA_25D_PACK.skill.avgShotDurationSec,
    });
    const d0 = decisions.get('SH001')!;
    expect(d0.isDramaticBeat).toBe(true);
    expect(d0.cameraMove).not.toBe('whip-pan');
    expect(d0.sanitizedCharacterMotions?.minh).toBe('none');
  });
});
