import { Container, Graphics, Sprite, Text, TextStyle, type Renderer, type Texture } from 'pixi.js';
import { getSafeZoneLayout } from '../layout/safeZones';
import { POSES, type PoseData } from '../character/poses';
import {
  buildCharacterView,
  computeHandStagePosition,
  updateCharacterView,
  type CharacterRigView,
} from '../character/rig';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type {
  CameraAngle,
  CaptionStyleSchema,
  Pose,
  SceneQuality,
  ShotCharacterPlacement,
  ShotPropPlacement,
  ShotSize,
  TimelineWord,
} from '../shared/schemas';
import type { ResolvedSceneState } from '../shared/timeline';
import type { z } from 'zod';
import {
  computeWaterSkipState,
  drawFishingLineAndBobber,
  drawLandingPuff,
  drawSipSteam,
  drawWaterSkipEffects,
  resolveCharacterInteractionState,
} from './interactions';
export { computeWaterSkipState, resolveCharacterInteractionState };
import type { AutoDirectDecision } from './autoDirect';
import { buildBackgroundLayer } from './backgrounds';
import {
  computeHorizonY,
  computePerspectiveScaleAtY,
  DEFAULT_PARALLAX_FACTORS,
  resolvePerspectiveCamera,
  resolveStandAtToStage,
} from './cameraModel';
import { buildEnhancedBackgroundLayers } from './enhancedBackgrounds';
import { buildExplainerGraphic, canRenderExplainerBoard } from './explainer';
import { buildPropView } from './props';
import { getSceneLightingProfile, getSceneReference } from './refs';
import {
  CHARACTER_HEIGHT_SPECS,
  computePropRenderScale,
  getWorldPropSpec,
  REF_GROUND_Y,
  RIG_ADULT_BASE_PX,
} from './worldScale';
import type { StyleResourceCache } from '../styles/cache';
import { computeCameraTransform } from '../styles/cameras';
import { buildKaraokeCaptionContainer } from '../styles/captions';
import { buildWeatherFxLayer } from '../styles/fx/weather';
import { buildPaintedDepthStageLayers } from '../styles/looks/paintedDepth';
import { applyTransitionEffect } from '../styles/transitions';
import type { ResolvedShotStyle } from '../styles/types';
import { resolveLookProfile } from '../render/look';
import {
  clampForegroundPropBelowSightline,
  enforceCharacterScreenHeightRatio,
  getScenePlacementContract,
  resolveSafeCharacterPlacement,
} from '../scene3d/core/PlacementContract';
import type { ProductionPack } from '../packs/types';
import { isPropEmittingLight } from '../interaction/PropStateMachine';
import { evaluateInteractionsAtTime } from '../interaction/InteractionSystem';
import { defaultSceneRegistry } from '../scene3d/core/SceneRegistry';
import type { ProjectedActorScreenRect } from './threeStageRenderer';
import { buildBeatOverlaysLayer } from './beatOverlays';
import {
  computeScreenSpaceSpeakerAnchor,
  resolveNonOverlappingPropPositions,
  screenToWorldPoint,
  worldToScreenPoint,
  type CameraTransform2D,
  type CharacterBoxInput,
  type PropLayoutInput,
  type Rect2D,
  type ScreenSpaceSpeakerAnchor,
} from './layoutSolver';

export const STAGE_W = 1080;
export const STAGE_H = 1920;

// Vùng an toàn chuẩn video dọc: tránh 12% đỉnh (230px) và 20% đáy (384px)
export const SAFE_TOP = Math.round(STAGE_H * 0.12);
export const SAFE_BOTTOM = Math.round(STAGE_H * 0.8);

const SLOT_X: Record<'left' | 'center' | 'right', number> = {
  left: 300,
  center: 540,
  right: 780,
};
const CHAR_GROUND_Y = 1410;

function getStageMetrics(stageWidth?: number, stageHeight?: number, safeZoneBottomPct?: number) {
  const safeZone = getSafeZoneLayout(stageWidth ?? STAGE_W, stageHeight ?? STAGE_H, {
    safeZoneBottomPct,
  });
  const stageW = safeZone.stageWidth;
  const stageH = safeZone.stageHeight;
  const isLandscape = safeZone.isLandscape;
  const safeTop = safeZone.safeTop;
  const safeBottom = safeZone.safeBottom;
  const slotX = safeZone.slotX;
  const charGroundY = safeZone.characterGroundY;
  return { stageW, stageH, isLandscape, safeTop, safeBottom, slotX, charGroundY, safeZone };
}

export interface ComposeSceneOptions {
  showSafeArea: boolean;
  captionsEnabled: boolean;
  captionStyle: z.infer<typeof CaptionStyleSchema>;
  showShotCodeHud: boolean;
  seed: number;
  frameIndex?: number;
  stageWidth?: number;
  stageHeight?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  renderer?: Renderer;
  styleCache?: StyleResourceCache;
  resolvedShotStyle?: ResolvedShotStyle;
  resolvedShotStylesById?: ReadonlyMap<string, ResolvedShotStyle>;
  /** Active ProductionPack driving stage mode, sticker outline, framing, captions & beat dynamics */
  activePack?: ProductionPack;
  /** Chế độ chất lượng bối cảnh: 'standard' giữ nguyên 100% khung hình cũ, 'enhanced' bật đa lớp + tỷ lệ thực + phối cảnh */
  sceneQuality?: SceneQuality;
  /** Quyết định autoDirect theo mã cảnh (khi bật autoDirect) */
  autoDirectByShotId?: ReadonlyMap<string, AutoDirectDecision>;
  /** Texture ảnh nền ngoài đã tải sẵn theo đường dẫn imagePath (R7) */
  externalBgTexturesByPath?: ReadonlyMap<string, Texture>;
  /** Texture bối cảnh 3D thật kết xuất từ ThreeStageRenderer (lớp sau nhân vật) */
  threeBackdropTexture?: Texture | null;
  /** Texture tiền cảnh 3D trong suốt (vd bàn gỗ xưởng phát minh che chân nhân vật) */
  threeForegroundTexture?: Texture | null;
  /** Bỏ qua lớp thẻ giải thích trong PixiJS khi Remotion React/SVG đảm nhận lớp này */
  skipExplainer?: boolean;
  /** Bỏ qua lớp chuyển cảnh trong PixiJS khi Remotion Transition đảm nhận lớp này */
  skipTransition?: boolean;
  /** Tọa độ chiếu 2D từ ThreeStageRenderer cho nhân vật đã render bằng billboard 3D (có depth occlusion) */
  projectedActors?: Record<string, ProjectedActorScreenRect>;
  /** Khi true, nhân vật đã được render trong không gian 3D có Z-buffer (bỏ qua vẽ đè 2D trùng lặp) */
  actorsRenderedInThree3D?: boolean;
}

export interface ComposeResult {
  overflowCount: number;
  summary: {
    shotId: string;
    cameraX: number;
    cameraY: number;
    cameraScale: number;
    alpha: number;
    activeText: string;
  };
}

function easeOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - k, 3);
}

