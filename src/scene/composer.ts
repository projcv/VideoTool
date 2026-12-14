import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { buildCharacterView, updateCharacterView } from '../character/rig';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CaptionStyleSchema } from '../shared/schemas';
import type { ResolvedSceneState } from '../shared/timeline';
import type { z } from 'zod';
import { buildBackgroundLayer } from './backgrounds';
import { buildExplainerGraphic } from './explainer';
import { buildPropView } from './props';
import type { Pose, ShotCharacterPlacement, ShotPropPlacement, TimelineWord } from '../shared/schemas';
import type { StyleResourceCache } from '../styles/cache';
import { computeCameraTransform } from '../styles/cameras';
import { buildKaraokeCaptionContainer } from '../styles/captions';
import { buildWeatherFxLayer } from '../styles/fx/weather';
import { buildPaintedDepthStageLayers } from '../styles/looks/paintedDepth';
import { applyTransitionEffect } from '../styles/transitions';
import type { ResolvedShotStyle } from '../styles/types';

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

export interface ComposeSceneOptions {
  showSafeArea: boolean;
  captionsEnabled: boolean;
  captionStyle: z.infer<typeof CaptionStyleSchema>;
  showShotCodeHud: boolean;
  seed: number;
  frameIndex?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  styleCache?: StyleResourceCache;
  resolvedShotStyle?: ResolvedShotStyle;
  resolvedShotStylesById?: ReadonlyMap<string, ResolvedShotStyle>;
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

/** Tính vị trí/góc xoay/hướng lật/tỉ lệ tất định cho từng đạo cụ, động vật, hành tinh theo shotLocalTimeMs */
function applyPropMotion(
  pv: Container,
  prop: ShotPropPlacement,
  shotLocalTimeMs: number,
  shotDurationMs: number,
  seed: number,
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
      const targetX = prop.toX ?? (prop.x < STAGE_W / 2 ? STAGE_W + 140 : -140);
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
      const targetX = prop.toX ?? (prop.x < STAGE_W / 2 ? STAGE_W + 120 : -120);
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
): {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  facing: 'left' | 'right';
  pose: Pose;
  walkBlend?: number;
} {
  const baseX = placement.x ?? SLOT_X[placement.slot];
  const baseY = placement.y ?? CHAR_GROUND_Y;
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
    const startX = isLeft ? -160 : STAGE_W + 160;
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
    const targetX = placement.toX ?? (placement.toSlot ? SLOT_X[placement.toSlot] : baseX);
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

/** Vẽ bong bóng thoại với đuôi chỉ đúng nhân vật nói (hoặc khung thuyết minh khi cảnh chỉ có sơ đồ) */
function buildSpeechBubble(params: {
  speakerName: string;
  text: string;
  speakerX: number;
  lineLocalTimeMs: number;
  lineDurationMs: number;
  hasCharacters: boolean;
  hasExplainer: boolean;
}): { container: Container; overflow: boolean } {
  const container = new Container();
  const maxBubbleW = 860;
  const paddingX = 40;
  const paddingY = params.hasExplainer ? 22 : 28;
  const maxBubbleH = params.hasExplainer ? (params.hasCharacters ? 215 : 245) : 290;

  let fontSize = params.hasExplainer ? 34 : 38;
  let textNode: Text | null = null;
  let overflow = false;

  // Tự giảm cỡ chữ nếu câu tiếng Việt dài để không bao giờ tràn khung an toàn
  while (fontSize >= 24) {
    const style = new TextStyle({
      fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
      fontSize,
      fontWeight: '600',
      fill: 0x0f172a,
      wordWrap: true,
      wordWrapWidth: maxBubbleW - paddingX * 2,
      lineHeight: Math.round(fontSize * 1.3),
      align: 'left',
    });
    textNode = new Text({ text: params.text, style });
    if (textNode.height + paddingY * 2 + 40 <= maxBubbleH || fontSize === 24) {
      if (textNode.height + paddingY * 2 + 40 > maxBubbleH) {
        overflow = true;
      }
      break;
    }
    textNode.destroy();
    fontSize -= 2;
  }

  const finalText = textNode!;
  const nameText = new Text({
    text: params.speakerName,
    style: new TextStyle({
      fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
      fontSize: 25,
      fontWeight: '700',
      fill: 0x2563eb,
    }),
  });

  const bubbleW = Math.min(maxBubbleW, Math.max(360, Math.max(finalText.width, nameText.width) + paddingX * 2));
  const bubbleH = Math.min(maxBubbleH, finalText.height + paddingY * 2 + 38);

  // Định vị trong vùng an toàn; căn giữa trên đỉnh khi là cảnh thuyết minh không có nhân vật
  const targetX = params.hasCharacters ? params.speakerX : STAGE_W / 2;
  const clampedCenterX = Math.max(80 + bubbleW / 2, Math.min(STAGE_W - 80 - bubbleW / 2, targetX));
  const bubbleX = clampedCenterX - bubbleW / 2;
  const bubbleY = params.hasExplainer ? SAFE_TOP + 84 : SAFE_TOP + 120;

  // Hiệu ứng xuất hiện/thu gọn mượt chỉ phụ thuộc lineLocalTimeMs
  const enterT = easeOutCubic(Math.min(1, params.lineLocalTimeMs / 180));
  const exitRemain = Math.max(0, params.lineDurationMs - params.lineLocalTimeMs);
  const exitT = exitRemain < 140 ? exitRemain / 140 : 1;
  const scaleAnim = 0.88 + 0.12 * Math.min(enterT, exitT);

  const g = new Graphics();
  // Đổ bóng mềm
  g.roundRect(bubbleX + 8, bubbleY + 10, bubbleW, bubbleH, 28).fill({ color: 0x0f172a, alpha: 0.18 });
  // Thân bong bóng trắng nổi bật
  g.roundRect(bubbleX, bubbleY, bubbleW, bubbleH, 28)
    .fill({ color: 0xffffff })
    .stroke({ width: 6, color: 0x1e293b });

  // Chỉ vẽ đuôi chỉ về nhân vật khi có người xuất hiện trên màn hình và không bị sơ đồ chắn giữa
  if (params.hasCharacters && !params.hasExplainer) {
    const tailBaseX = Math.max(bubbleX + 64, Math.min(bubbleX + bubbleW - 64, params.speakerX));
    const tailTipX = Math.max(180, Math.min(STAGE_W - 180, params.speakerX));
    g.poly([
      tailBaseX - 24,
      bubbleY + bubbleH - 4,
      tailBaseX + 24,
      bubbleY + bubbleH - 4,
      tailTipX,
      bubbleY + bubbleH + 54,
    ])
      .fill({ color: 0xffffff })
      .stroke({ width: 6, color: 0x1e293b });
    // Che nét viền giao giữa đuôi và thân bong bóng
    g.rect(tailBaseX - 22, bubbleY + bubbleH - 10, 44, 12).fill({ color: 0xffffff });
  }

  nameText.x = bubbleX + paddingX;
  nameText.y = bubbleY + 16;
  finalText.x = bubbleX + paddingX;
  finalText.y = bubbleY + 52;

  container.addChild(g, nameText, finalText);
  container.pivot.set(clampedCenterX, bubbleY + bubbleH);
  container.position.set(clampedCenterX, bubbleY + bubbleH);
  container.scale.set(scaleAnim);
  container.alpha = Math.min(enterT, exitT);

  return { container, overflow };
}

/** Vẽ phụ đề tiếng Việt nằm chắc chắn bên trên vùng an toàn 20% đáy (hỗ trợ karaoke từng từ) */
function buildCaptionLayer(
  text: string,
  stylePreset: z.infer<typeof CaptionStyleSchema>,
  words?: readonly TimelineWord[],
  timeMs = 0,
): { container: Container; overflow: boolean } {
  if (stylePreset === 'karaoke' && words && words.length > 0) {
    return buildKaraokeCaptionContainer({
      text,
      words,
      timeMs,
      stylePreset,
      stageWidth: STAGE_W,
      safeBottom: SAFE_BOTTOM,
    });
  }

  const container = new Container();
  const maxW = 920;

  let fontSize = 42;
  let capText: Text | null = null;
  let overflow = false;

  const isPaperTag = stylePreset === 'paper-tag';
  const isMathPlate = stylePreset === 'math-plate';
  const isKaraoke = stylePreset === 'karaoke';

  while (fontSize >= 28) {
    const textStyle = new TextStyle({
      fontFamily: isMathPlate
        ? 'Noto Serif, Georgia, Be Vietnam Pro, serif'
        : 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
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
      lineHeight: Math.round(fontSize * 1.28),
    });
    capText = new Text({ text, style: textStyle });
    if (capText.height <= 170 || fontSize === 28) {
      if (capText.height > 170) overflow = true;
      break;
    }
    capText.destroy();
    fontSize -= 2;
  }

  const finalCap = capText!;
  const boxW = Math.min(maxW, finalCap.width + 52);
  const boxH = finalCap.height + 28;
  const centerX = STAGE_W / 2;
  const boxY = SAFE_BOTTOM - boxH - 18;

  if (stylePreset === 'classic-box' || stylePreset === 'minimal-bar') {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, stylePreset === 'classic-box' ? 18 : 8).fill({
      color: 0x0b0e14,
      alpha: stylePreset === 'classic-box' ? 0.84 : 0.68,
    });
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
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, 20).fill({ color: 0x0b0e14, alpha: 0.62 });
    container.addChild(bg);
  }

