import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { buildCharacterView, updateCharacterView } from '../character/rig';
import { createPrng, hashStringToSeed } from '../shared/prng';
import type { CaptionStyleSchema } from '../shared/schemas';
import type { ResolvedSceneState } from '../shared/timeline';
import type { z } from 'zod';
import { buildBackgroundLayer } from './backgrounds';
import { buildExplainerGraphic } from './explainer';
import { buildPropView } from './props';
import type { ShotPropPlacement } from '../shared/schemas';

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

/** Tính vị trí/góc xoay/tỉ lệ tất định cho từng đạo cụ chuyển động thuần theo shotLocalTimeMs */
function applyPropMotion(
  pv: Container,
  prop: ShotPropPlacement,
  shotLocalTimeMs: number,
  shotDurationMs: number,
): void {
  const startAt = prop.startAtMs ?? 0;
  const elapsedMs = Math.max(0, shotLocalTimeMs - startAt);
  const tSec = elapsedMs / 1000;
  const baseScale = prop.scale ?? 1;

  let x = prop.x;
  let y = prop.y;
  let scale = baseScale;
  let rotation = 0;

  switch (prop.motion) {
    case 'float':
      y = prop.y + Math.sin(tSec * 2.6) * 18;
      rotation = Math.sin(tSec * 1.3) * 0.04;
      break;
    case 'spin':
      rotation = tSec * 1.85;
      break;
    case 'bounce':
      y = prop.y - Math.abs(Math.sin(tSec * 3.8)) * 32;
      break;
    case 'pulse':
      scale = baseScale * (1 + Math.sin(tSec * 4.2) * 0.1);
      break;
    case 'move-to': {
      const targetX = prop.toX ?? prop.x;
      const targetY = prop.toY ?? prop.y;
      const moveDuration = prop.durationMs ?? Math.max(900, shotDurationMs - startAt - 450);
      const progress = moveDuration > 0 ? Math.min(1, elapsedMs / moveDuration) : 1;
      const eased = easeInOutCubic(progress);
      x = prop.x + (targetX - prop.x) * eased;
      y = prop.y + (targetY - prop.y) * eased;
      break;
    }
    case 'none':
    default:
      break;
  }

  pv.x = x;
  pv.y = y;
  pv.scale.set(scale);
  pv.rotation = rotation;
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

/** Vẽ phụ đề tiếng Việt nằm chắc chắn bên trên vùng an toàn 20% đáy */
function buildCaptionLayer(
  text: string,
  stylePreset: z.infer<typeof CaptionStyleSchema>,
): { container: Container; overflow: boolean } {
  const container = new Container();
  const maxW = 920;

  let fontSize = 42;
  let capText: Text | null = null;
  let overflow = false;

  while (fontSize >= 28) {
    const textStyle = new TextStyle({
      fontFamily: 'Be Vietnam Pro, Plus Jakarta Sans, sans-serif',
      fontSize,
      fontWeight: '800',
      fill: stylePreset === 'bold-outline' ? 0xfef08a : 0xffffff,
      stroke: stylePreset === 'bold-outline' ? { color: 0x0f172a, width: 9, join: 'round' } : undefined,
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

  if (stylePreset !== 'bold-outline') {
    const bg = new Graphics();
    bg.roundRect(centerX - boxW / 2, boxY, boxW, boxH, stylePreset === 'classic-box' ? 18 : 8).fill({
      color: 0x0b0e14,
      alpha: stylePreset === 'classic-box' ? 0.84 : 0.68,
    });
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
  // Dọn sạch cây hiển thị cũ trước khi dựng khung mới (không tích lũy trạng thái theo tick)
  const oldChildren = stage.removeChildren();
  for (const child of oldChildren) {
    child.destroy({ children: true });
  }

  let overflowCount = 0;

  // Container thế giới chịu tác động của Camera & Transition
  const world = new Container();
  stage.addChild(world);

  // Lớp 1: Background
  const bgLayer = buildBackgroundLayer(state.shot.backgroundId);
  world.addChild(bgLayer);

  // Lớp 2: Mid Props (có hỗ trợ chuyển động tất định: float, spin, bounce, pulse, move-to)
  const midPropsLayer = new Container();
  const fgPropsLayer = new Container();
  for (const prop of state.shot.props) {
    const pv = buildPropView(prop.propId);
    applyPropMotion(pv, prop, state.shotLocalTimeMs, state.timelineShot.durationMs);
    if (prop.layer === 'foreground') {
      fgPropsLayer.addChild(pv);
    } else {
      midPropsLayer.addChild(pv);
    }
  }
  world.addChild(midPropsLayer);

  // Lớp 3: Characters (có thể rỗng khi là cảnh thuần minh họa nguyên lý)
  const charsLayer = new Container();
  let activeSpeakerX = STAGE_W / 2;
  let activeSpeakerName = state.activeSpeakerName;

  for (const chState of state.characters) {
    const rig = buildCharacterView(chState.character);
    const x = SLOT_X[chState.slot];
    rig.root.x = x;
    rig.root.y = CHAR_GROUND_Y;
    updateCharacterView(rig, {
      pose: chState.pose,
      emotion: chState.emotion,
      mouthShape: chState.mouthShape,
      timeMs: state.timeMs,
      isSpeaking: chState.isSpeaking,
      facing: chState.facing,
    });
    charsLayer.addChild(rig.root);

    if (chState.isSpeaking) {
      activeSpeakerX = x;
      activeSpeakerName = chState.character.name;
    }
  }
  world.addChild(charsLayer);

  // Lớp 4: Foreground Props
  world.addChild(fgPropsLayer);

  // Tính toán Camera thuần theo shotProgress + seeded PRNG cho shake
  const p = state.shotProgress;
  let camScale = 1;
  let camX = 0;
  let camY = 0;

  switch (state.camera) {
    case 'zoom-in':
      camScale = 1 + 0.08 * p;
      break;
    case 'zoom-out':
      camScale = 1.08 - 0.08 * p;
      break;
    case 'pan-left':
      camScale = 1.06;
      camX = 28 - 56 * p;
      break;
    case 'pan-right':
      camScale = 1.06;
      camX = -28 + 56 * p;
      break;
    case 'shake': {
      camScale = 1.04;
      const bucket = Math.floor(state.shotLocalTimeMs / 45);
      const shakeRng = createPrng(hashStringToSeed(`${options.seed}:${state.shot.id}:${bucket}`));
      const damp = Math.max(0.25, 1 - p * 0.7);
      camX = shakeRng.range(-10, 10) * damp;
      camY = shakeRng.range(-8, 8) * damp;
      break;
    }
    default:
      break;
  }

  world.pivot.set(STAGE_W / 2, STAGE_H / 2);
  world.position.set(STAGE_W / 2 + camX, STAGE_H / 2 + camY);
  world.scale.set(camScale);

  // Chuyển cảnh (Transition) nằm ở 350ms đầu cảnh
  let alpha = 1;
  const tr = easeOutCubic(state.transitionProgress);
  if (state.transition === 'fade') {
    alpha = tr;
    world.alpha = alpha;
  } else if (state.transition === 'slide') {
    world.x += (1 - tr) * 180;
    alpha = 0.35 + 0.65 * tr;
    world.alpha = alpha;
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
    });
    stage.addChild(explainerNode);
  }

  // Lớp 5: Speech Bubbles (cố định trong khung nhìn an toàn)
  if (state.activeLine) {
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

  // Lớp 6: Captions (Phụ đề nhúng tiếng Việt)
  if (options.captionsEnabled && state.activeLine) {
    const cap = buildCaptionLayer(state.activeLine.text, options.captionStyle);
    if (cap.overflow) overflowCount += 1;
    stage.addChild(cap.container);
  }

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