function easeInOutCubic(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

function rotateVec2(x: number, y: number, rad: number): { x: number; y: number } {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Tính tọa độ bàn tay tại một tư thế chuẩn (vd POSES.throw) để vật thể tách tay mượt không nhảy khi nhân vật đổi tư thế sau đó */
function computePoseHandStagePosition(
  view: CharacterRigView,
  pose: PoseData,
  hand: 'right' | 'left' = 'right',
): { x: number; y: number } {
  const armPivot = hand === 'left' ? view.leftArmPivot : view.rightArmPivot;
  const forearmPivot = hand === 'left' ? view.leftForearmPivot : view.rightForearmPivot;
  const handAnchor = hand === 'left' ? view.leftHandAnchor : view.rightHandAnchor;
  const armRot = hand === 'left' ? pose.leftArmRot : pose.rightArmRot;
  const forearmRot = hand === 'left' ? pose.leftForearmRot : pose.rightForearmRot;
  const bodyY = (view.baseBodyY ?? -175) + pose.torsoY;

  const p1 = rotateVec2(handAnchor.x, handAnchor.y, forearmRot);
  const p2 = rotateVec2(p1.x + forearmPivot.x, p1.y + forearmPivot.y, armRot);
  const p3 = rotateVec2(p2.x + armPivot.x, p2.y + armPivot.y, pose.torsoRot);
  const localX = p3.x + view.bodyPivot.x;
  const localY = p3.y + bodyY;

  const scaledX = localX * view.root.scale.x;
  const scaledY = localY * view.root.scale.y;
  const worldOffset = rotateVec2(scaledX, scaledY, view.root.rotation);
  return {
    x: view.root.x + worldOffset.x,
    y: view.root.y + worldOffset.y,
  };
}

/** Gắn đạo cụ cầm tay, vật thể chờ nhặt, vật thể đã ném/lia mặt hồ và hiệu ứng tương tác cho 1 nhân vật */
function renderCharacterInteractionExtras(params: {
  rig: CharacterRigView;
  interaction: ReturnType<typeof resolveCharacterInteractionState>;
  facing: 'left' | 'right';
  charX: number;
  charY: number;
  charScale: number;
  shotTimeSec: number;
  customObjects: ResolvedSceneState['customObjects'];
  assetTexturesByPath?: ReadonlyMap<string, Texture>;
  propsHostLayer: Container;
  fxGraphics: Graphics;
}): void {
  const {
    rig,
    interaction,
    facing,
    charX,
    charY,
    charScale,
    shotTimeSec,
    customObjects,
    assetTexturesByPath,
    propsHostLayer,
    fxGraphics,
  } = params;

  // 1. Vật thể đang nằm trong bàn tay nhân vật (gắn trực tiếp vào handAnchor để xoay khớp theo cánh tay)
  if (interaction.heldPropId) {
    const heldCustom = customObjects[interaction.heldPropId];
    const heldNode = buildPropView(interaction.heldPropId, {
      customObject: heldCustom,
      timeSec: shotTimeSec,
      assetTexturesByPath,
    });
    heldNode.x = interaction.heldPropOffsetX;
    heldNode.y = interaction.heldPropOffsetY;
    heldNode.rotation = interaction.heldPropRotation;
    heldNode.scale.set(interaction.heldPropScale);
    const anchor = interaction.heldHand === 'left' ? rig.leftHandAnchor : rig.rightHandAnchor;
    anchor.addChild(heldNode);
  }

  // 2. Vật thể đặt sẵn trên mặt đất trước khoảnh khắc cúi xuống nhặt
  if (interaction.groundPickupProp) {
    const gp = interaction.groundPickupProp;
    const groundNode = buildPropView(gp.propId, {
      customObject: customObjects[gp.propId],
      timeSec: shotTimeSec,
      assetTexturesByPath,
    });
    groundNode.x = charX + gp.offsetX * charScale;
    groundNode.y = charY + gp.offsetY * charScale;
    groundNode.scale.set(gp.scale * charScale);
    groundNode.zIndex = Math.round(charY + 4);
    propsHostLayer.addChild(groundNode);
  }

  // 3. Vật thể vừa được nhân vật lia mặt hồ hoặc ném vòng cung
  if (interaction.releasedProp) {
    const rp = interaction.releasedProp;
    const launchOrigin = computePoseHandStagePosition(rig, POSES.throw, interaction.heldHand);

    if (rp.mode === 'skip-water') {
      const skipState = computeWaterSkipState({
        startX: launchOrigin.x,
        startY: launchOrigin.y,
        targetX: rp.targetX,
        targetY: rp.targetY,
        elapsedSec: rp.elapsedSec,
        flightDurationSec: rp.flightDurationSec,
        bounceCount: rp.bounceCount,
        baseScale: rp.scale * Math.max(0.7, charScale),
      });
      drawWaterSkipEffects(fxGraphics, skipState.impacts);
      if (skipState.visible) {
        const stoneNode = buildPropView(rp.propId, {
          customObject: customObjects[rp.propId],
          timeSec: shotTimeSec,
          isMovingFast: true,
          assetTexturesByPath,
        });
        stoneNode.x = skipState.x;
        stoneNode.y = skipState.y;
        stoneNode.scale.set(skipState.scale);
        stoneNode.rotation = skipState.rotation;
        stoneNode.alpha = skipState.alpha;
        stoneNode.zIndex = Math.round(skipState.y + 20);
        propsHostLayer.addChild(stoneNode);
      }
    } else {
      const p = Math.max(0, Math.min(1, rp.elapsedSec / Math.max(0.3, rp.flightDurationSec)));
      const arcH = 210;
      const px = launchOrigin.x + (rp.targetX - launchOrigin.x) * p;
      const py = launchOrigin.y + (rp.targetY - launchOrigin.y) * p - Math.sin(p * Math.PI) * arcH;
      const dirSign = rp.targetX >= launchOrigin.x ? 1 : -1;
      const thrownNode = buildPropView(rp.propId, {
        customObject: customObjects[rp.propId],
        timeSec: shotTimeSec,
        isMovingFast: p < 1,
        assetTexturesByPath,
      });
      thrownNode.x = px;
      thrownNode.y = py;
      thrownNode.scale.set(rp.scale * Math.max(0.75, charScale) * (1 - p * 0.22));
      thrownNode.rotation = p * Math.PI * 3.5 * dirSign;
      thrownNode.zIndex = Math.round(py + 20);
      propsHostLayer.addChild(thrownNode);

      if (rp.elapsedSec >= rp.flightDurationSec) {
        drawLandingPuff(fxGraphics, rp.targetX, rp.targetY, rp.elapsedSec - rp.flightDurationSec);
      }
    }
  }

  // 4. Dây câu + phao nổi trên mặt nước (fish-cast)
  if (interaction.fishingLine) {
    const handPos = computeHandStagePosition(rig, interaction.heldHand);
    drawFishingLineAndBobber(
      fxGraphics,
      handPos.x,
      handPos.y,
      facing,
      interaction.fishingLine.targetX,
      interaction.fishingLine.targetY,
      shotTimeSec,
      interaction.fishingLine.castProgress,
    );
  }

  // 5. Khói ấm từ ly cà phê / trà (drink-sip)
  if (interaction.sipSteam) {
    const handPos = computeHandStagePosition(rig, interaction.heldHand);
    drawSipSteam(fxGraphics, handPos.x, handPos.y, shotTimeSec);
  }
}

/** Tính vị trí/góc xoay/hướng lật/tỉ lệ tất định cho từng đạo cụ, động vật, hành tinh theo shotLocalTimeMs */
function applyPropMotion(
  pv: Container,
  prop: ShotPropPlacement,
  shotLocalTimeMs: number,
  shotDurationMs: number,
  seed: number,
  fxGraphics?: Graphics,
  stageW = STAGE_W,
): void {
  const startAt = prop.startAtMs ?? 0;
  const elapsedMs = Math.max(0, shotLocalTimeMs - startAt);
  const tSec = elapsedMs / 1000;
  const baseScale = prop.scale ?? 1;
  const speed = prop.speed ?? 1;

  let x = prop.x;
  let y = prop.y;
  let scaleX = baseScale;
  let scaleY = baseScale;
  let rotation = ((prop.rotationDeg ?? 0) * Math.PI) / 180;
  let facingSign = prop.facing === 'left' ? -1 : 1;

  const computeProgress = (defaultDurMs: number): number => {
    const dur = prop.durationMs ?? defaultDurMs;
    if (dur <= 0) return 1;
    if (prop.loop) return (elapsedMs % dur) / dur;
    return Math.min(1, elapsedMs / dur);
  };

  switch (prop.motion) {
    case 'float':
      y = prop.y + Math.sin(tSec * 2.6 * speed) * 18;
      rotation += Math.sin(tSec * 1.3 * speed) * 0.05;
      break;

    case 'spin':
      rotation += tSec * 1.85 * speed;
      break;

    case 'spin-ccw':
      rotation -= tSec * 1.85 * speed;
      break;

    case 'orbit': {
      // Quay quỹ đạo tròn / elip quanh tâm (orbitCenterX, orbitCenterY) — lý tưởng cho Trái Đất / Mặt Trăng / vệ tinh
      const cx = prop.orbitCenterX ?? prop.x;
      const cy = prop.orbitCenterY ?? prop.y;
      const rx = prop.orbitRadiusX ?? 190;
      const ry = prop.orbitRadiusY ?? rx;
      const startRad = ((prop.orbitStartDeg ?? 0) * Math.PI) / 180;
      const angle = startRad + tSec * 1.35 * speed;
      x = cx + Math.cos(angle) * rx;
      y = cy + Math.sin(angle) * ry;
      if (prop.selfSpin) {
        rotation += tSec * 2.4 * speed;
      }
      break;
    }

    case 'run': {
      // Chạy băng qua hoặc chạy tới đích kèm nhịp nhún chạy và tự quay hướng theo chiều di chuyển
      const targetX = prop.toX ?? (prop.x < stageW / 2 ? stageW + 140 : -140);
      const targetY = prop.toY ?? prop.y;
      const progress = computeProgress(Math.max(1200, (shotDurationMs - startAt) / Math.max(0.5, speed)));
      x = prop.x + (targetX - prop.x) * progress;
      y = prop.y + (targetY - prop.y) * progress - Math.abs(Math.sin(tSec * 10.5 * speed)) * 20;
      if (!prop.facing && Math.abs(targetX - prop.x) > 8) {
        facingSign = targetX >= prop.x ? 1 : -1;
      }
      rotation += Math.sin(tSec * 10.5 * speed) * 0.06 * facingSign;
      break;
    }

    case 'fly': {
      // Bay lượn hình sin từ điểm đầu tới điểm đích (tự nghiêng theo góc bay)
      const targetX = prop.toX ?? (prop.x < stageW / 2 ? stageW + 120 : -120);
      const targetY = prop.toY ?? prop.y;
      const progress = computeProgress(Math.max(1400, (shotDurationMs - startAt) / Math.max(0.5, speed)));
      x = prop.x + (targetX - prop.x) * progress;
      const waveY = Math.sin(tSec * 4.2 * speed) * 44;
      y = prop.y + (targetY - prop.y) * progress + waveY;
      if (!prop.facing && Math.abs(targetX - prop.x) > 8) {
        facingSign = targetX >= prop.x ? 1 : -1;
      }
      rotation += Math.cos(tSec * 4.2 * speed) * 0.14 * facingSign;
      break;
    }

    case 'arc-jump': {
      // Nhảy theo đường cong parabol từ A sang B
      const targetX = prop.toX ?? prop.x;
      const targetY = prop.toY ?? prop.y;
      const progress = computeProgress(Math.max(850, 1400 / Math.max(0.4, speed)));
      const arcH = prop.arcHeight ?? 210;
      x = prop.x + (targetX - prop.x) * progress;
      y = prop.y + (targetY - prop.y) * progress - Math.sin(progress * Math.PI) * arcH;
      if (!prop.facing && Math.abs(targetX - prop.x) > 8) {
        facingSign = targetX >= prop.x ? 1 : -1;
      }
      if (prop.selfSpin) {
        rotation += progress * Math.PI * 2 * facingSign;
      }
      break;
    }

    case 'swing':
      rotation += Math.sin(tSec * 3.4 * speed) * 0.34;
      break;

    case 'shake': {
      const bucket = Math.floor(elapsedMs / 40);
      const rng = createPrng(hashStringToSeed(`${seed}:${prop.propId}:${bucket}`));
      x = prop.x + rng.range(-12, 12);
      y = prop.y + rng.range(-10, 10);
      rotation += rng.range(-0.12, 0.12);
      break;
    }

    case 'bounce':
      y = prop.y - Math.abs(Math.sin(tSec * 3.8 * speed)) * 34;
      break;

    case 'pulse': {
      const s = baseScale * (1 + Math.sin(tSec * 4.2 * speed) * 0.12);
      scaleX = s;
      scaleY = s;
      break;
    }

    case 'move-to': {
      const targetX = prop.toX ?? prop.x;
      const targetY = prop.toY ?? prop.y;
      const progress = computeProgress(Math.max(900, shotDurationMs - startAt - 450));
      const eased = easeInOutCubic(progress);
      x = prop.x + (targetX - prop.x) * eased;
      y = prop.y + (targetY - prop.y) * eased;
      if (!prop.facing && Math.abs(targetX - prop.x) > 10) {
        facingSign = targetX >= prop.x ? 1 : -1;
      }
      if (prop.selfSpin) {
        rotation += tSec * 2.2 * speed;
      }
      break;
    }

    case 'skip-water': {
      // Nảy nhiều nhịp trên mặt nước kèm vòng sóng & tia nước bắn
      const targetX = prop.toX ?? (prop.x < stageW / 2 ? Math.min(stageW - 80, prop.x + 480) : Math.max(80, prop.x - 480));
      const targetY = prop.toY ?? Math.max(820, prop.y - 120);
      const durSec = (prop.durationMs ?? Math.max(1200, 1700 / Math.max(0.4, speed))) / 1000;
      const skip = computeWaterSkipState({
        startX: prop.x,
        startY: prop.y,
        targetX,
        targetY,
        elapsedSec: prop.loop ? tSec % (durSec + 0.9) : tSec,
        flightDurationSec: durSec,
        bounceCount: prop.bounceCount ?? 4,
        baseScale,
      });
      if (fxGraphics) {
        drawWaterSkipEffects(fxGraphics, skip.impacts);
      }
      x = skip.x;
      y = skip.y;
      scaleX = skip.scale;
      scaleY = skip.scale;
      rotation = skip.rotation;
      pv.visible = skip.visible;
      pv.alpha = skip.alpha;
      break;
    }

    case 'throw-arc': {
      // Ném vật thể theo vòng cung có xoay tròn + bụi tiếp đất khi chạm đích
      const targetX = prop.toX ?? (prop.x < stageW / 2 ? prop.x + 420 : prop.x - 420);
      const targetY = prop.toY ?? prop.y;
      const durMs = prop.durationMs ?? Math.max(700, 1100 / Math.max(0.4, speed));
      const progress = computeProgress(durMs);
      const arcH = prop.arcHeight ?? 220;
      x = prop.x + (targetX - prop.x) * progress;
      y = prop.y + (targetY - prop.y) * progress - Math.sin(progress * Math.PI) * arcH;
      const dirSign = targetX >= prop.x ? 1 : -1;
      rotation += progress * Math.PI * 3.5 * dirSign;
      if (fxGraphics && !prop.loop && elapsedMs >= durMs) {
        drawLandingPuff(fxGraphics, targetX, targetY, (elapsedMs - durMs) / 1000);
      }
      break;
    }

    case 'none':
    default:
      if (prop.selfSpin) {
        rotation += tSec * 1.85 * speed;
      }
      break;
  }

  pv.x = x;
  pv.y = y;
  pv.scale.set(scaleX * facingSign, scaleY);
  pv.rotation = rotation;
}

/** Tính vị trí, tỉ lệ, góc xoay, hướng nhìn và tư thế bước/chạy tất định cho nhân vật theo motion từ JSON */
function computeCharacterTransform(
  placement: ShotCharacterPlacement,
  basePose: Pose,
  shotLocalTimeMs: number,
  shotDurationMs: number,
  stageW = STAGE_W,
  slotXMap: Record<'left' | 'center' | 'right', number> = SLOT_X,
  charGroundY = CHAR_GROUND_Y,
): {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  facing: 'left' | 'right';
  pose: Pose;
  walkBlend?: number;
} {
  const baseX = placement.x ?? slotXMap[placement.slot];
  const baseY = placement.y ?? charGroundY;
  const baseScale = placement.scale ?? 1;
  const speed = placement.speed ?? 1;
  const startAt = placement.startAtMs ?? 0;
  const elapsedMs = Math.max(0, shotLocalTimeMs - startAt);
  const tSec = elapsedMs / 1000;
  const motion = placement.motion ?? 'none';

  let x = baseX;
  let y = baseY;
  let rotation = 0;
  let facing: 'left' | 'right' = placement.facing;
  let pose: Pose = basePose;
  let walkBlend: number | undefined;

  if (motion === 'walk-in-left' || motion === 'walk-in-right' || motion === 'run-in-left' || motion === 'run-in-right') {
    const isRun = motion === 'run-in-left' || motion === 'run-in-right';
    const isLeft = motion === 'walk-in-left' || motion === 'run-in-left';
    const startX = isLeft ? -160 : stageW + 160;
    const defaultDur = isRun
      ? Math.min(950, Math.max(450, shotDurationMs * 0.24))
      : Math.min(1400, Math.max(650, shotDurationMs * 0.35));
    const dur = (placement.durationMs ?? defaultDur) / Math.max(0.4, speed);
    const progress = dur > 0 ? Math.min(1, elapsedMs / dur) : 1;
    const eased = easeOutCubic(progress);
    x = startX + (baseX - startX) * eased;
    if (progress < 0.98) {
      facing = isLeft ? 'right' : 'left';
      const stepPeriod = isRun ? 130 : 230;
      walkBlend = 0.5 + 0.5 * Math.sin((elapsedMs / stepPeriod) * Math.PI);
      pose = walkBlend < 0.5 ? 'walk-1' : 'walk-2';
      y = baseY - Math.abs(Math.sin((elapsedMs / stepPeriod) * Math.PI)) * (isRun ? 20 : 8);
      if (isRun) rotation = isLeft ? 0.08 : -0.08;
    }
  } else if (motion === 'move-to' || motion === 'run-to') {
    const isRun = motion === 'run-to';
    const targetX = placement.toX ?? (placement.toSlot ? slotXMap[placement.toSlot] : baseX);
    const targetY = placement.toY ?? baseY;
    const defaultDur = isRun
      ? Math.max(600, (shotDurationMs - startAt - 450) * 0.6)
      : Math.max(900, shotDurationMs - startAt - 450);
    const dur = (placement.durationMs ?? defaultDur) / Math.max(0.4, speed);
    const progress = dur > 0 ? Math.min(1, elapsedMs / dur) : 1;
    const eased = easeInOutCubic(progress);
    x = baseX + (targetX - baseX) * eased;
    y = baseY + (targetY - baseY) * eased;
    if (progress > 0.02 && progress < 0.98 && Math.abs(targetX - baseX) > 12) {
      const goRight = targetX >= baseX;
      facing = goRight ? 'right' : 'left';
      const stepPeriod = isRun ? 130 : 230;
      walkBlend = 0.5 + 0.5 * Math.sin((elapsedMs / stepPeriod) * Math.PI);
      pose = walkBlend < 0.5 ? 'walk-1' : 'walk-2';
      if (isRun) {
        y -= Math.abs(Math.sin((elapsedMs / stepPeriod) * Math.PI)) * 18;
        rotation = goRight ? 0.08 : -0.08;
      }
    }
  } else if (motion === 'bounce') {
    y = baseY - Math.abs(Math.sin(tSec * 3.4 * speed)) * 26;
  } else if (motion === 'float') {
    y = baseY + Math.sin(tSec * 2.4 * speed) * 18;
  } else if (motion === 'hop') {
    const period = Math.max(600, 1600 / Math.max(0.4, speed));
    const cycle = (elapsedMs % period) / period;
    if (cycle < 0.32) {
      y = baseY - Math.sin((cycle / 0.32) * Math.PI) * 58;
    }
  } else if (motion === 'spin') {
    rotation = tSec * 3.2 * speed;
    y = baseY - Math.abs(Math.sin(tSec * 3.2 * speed)) * 18;
  }

  return { x, y, scale: baseScale, rotation, facing, pose, walkBlend };
}

/** Vẽ phụ đề tiếng Việt ở phần dưới vùng an toàn Shorts/TikTok (trên dải UI 20% đáy, không che giữa khung hình) */
function buildCaptionLayer(
  text: string,
  stylePreset: z.infer<typeof CaptionStyleSchema>,
  words?: readonly TimelineWord[],
  timeMs = 0,
  _hasExplainer = false,
  stageW = STAGE_W,
  safeTop = SAFE_TOP,
  safeBottom = SAFE_BOTTOM,
  stageH = STAGE_H,
  packCaptions?: ProductionPack['captions'],
): { container: Container; overflow: boolean } {
  const effectiveStylePreset = packCaptions?.presetId ?? stylePreset;
  const safeZone = getSafeZoneLayout(stageW, stageH, {
    safeZoneBottomPct: packCaptions?.safeZoneBottomPct,
  });

  if (effectiveStylePreset === 'karaoke' && words && words.length > 0) {
    return buildKaraokeCaptionContainer({
      text,
      words,
      timeMs,
      stylePreset: effectiveStylePreset,
      stageWidth: stageW,
      stageHeight: stageH,
      safeBottom: Math.min(safeBottom, safeZone.captionBand.y + safeZone.captionBand.height),
      safeTop: Math.max(safeTop, safeZone.captionBand.y),
      maxWordsPerBeat: packCaptions?.maxWordsPerBeat,
      uppercase: packCaptions?.uppercase,
      safeZoneBottomPct: packCaptions?.safeZoneBottomPct,
    });
  }

  const container = new Container();
  const maxW = safeZone.captionBand.width;

  let fontSize = 38;
  let capText: Text | null = null;
  let overflow = false;

  const isPaperTag = effectiveStylePreset === 'paper-tag';
  const isMathPlate = effectiveStylePreset === 'math-plate';
  const isKaraoke = effectiveStylePreset === 'karaoke';

  const normalizedBase = text.normalize('NFC');
  const normalizedText = packCaptions?.uppercase ? normalizedBase.toLocaleUpperCase('vi-VN') : normalizedBase;

  while (fontSize >= 28) {
    const textStyle = new TextStyle({
      fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
      fontSize,
      fontWeight: '800',
      fill:
        stylePreset === 'bold-outline'
          ? 0xfef08a
          : isPaperTag
            ? 0x1e293b
            : isKaraoke
              ? 0xfde047
              : 0xffffff,
      stroke:
        stylePreset === 'bold-outline'
          ? { color: 0x0f172a, width: 9, join: 'round' }
          : isKaraoke
            ? { color: 0x0b0e14, width: 10, join: 'round' }
            : undefined,
      wordWrap: true,
      wordWrapWidth: maxW - 48,
      align: 'center',
      lineHeight: Math.round(fontSize * 1.26),
    });
    capText = new Text({ text: normalizedText, style: textStyle });
    if (capText.height <= 190 || fontSize === 28) {
      if (capText.height > 190) overflow = true;
      break;
    }
    capText.destroy();
    fontSize -= 2;
  }

  const finalCap = capText!;
  const boxW = Math.min(maxW, finalCap.width + 52);
  const boxH = finalCap.height + 26;
  const centerX = safeZone.captionBand.x + safeZone.captionBand.width / 2;
  const minBoxY = Math.max(safeTop + 24, safeZone.captionBand.y);
  // Neo phần dưới khung phụ đề gọn trong dải captionBand (62%–80% ở 9:16, 78%–92% ở 16:9)
  const capBandBottom = Math.min(safeBottom, safeZone.captionBand.y + safeZone.captionBand.height);
  const boxY = Math.max(minBoxY, capBandBottom - boxH - 12);

  if (stylePreset === 'classic-box' || stylePreset === 'minimal-bar') {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, stylePreset === 'classic-box' ? 18 : 10).fill({
      color: 0x0b0e14,
      alpha: stylePreset === 'classic-box' ? 0.84 : 0.7,
    });
    container.addChild(bg);
  } else if (stylePreset === 'bold-outline') {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, 20).fill({ color: 0x0b0e14, alpha: 0.44 });
    container.addChild(bg);
  } else if (isPaperTag) {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2 + 6, boxY + 8, boxW, boxH, 10).fill({ color: 0x0f172a, alpha: 0.28 });
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, 10)
      .fill({ color: 0xfaf3e0, alpha: 0.96 })
      .stroke({ width: 4, color: 0x334155 });
    container.addChild(bg);
  } else if (isMathPlate) {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, 10)
      .fill({ color: 0x0e0e10, alpha: 0.9 })
      .stroke({ width: 3, color: 0x29abca, alpha: 0.9 });
    container.addChild(bg);
  } else if (isKaraoke) {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, 20).fill({ color: 0x0b0e14, alpha: 0.68 });
    container.addChild(bg);
  }

  finalCap.anchor.set(0.5, 0);
  finalCap.x = centerX;
  finalCap.y = boxY + 14;
  container.addChild(finalCap);

  return { container, overflow };
}