  finalCap.anchor.set(0.5, 0);
  finalCap.x = centerX;
  finalCap.y = boxY + 14;
  container.addChild(finalCap);

  return { container, overflow };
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

  let overflowCount = 0;

  // Container thế giới chịu tác động của Camera & Transition
  const world = new Container();
  stage.addChild(world);

  // Lớp 1: Background (hỗ trợ 9 bối cảnh sẵn + bối cảnh tùy biến kể cả vũ trụ có sao lấp lánh)
  const bgLayer = buildBackgroundLayer(state.shot.backgroundId, state.customBackground, state.timeMs);
  world.addChild(bgLayer);

  // Lớp 2: Mid Props & Foreground Props (44 vật thể/động vật/hành tinh sẵn + customObjects đa hình khối + chuyển động nâng cao)
  const midPropsLayer = new Container();
  const fgPropsLayer = new Container();
  const shotTimeSec = state.shotLocalTimeMs / 1000;
  for (const prop of state.shot.props) {
    const resolvedCustomObj = prop.customObject ?? state.customObjects[prop.propId];
    const isMovingFast =
      prop.motion === 'run' ||
      prop.motion === 'fly' ||
      prop.motion === 'arc-jump' ||
      prop.motion === 'move-to' ||
      prop.motion === 'orbit';
    const pv = buildPropView(prop.propId, {
      label: prop.label,
      color: prop.color,
      customObject: resolvedCustomObj,
      timeSec: shotTimeSec,
      isMovingFast,
      speed: prop.speed ?? 1,
    });
    applyPropMotion(pv, prop, state.shotLocalTimeMs, state.timelineShot.durationMs, options.seed);
    if (prop.layer === 'foreground') {
      fgPropsLayer.addChild(pv);
    } else {
      midPropsLayer.addChild(pv);
    }
  }
  world.addChild(midPropsLayer);

