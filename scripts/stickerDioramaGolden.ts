/**
 * Golden Frame Contact Sheet & Benchmark Runner for `sticker-diorama-25d`.
 * Renders 5 representative diorama scenes x 3 shot sizes (wide, medium, close-up) x 2 times of day (day, night)
 * into `docs/look/sticker-diorama/` for deterministic BEFORE vs AFTER comparison.
 *
 * Usage:
 *   npx tsx scripts/stickerDioramaGolden.ts before
 *   npx tsx scripts/stickerDioramaGolden.ts after
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import {
  computeCharacterLightingTint,
  computeProportionalStickerOutlinePx,
} from '../src/character/stickerFilter';
import { STICKER_DIORAMA_25D_PACK } from '../src/packs/sticker-diorama-25d';
import {
  computeDynamicStickerExtractSize,
  computeStickerPoseDirtyHash,
} from '../src/render/frameRenderer';
import { resolvePackLightingPreset } from '../src/scene3d/core/LightingPresets';
import { getScenePlacementContract } from '../src/scene3d/core/PlacementContract';
import { defaultSceneRegistry } from '../src/scene3d/core/SceneRegistry';
import {
  computeGroundedCameraFraming,
  createStickerBillboardMesh,
  ThreeStageRenderer,
} from '../src/scene/threeStageRenderer';
import type { ShotSize, TimeOfDay } from '../src/shared/schemas';
import { encodeRgbaToPng, renderSceneSoftwarePreview } from './lookTools';

export const STICKER_GOLDEN_SCENES = [
  'living-room',
  'inventor-workshop',
  'coffee-shop',
  'ancient-library',
  'street',
] as const;

export const STICKER_GOLDEN_SHOT_SIZES: readonly ShotSize[] = ['wide', 'medium', 'close-up'];
export const STICKER_GOLDEN_TIMES: readonly TimeOfDay[] = ['day', 'night'];

interface TileMetric {
  sceneId: string;
  shotSize: ShotSize;
  timeOfDay: TimeOfDay;
  lightingPresetResolved: string;
  fovDeg: number;
  screenHeightRatio: number;
  extractHeightPx: number;
  outlinePx: number;
  renderMs: number;
}

function paintStickerOverlay(
  rgba: Uint8Array,
  w: number,
  h: number,
  screenHeightRatio: number,
  outlinePx: number,
  bodyTintHex: number,
  keyDirX: number,
): void {
  const charH = Math.max(40, Math.min(Math.round(h * 0.72), Math.round(h * screenHeightRatio)));
  const cx = Math.round(w * 0.5);
  const footY = Math.round(h * 0.74);
  const headY = footY - charH;
  const bodyW = Math.max(12, Math.round(charH * 0.24));
  const headR = Math.max(8, Math.round(charH * 0.14));
  const border = Math.max(1, Math.round((outlinePx / 10) * 2.2));

  const tr = ((bodyTintHex >> 16) & 0xff) / 255;
  const tg = ((bodyTintHex >> 8) & 0xff) / 255;
  const tb = (bodyTintHex & 0xff) / 255;

  const blendPx = (px: number, py: number, r: number, g: number, b: number, a: number) => {
    if (px < 0 || px >= w || py < 0 || py >= h) return;
    const idx = (py * w + px) * 4;
    rgba[idx] = Math.round(r * a + rgba[idx]! * (1 - a));
    rgba[idx + 1] = Math.round(g * a + rgba[idx + 1]! * (1 - a));
    rgba[idx + 2] = Math.round(b * a + rgba[idx + 2]! * (1 - a));
  };

  // Contact shadow shifted opposite key light direction
  const shadowCx = cx - Math.round(keyDirX * 8);
  const shadowRx = Math.round(bodyW * 1.15);
  const shadowRy = Math.max(3, Math.round(bodyW * 0.28));
  for (let dy = -shadowRy; dy <= shadowRy; dy += 1) {
    for (let dx = -shadowRx; dx <= shadowRx; dx += 1) {
      const d = (dx * dx) / (shadowRx * shadowRx) + (dy * dy) / (shadowRy * shadowRy);
      if (d <= 1) {
        blendPx(shadowCx + dx, footY + dy, 8, 12, 22, (1 - d) * 0.48);
      }
    }
  }

  // Pure white die-cut sticker outline pass
  const torsoTop = headY + headR * 2;
  for (let py = torsoTop - border; py <= footY + border; py += 1) {
    const halfW = (py > footY - charH * 0.35 ? Math.round(bodyW * 0.42) : Math.round(bodyW * 0.56)) + border;
    for (let px = cx - halfW; px <= cx + halfW; px += 1) {
      blendPx(px, py, 255, 255, 255, 0.98);
    }
  }
  const headCy = headY + headR;
  for (let dy = -(headR + border); dy <= headR + border; dy += 1) {
    for (let dx = -(headR + border); dx <= headR + border; dx += 1) {
      if (dx * dx + dy * dy <= (headR + border) * (headR + border)) {
        blendPx(cx + dx, headCy + dy, 255, 255, 255, 0.98);
      }
    }
  }

  // Interior tinted character body
  for (let py = torsoTop; py <= footY; py += 1) {
    const isLeg = py > footY - charH * 0.35;
    const halfW = isLeg ? Math.round(bodyW * 0.38) : Math.round(bodyW * 0.5);
    const br = isLeg ? 48 : 56;
    const bg = isLeg ? 60 : 132;
    const bb = isLeg ? 92 : 216;
    for (let px = cx - halfW; px <= cx + halfW; px += 1) {
      blendPx(px, py, Math.round(br * tr), Math.round(bg * tg), Math.round(bb * tb), 0.96);
    }
  }
  for (let dy = -headR; dy <= headR; dy += 1) {
    for (let dx = -headR; dx <= headR; dx += 1) {
      if (dx * dx + dy * dy <= headR * headR) {
        blendPx(cx + dx, headCy + dy, Math.round(248 * tr), Math.round(212 * tg), Math.round(182 * tb), 0.98);
      }
    }
  }
}

function blitTile(
  sheet: Uint8Array,
  sheetW: number,
  tile: Uint8Array,
  tileW: number,
  tileH: number,
  destX: number,
  destY: number,
): void {
  for (let y = 0; y < tileH; y += 1) {
    const srcStart = y * tileW * 4;
    const dstStart = ((destY + y) * sheetW + destX) * 4;
    sheet.set(tile.subarray(srcStart, srcStart + tileW * 4), dstStart);
  }
}

function runCapture(phase: 'before' | 'after'): void {
  const outDir = path.resolve(process.cwd(), 'docs/look/sticker-diorama');
  fs.mkdirSync(outDir, { recursive: true });

  const tileW = 144;
  const tileH = 256;
  const pad = 6;
  // 6 columns per row: [day-wide, day-medium, day-close-up, night-wide, night-medium, night-close-up]
  const cols = STICKER_GOLDEN_TIMES.length * STICKER_GOLDEN_SHOT_SIZES.length;
  const rows = STICKER_GOLDEN_SCENES.length;
  const sheetW = cols * (tileW + pad) + pad;
  const sheetH = rows * (tileH + pad) + pad;
  const sheet = new Uint8Array(sheetW * sheetH * 4);
  for (let i = 0; i < sheetW * sheetH; i += 1) {
    sheet[i * 4] = 15;
    sheet[i * 4 + 1] = 23;
    sheet[i * 4 + 2] = 42;
    sheet[i * 4 + 3] = 255;
  }

  const metrics: TileMetric[] = [];
  const pack = STICKER_DIORAMA_25D_PACK;

  STICKER_GOLDEN_SCENES.forEach((sceneId, rowIdx) => {
    const def = defaultSceneRegistry.get(sceneId);
    const contract = getScenePlacementContract(sceneId);
    const isIndoor = def?.isIndoor ?? true;
    const defaultAnchor = contract.anchors.find((a) => a.kind === 'stand') ?? contract.anchors[0]!;

    let colIdx = 0;
    for (const timeOfDay of STICKER_GOLDEN_TIMES) {
      for (const shotSize of STICKER_GOLDEN_SHOT_SIZES) {
        const t0 = performance.now();
        const lightingCfg = resolvePackLightingPreset(pack.engine.lightingPreset, timeOfDay, isIndoor);
        const framing = computeGroundedCameraFraming({
          anchorWorldPos: [...defaultAnchor.position],
          characterHeightM: 1.7,
          stageWidth: 1080,
          stageHeight: 1920,
          screenHeightRatio: pack.character.screenHeightRatio,
          safeZoneBottomPct: pack.captions.safeZoneBottomPct,
          shotSize,
          cameraAngle: 'eye-level',
          isIndoor,
          packFovDeg: phase === 'after' ? pack.engine.cameraDefaults.fovDeg : undefined,
        });

        const angleMode = shotSize === 'close-up' ? 'three_quarter' : 'default';
        const preview = renderSceneSoftwarePreview(sceneId, timeOfDay, angleMode, tileW, tileH, 1024);
        const tile = new Uint8Array(preview.rgba);

        const projectedH = Math.round(framing.screenHeightRatioActual * 1920);
        const dynSize = computeDynamicStickerExtractSize(projectedH);
        const extractH = phase === 'before' ? 576 : dynSize.height;
        const outlinePx =
          phase === 'before'
            ? pack.character.stickerOutlinePx
            : computeProportionalStickerOutlinePx(dynSize.height * 0.86);

        const tintRes =
          phase === 'after'
            ? computeCharacterLightingTint({
                keyColorHex: lightingCfg.keyColorHex,
                lightingPresetId: lightingCfg.id,
              })
            : { bodyTintHex: 0xffffff };
        const keyDirX = phase === 'after' ? Math.sign(lightingCfg.keyPosition[0] || 1) : 0;

        paintStickerOverlay(
          tile,
          tileW,
          tileH,
          framing.screenHeightRatioActual,
          outlinePx,
          tintRes.bodyTintHex,
          keyDirX,
        );
        blitTile(sheet, sheetW, tile, tileW, tileH, pad + colIdx * (tileW + pad), pad + rowIdx * (tileH + pad));

        const elapsedMs = Number((performance.now() - t0).toFixed(2));
        metrics.push({
          sceneId,
          shotSize,
          timeOfDay,
          lightingPresetResolved: lightingCfg.id,
          fovDeg: framing.fov,
          screenHeightRatio: framing.screenHeightRatioActual,
          extractHeightPx: extractH,
          outlinePx,
          renderMs: elapsedMs,
        });
        colIdx += 1;
      }
    }
  });

  // Real 60-frame billboard sync benchmark (30fps, mouth changes every 8 frames)
  const benchStart = performance.now();
  let meshCreations = 0;
  let textureUploads = 0;
  if (phase === 'before') {
    for (let f = 0; f < 60; f += 1) {
      const built = createStickerBillboardMesh({
        id: 'minh',
        worldPosition: [0, 0, -0.8],
        widthM: 1.5,
        heightM: 1.7,
      });
      meshCreations += 1;
      textureUploads += 1;
      built.dispose();
    }
  } else {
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
        }>,
        keyPos?: [number, number, number],
      ) => void;
    };
    internal.stickerScene = new THREE.Scene();
    const reusedCanvas = { width: 693, height: 768 } as unknown as HTMLCanvasElement;
    stage.resetStickerBillboardStats();
    let lastHash = '';
    for (let f = 0; f < 60; f += 1) {
      const timeMs = Math.round((f * 1000) / 30);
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
        rimIntensity: 0.12,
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
            worldPosition: [0, 0, -0.8],
            widthM: 1.5,
            heightM: 1.7,
            canvas: reusedCanvas,
            textureDirty: isDirty,
          },
        ],
        [4, 6, 3],
      );
    }
    const stats = stage.getStickerBillboardStats();
    meshCreations = stats.meshCreations;
    textureUploads = stats.textureUploads;
  }
  const benchMs = Number((performance.now() - benchStart).toFixed(3));

  const pngPath = path.join(outDir, `${phase}_contact_sheet.png`);
  fs.writeFileSync(pngPath, encodeRgbaToPng(sheet, sheetW, sheetH));

  const report = {
    phase,
    packId: pack.id,
    capturedAt: new Date().toISOString(),
    grid: {
      rows: STICKER_GOLDEN_SCENES,
      cols: STICKER_GOLDEN_TIMES.flatMap((t) => STICKER_GOLDEN_SHOT_SIZES.map((s) => `${t}:${s}`)),
      sheetWidth: sheetW,
      sheetHeight: sheetH,
    },
    benchmark60Frames: {
      meshCreations,
      textureUploads,
      elapsedMs: benchMs,
    },
    metrics,
  };

  const jsonPath = path.join(outDir, `baseline_${phase}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  console.log(`[sticker-diorama-golden:${phase}] Saved ${pngPath} & ${jsonPath} (${metrics.length} tiles, bench=${benchMs}ms, meshCreations=${meshCreations}, texUploads=${textureUploads})`);

  // If BOTH before & after exist, write a combined comparison report
  const beforeJsonPath = path.join(outDir, 'baseline_before.json');
  const afterJsonPath = path.join(outDir, 'baseline_after.json');
  if (phase === 'after' && fs.existsSync(beforeJsonPath) && fs.existsSync(afterJsonPath)) {
    const beforeData = JSON.parse(fs.readFileSync(beforeJsonPath, 'utf-8')) as typeof report;
    const uploadReductionPct = Number(
      (((beforeData.benchmark60Frames.textureUploads - report.benchmark60Frames.textureUploads) /
        Math.max(1, beforeData.benchmark60Frames.textureUploads)) *
        100).toFixed(1),
    );
    const meshReductionPct = Number(
      (((beforeData.benchmark60Frames.meshCreations - report.benchmark60Frames.meshCreations) /
        Math.max(1, beforeData.benchmark60Frames.meshCreations)) *
        100).toFixed(1),
    );
    const dayPresetsBefore = Array.from(
      new Set(beforeData.metrics.filter((m) => m.timeOfDay === 'day').map((m) => m.lightingPresetResolved)),
    );
    const dayPresetsAfter = Array.from(
      new Set(report.metrics.filter((m) => m.timeOfDay === 'day').map((m) => m.lightingPresetResolved)),
    );
    const closeupExtractBefore = Math.max(
      ...beforeData.metrics.filter((m) => m.shotSize === 'close-up').map((m) => m.extractHeightPx),
    );
    const closeupExtractAfter = Math.max(
      ...report.metrics.filter((m) => m.shotSize === 'close-up').map((m) => m.extractHeightPx),
    );

    const comparison = {
      before: {
        meshCreations60f: beforeData.benchmark60Frames.meshCreations,
        textureUploads60f: beforeData.benchmark60Frames.textureUploads,
        benchMs60f: beforeData.benchmark60Frames.elapsedMs,
        dayLightingPresets: dayPresetsBefore,
        closeupExtractHeightPx: closeupExtractBefore,
      },
      after: {
        meshCreations60f: report.benchmark60Frames.meshCreations,
        textureUploads60f: report.benchmark60Frames.textureUploads,
        benchMs60f: report.benchmark60Frames.elapsedMs,
        dayLightingPresets: dayPresetsAfter,
        closeupExtractHeightPx: closeupExtractAfter,
      },
      delta: {
        textureUploadReductionPct: uploadReductionPct,
        meshCreationReductionPct: meshReductionPct,
        closeupResolutionGainX: Number((closeupExtractAfter / Math.max(1, closeupExtractBefore)).toFixed(2)),
      },
    };
    fs.writeFileSync(path.join(outDir, 'benchmark_report.json'), JSON.stringify(comparison, null, 2));
    console.log(`[sticker-diorama-golden] Comparison saved -> uploadReduction=${uploadReductionPct}%, meshReduction=${meshReductionPct}%`);
  }
}

const phaseArg = process.argv[2] === 'after' ? 'after' : 'before';
runCapture(phaseArg);