function hexToColorNum(hex: string, fallback = 0xffffff): number {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return Number.isNaN(n) ? fallback : n;
}

/** Pha nhẹ màu trắng với ambientTint theo lighting profile (giữ nhân vật hòa sáng tự nhiên mà không bị bệt tối) */
function computeSoftAmbientTint(tintHex: string, strength: number): number {
  const k = Math.max(0, Math.min(0.45, strength));
  if (k <= 0.01) return 0xffffff;
  const target = hexToColorNum(tintHex, 0xffffff);
  const tr = (target >> 16) & 0xff;
  const tg = (target >> 8) & 0xff;
  const tb = target & 0xff;
  const r = Math.round(255 + (tr - 255) * k);
  const g = Math.round(255 + (tg - 255) * k);
  const b = Math.round(255 + (tb - 255) * k);
  return (r << 16) | (g << 8) | b;
}

/** Vẽ bóng tiếp đất theo góc chiếu mặt trời (lighting.sunAzimuthDeg) & độ cao nhấc chân khỏi đất */
function drawDirectionalGroundShadow(
  g: Graphics,
  x: number,
  groundY: number,
  liftPx: number,
  radiusX: number,
  radiusY: number,
  sunAzimuthDeg: number,
  shadowAlpha: number,
): void {
  const heightFactor = Math.max(0.35, 1 - Math.max(0, liftPx) / 260);
  const rad = ((sunAzimuthDeg - 90) * Math.PI) / 180;
  const skewX = Math.cos(rad) * 18 * heightFactor;
  const rx = radiusX * heightFactor;
  const ry = radiusY * heightFactor;
  const a = shadowAlpha * heightFactor;
  // Vòng bóng mềm rộng
  g.ellipse(x + skewX, groundY + 4, rx * 1.25, ry * 1.2).fill({ color: 0x0f172a, alpha: a * 0.42 });
  // Lõi bóng tiếp đất (contact AO) ngay dưới đế chân/vật
  g.ellipse(x + skewX * 0.35, groundY + 2, rx * 0.85, ry * 0.78).fill({ color: 0x0f172a, alpha: a * 0.72 });
}