  // Lớp 3: Characters (hỗ trợ đi bộ, chạy nhanh, xoay tròn, nhảy bật từ JSON)
  const charsLayer = new Container();
  let activeSpeakerX = STAGE_W / 2;
  let activeSpeakerName = state.activeSpeakerName;

  for (const chState of state.characters) {
    const rig = buildCharacterView(chState.character);
    const trChar = computeCharacterTransform(
      chState.placement,
      chState.pose,
      state.shotLocalTimeMs,
      state.timelineShot.durationMs,
    );
    rig.root.x = trChar.x;
    rig.root.y = trChar.y;
    rig.root.rotation = trChar.rotation;
    updateCharacterView(rig, {
      pose: trChar.pose,
      emotion: chState.emotion,
      mouthShape: chState.mouthShape,
      timeMs: state.timeMs,
      isSpeaking: chState.isSpeaking,
      facing: trChar.facing,
      walkBlend: trChar.walkBlend,
    });
    rig.root.scale.set(rig.root.scale.x * trChar.scale, rig.root.scale.y * trChar.scale);
    charsLayer.addChild(rig.root);

    if (chState.isSpeaking) {
      activeSpeakerX = trChar.x;
      activeSpeakerName = chState.character.name;
    }
  }
  world.addChild(charsLayer);