/** Dựng và vẽ trọn vẹn các lớp cảnh hoạt hình + sơ đồ nguyên lý 1080×1920 hoàn toàn tất định */
export function composeSceneOnStage(
  stage: Container,
  state: ResolvedSceneState,
  options: ComposeSceneOptions,
): ComposeResult {
  // Gỡ an toàn filter tái sử dụng khỏi cây hiển thị trước khi destroy để bảo toàn StyleResourceCache
  if (options.styleCache) {
    options.styleCache.detachFiltersFromTree(stage);
  }
  // Dọn sạch cây hiển thị cũ trước khi dựng khung mới (không tích lũy trạng thái theo tick)
  const oldChildren = stage.removeChildren();
  for (const child of oldChildren) {
    child.destroy({ children: true });
  }

  const activePack = options.activePack;
  const metrics = getStageMetrics(
    options.stageWidth,
    options.stageHeight,
    activePack?.captions.safeZoneBottomPct,
  );
  const { stageW, stageH, safeTop, safeBottom, slotX, charGroundY } = metrics;

  const isEnhanced =
    options.sceneQuality === 'enhanced' ||
    activePack?.engine.stageMode === 'three-25d' ||
    Boolean(state.shot.externalBackground);

  let overflowCount = 0;

  // Container thế giới chịu tác động của Camera & Transition
  const world = new Container();
  stage.addChild(world);

  // Giải mã thông tin phong cách cảnh trước để dùng đồng bộ cho Camera, Look & Chuyển cảnh liên-look
  const resolvedShot =
    options.resolvedShotStyle ?? options.resolvedShotStylesById?.get(state.shot.id);
  const activeLook = resolvedShot?.lookAdapter;

  let activeSpeakerX = stageW / 2;
  let activeSpeakerAnchorY = Math.round(stageH * 0.42);
  let activeSpeakerAnchor: ScreenSpaceSpeakerAnchor | undefined;
  let camX = 0;
  let camY = 0;
  let camScale = 1;
  let camRotation = 0;

  const allowExplainerGlobal =
    (activePack?.engine.allowExplainerBoard ?? resolvedShot?.allowExplainerBoard ?? true) && !options.skipExplainer;
  const hasExplainerInShot = canRenderExplainerBoard(state.shot.explainer, allowExplainerGlobal);
  const explainerObstacleBox: Rect2D | undefined = hasExplainerInShot
    ? metrics.isLandscape
      ? { left: 260, top: 72, right: stageW - 260, bottom: Math.round(stageH * 0.54) }
      : { left: 56, top: safeTop + 20, right: stageW - 56, bottom: Math.round(stageH * 0.48) }
    : undefined;
  const captionBandTop = metrics.safeZone.captionBand.y;

  if (!isEnhanced) {
    // =========================================================================
    // CHẾ ĐỘ CHUẨN (STANDARD): GIỮ NGUYÊN 100% ĐƯỜNG DẪN V3.1/V3.2 GOLDEN FRAMES
    // =========================================================================
    // Lớp 1: Background (hỗ trợ cả ảnh nền tải lên gắn vào customBackground.imagePath & chế độ remotion-diagram)
    const customBgImgTex = state.customBackground?.imagePath
      ? options.externalBgTexturesByPath?.get(state.customBackground.imagePath)
      : undefined;
    let bgLayer: Container;
    if (customBgImgTex) {
      bgLayer = new Container();
      const spr = new Sprite(customBgImgTex);
      const texW = Math.max(1, customBgImgTex.width);
      const texH = Math.max(1, customBgImgTex.height);
      const coverScale = Math.max(stageW / texW, stageH / texH);
      spr.anchor.set(0.5);
      spr.position.set(stageW / 2, stageH / 2);
      spr.scale.set(coverScale);
      bgLayer.addChild(spr);
    } else if (activePack?.engine.stageMode === 'remotion-diagram') {
      bgLayer = new Container();
      const gridG = new Graphics();
      gridG.rect(0, 0, stageW, stageH).fill({ color: 0x0b101b });
      const step = 64;
      for (let gx = 0; gx <= stageW; gx += step) {
        gridG.moveTo(gx, 0).lineTo(gx, stageH).stroke({ width: 1, color: 0x1e293b, alpha: 0.48 });
      }
      for (let gy = 0; gy <= stageH; gy += step) {
        gridG.moveTo(0, gy).lineTo(stageW, gy).stroke({ width: 1, color: 0x1e293b, alpha: 0.48 });
      }
      // Subtle radial blueprint focus ring in the upper-center diagram canvas
      gridG.circle(stageW / 2, stageH * 0.42, Math.min(stageW, stageH) * 0.34).stroke({
        width: 2,
        color: 0x29abca,
        alpha: 0.16,
      });
      bgLayer.addChild(gridG);
    } else {
      bgLayer = buildBackgroundLayer(state.shot.backgroundId, state.customBackground, state.timeMs);
    }
    world.addChild(bgLayer);

    // Lớp 2, 3, 3.5, 4: Mid Props -> Characters -> Interactive FX -> Foreground Props
    const midPropsLayer = new Container();
    const charsLayer = new Container();
    const interactiveFxLayer = new Graphics();
    const fgPropsLayer = new Container();
    const shotTimeSec = state.shotLocalTimeMs / 1000;

    // Dựng nhân vật trước để các đạo cụ gắn vào tay (attachedCharacterId) biết chính xác tọa độ tay
    const placedRigsStd = new Map<string, CharacterRigView>();
    const placedCharBoxesStd: CharacterBoxInput[] = [];
    let activeSpeakerStd2D:
      | { charX: number; charYFeet: number; heightPx: number; facing: 'left' | 'right' }
      | undefined;

    for (const chState of state.characters) {
      const rig = buildCharacterView(
        chState.character,
        activePack ? { stickerOutlinePx: activePack.character.stickerOutlinePx } : undefined,
      );
      const trChar = computeCharacterTransform(
        chState.placement,
        chState.pose,
        state.shotLocalTimeMs,
        state.timelineShot.durationMs,
        stageW,
        slotX,
        charGroundY,
      );
      const ageSpecStd = CHARACTER_HEIGHT_SPECS[chState.character.ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;
      const baseRigHeightStd =
        RIG_ADULT_BASE_PX * (ageSpecStd.realHeightM / 1.7) * chState.character.proportions.heightScale;
      const effectiveCharScaleStd = activePack?.character.screenHeightRatio
        ? enforceCharacterScreenHeightRatio({
            rawScale: trChar.scale,
            baseRigHeightPx: baseRigHeightStd,
            stageHeight: stageH,
            screenHeightRatio: activePack.character.screenHeightRatio,
            isLandscape: metrics.isLandscape,
          }).clampedScale
        : trChar.scale;
      const interactionRes = resolveCharacterInteractionState({
        placement: chState.placement,
        basePose: trChar.pose,
        baseEmotion: chState.emotion,
        shotLocalTimeMs: state.shotLocalTimeMs,
        shotDurationMs: state.timelineShot.durationMs,
        charX: trChar.x,
        charY: trChar.y,
        facing: trChar.facing,
      });

      rig.root.x = trChar.x;
      rig.root.y = trChar.y;
      rig.root.rotation = trChar.rotation;
      updateCharacterView(rig, {
        pose: interactionRes.pose,
        prevPose: interactionRes.prevPose ?? chState.prevPose,
        poseBlend: interactionRes.poseBlend ?? chState.poseBlend,
        emotion: interactionRes.emotion,
        mouthShape: chState.mouthShape,
        timeMs: state.timeMs,
        isSpeaking: chState.isSpeaking,
        isListening: chState.isListening,
        listenerLookBias: chState.listenerLookBias,
        facing: trChar.facing,
        walkBlend: trChar.walkBlend,
        snappyTransitions: activePack?.character.snappyTransitions,
      });
      rig.root.scale.set(
        rig.root.scale.x * effectiveCharScaleStd,
        rig.root.scale.y * effectiveCharScaleStd,
      );
      charsLayer.addChild(rig.root);
      placedRigsStd.set(chState.character.id, rig);

      renderCharacterInteractionExtras({
        rig,
        interaction: interactionRes,
        facing: trChar.facing,
        charX: trChar.x,
        charY: trChar.y,
        charScale: effectiveCharScaleStd,
        shotTimeSec,
        customObjects: state.customObjects,
        assetTexturesByPath: options.externalBgTexturesByPath,
        propsHostLayer: fgPropsLayer,
        fxGraphics: interactiveFxLayer,
      });

      const estHeightStd = baseRigHeightStd * effectiveCharScaleStd;
      placedCharBoxesStd.push({
        x: trChar.x,
        yFeet: trChar.y,
        heightPx: estHeightStd,
        scale: effectiveCharScaleStd,
        facing: trChar.facing,
      });

      if (chState.isSpeaking || !activeSpeakerStd2D) {
        activeSpeakerX = trChar.x;
        activeSpeakerAnchorY = trChar.y - estHeightStd * 0.96;
        activeSpeakerStd2D = {
          charX: trChar.x,
          charYFeet: trChar.y,
          heightPx: estHeightStd,
          facing: trChar.facing,
        };
      }
    }

    const camRes = computeCameraTransform({
      camera: state.camera,
      cameraPackId: resolvedShot?.cameraPackId,
      shotProgress: state.shotProgress,
      shotLocalTimeMs: state.shotLocalTimeMs,
      seed: options.seed,
      shotId: state.shot.id,
      focusX: activeSpeakerX,
    });
    camX = camRes.camX;
    camY = camRes.camY;
    camScale = camRes.camScale;
    camRotation = camRes.camRotation;
    const stdCamTransform: CameraTransform2D = {
      pivotX: stageW / 2,
      pivotY: stageH / 2,
      camX,
      camY,
      camScale,
    };

    // Resolve non-overlapping prop positions for all non-attached props in 2D packs
    const stdPropInputs: PropLayoutInput[] = [];
    state.shot.props.forEach((prop, idx) => {
      if (prop.attachedCharacterId) return;
      stdPropInputs.push({
        id: `${idx}:${prop.propId}`,
        propId: prop.propId,
        x: prop.x,
        y: prop.y,
        scale: prop.scale ?? 1,
        isExplicitWorld: false,
      });
    });
    const shouldResolveStdProps = Boolean(activePack) || stdPropInputs.length >= 2;
    const resolvedStdPropsMap = new Map(
      (shouldResolveStdProps
        ? resolveNonOverlappingPropPositions({
            props: stdPropInputs,
            characters: placedCharBoxesStd,
            stageWidth: stageW,
            stageHeight: stageH,
            safeTop,
            captionTop: captionBandTop,
            cameraTransform: stdCamTransform,
            explainerBox: explainerObstacleBox,
          })
        : []
      ).map((r) => [r.id, r]),
    );

    let activePropFocusStd: { x: number; y: number; radiusPx: number } | undefined;
    let activePropFocusStdIsGlow = false;

    for (let propIdx = 0; propIdx < state.shot.props.length; propIdx += 1) {
      const prop = state.shot.props[propIdx]!;
      const resolvedCustomObj = prop.customObject ?? state.customObjects[prop.propId];
      const isMovingFast =
        prop.motion === 'run' ||
        prop.motion === 'fly' ||
        prop.motion === 'arc-jump' ||
        prop.motion === 'move-to' ||
        prop.motion === 'orbit' ||
        prop.motion === 'skip-water' ||
        prop.motion === 'throw-arc';
      const propGlowActive = isPropEmittingLight(prop.state, prop.glow ?? resolvedCustomObj?.glow);
      const pv = buildPropView(prop.propId, {
        label: prop.label,
        color: prop.color,
        customObject: resolvedCustomObj,
        timeSec: shotTimeSec,
        isMovingFast,
        speed: prop.speed ?? 1,
        glow: propGlowActive,
        glowColor: prop.glowColor,
        state: prop.state,
        stickerOutline: prop.stickerOutline ?? resolvedCustomObj?.stickerOutline,
        assetTexturesByPath: options.externalBgTexturesByPath,
      });

      const attachedRig = prop.attachedCharacterId
        ? placedRigsStd.get(prop.attachedCharacterId)
        : undefined;
      if (attachedRig && (prop.releaseAtMs === undefined || state.shotLocalTimeMs < prop.releaseAtMs)) {
        const handPos = computeHandStagePosition(attachedRig, prop.attachedHand ?? 'right');
        pv.x = handPos.x;
        pv.y = handPos.y;
        pv.scale.set(prop.scale ?? 0.55);
      } else if (attachedRig && prop.releaseAtMs !== undefined) {
        const launchOrigin = computePoseHandStagePosition(
          attachedRig,
          POSES.throw,
          prop.attachedHand ?? 'right',
        );
        const launchedProp: ShotPropPlacement = {
          ...prop,
          x: launchOrigin.x,
          y: launchOrigin.y,
          startAtMs: prop.releaseAtMs,
        };
        applyPropMotion(
          pv,
          launchedProp,
          state.shotLocalTimeMs,
          state.timelineShot.durationMs,
          options.seed,
          interactiveFxLayer,
          stageW,
        );
      } else {
        const solved = resolvedStdPropsMap.get(`${propIdx}:${prop.propId}`);
        const effectiveProp: ShotPropPlacement = solved
          ? { ...prop, x: solved.x, y: solved.y, scale: solved.scale }
          : prop;
        applyPropMotion(
          pv,
          effectiveProp,
          state.shotLocalTimeMs,
          state.timelineShot.durationMs,
          options.seed,
          interactiveFxLayer,
          stageW,
        );
        const isPriorityProp = propGlowActive || prop.state === 'active' || prop.state === 'powered';
        if (!activePropFocusStd || (isPriorityProp && !activePropFocusStdIsGlow)) {
          const screenPt = worldToScreenPoint(pv.x, pv.y, stdCamTransform);
          const halfExtent = solved ? Math.max(solved.halfW, solved.halfH) : 64 * (effectiveProp.scale ?? 1);
          activePropFocusStd = {
            x: screenPt.x,
            y: screenPt.y,
            radiusPx: halfExtent * camScale,
          };
          activePropFocusStdIsGlow = isPriorityProp;
        }
      }

      if (prop.layer === 'foreground' || prop.attachedCharacterId) {
        fgPropsLayer.addChild(pv);
      } else {
        midPropsLayer.addChild(pv);
      }
    }

    world.addChild(midPropsLayer, charsLayer, interactiveFxLayer, fgPropsLayer);

    world.pivot.set(stageW / 2, stageH / 2);
    world.position.set(stageW / 2 + camX, stageH / 2 + camY);
    world.scale.set(camScale);
    if (camRotation !== 0) {
      world.rotation = camRotation;
    }

    activeSpeakerAnchor = computeScreenSpaceSpeakerAnchor({
      world2D: activeSpeakerStd2D
        ? {
            charX: activeSpeakerStd2D.charX,
            charYFeet: activeSpeakerStd2D.charYFeet,
            heightPx: activeSpeakerStd2D.heightPx,
            cameraTransform: stdCamTransform,
          }
        : undefined,
      facing: activeSpeakerStd2D?.facing ?? 'right',
      stageWidth: stageW,
      stageHeight: stageH,
      propFocus: activePropFocusStd,
    });

    const frameIndex = options.frameIndex ?? Math.round((state.timeMs * 30) / 1000);
    const frameStyleCtx = activeLook
      ? {
          lookId: activeLook.manifest.id,
          sceneType: resolvedShot!.sceneType,
          frameIndex,
          boilStep: Math.floor(frameIndex / 2),
          timeMs: state.timeMs,
          shotLocalTimeMs: state.shotLocalTimeMs,
          shotDurationMs: state.timelineShot.durationMs,
          seed: options.seed,
          stageWidth: options.viewportWidth ?? stageW,
          stageHeight: options.viewportHeight ?? stageH,
          cache: options.styleCache,
        }
      : undefined;

    const drawStyleCtx = frameStyleCtx ? activeLook?.getDrawContext?.(frameStyleCtx) : undefined;
    if (drawStyleCtx?.dropShadow) {
      const paperShadows = new Graphics();
      for (const chState of state.characters) {
        const trChar = computeCharacterTransform(
          chState.placement,
          chState.pose,
          state.shotLocalTimeMs,
          state.timelineShot.durationMs,
          stageW,
          slotX,
          charGroundY,
        );
        paperShadows
          .ellipse(
            trChar.x + drawStyleCtx.dropShadow.offsetX,
            trChar.y + drawStyleCtx.dropShadow.offsetY,
            84 * trChar.scale,
            20 * trChar.scale,
          )
          .fill({ color: drawStyleCtx.dropShadow.color, alpha: drawStyleCtx.dropShadow.alpha });
      }
      world.addChildAt(paperShadows, Math.min(2, world.children.length));
    }

    if (drawStyleCtx?.paperRimWidth && drawStyleCtx.paperRimColor !== undefined) {
      const paperFrame = new Graphics();
      const rim = drawStyleCtx.paperRimWidth;
      paperFrame
        .rect(rim / 2, rim / 2, stageW - rim, stageH - rim)
        .stroke({ width: rim, color: drawStyleCtx.paperRimColor, alpha: 0.72 });
      world.addChild(paperFrame);
    }

    const isSpaceSceneStd = state.customBackground?.style === 'space';

    if (activeLook?.manifest.id === 'painted-depth') {
      bgLayer.x = -camX * 0.45;
      bgLayer.y = -camY * 0.35;
      midPropsLayer.x = -camX * 0.18;
      fgPropsLayer.x = camX * 0.22;
      fgPropsLayer.y = camY * 0.15;

      if (!isSpaceSceneStd) {
        const { floorAndHaze, lightMotes } = buildPaintedDepthStageLayers({
          stageWidth: stageW,
          stageHeight: stageH,
          timeMs: state.timeMs,
          seed: options.seed,
          shotId: state.shot.id,
        });
        floorAndHaze.x = -camX * 0.25;
        world.addChildAt(floorAndHaze, Math.min(1, world.children.length));
        if (state.shot.fx?.dust === true) {
          world.addChild(lightMotes);
        } else {
          lightMotes.destroy({ children: true });
        }
      }
    }

    const activeWeather = resolvedShot?.weather ?? state.shot.weather ?? 'none';
    const suppressedWeatherStd = isSpaceSceneStd && activeWeather === 'sunbeams';
    if (activeWeather !== 'none' && !suppressedWeatherStd) {
      const weatherLayer = buildWeatherFxLayer({
        weather: activeWeather,
        stageWidth: stageW,
        stageHeight: stageH,
        timeMs: state.timeMs,
        seed: options.seed,
        shotId: state.shot.id,
      });
      if (weatherLayer) {
        world.addChild(weatherLayer);
      }
    }

    if (activeLook?.applyWorldPostProcess && frameStyleCtx) {
      activeLook.applyWorldPostProcess(world, frameStyleCtx);
    }
  } else {
    // =========================================================================
    // CHẾ ĐỘ NÂNG CAO (ENHANCED): BỐI CẢNH ĐA LỚP + TỶ LỆ THỰC + GÓC MÁY PHỐI CẢNH
    // =========================================================================
    const sceneRef = getSceneReference(state.shot.backgroundId, state.customBackground);
    const autoDecision = options.autoDirectByShotId?.get(state.shot.id);
    const cameraAngle: CameraAngle = state.shot.cameraAngle ?? autoDecision?.cameraAngle ?? 'eye-level';
    const shotSize: ShotSize = state.shot.shotSize ?? autoDecision?.shotSize ?? 'wide';
    const effectiveCameraMove = state.shot.camera !== 'static' ? state.shot.camera : (autoDecision?.cameraMove ?? state.camera);
    const timeOfDay = state.shot.timeOfDay ?? state.customBackground?.timeOfDay ?? sceneRef.defaultTimeOfDay;
    const { profile: lighting } = getSceneLightingProfile(sceneRef, timeOfDay);
    const lookProfile = resolveLookProfile({
      sceneId: state.shot.backgroundId,
      timeOfDay,
      isIndoor: sceneRef.category === 'indoor',
      customStyle: state.customBackground?.style,
    });
    const extBg = state.shot.externalBackground;
    const effectiveBgImagePath = extBg?.imagePath ?? state.customBackground?.imagePath;
    const extTex = effectiveBgImagePath ? options.externalBgTexturesByPath?.get(effectiveBgImagePath) : undefined;

    const horizonY =
      extBg?.horizonY ??
      computeHorizonY({
        cameraAngle,
        cameraHeightM: state.shot.cameraHeightM,
        sceneHorizonOverride: sceneRef.horizonByAngle,
      });

    // 1. Dựng lớp nền 3D thật (Three.js), ảnh nền ngoài R7 / ảnh nền bối cảnh tùy biến, hoặc fallback đa tầng 2.5D
    const skyHolder = new Container();
    const farHolder = new Container();
    const midHolder = new Container();
    const groundHolder = new Container();
    const dynamicHolder = new Container();
    const fgOverlayHolder = new Container();

    const useThree3D = Boolean(!extTex && !extBg && options.threeBackdropTexture);
    const heightScaleRatio = stageH / STAGE_H;
    const scaledHorizonY = metrics.isLandscape ? Math.round(horizonY * heightScaleRatio) : horizonY;
    let groundTopY = metrics.isLandscape
      ? Math.round(Math.max(stageH * 0.42, Math.min(stageH * 0.74, scaledHorizonY + Math.round(215 * heightScaleRatio))))
      : Math.round(Math.max(820, Math.min(1440, horizonY + 215)));

    if (extTex) {
      const spr = new Sprite(extTex);
      const targetW = stageW + 320;
      const targetH = stageH + 320;
      const texW = Math.max(1, extTex.width);
      const texH = Math.max(1, extTex.height);
      const coverScale = Math.max(targetW / texW, targetH / texH);
      spr.anchor.set(0.5);
      spr.position.set(stageW / 2, stageH / 2);
      spr.scale.set(coverScale);
      midHolder.addChild(spr);

      // Chỉnh màu khí quyển nhẹ theo timeOfDay (sunset ấm / night trầm xanh) để nhân vật hòa vào ảnh ngoài
      if (timeOfDay !== 'day') {
        const gradeG = new Graphics();
        gradeG.rect(-160, -160, stageW + 320, stageH + 320).fill({
          color: hexToColorNum(lighting.ambientTint, 0x1e293b),
          alpha: timeOfDay === 'night' ? 0.34 : 0.2,
        });
        midHolder.addChild(gradeG);
      }
    } else if (useThree3D && options.threeBackdropTexture) {
      // Bối cảnh 3D thật kết xuất trực tiếp ở tỷ lệ 1:1, không double-zoom hay cắt viền
      const bg3dSprite = new Sprite(options.threeBackdropTexture);
      bg3dSprite.width = stageW;
      bg3dSprite.height = stageH;
      world.addChild(bg3dSprite);
    } else {
      const enhancedBg = buildEnhancedBackgroundLayers({
        backgroundId: state.shot.backgroundId,
        customBackground: state.customBackground,
        timeOfDay,
        cameraAngle,
        horizonY,
        timeMs: state.timeMs,
        seed: options.seed,
        renderer: options.renderer,
        styleCache: options.styleCache,
        viewportWidth: options.viewportWidth ?? stageW,
      });
      groundTopY = enhancedBg.groundTopY;
      skyHolder.addChild(enhancedBg.skyLayer);
      farHolder.addChild(enhancedBg.farLayer);
      midHolder.addChild(enhancedBg.midLayer);
      groundHolder.addChild(enhancedBg.nearGroundLayer);
      dynamicHolder.addChild(enhancedBg.dynamicLayer);
      fgOverlayHolder.addChild(enhancedBg.fgOverlayLayer);
    }

    if (!useThree3D) {
      world.addChild(skyHolder, farHolder, midHolder, dynamicHolder, groundHolder);
    }

    // Nếu cận cảnh (close-up), phủ một lớp mờ khí quyển cực nhẹ phía sau nhân vật để tách nền tinh tế
    if (shotSize === 'close-up') {
      const dofVeil = new Graphics();
      dofVeil.rect(-160, -160, stageW + 320, stageH + 320).fill({
        color: hexToColorNum(lighting.hazeColor, 0x0f172a),
        alpha: useThree3D ? 0.08 : 0.14,
      });
      world.addChild(dofVeil);
    }

    // 2. Lớp bóng tiếp đất theo hướng mặt trời + Lớp diễn viên & đạo cụ có Y-sorting theo chiều sâu + Lớp hiệu ứng tương tác (sóng nước, dây câu...)
    const groundShadows = new Graphics();
    const interactiveFxLayer = new Graphics();
    const actorsLayer = new Container();
    actorsLayer.sortableChildren = true;
    const overlayPropsLayer = new Container();
    const fgPropsLayer = new Container();
    const shotTimeSec = state.shotLocalTimeMs / 1000;

    const primaryZone = sceneRef.standZones[0]!;
    const placementContract = getScenePlacementContract(state.shot.backgroundId);
    const lookTintHexStr = `#${lookProfile.characterTintHex.toString(16).padStart(6, '0')}`;
    const softAmbientTint = useThree3D
      ? computeSoftAmbientTint(lookTintHexStr, Math.max(lighting.ambientStrength, lookProfile.characterTintAlpha))
      : computeSoftAmbientTint(lighting.ambientTint, lighting.ambientStrength);
    const effectiveShadowAlpha = useThree3D
      ? Math.max(lighting.shadowAlpha, lookProfile.characterShadowAlpha)
      : lighting.shadowAlpha;

    // 3. Đặt nhân vật chuẩn tỷ lệ + phối cảnh theo độ sâu + bóng đổ định hướng + tương tác vật thể
    let activeSpeakerHeadY = 980;
    let activeSpeakerProjected3D:
      | { headX: number; headY: number; feetX: number; feetY: number; heightPx: number }
      | undefined;
    let activeSpeakerWorld2D:
      | { charX: number; charYFeet: number; heightPx: number }
      | undefined;
    let activeSpeakerFacingEnh: 'left' | 'right' = 'right';
    const placedCharRecords: Array<{ x: number; yFeet: number; scale: number; heightPx: number; isProjected3D?: boolean }> = [];
    const placedRigsEnh = new Map<string, CharacterRigView>();

    // Compute approximate partner X for natural two-person facing
    const approxCharXList = state.characters.map((cs) => cs.placement.x ?? slotX[cs.placement.slot]);

    // Pre-resolve safe grounded contract placements & evaluate InteractionSystem (IK, Gaze, PropStateMachine)
    const sceneDefForInteraction = defaultSceneRegistry.get(state.shot.backgroundId);
    const preResolvedPlacements = state.characters.map((chState, charIdx) => {
      const pl = chState.placement;
      const effectiveZone = metrics.isLandscape
        ? {
            minX: Math.round(primaryZone.minX * (stageW / STAGE_W)),
            maxX: Math.round(primaryZone.maxX * (stageW / STAGE_W)),
            minY: Math.round(stageH * 0.56),
            maxY: metrics.safeZone.characterGroundY,
          }
        : primaryZone;

      let resolvedBaseX = pl.x ?? slotX[pl.slot];
      let resolvedBaseY =
        pl.y !== undefined
          ? metrics.isLandscape && pl.y > stageH * 0.86
            ? Math.round(pl.y * heightScaleRatio)
            : pl.y
          : useThree3D || metrics.isLandscape
            ? metrics.safeZone.characterGroundY
            : options.captionsEnabled
              ? metrics.safeZone.characterGroundY
              : REF_GROUND_Y;
      let perspectiveScale = 1;

      if (pl.standAt) {
        const st = resolveStandAtToStage({
          standAt: pl.standAt,
          zone: effectiveZone,
          horizonY: scaledHorizonY,
          cameraAngle,
        });
        resolvedBaseX = st.x;
        resolvedBaseY = metrics.isLandscape
          ? Math.min(metrics.safeZone.characterGroundY, Math.max(effectiveZone.minY, st.yFeet))
          : options.captionsEnabled && useThree3D
            ? Math.min(metrics.safeZone.characterGroundY, st.yFeet)
            : st.yFeet;
        perspectiveScale = st.perspectiveScale;
      } else {
        const minAllowedGroundY = Math.min(
          metrics.safeZone.characterGroundY,
          Math.max(groundTopY + Math.round(40 * heightScaleRatio), effectiveZone.minY),
        );
        if (cameraAngle !== 'top-down' && resolvedBaseY < minAllowedGroundY) {
          resolvedBaseY = minAllowedGroundY;
        }
        if (resolvedBaseY > metrics.safeZone.characterGroundY && !pl.y) {
          resolvedBaseY = metrics.safeZone.characterGroundY;
        }
        perspectiveScale = computePerspectiveScaleAtY({
          yFeet: metrics.isLandscape ? Math.round(resolvedBaseY / Math.max(0.25, heightScaleRatio)) : resolvedBaseY,
          horizonY,
          cameraAngle,
        });
        if (useThree3D) {
          perspectiveScale = Math.max(0.84, Math.min(1.16, perspectiveScale));
        }
      }

      const partnerX =
        state.characters.length === 2 ? approxCharXList[charIdx === 0 ? 1 : 0] : undefined;
      const safeContractPlacement = useThree3D
        ? resolveSafeCharacterPlacement({
            sceneId: state.shot.backgroundId,
            stageWidth: stageW,
            stageHeight: stageH,
            requestedX: resolvedBaseX,
            requestedY: resolvedBaseY,
            anchorId: pl.anchorId,
            pose: chState.pose,
            facing: pl.facing,
            isSpeaking: chState.isSpeaking,
            isListening: chState.isListening,
            partnerX,
            captionsEnabled: options.captionsEnabled,
            explicitScriptedPose: pl.initialPose === 'wave',
            requestedScale: pl.scale,
          })
        : null;

      if (safeContractPlacement) {
        resolvedBaseX = safeContractPlacement.stageX;
        resolvedBaseY = safeContractPlacement.stageY;
      }

      return { resolvedBaseX, resolvedBaseY, perspectiveScale, safeContractPlacement };
    });

    const interactionSnapshot =
      sceneDefForInteraction && ((state.shot.actions?.length ?? 0) > 0 || state.characters.length >= 2)
        ? evaluateInteractionsAtTime(
            {
              scene: sceneDefForInteraction,
              actors: state.characters.map((chState, idx) => {
                const pre = preResolvedPlacements[idx]!;
                const ageSpec = CHARACTER_HEIGHT_SPECS[chState.character.ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;
                return {
                  actorId: chState.character.id,
                  anchorId: pre.safeContractPlacement?.resolvedAnchorId ?? chState.placement.anchorId,
                  position: pre.safeContractPlacement?.worldPosition,
                  facingRad: chState.placement.facing === 'left' ? -Math.PI * 0.5 : Math.PI * 0.5,
                  heightM: ageSpec.realHeightM * chState.character.proportions.heightScale,
                };
              }),
              props: state.shot.props.map((p) => {
                const normX = Math.max(0, Math.min(1, p.x / Math.max(1, stageW)));
                const spanX = Math.max(2, placementContract.floor.bounds.maxX - placementContract.floor.bounds.minX);
                const wx = placementContract.floor.bounds.minX + normX * spanX;
                const propSurfaceAnchor = placementContract.anchors.find((a) => a.kind === 'prop_surface');
                const wy = propSurfaceAnchor?.surfaceHeightM ?? 0.72;
                const wz = propSurfaceAnchor?.position[2] ?? -0.5;
                return {
                  id: p.propId,
                  position: [wx, wy, wz] as [number, number, number],
                  initialState: p.state === 'on' || p.state === 'off' || p.state === 'open' || p.state === 'closed' ? p.state : 'idle',
                };
              }),
              actions: state.shot.actions ?? [],
              dialogue: state.shot.lines.map((ln, idx) => ({
                speaker: ln.speaker,
                startSec: idx * 1.6,
                endSec: (idx + 1) * 1.6,
                emotion: ln.emotion,
              })),
            },
            shotTimeSec,
          )
        : null;

    for (let charIdx = 0; charIdx < state.characters.length; charIdx += 1) {
      const chState = state.characters[charIdx]!;
      const pl = chState.placement;
      const pre = preResolvedPlacements[charIdx]!;
      const { resolvedBaseX, resolvedBaseY, perspectiveScale, safeContractPlacement } = pre;
      const actorIntState = interactionSnapshot?.actors[chState.character.id];

      // Nếu nhân vật đã được render bằng 3D depth-tested billboard trong ThreeStageRenderer,
      // dùng đúng tọa độ chiếu 3D cho phụ đề/sightline và bỏ qua vẽ đè 2D trùng lặp.
      const projected3D = options.actorsRenderedInThree3D
        ? options.projectedActors?.[chState.character.id]
        : undefined;
      if (projected3D && projected3D.inFront) {
        const estScale = projected3D.heightPx / Math.max(240, RIG_ADULT_BASE_PX);
        placedCharRecords.push({
          x: projected3D.feetX,
          yFeet: projected3D.feetY,
          scale: estScale,
          heightPx: projected3D.heightPx,
          isProjected3D: true,
        });
        const resolvedFacing3D: 'left' | 'right' =
          safeContractPlacement?.facing ?? pl.facing ?? 'right';
        if (chState.isSpeaking || !activeSpeakerProjected3D) {
          activeSpeakerX = projected3D.headX;
          activeSpeakerHeadY = projected3D.headY;
          activeSpeakerAnchorY = projected3D.headY;
          activeSpeakerProjected3D = {
            headX: projected3D.headX,
            headY: projected3D.headY,
            feetX: projected3D.feetX,
            feetY: projected3D.feetY,
            heightPx: projected3D.heightPx,
          };
          activeSpeakerWorld2D = undefined;
          activeSpeakerFacingEnh = resolvedFacing3D;
        }
        continue;
      }

      const rig = buildCharacterView(
        chState.character,
        activePack ? { stickerOutlinePx: activePack.character.stickerOutlinePx } : undefined,
      );

      // Chạy hàm chuyển động nhân vật dựa trên vị trí gốc đã chuẩn hóa
      const placementForMotion: ShotCharacterPlacement = {
        ...pl,
        x: resolvedBaseX,
        y: resolvedBaseY,
        facing: safeContractPlacement ? safeContractPlacement.facing : pl.facing,
      };
      const trChar = computeCharacterTransform(
        placementForMotion,
        safeContractPlacement ? safeContractPlacement.resolvedPose : chState.pose,
        state.shotLocalTimeMs,
        state.timelineShot.durationMs,
        stageW,
        slotX,
        charGroundY,
      );

      // Áp dụng hệ số chuẩn chiều cao thực theo nhóm tuổi (enhancedRigCorrection) & phối cảnh
      const ageSpec = CHARACTER_HEIGHT_SPECS[chState.character.ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;
      const viewportFitRatio =
        useThree3D || metrics.isLandscape
          ? Math.min(
              useThree3D ? placementContract.scaleModel.portraitRigScale : 1.18,
              metrics.safeZone.recommendedCharHeightPx / Math.max(320, RIG_ADULT_BASE_PX),
            )
          : 1.0;
      const metricRatio = safeContractPlacement ? safeContractPlacement.metricScaleFactor : 1.0;
      const rawFinalScale =
        trChar.scale * perspectiveScale * ageSpec.enhancedRigCorrection * viewportFitRatio * (useThree3D ? Math.min(1.05, metricRatio / Math.max(0.5, placementContract.scaleModel.portraitRigScale)) : 1.0);
      const baseRigHeightPx =
        RIG_ADULT_BASE_PX * (ageSpec.realHeightM / 1.7) * chState.character.proportions.heightScale;
      const finalScale = activePack?.character.screenHeightRatio
        ? enforceCharacterScreenHeightRatio({
            rawScale: rawFinalScale,
            baseRigHeightPx,
            stageHeight: stageH,
            screenHeightRatio: activePack.character.screenHeightRatio,
            isLandscape: metrics.isLandscape,
          }).clampedScale
        : rawFinalScale;
      const liftPx = Math.max(0, resolvedBaseY - trChar.y);

      // Bóng tiếp đất định hướng + bóng tiếp xúc đậm ngay sát đế giày để nhân vật bám chặt mặt sàn 3D
      if (sceneRef.category !== 'abstract') {
        drawDirectionalGroundShadow(
          groundShadows,
          trChar.x,
          resolvedBaseY,
          liftPx,
          72 * finalScale,
          19 * finalScale,
          lighting.sunAzimuthDeg,
          effectiveShadowAlpha,
        );
        if (useThree3D && liftPx < 24) {
          const contactScale = Math.max(0.4, 1 - liftPx / 48);
          groundShadows
            .ellipse(trChar.x, resolvedBaseY + 2, 48 * finalScale * contactScale, 11 * finalScale * contactScale)
            .fill({
              color: 0x050816,
              alpha: Math.min(0.46, effectiveShadowAlpha * 1.18) * contactScale,
            });
          groundShadows
            .ellipse(trChar.x, resolvedBaseY + 1, 28 * finalScale * contactScale, 6 * finalScale * contactScale)
            .fill({
              color: 0x040610,
              alpha: Math.min(0.32, effectiveShadowAlpha * 0.85) * contactScale,
            });
        }
      }

      const interactionRes = resolveCharacterInteractionState({
        placement: pl,
        basePose: trChar.pose,
        baseEmotion: chState.emotion,
        shotLocalTimeMs: state.shotLocalTimeMs,
        shotDurationMs: state.timelineShot.durationMs,
        charX: trChar.x,
        charY: trChar.y,
        facing: trChar.facing,
      });

      const isSeated =
        safeContractPlacement?.anchorType === 'sit' ||
        actorIntState?.isSitting === true ||
        interactionRes.pose === 'sit';

      rig.root.x = trChar.x;
      rig.root.y = trChar.y;
      rig.root.rotation = trChar.rotation;
      updateCharacterView(rig, {
        pose: isSeated ? 'sit' : interactionRes.pose,
        prevPose: interactionRes.prevPose ?? chState.prevPose,
        poseBlend: interactionRes.poseBlend ?? chState.poseBlend,
        emotion: interactionRes.emotion,
        mouthShape: chState.mouthShape,
        timeMs: state.timeMs,
        isSpeaking: chState.isSpeaking,
        isListening: chState.isListening,
        listenerLookBias: chState.listenerLookBias,
        facing: trChar.facing,
        walkBlend: trChar.walkBlend,
        snappyTransitions: activePack?.character.snappyTransitions,
        gazeYawRad: actorIntState?.gazeYawRad,
        gazePitchRad: actorIntState?.gazePitchRad,
        ikRightArm:
          actorIntState?.ikArm && actorIntState.ikArm.hand === 'right'
            ? {
                shoulderRot: actorIntState.ikArm.shoulderRot,
                forearmRot: actorIntState.ikArm.forearmRot,
                blend: 0.9,
              }
            : undefined,
        ikLeftArm:
          actorIntState?.ikArm && actorIntState.ikArm.hand === 'left'
            ? {
                shoulderRot: actorIntState.ikArm.shoulderRot,
                forearmRot: actorIntState.ikArm.forearmRot,
                blend: 0.9,
              }
            : undefined,
        isSeated,
      });
      rig.root.scale.set(rig.root.scale.x * finalScale, rig.root.scale.y * finalScale);

      // Giữ viền trắng sticker (#FFFFFF) tinh khiết, chỉ nhuộm nhẹ thân nhân vật (bodyPivot) theo ánh sáng bối cảnh
      const hasStickerOutline =
        (activePack ? activePack.character.stickerOutlinePx > 0 : false) ||
        (chState.character.stickerOutline ?? chState.character.rigStyle === 'stick-sticker');
      if (softAmbientTint !== 0xffffff) {
        if (hasStickerOutline) {
          rig.bodyPivot.tint = softAmbientTint;
        } else {
          rig.root.tint = softAmbientTint;
        }
      }

      rig.root.zIndex = Math.round(resolvedBaseY);
      actorsLayer.addChild(rig.root);
      placedRigsEnh.set(chState.character.id, rig);

      renderCharacterInteractionExtras({
        rig,
        interaction: interactionRes,
        facing: trChar.facing,
        charX: trChar.x,
        charY: trChar.y,
        charScale: finalScale,
        shotTimeSec,
        customObjects: state.customObjects,
        assetTexturesByPath: options.externalBgTexturesByPath,
        propsHostLayer: actorsLayer,
        fxGraphics: interactiveFxLayer,
      });

      const estHeightPx = baseRigHeightPx * finalScale;
      placedCharRecords.push({ x: trChar.x, yFeet: resolvedBaseY, scale: finalScale, heightPx: estHeightPx });

      if (chState.isSpeaking || (!activeSpeakerProjected3D && !activeSpeakerWorld2D)) {
        activeSpeakerX = trChar.x;
        activeSpeakerHeadY = trChar.y - estHeightPx * 0.96;
        activeSpeakerAnchorY = activeSpeakerHeadY;
        activeSpeakerWorld2D = {
          charX: trChar.x,
          charYFeet: trChar.y,
          heightPx: estHeightPx,
        };
        activeSpeakerFacingEnh = trChar.facing;
      }
    }

    // 3.5 Tính trước phép biến đổi máy quay để bộ giải vị trí đạo cụ (layoutSolver) không bị zoom cắt mép hoặc đè nhân vật
    const focusXForCamera = state.characters.length > 0 ? activeSpeakerX : stageW / 2;
    const allowExplainerInComposer =
      (activePack?.engine.allowExplainerBoard ?? resolvedShot?.allowExplainerBoard ?? true) && !options.skipExplainer;
    const perspCam = resolvePerspectiveCamera({
      cameraAngle,
      shotSize,
      cameraHeightM: state.shot.cameraHeightM,
      sceneHorizonOverride: sceneRef.horizonByAngle,
      focusX: focusXForCamera,
      focusEyeY: activeSpeakerHeadY,
      hasExplainer: canRenderExplainerBoard(state.shot.explainer, allowExplainerInComposer),
    });
    const moveRes = computeCameraTransform({
      camera: effectiveCameraMove,
      cameraPackId: resolvedShot?.cameraPackId,
      shotProgress: state.shotProgress,
      shotLocalTimeMs: state.shotLocalTimeMs,
      seed: options.seed,
      shotId: state.shot.id,
      focusX: focusXForCamera,
    });

    const hasFgDesk = Boolean(options.threeForegroundTexture);
    if (useThree3D) {
      const sizeScale2D =
        shotSize === 'establishing'
          ? 0.92
          : shotSize === 'medium'
            ? hasFgDesk
              ? 1.06
              : 1.12
            : shotSize === 'close-up'
              ? hasFgDesk
                ? 1.12
                : 1.24
              : 1.0;
      const moveScaleDelta = (moveRes.camScale - 1) * 0.35;
      const motionDamp = effectiveCameraMove === 'shake' ? 0.28 : 0.24;
      camScale = sizeScale2D * (1 + moveScaleDelta);
      camX = moveRes.camX * motionDamp + (hasFgDesk ? 0 : perspCam.framingOffsetX * 0.22);
      camY = moveRes.camY * (motionDamp * 0.8) + (hasFgDesk ? 0 : perspCam.framingOffsetY * 0.2);
      camRotation = moveRes.camRotation * 0.28;
    } else {
      camScale = perspCam.framingScale * moveRes.camScale;
      camX = perspCam.framingOffsetX + moveRes.camX;
      camY = perspCam.framingOffsetY + moveRes.camY;
      camRotation = moveRes.camRotation;
    }

    const enhCamTransform: CameraTransform2D = useThree3D
      ? { pivotX: stageW / 2, pivotY: stageH * 0.72, camX, camY, camScale }
      : { pivotX: stageW / 2, pivotY: stageH / 2, camX, camY, camScale };

    // Map any 3D screen-projected actors into fgPropsStage local space so non-attached props NEVER cover their face/body
    const charBoxesForPropSolver: CharacterBoxInput[] = placedCharRecords.map((rec) => {
      if (rec.isProjected3D) {
        const feetWorld = screenToWorldPoint(rec.x, rec.yFeet, enhCamTransform);
        return {
          x: feetWorld.x,
          yFeet: feetWorld.y,
          heightPx: rec.heightPx / Math.max(0.4, enhCamTransform.camScale),
          scale: rec.scale / Math.max(0.4, enhCamTransform.camScale),
        };
      }
      return {
        x: rec.x,
        yFeet: rec.yFeet,
        heightPx: rec.heightPx,
        scale: rec.scale,
      };
    });

    // Pre-solve non-overlapping coordinates for all non-attached props in the shot
    const enhPropLayoutInputs: PropLayoutInput[] = [];
    for (let propIdx = 0; propIdx < state.shot.props.length; propIdx += 1) {
      const prop = state.shot.props[propIdx]!;
      if (prop.attachedCharacterId) continue;
      let baseX = prop.x;
      let baseY = prop.y;
      let pScale = 1;
      if (prop.standAt) {
        const st = resolveStandAtToStage({
          standAt: prop.standAt,
          zone: primaryZone,
          horizonY,
          cameraAngle,
        });
        baseX = st.x;
        baseY = st.yFeet;
        pScale = st.perspectiveScale;
      } else {
        pScale = computePerspectiveScaleAtY({ yFeet: baseY, horizonY, cameraAngle });
      }
      const explicitWorldScale = Boolean(
        prop.standAt ||
          prop.scaleMode === 'world' ||
          prop.scaleMode === 'tabletop' ||
          prop.scaleMode === 'handheld',
      );
      const scaleResPre = computePropRenderScale({
        propId: prop.propId,
        enhanced: true,
        requestedScaleMode: prop.scaleMode,
        realSizeM: prop.realSizeM,
        userScale: prop.scale,
        perspectiveScale: pScale,
      });
      const initScale =
        scaleResPre.effectiveScaleMode === 'overlay' && !explicitWorldScale
          ? (prop.scale ?? 1)
          : explicitWorldScale
            ? scaleResPre.renderScale
            : (prop.scale ?? 1) * (0.88 + 0.12 * Math.max(0.75, Math.min(1.2, pScale)));
      enhPropLayoutInputs.push({
        id: `${propIdx}:${prop.propId}`,
        propId: prop.propId,
        x: baseX,
        y: baseY,
        scale: initScale,
        isExplicitWorld: Boolean(prop.standAt),
      });
    }
    const resolvedEnhPropsMap = new Map(
      resolveNonOverlappingPropPositions({
        props: enhPropLayoutInputs,
        characters: charBoxesForPropSolver,
        stageWidth: stageW,
        stageHeight: stageH,
        safeTop,
        captionTop: captionBandTop,
        cameraTransform: enhCamTransform,
        explainerBox: explainerObstacleBox,
      }).map((r) => [r.id, r]),
    );

    let activePropFocusEnh: { x: number; y: number; radiusPx: number } | undefined;
    let activePropFocusEnhIsGlow = false;

    // 4. Đặt đạo cụ sạch sẽ, chính xác vị trí (hỗ trợ gắn tay nhân vật + nảy mặt nước + ném vòng cung + chống chồng đè)
    for (let propIdx = 0; propIdx < state.shot.props.length; propIdx += 1) {
      const prop = state.shot.props[propIdx]!;
      const solvedEnh = resolvedEnhPropsMap.get(`${propIdx}:${prop.propId}`);
      const resolvedCustomObj = prop.customObject ?? state.customObjects[prop.propId];
      const spec = getWorldPropSpec(prop.propId);
      const isMovingFast =
        prop.motion === 'run' ||
        prop.motion === 'fly' ||
        prop.motion === 'arc-jump' ||
        prop.motion === 'move-to' ||
        prop.motion === 'orbit' ||
        prop.motion === 'skip-water' ||
        prop.motion === 'throw-arc';

      let baseX = prop.x;
      let baseY = prop.y;
      let pScale = 1;

      if (prop.standAt) {
        const st = resolveStandAtToStage({
          standAt: prop.standAt,
          zone: primaryZone,
          horizonY,
          cameraAngle,
        });
        baseX = st.x;
        baseY = st.yFeet;
        pScale = st.perspectiveScale;
      } else {
        pScale = computePerspectiveScaleAtY({ yFeet: baseY, horizonY, cameraAngle });
      }

      const explicitWorldScale = Boolean(
        prop.standAt ||
          prop.scaleMode === 'world' ||
          prop.scaleMode === 'tabletop' ||
          prop.scaleMode === 'handheld',
      );

      const scaleRes = computePropRenderScale({
        propId: prop.propId,
        enhanced: true,
        requestedScaleMode: prop.scaleMode,
        realSizeM: prop.realSizeM,
        userScale: prop.scale,
        perspectiveScale: pScale,
      });

      const livePropState = interactionSnapshot?.props[prop.propId]?.state ?? prop.state;
      const propGlowActive = isPropEmittingLight(livePropState, prop.glow ?? resolvedCustomObj?.glow);
      const pv = buildPropView(prop.propId, {
        label: prop.label,
        color: prop.color,
        customObject: resolvedCustomObj,
        timeSec: shotTimeSec,
        isMovingFast,
        speed: prop.speed ?? 1,
        glow: propGlowActive,
        glowColor: prop.glowColor,
        state: livePropState,
        stickerOutline:
          prop.stickerOutline ??
          resolvedCustomObj?.stickerOutline ??
          (activePack ? activePack.character.stickerOutlinePx > 0 : undefined),
        assetTexturesByPath: options.externalBgTexturesByPath,
      });

      const attachedRig = prop.attachedCharacterId
        ? placedRigsEnh.get(prop.attachedCharacterId)
        : undefined;

      if (attachedRig && (prop.releaseAtMs === undefined || state.shotLocalTimeMs < prop.releaseAtMs)) {
        const handPos = computeHandStagePosition(attachedRig, prop.attachedHand ?? 'right');
        pv.x = handPos.x;
        pv.y = handPos.y;
        pv.scale.set((prop.scale ?? 0.55) * Math.max(0.7, pScale));
        pv.zIndex = Math.round(handPos.y + 40);
        actorsLayer.addChild(pv);
      } else if (attachedRig && prop.releaseAtMs !== undefined) {
        const launchOrigin = computePoseHandStagePosition(
          attachedRig,
          POSES.throw,
          prop.attachedHand ?? 'right',
        );
        const launchedProp: ShotPropPlacement = {
          ...prop,
          x: launchOrigin.x,
          y: launchOrigin.y,
          scale: (prop.scale ?? 0.62) * Math.max(0.75, pScale),
          startAtMs: prop.releaseAtMs,
        };
        applyPropMotion(
          pv,
          launchedProp,
          state.shotLocalTimeMs,
          state.timelineShot.durationMs,
          options.seed,
          interactiveFxLayer,
        );
        pv.zIndex = Math.round(pv.y + 30);
        actorsLayer.addChild(pv);
      } else if (scaleRes.effectiveScaleMode === 'overlay' && !explicitWorldScale) {
        // Hiển thị đạo cụ minh họa nổi sạch sẽ không bọc khung hộp tối gây rối bối cảnh 3D
        const adjustedProp: ShotPropPlacement = {
          ...prop,
          x: solvedEnh ? solvedEnh.x : baseX,
          y: solvedEnh ? solvedEnh.y : baseY,
          scale: solvedEnh ? solvedEnh.scale : prop.scale ?? 1,
        };
        applyPropMotion(
          pv,
          adjustedProp,
          state.shotLocalTimeMs,
          state.timelineShot.durationMs,
          options.seed,
          interactiveFxLayer,
          stageW,
        );
        overlayPropsLayer.addChild(pv);
        const isPriorityProp = propGlowActive || livePropState === 'active' || livePropState === 'powered';
        if (!activePropFocusEnh || (isPriorityProp && !activePropFocusEnhIsGlow)) {
          const screenPt = worldToScreenPoint(pv.x, pv.y, enhCamTransform);
          const halfExt = solvedEnh ? Math.max(solvedEnh.halfW, solvedEnh.halfH) : 64 * (adjustedProp.scale ?? 1);
          activePropFocusEnh = { x: screenPt.x, y: screenPt.y, radiusPx: halfExt * camScale };
          activePropFocusEnhIsGlow = isPriorityProp;
        }
      } else {
        // Chỉ áp dụng quy đổi mét + dịch tâm chân đế khi đạo cụ khai báo standAt/scaleMode tường minh
        const finalPropScale = solvedEnh
          ? solvedEnh.scale
          : explicitWorldScale
            ? scaleRes.renderScale
            : (prop.scale ?? 1) * (0.88 + 0.12 * Math.max(0.75, Math.min(1.2, pScale)));
        const resolvedPropX = solvedEnh ? solvedEnh.x : baseX;
        const resolvedPropY = solvedEnh ? solvedEnh.y : baseY;
        const rawDrawCenterY =
          explicitWorldScale &&
          spec.groundBound &&
          (scaleRes.effectiveScaleMode === 'world' || scaleRes.effectiveScaleMode === 'tabletop')
            ? resolvedPropY - spec.rawBottomOffsetPx * finalPropScale
            : resolvedPropY;
        const drawCenterY =
          prop.layer === 'foreground' && placedCharRecords.length > 0
            ? clampForegroundPropBelowSightline({
                propY: rawDrawCenterY,
                propHeightPx: Math.max(96, scaleRes.renderedHeightPx),
                characters: placedCharRecords,
                stageHeight: stageH,
              }).safeY
            : rawDrawCenterY;
        const adjustedProp: ShotPropPlacement = {
          ...prop,
          x: resolvedPropX,
          y: drawCenterY,
          scale: finalPropScale,
        };
        applyPropMotion(
          pv,
          adjustedProp,
          state.shotLocalTimeMs,
          state.timelineShot.durationMs,
          options.seed,
          interactiveFxLayer,
          stageW,
        );

        // Giữ nguyên sắc rực rỡ cho đạo cụ phát sáng hoặc có viền trắng sticker
        if (softAmbientTint !== 0xffffff && !propGlowActive && !prop.stickerOutline) {
          pv.tint = softAmbientTint;
        }

        if (spec.groundBound && sceneRef.category !== 'abstract' && !propGlowActive && prop.layer !== 'foreground') {
          const liftPx = Math.max(0, drawCenterY - pv.y);
          drawDirectionalGroundShadow(
            groundShadows,
            pv.x,
            resolvedPropY,
            liftPx,
            Math.min(160, Math.max(32, scaleRes.renderedHeightPx * 0.34)),
            Math.min(36, Math.max(9, scaleRes.renderedHeightPx * 0.09)),
            lighting.sunAzimuthDeg,
            lighting.shadowAlpha * 0.85,
          );
        }

        if (prop.layer === 'foreground') {
          fgPropsLayer.addChild(pv);
        } else {
          pv.zIndex = Math.round(resolvedPropY);
          actorsLayer.addChild(pv);
        }

        const isPriorityProp = propGlowActive || livePropState === 'active' || livePropState === 'powered';
        if (!activePropFocusEnh || (isPriorityProp && !activePropFocusEnhIsGlow)) {
          const screenPt = worldToScreenPoint(pv.x, pv.y, enhCamTransform);
          const halfExt = solvedEnh ? Math.max(solvedEnh.halfW, solvedEnh.halfH) : 64 * finalPropScale;
          activePropFocusEnh = { x: screenPt.x, y: screenPt.y, radiusPx: halfExt * camScale };
          activePropFocusEnhIsGlow = isPriorityProp;
        }
      }
    }

    actorsLayer.sortChildren();

    // 5. Áp dụng phép biến đổi máy quay đã tính trước (đồng bộ 100% với layoutSolver & FX anchors)
    if (useThree3D) {
      // Bối cảnh 3D đã tự xử lý PerspectiveCamera thật: kẹp lớp bàn gỗ 3D tiền cảnh giữa nhân vật & đạo cụ trên bàn!
      const actorsStage = new Container();
      actorsStage.addChild(groundShadows, interactiveFxLayer, actorsLayer);

      const fgPropsStage = new Container();
      fgPropsStage.addChild(fgPropsLayer, overlayPropsLayer);

      actorsStage.pivot.set(stageW / 2, stageH * 0.72);
      actorsStage.position.set(stageW / 2 + camX, stageH * 0.72 + camY);
      actorsStage.scale.set(camScale);
      if (camRotation !== 0) actorsStage.rotation = camRotation;

      fgPropsStage.pivot.set(stageW / 2, stageH * 0.72);
      fgPropsStage.position.set(stageW / 2 + camX, stageH * 0.72 + camY);
      fgPropsStage.scale.set(camScale);
      if (camRotation !== 0) fgPropsStage.rotation = camRotation;

      world.addChild(actorsStage);
      if (options.threeForegroundTexture) {
        const fg3dSprite = new Sprite(options.threeForegroundTexture);
        fg3dSprite.width = stageW;
        fg3dSprite.height = stageH;
        world.addChild(fg3dSprite);
      }
      world.addChild(fgPropsStage);
    } else {
      world.addChild(
        groundShadows,
        interactiveFxLayer,
        actorsLayer,
        fgPropsLayer,
        overlayPropsLayer,
        fgOverlayHolder,
      );

      // Áp dụng Parallax đa lớp thực tế theo chuyển động ngang/dọc của máy quay
      const pFactor = extBg ? extBg.parallaxStrength : 1;
      const parallaxOffsetX = moveRes.camX + perspCam.framingOffsetX * 0.35;
      const parallaxOffsetY = moveRes.camY + perspCam.framingOffsetY * 0.25;

      skyHolder.x = -parallaxOffsetX * (1 - DEFAULT_PARALLAX_FACTORS.sky) * pFactor;
      skyHolder.y = -parallaxOffsetY * (1 - DEFAULT_PARALLAX_FACTORS.sky) * 0.5 * pFactor;
      farHolder.x = -parallaxOffsetX * (1 - DEFAULT_PARALLAX_FACTORS.far) * pFactor;
      farHolder.y = -parallaxOffsetY * (1 - DEFAULT_PARALLAX_FACTORS.far) * 0.5 * pFactor;
      midHolder.x = -parallaxOffsetX * (1 - DEFAULT_PARALLAX_FACTORS.mid) * pFactor;
      midHolder.y = -parallaxOffsetY * (1 - DEFAULT_PARALLAX_FACTORS.mid) * 0.5 * pFactor;
      dynamicHolder.x = midHolder.x;
      dynamicHolder.y = midHolder.y;
      fgOverlayHolder.x = parallaxOffsetX * (DEFAULT_PARALLAX_FACTORS.foreground - 1) * pFactor;
      fgOverlayHolder.y = parallaxOffsetY * (DEFAULT_PARALLAX_FACTORS.foreground - 1) * 0.5 * pFactor;

      world.pivot.set(stageW / 2, stageH / 2);
      world.position.set(stageW / 2 + camX, stageH / 2 + camY);
      world.scale.set(camScale);
      if (camRotation !== 0) {
        world.rotation = camRotation;
      }
    }

    activeSpeakerAnchor = computeScreenSpaceSpeakerAnchor({
      projected3D: activeSpeakerProjected3D,
      world2D: activeSpeakerWorld2D
        ? {
            charX: activeSpeakerWorld2D.charX,
            charYFeet: activeSpeakerWorld2D.charYFeet,
            heightPx: activeSpeakerWorld2D.heightPx,
            cameraTransform: enhCamTransform,
          }
        : undefined,
      facing: activeSpeakerFacingEnh,
      stageWidth: stageW,
      stageHeight: stageH,
      propFocus: activePropFocusEnh,
    });

    // 6. Tương thích đầy đủ với tất cả 6 Look Packs (paper-cut, riso, crosshatch, painted-depth, diagram-math, classic)
    const frameIndex = options.frameIndex ?? Math.round((state.timeMs * 30) / 1000);
    const frameStyleCtx = activeLook
      ? {
          lookId: activeLook.manifest.id,
          sceneType: resolvedShot!.sceneType,
          frameIndex,
          boilStep: Math.floor(frameIndex / 2),
          timeMs: state.timeMs,
          shotLocalTimeMs: state.shotLocalTimeMs,
          shotDurationMs: state.timelineShot.durationMs,
          seed: options.seed,
          stageWidth: options.viewportWidth ?? STAGE_W,
          stageHeight: options.viewportHeight ?? STAGE_H,
          cache: options.styleCache,
        }
      : undefined;

    const drawStyleCtx = frameStyleCtx ? activeLook?.getDrawContext?.(frameStyleCtx) : undefined;
    if (drawStyleCtx?.dropShadow) {
      const paperShadows = new Graphics();
      for (const rec of placedCharRecords) {
        paperShadows
          .ellipse(
            rec.x + drawStyleCtx.dropShadow.offsetX,
            rec.yFeet + drawStyleCtx.dropShadow.offsetY,
            84 * rec.scale,
            20 * rec.scale,
          )
          .fill({ color: drawStyleCtx.dropShadow.color, alpha: drawStyleCtx.dropShadow.alpha });
      }
      if (useThree3D) {
        groundShadows.addChild(paperShadows);
      } else {
        world.addChildAt(paperShadows, Math.min(5, world.children.length));
      }
    }

    if (drawStyleCtx?.paperRimWidth && drawStyleCtx.paperRimColor !== undefined) {
      const paperFrame = new Graphics();
      const rim = drawStyleCtx.paperRimWidth;
      paperFrame
        .rect(rim / 2, rim / 2, stageW - rim, stageH - rim)
        .stroke({ width: rim, color: drawStyleCtx.paperRimColor, alpha: 0.72 });
      world.addChild(paperFrame);
    }

    const isSpaceSceneEnh = state.customBackground?.style === 'space';
    const isAbstractSceneEnh = sceneRef.category === 'abstract' || isSpaceSceneEnh;

    if (activeLook?.manifest.id === 'painted-depth' && !isSpaceSceneEnh) {
      const { floorAndHaze, lightMotes } = buildPaintedDepthStageLayers({
        stageWidth: stageW,
        stageHeight: stageH,
        timeMs: state.timeMs,
        seed: options.seed,
        shotId: state.shot.id,
        horizonY: scaledHorizonY,
      });
      // Khi đang dùng sàn 3D thật hoặc bối cảnh trừu tượng/vũ trụ, KHÔNG đè tấm sàn giả 2D lên trên
      if (!useThree3D && !isAbstractSceneEnh) {
        floorAndHaze.x = -(moveRes.camX + perspCam.framingOffsetX * 0.35) * 0.22;
        world.addChildAt(floorAndHaze, Math.min(5, world.children.length));
      } else {
        floorAndHaze.destroy({ children: true });
      }
      if (state.shot.fx?.dust === true) {
        world.addChild(lightMotes);
      } else {
        lightMotes.destroy({ children: true });
      }
    }

    const activeWeather = resolvedShot?.weather ?? state.shot.weather ?? 'none';
    const suppressedWeatherEnh = (isSpaceSceneEnh || timeOfDay === 'night') && activeWeather === 'sunbeams';
    if (activeWeather !== 'none' && !suppressedWeatherEnh) {
      const weatherLayer = buildWeatherFxLayer({
        weather: activeWeather,
        stageWidth: stageW,
        stageHeight: stageH,
        timeMs: state.timeMs,
        seed: options.seed,
        shotId: state.shot.id,
      });
      if (weatherLayer) {
        world.addChild(weatherLayer);
      }
    }

    if (activeLook?.applyWorldPostProcess && frameStyleCtx) {
      activeLook.applyWorldPostProcess(world, frameStyleCtx);
    }
  }

  // Lớp 4.2: Hiệu ứng 2D beat overlays nhẹ (spark-burst, shock-lines, pulse-rings, wave-line, sweat-drop, exclamation)
  if (state.shot.fx?.beatOverlays && state.shot.fx.beatOverlays.length > 0) {
    const isLightCanvas =
      activeLook?.manifest.id === 'riso' || activeLook?.manifest.id === 'paper-cut';
    const beatOverlayNode = buildBeatOverlaysLayer({
      overlays: state.shot.fx.beatOverlays,
      anchorX: activeSpeakerX,
      anchorY: activeSpeakerAnchorY,
      speakerAnchor: activeSpeakerAnchor,
      stageWidth: stageW,
      stageHeight: stageH,
      safeTop,
      shotLocalTimeMs: state.shotLocalTimeMs,
      accentColorHex: resolvedShot?.transitionAccentHex
        ? hexToColorNum(resolvedShot.transitionAccentHex, 0xfacc15)
        : 0xfacc15,
      isLightCanvas,
    });
    if (beatOverlayNode) {
      stage.addChild(beatOverlayNode);
    }
  }

  // Lớp 4.5: Đồ họa giải thích nguyên lý (CHỈ bật khi gói cho phép `allowExplainerBoard` và block có nội dung thực)
  const hasCharacters = state.characters.length > 0;
  const allowExplainerBoard =
    (activePack?.engine.allowExplainerBoard ?? resolvedShot?.allowExplainerBoard ?? true) && !options.skipExplainer;
  const hasExplainer = canRenderExplainerBoard(state.shot.explainer, allowExplainerBoard);
  if (hasExplainer && state.shot.explainer) {
    const explainerNode = buildExplainerGraphic({
      block: state.shot.explainer,
      shotLocalTimeMs: state.shotLocalTimeMs,
      shotDurationMs: state.timelineShot.durationMs,
      hasCharacters,
      theme: activeLook?.explainerTheme,
      allowExplainerBoard,
    });
    if (explainerNode.children.length > 0) {
      stage.addChild(explainerNode);
    }
  }

  // Lớp 5: Đã bỏ bong bóng lời thoại trên nhân vật — chỉ hiển thị phụ đề căn chính giữa khung hình
  // Lớp 6: Captions (Phụ đề nhúng tiếng Việt căn giữa + Karaoke từng từ trong Safe Zone thống nhất)
  if (options.captionsEnabled && state.activeLine) {
    const cap = buildCaptionLayer(
      state.activeLine.text,
      options.captionStyle,
      state.activeLine.words,
      state.timeMs,
      hasExplainer,
      stageW,
      safeTop,
      safeBottom,
      stageH,
      activePack?.captions,
    );
    if (cap.overflow) overflowCount += 1;
    stage.addChild(cap.container);
  }

  // Lớp 6.5: Chuyển cảnh (bao gồm 3 chuyển cảnh liên-look: paper-wipe, color-flash, whip-pan + wipe; cut/fade/slide giữ nguyên v3.1)
  const effectiveTransition = resolvedShot?.effectiveTransition ?? state.transition;
  const transitionResult = options.skipTransition
    ? { alpha: 1, progress: 1 }
    : applyTransitionEffect(stage, world, {
        transition: effectiveTransition,
        shotIndex: state.timelineShot.index,
        shotLocalTimeMs: state.shotLocalTimeMs,
        legacyTransitionProgress: state.transitionProgress,
        stageWidth: stageW,
        stageHeight: stageH,
        seed: options.seed,
        shotId: state.shot.id,
        accentHex: resolvedShot?.transitionAccentHex,
      });
  const alpha = transitionResult.alpha;

  // Lớp 7: HUD mã cảnh (SH001...) + lưới vùng an toàn nếu bật
  if (options.showShotCodeHud) {
    const hud = new Container();
    const pill = new Graphics();
    pill
      .roundRect(42, safeTop + 24, 152, 54, 12)
      .fill({ color: 0x0b0e14, alpha: 0.78 })
      .stroke({ width: 2, color: 0x38bdf8, alpha: 0.65 });
    const codeText = new Text({
      text: state.shot.id,
      style: new TextStyle({
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 28,
        fontWeight: '700',
        fill: 0xf8fafc,
      }),
    });
    codeText.x = 66;
    codeText.y = safeTop + 34;
    hud.addChild(pill, codeText);
    stage.addChild(hud);
  }

  if (options.showSafeArea) {
    const guides = new Graphics();
    const { characterBand, captionBand } = metrics.safeZone;
    guides.rect(0, 0, stageW, safeTop).fill({ color: 0xef4444, alpha: 0.18 });
    guides.rect(0, safeBottom, stageW, stageH - safeBottom).fill({ color: 0xef4444, alpha: 0.18 });
    guides
      .rect(characterBand.x, characterBand.y, characterBand.width, characterBand.height)
      .stroke({ width: 3, color: 0x22c55e, alpha: 0.8 });
    guides
      .rect(captionBand.x, captionBand.y, captionBand.width, captionBand.height)
      .stroke({ width: 3, color: 0xfacc15, alpha: 0.85 });
    guides
      .rect(48, safeTop, stageW - 96, safeBottom - safeTop)
      .stroke({ width: 4, color: 0x38bdf8, alpha: 0.85 });
    stage.addChild(guides);
  }

  return {
    overflowCount,
    summary: {
      shotId: state.shot.id,
      cameraX: Number(camX.toFixed(2)),
      cameraY: Number(camY.toFixed(2)),
      cameraScale: Number(camScale.toFixed(4)),
      alpha: Number(alpha.toFixed(4)),
      activeText: state.activeLine?.text ?? '',
    },
  };
}