  // Lớp 4: Foreground Props
  world.addChild(fgPropsLayer);

  // Giải mã thông tin phong cách cảnh trước để dùng đồng bộ cho Camera, Look & Chuyển cảnh liên-look
  const resolvedShot =
    options.resolvedShotStyle ?? options.resolvedShotStylesById?.get(state.shot.id);
  const activeLook = resolvedShot?.lookAdapter;

  // Tính toán Camera thuần theo shotProgress + gói camera + seeded PRNG (classic giữ nguyên 100% v3.1)
  const { camX, camY, camScale, camRotation } = computeCameraTransform({
    camera: state.camera,
    cameraPackId: resolvedShot?.cameraPackId,
    shotProgress: state.shotProgress,
    shotLocalTimeMs: state.shotLocalTimeMs,
    seed: options.seed,
    shotId: state.shot.id,
  });

  world.pivot.set(STAGE_W / 2, STAGE_H / 2);
  world.position.set(STAGE_W / 2 + camX, STAGE_H / 2 + camY);
  world.scale.set(camScale);
  if (camRotation !== 0) {
    world.rotation = camRotation;
  }

  const effectiveTransition = resolvedShot?.effectiveTransition ?? state.transition;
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
    // Bóng đổ cắt giấy tinh tế đặt ngay dưới chân nhân vật cho phong cách paper-cut (classic bỏ qua 100%)
    const paperShadows = new Graphics();
    for (const chState of state.characters) {
      const trChar = computeCharacterTransform(
        chState.placement,
        chState.pose,
        state.shotLocalTimeMs,
        state.timelineShot.durationMs,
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
    // Khung giấy cắt mảnh bao viền toàn cảnh tạo chiều sâu hộp giấy thủ công
    const paperFrame = new Graphics();
    const rim = drawStyleCtx.paperRimWidth;
    paperFrame
      .rect(rim / 2, rim / 2, STAGE_W - rim, STAGE_H - rim)
      .stroke({ width: rim, color: drawStyleCtx.paperRimColor, alpha: 0.72 });
    world.addChild(paperFrame);
  }

  if (activeLook?.manifest.id === 'painted-depth') {
    // Tầng 3 (2.5D): Tách parallax nhiều lớp theo chuyển động máy quay + sàn phối cảnh + bụi sáng đèn ấm
    bgLayer.x = -camX * 0.45;
    bgLayer.y = -camY * 0.35;
    midPropsLayer.x = -camX * 0.18;
    fgPropsLayer.x = camX * 0.22;
    fgPropsLayer.y = camY * 0.15;

    const { floorAndHaze, lightMotes } = buildPaintedDepthStageLayers({
      stageWidth: STAGE_W,
      stageHeight: STAGE_H,
      timeMs: state.timeMs,
      seed: options.seed,
      shotId: state.shot.id,
    });
    floorAndHaze.x = -camX * 0.25;
    world.addChildAt(floorAndHaze, Math.min(1, world.children.length));
    world.addChild(lightMotes);
  }

  // Lớp 4.2: Hiệu ứng thời tiết & môi trường tất định theo cảnh (mặc định 'none' -> bỏ qua 100%)
  const activeWeather = resolvedShot?.weather ?? state.shot.weather ?? 'none';
  if (activeWeather !== 'none') {
    const weatherLayer = buildWeatherFxLayer({
      weather: activeWeather,
      stageWidth: STAGE_W,
      stageHeight: STAGE_H,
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

  // Lớp 4.5: Đồ họa giải thích nguyên lý (biểu đồ, sơ đồ luồng, bộ đếm, so sánh) trong vùng an toàn
  const hasCharacters = state.characters.length > 0;
  const hasExplainer = Boolean(state.shot.explainer);
  if (state.shot.explainer) {
    const explainerNode = buildExplainerGraphic({
      block: state.shot.explainer,
      shotLocalTimeMs: state.shotLocalTimeMs,
      shotDurationMs: state.timelineShot.durationMs,
      hasCharacters,
      theme: activeLook?.explainerTheme,
    });
    stage.addChild(explainerNode);
  }

  // Lớp 5: Speech Bubbles (cố định trong khung nhìn an toàn; tôn trọng cờ showSpeechBubble theo cảnh)
  const shouldShowBubble =
    resolvedShot !== undefined
      ? resolvedShot.showSpeechBubble
      : (state.shot.showSpeechBubble ?? true);
  if (state.activeLine && shouldShowBubble) {
    const bubble = buildSpeechBubble({
      speakerName: activeSpeakerName || state.activeLine.speaker,
      text: state.activeLine.text,
      speakerX: activeSpeakerX,
      lineLocalTimeMs: state.lineLocalTimeMs,
      lineDurationMs: state.activeLine.durationMs,
      hasCharacters,
      hasExplainer,
    });
    if (bubble.overflow) overflowCount += 1;
    stage.addChild(bubble.container);
  }

  // Lớp 6: Captions (Phụ đề nhúng tiếng Việt + Karaoke từng từ)
  if (options.captionsEnabled && state.activeLine) {
    const cap = buildCaptionLayer(
      state.activeLine.text,
      options.captionStyle,
      state.activeLine.words,
      state.timeMs,
    );
    if (cap.overflow) overflowCount += 1;
    stage.addChild(cap.container);
  }

  // Lớp 6.5: Chuyển cảnh (bao gồm 3 chuyển cảnh liên-look: paper-wipe, color-flash, whip-pan + wipe; cut/fade/slide giữ nguyên v3.1)
  const transitionResult = applyTransitionEffect(stage, world, {
    transition: effectiveTransition,
    shotIndex: state.timelineShot.index,
    shotLocalTimeMs: state.shotLocalTimeMs,
    legacyTransitionProgress: state.transitionProgress,
    stageWidth: STAGE_W,
    stageHeight: STAGE_H,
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
      .roundRect(42, SAFE_TOP + 24, 152, 54, 12)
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
    codeText.y = SAFE_TOP + 34;
    hud.addChild(pill, codeText);
    stage.addChild(hud);
  }

  if (options.showSafeArea) {
    const guides = new Graphics();
    // Vùng 12% đỉnh & 20% đáy thường bị UI TikTok/Reels che
    guides.rect(0, 0, STAGE_W, SAFE_TOP).fill({ color: 0xef4444, alpha: 0.18 });
    guides.rect(0, SAFE_BOTTOM, STAGE_W, STAGE_H - SAFE_BOTTOM).fill({ color: 0xef4444, alpha: 0.18 });
    guides
      .rect(48, SAFE_TOP, STAGE_W - 96, SAFE_BOTTOM - SAFE_TOP)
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
