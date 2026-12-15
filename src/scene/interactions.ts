import type { Graphics } from 'pixi.js';
import type {
  CharacterInteraction,
  Emotion,
  Pose,
  ShotCharacterPlacement,
} from '../shared/schemas';

export interface WaterSkipImpact {
  x: number;
  y: number;
  ageSec: number;
  strength: number;
}

export interface WaterSkipState {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  visible: boolean;
  alpha: number;
  impacts: WaterSkipImpact[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number): number {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
}

/**
 * Mô phỏng vật lý 100% tất định cho viên đá (hoặc vật thể) lia nảy nhiều nhịp trên mặt nước.
 * Trả về tọa độ, tỷ lệ phối cảnh, góc xoay và danh sách tất cả điểm chạm mặt nước (để vẽ vòng sóng & tia nước bắn).
 */
export function computeWaterSkipState(params: {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsedSec: number;
  flightDurationSec?: number;
  bounceCount?: number;
  baseScale?: number;
}): WaterSkipState {
  const {
    startX,
    startY,
    targetX,
    targetY,
    elapsedSec,
    flightDurationSec = 1.65,
    bounceCount = 4,
    baseScale = 0.62,
  } = params;

  const bounces = Math.max(2, Math.min(7, Math.round(bounceCount)));
  const totalDur = Math.max(0.5, flightDurationSec);
  const safeT = Math.max(0, elapsedSec);

  // Chia tổng thời gian bay thành (bounces + 1) đoạn giảm dần hình học (càng nảy sau càng nhanh & thấp hơn)
  const segWeights: number[] = [1.22];
  for (let i = 1; i <= bounces; i += 1) {
    segWeights.push(Math.pow(0.76, i));
  }
  const sumW = segWeights.reduce((acc, w) => acc + w, 0);
  const segTimes: number[] = [0];
  let accT = 0;
  for (const w of segWeights) {
    accT += (w / sumW) * totalDur;
    segTimes.push(accT);
  }

  // Vị trí mặt nước của từng điểm chạm (nhích dần về targetX, targetY theo đường thẳng phối cảnh)
  const impactPts: Array<{ x: number; y: number; timeSec: number; strength: number }> = [];
  const firstTouchFrac = 0.32;
  for (let i = 0; i < bounces; i += 1) {
    const frac =
      bounces === 1
        ? 0.72
        : firstTouchFrac + ((1 - firstTouchFrac) * i) / (bounces - 0.15);
    const ix = startX + (targetX - startX) * frac;
    // Đường mặt nước hơi cong nhẹ về phía chân trời
    const waterY = startY + 95 + (targetY - (startY + 95)) * Math.pow(frac, 0.88);
    impactPts.push({
      x: ix,
      y: waterY,
      timeSec: segTimes[i + 1]!,
      strength: Math.max(0.32, Math.pow(0.8, i)),
    });
  }
  // Điểm chìm cuối cùng
  const finalSinkPt = {
    x: targetX,
    y: targetY,
    timeSec: totalDur,
    strength: 0.36,
  };

  // Thu thập toàn bộ vòng sóng nước đang hoạt động tại thời điểm safeT
  const impacts: WaterSkipImpact[] = [];
  for (const pt of [...impactPts, finalSinkPt]) {
    const age = safeT - pt.timeSec;
    if (age >= 0 && age <= 1.15) {
      impacts.push({ x: pt.x, y: pt.y, ageSec: age, strength: pt.strength });
    }
  }

  // Nếu viên đá đã chìm hẳn xuống nước
  if (safeT >= totalDur) {
    const sinkAge = safeT - totalDur;
    const stillVisible = sinkAge < 0.18;
    return {
      x: targetX,
      y: targetY + sinkAge * 36,
      scale: baseScale * 0.56,
      rotation: safeT * 12,
      visible: stillVisible,
      alpha: stillVisible ? Math.max(0, 1 - sinkAge / 0.18) : 0,
      impacts,
    };
  }

  // Tìm đoạn quỹ đạo hiện tại
  let segIdx = 0;
  for (let i = 0; i < segWeights.length; i += 1) {
    if (safeT >= segTimes[i]! && safeT <= segTimes[i + 1]!) {
      segIdx = i;
      break;
    }
  }

  const segStart = segTimes[segIdx]!;
  const segEnd = segTimes[segIdx + 1]!;
  const u = clamp01((safeT - segStart) / Math.max(0.001, segEnd - segStart));

  const pA =
    segIdx === 0
      ? { x: startX, y: startY }
      : { x: impactPts[segIdx - 1]!.x, y: impactPts[segIdx - 1]!.y };
  const pB =
    segIdx < impactPts.length
      ? { x: impactPts[segIdx]!.x, y: impactPts[segIdx]!.y }
      : { x: finalSinkPt.x, y: finalSinkPt.y };

  // Chiều cao vòng cung giảm dần sau mỗi cú nảy trên mặt nước
  const peakHeight = segIdx === 0 ? 36 : Math.max(16, 86 * Math.pow(0.64, segIdx - 1));
  const arcOffset = Math.sin(u * Math.PI) * peakHeight;

  const x = pA.x + (pB.x - pA.x) * u;
  const y = pA.y + (pB.y - pA.y) * u - arcOffset;

  // Thu nhỏ dần theo chiều sâu phối cảnh khi bay ra xa mặt hồ
  const overallProgress = clamp01(safeT / totalDur);
  const scale = baseScale * (1 - overallProgress * 0.44);
  const dirSign = targetX >= startX ? 1 : -1;
  const rotation = safeT * 14 * dirSign;

  return {
    x,
    y,
    scale,
    rotation,
    visible: true,
    alpha: 1,
    impacts,
  };
}

/** Vẽ các vòng sóng đồng tâm & tia nước bắn tung tóe tại mỗi nhịp đá chạm mặt hồ */
export function drawWaterSkipEffects(fx: Graphics, impacts: readonly WaterSkipImpact[]): void {
  for (const imp of impacts) {
    const life = clamp01(imp.ageSec / 1.15);
    const fade = Math.pow(1 - life, 1.35);

    // 2 vòng sóng nước elip phối cảnh lan rộng dần
    const r1 = (16 + imp.ageSec * 124) * imp.strength;
    fx.ellipse(imp.x, imp.y, r1, r1 * 0.28).stroke({
      width: Math.max(1.5, 4.2 * imp.strength * fade),
      color: 0xe0f2fe,
      alpha: 0.88 * fade,
    });

    if (imp.ageSec > 0.09) {
      const life2 = clamp01((imp.ageSec - 0.09) / 0.95);
      const fade2 = Math.pow(1 - life2, 1.4);
      const r2 = (10 + (imp.ageSec - 0.09) * 86) * imp.strength;
      fx.ellipse(imp.x, imp.y, r2, r2 * 0.26).stroke({
        width: Math.max(1.2, 3 * imp.strength * fade2),
        color: 0x7dd3fc,
        alpha: 0.72 * fade2,
      });
    }

    // Chùm tia nước trắng bắn hình quạt trong 0.36 giây đầu khi viên đá chạm mặt hồ
    if (imp.ageSec < 0.36) {
      const spT = imp.ageSec / 0.36;
      const spFade = 1 - spT;
      const droplets = [-0.95, -0.45, 0, 0.45, 0.95];
      for (let d = 0; d < droplets.length; d += 1) {
        const ang = droplets[d]!;
        const spreadX = ang * (18 + spT * 42) * imp.strength;
        const height = (28 + (d % 2 === 0 ? 12 : 4)) * imp.strength;
        const dy = -Math.sin(spT * Math.PI) * height;
        const radius = Math.max(1.8, (5.2 - spT * 2.8) * imp.strength);
        fx.circle(imp.x + spreadX, imp.y + dy, radius).fill({
          color: d % 2 === 0 ? 0xffffff : 0xbae6fd,
          alpha: 0.92 * spFade,
        });
      }
    }
  }
}

/** Vẽ đám bụi / hiệu ứng tiếp đất nhỏ khi ném vật thể theo quỹ đạo parabol */
export function drawLandingPuff(
  fx: Graphics,
  x: number,
  y: number,
  ageSec: number,
  color = 0xe2e8f0,
): void {
  if (ageSec < 0 || ageSec > 0.45) return;
  const t = ageSec / 0.45;
  const fade = Math.pow(1 - t, 1.4);
  for (let i = -2; i <= 2; i += 1) {
    const px = x + i * (12 + t * 24);
    const py = y - Math.sin(t * Math.PI) * (14 + (2 - Math.abs(i)) * 5);
    fx.circle(px, py, (7 + t * 9) * (1 - Math.abs(i) * 0.14)).fill({
      color,
      alpha: 0.52 * fade,
    });
  }
}

/** Vẽ dây câu uốn cong từ đầu cần câu xuống mặt nước + phao nổi đỏ trắng + vòng gợn sóng */
export function drawFishingLineAndBobber(
  fx: Graphics,
  handX: number,
  handY: number,
  facing: 'left' | 'right',
  targetX: number,
  targetY: number,
  timeSec: number,
  castProgress: number,
): void {
  const dir = facing === 'left' ? -1 : 1;
  // Đầu cần câu vươn lên và ra trước bàn tay
  const tipX = handX + dir * 74;
  const tipY = handY - 78 + Math.sin(timeSec * 3.2) * 5;

  const p = smoothstep(castProgress);
  const bobX = tipX + (targetX - tipX) * p;
  const bobY =
    tipY +
    (targetY - tipY) * p -
    Math.sin(p * Math.PI) * 95 +
    (p > 0.92 ? Math.sin(timeSec * 4.4) * 5 : 0);

  // Dây cước mảnh cong nhẹ tự nhiên
  const midX = (tipX + bobX) * 0.5;
  const midY = Math.max(tipY, bobY) - (p > 0.9 ? 22 : 68);
  fx.moveTo(tipX, tipY)
    .quadraticCurveTo(midX, midY, bobX, bobY)
    .stroke({ width: 2.2, color: 0xe2e8f0, alpha: 0.85 });

  // Phao câu tròn 2 màu đỏ - trắng
  fx.circle(bobX, bobY, 8).fill({ color: 0xef4444 }).stroke({ width: 2, color: 0x1e293b });
  fx.circle(bobX, bobY + 4, 5).fill({ color: 0xf8fafc });

  // Vòng sóng nước gợn nhẹ quanh phao sau khi chạm mặt nước
  if (p >= 0.92) {
    const wave = (timeSec * 0.9) % 1;
    const rx = 12 + wave * 42;
    fx.ellipse(bobX, targetY + 4, rx, rx * 0.28).stroke({
      width: 2.4 * (1 - wave),
      color: 0xbae6fd,
      alpha: 0.72 * (1 - wave),
    });
  }
}

/** Vẽ làn khói ấm bốc nhẹ từ ly đồ uống khi nhân vật nhấp môi */
export function drawSipSteam(fx: Graphics, handX: number, handY: number, timeSec: number): void {
  for (let i = 0; i < 2; i += 1) {
    const phase = (timeSec * 0.8 + i * 0.5) % 1;
    const sx = handX + (i === 0 ? -8 : 8) + Math.sin(timeSec * 3.5 + i * 2) * 5;
    const sy = handY - 26 - phase * 38;
    fx.moveTo(sx, sy)
      .quadraticCurveTo(sx + 6, sy - 10, sx - 2, sy - 20)
      .stroke({ width: 2.8, color: 0xf8fafc, alpha: (1 - phase) * 0.55, cap: 'round' });
  }
}

export interface CharacterInteractionResolution {
  pose: Pose;
  prevPose?: Pose;
  poseBlend?: number;
  emotion: Emotion;
  /** Vật thể hiện đang nằm trong tay nhân vật (tự biến mất khi đã ném/thả) */
  heldPropId?: string;
  heldHand: 'right' | 'left';
  heldPropScale: number;
  heldPropOffsetX: number;
  heldPropOffsetY: number;
  heldPropRotation: number;
  /** Vật thể nằm trên mặt đất chờ cúi nhặt (trước khoảnh khắc bàn tay chạm vào) */
  groundPickupProp?: {
    propId: string;
    offsetX: number;
    offsetY: number;
    scale: number;
  };
  /** Vật thể đã rời tay nhân vật (đang lia trên mặt hồ hoặc bay parabol) */
  releasedProp?: {
    propId: string;
    mode: 'skip-water' | 'throw-arc';
    elapsedSec: number;
    flightDurationSec: number;
    targetX: number;
    targetY: number;
    bounceCount: number;
    scale: number;
  };
  /** Dây câu + phao nổi cho tương tác fish-cast */
  fishingLine?: {
    targetX: number;
    targetY: number;
    castProgress: number;
  };
  /** Khói ấm bốc lên cho tương tác drink-sip */
  sipSteam?: boolean;
}

/**
 * Giải mã trạng thái tương tác nhân vật với bối cảnh & vật thể 100% tất định theo shotLocalTimeMs.
 * Bao phủ đầy đủ 7 tương tác: skip-stone, throw-prop, pick-up-prop, drink-sip, read-book, wave-greet, fish-cast,
 * cũng như chế độ cầm vật thể tĩnh (heldPropId).
 */
export function resolveCharacterInteractionState(params: {
  placement: ShotCharacterPlacement;
  basePose: Pose;
  baseEmotion: Emotion;
  shotLocalTimeMs: number;
  shotDurationMs: number;
  charX: number;
  charY: number;
  facing: 'left' | 'right';
}): CharacterInteractionResolution {
  const { placement, basePose, baseEmotion, shotLocalTimeMs, shotDurationMs, charX, charY, facing } =
    params;

  const interaction: CharacterInteraction = placement.interaction ?? 'none';
  const heldHand = placement.heldHand ?? 'right';
  const dir = facing === 'left' ? -1 : 1;

  // Trường hợp không có tương tác động — chỉ kiểm tra xem nhân vật có đang cầm đạo cụ tĩnh không
  if (interaction === 'none') {
    const staticProp = placement.heldPropId;
    return {
      pose: staticProp && basePose === 'idle' ? 'hold' : basePose,
      emotion: baseEmotion,
      heldPropId: staticProp,
      heldHand,
      heldPropScale: staticProp === 'skipping-stone' ? 0.56 : 0.48,
      heldPropOffsetX: 6,
      heldPropOffsetY: -4,
      heldPropRotation: 0,
    };
  }

  const startAt = placement.interactionAtMs ?? Math.round(Math.min(350, shotDurationMs * 0.08));
  const elapsedMs = shotLocalTimeMs - startAt;
  const defaultTargetX =
    placement.interactionTargetX ?? Math.max(120, Math.min(960, charX + dir * 480));
  const defaultTargetY =
    placement.interactionTargetY ?? Math.max(920, Math.min(1440, charY - 125));

  switch (interaction) {
    case 'skip-stone': {
      const propId = placement.heldPropId ?? 'skipping-stone';
      const crouchEnd = 520;
      const grabAt = 300;
      const windupEnd = 980;
      const releaseAt = 1140;
      const followThroughEnd = 1620;
      const flightDurationSec = Math.max(1.25, Math.min(2.1, (shotDurationMs - startAt - releaseAt) / 1000 || 1.65));

      if (elapsedMs < 0) {
        return {
          pose: basePose,
          emotion: baseEmotion,
          heldHand,
          heldPropScale: 0.58,
          heldPropOffsetX: 4,
          heldPropOffsetY: 0,
          heldPropRotation: 0,
          groundPickupProp: { propId, offsetX: dir * 68, offsetY: -12, scale: 0.56 },
        };
      }

      if (elapsedMs < crouchEnd) {
        const blend = clamp01(elapsedMs / 240);
        const picked = elapsedMs >= grabAt;
        return {
          pose: 'crouch-pickup',
          prevPose: basePose,
          poseBlend: blend,
          emotion: baseEmotion,
          heldPropId: picked ? propId : undefined,
          heldHand,
          heldPropScale: 0.58,
          heldPropOffsetX: 4,
          heldPropOffsetY: 2,
          heldPropRotation: 0.15,
          groundPickupProp: picked
            ? undefined
            : { propId, offsetX: dir * 68, offsetY: -12, scale: 0.56 },
        };
      }

      if (elapsedMs < windupEnd) {
        const blend = clamp01((elapsedMs - crouchEnd) / 260);
        return {
          pose: 'throw-windup',
          prevPose: 'crouch-pickup',
          poseBlend: blend,
          emotion: 'thinking',
          heldPropId: propId,
          heldHand,
          heldPropScale: 0.58,
          heldPropOffsetX: 4,
          heldPropOffsetY: 0,
          heldPropRotation: -0.25,
        };
      }

      if (elapsedMs < followThroughEnd) {
        const blend = clamp01((elapsedMs - windupEnd) / 170);
        const released = elapsedMs >= releaseAt;
        return {
          pose: 'throw',
          prevPose: 'throw-windup',
          poseBlend: blend,
          emotion: released ? 'happy' : baseEmotion,
          heldPropId: released ? undefined : propId,
          heldHand,
          heldPropScale: 0.58,
          heldPropOffsetX: 6,
          heldPropOffsetY: 0,
          heldPropRotation: 0.2,
          releasedProp: released
            ? {
                propId,
                mode: 'skip-water',
                elapsedSec: (elapsedMs - releaseAt) / 1000,
                flightDurationSec,
                targetX: defaultTargetX,
                targetY: defaultTargetY,
                bounceCount: 4,
                scale: 0.62,
              }
            : undefined,
        };
      }

      // Ăn mừng nhìn viên đá nảy tanh tách trên mặt hồ!
      const cheerBlend = clamp01((elapsedMs - followThroughEnd) / 260);
      return {
        pose: 'cheer',
        prevPose: 'throw',
        poseBlend: cheerBlend,
        emotion: 'happy',
        heldHand,
        heldPropScale: 0.58,
        heldPropOffsetX: 0,
        heldPropOffsetY: 0,
        heldPropRotation: 0,
        releasedProp: {
          propId,
          mode: 'skip-water',
          elapsedSec: (elapsedMs - releaseAt) / 1000,
          flightDurationSec,
          targetX: defaultTargetX,
          targetY: defaultTargetY,
          bounceCount: 4,
          scale: 0.62,
        },
      };
    }

    case 'throw-prop': {
      const propId = placement.heldPropId ?? 'soccer-ball';
      const windupEnd = 480;
      const releaseAt = 620;
      const followEnd = 1050;
      const flightDurationSec = 1.05;

      if (elapsedMs < 0) {
        return {
          pose: 'hold',
          emotion: baseEmotion,
          heldPropId: propId,
          heldHand,
          heldPropScale: 0.54,
          heldPropOffsetX: 6,
          heldPropOffsetY: -4,
          heldPropRotation: 0,
        };
      }

      if (elapsedMs < windupEnd) {
        return {
          pose: 'throw-windup',
          prevPose: 'hold',
          poseBlend: clamp01(elapsedMs / 240),
          emotion: baseEmotion,
          heldPropId: propId,
          heldHand,
          heldPropScale: 0.54,
          heldPropOffsetX: 4,
          heldPropOffsetY: -2,
          heldPropRotation: -0.3,
        };
      }

      const released = elapsedMs >= releaseAt;
      if (elapsedMs < followEnd) {
        return {
          pose: 'throw',
          prevPose: 'throw-windup',
          poseBlend: clamp01((elapsedMs - windupEnd) / 160),
          emotion: 'happy',
          heldPropId: released ? undefined : propId,
          heldHand,
          heldPropScale: 0.54,
          heldPropOffsetX: 6,
          heldPropOffsetY: 0,
          heldPropRotation: 0.2,
          releasedProp: released
            ? {
                propId,
                mode: 'throw-arc',
                elapsedSec: (elapsedMs - releaseAt) / 1000,
                flightDurationSec,
                targetX: defaultTargetX,
                targetY: placement.interactionTargetY ?? charY - 30,
                bounceCount: 1,
                scale: 0.62,
              }
            : undefined,
        };
      }

      return {
        pose: 'cheer',
        prevPose: 'throw',
        poseBlend: clamp01((elapsedMs - followEnd) / 280),
        emotion: 'happy',
        heldHand,
        heldPropScale: 0.54,
        heldPropOffsetX: 0,
        heldPropOffsetY: 0,
        heldPropRotation: 0,
        releasedProp: {
          propId,
          mode: 'throw-arc',
          elapsedSec: (elapsedMs - releaseAt) / 1000,
          flightDurationSec,
          targetX: defaultTargetX,
          targetY: placement.interactionTargetY ?? charY - 30,
          bounceCount: 1,
          scale: 0.62,
        },
      };
    }

    case 'pick-up-prop': {
      const propId = placement.heldPropId ?? 'skipping-stone';
      const grabAt = 480;
      const standEnd = 880;
      if (elapsedMs < 0) {
        return {
          pose: basePose,
          emotion: baseEmotion,
          heldHand,
          heldPropScale: 0.54,
          heldPropOffsetX: 6,
          heldPropOffsetY: 0,
          heldPropRotation: 0,
          groundPickupProp: { propId, offsetX: dir * 68, offsetY: -12, scale: 0.54 },
        };
      }
      if (elapsedMs < grabAt) {
        return {
          pose: 'crouch-pickup',
          prevPose: basePose,
          poseBlend: clamp01(elapsedMs / 280),
          emotion: baseEmotion,
          heldHand,
          heldPropScale: 0.54,
          heldPropOffsetX: 6,
          heldPropOffsetY: 0,
          heldPropRotation: 0,
          groundPickupProp: { propId, offsetX: dir * 68, offsetY: -12, scale: 0.54 },
        };
      }
      return {
        pose: 'hold',
        prevPose: 'crouch-pickup',
        poseBlend: clamp01((elapsedMs - grabAt) / (standEnd - grabAt)),
        emotion: 'happy',
        heldPropId: propId,
        heldHand,
        heldPropScale: 0.54,
        heldPropOffsetX: 6,
        heldPropOffsetY: -4,
        heldPropRotation: 0,
      };
    }

    case 'drink-sip': {
      const propId = placement.heldPropId ?? 'coffee-cup';
      const cycle = Math.max(0, elapsedMs) / 1000;
      const sipPulse = 0.5 + 0.5 * Math.sin(cycle * 2.1 - Math.PI / 2);
      return {
        pose: 'hold',
        emotion: sipPulse > 0.72 ? 'happy' : baseEmotion,
        heldPropId: propId,
        heldHand,
        heldPropScale: 0.44,
        heldPropOffsetX: 6 - sipPulse * 14,
        heldPropOffsetY: -12 - sipPulse * 22,
        heldPropRotation: -0.22 * sipPulse,
        sipSteam: true,
      };
    }

    case 'read-book': {
      const propId = placement.heldPropId ?? 'open-book';
      return {
        pose: 'hold',
        emotion: baseEmotion === 'neutral' ? 'thinking' : baseEmotion,
        heldPropId: propId,
        heldHand,
        heldPropScale: 0.56,
        heldPropOffsetX: 16,
        heldPropOffsetY: -12,
        heldPropRotation: -0.14,
      };
    }

    case 'wave-greet': {
      const blend = elapsedMs < 0 ? 0 : clamp01(elapsedMs / 240);
      return {
        pose: elapsedMs < 0 ? basePose : 'wave',
        prevPose: basePose,
        poseBlend: blend,
        emotion: elapsedMs < 0 ? baseEmotion : 'happy',
        heldPropId: placement.heldPropId,
        heldHand: heldHand === 'right' ? 'left' : 'right',
        heldPropScale: 0.48,
        heldPropOffsetX: 4,
        heldPropOffsetY: -4,
        heldPropRotation: 0,
      };
    }

    case 'fish-cast': {
      const propId = placement.heldPropId ?? 'fishing-rod';
      const castWindupEnd = 420;
      const castReleaseAt = 540;
      const castFlightMs = 520;
      const targetX = placement.interactionTargetX ?? Math.max(110, Math.min(970, charX + dir * 420));
      const targetY = placement.interactionTargetY ?? Math.max(1080, Math.min(1480, charY - 60));

      if (elapsedMs < castWindupEnd) {
        return {
          pose: 'throw-windup',
          prevPose: 'hold',
          poseBlend: clamp01(Math.max(0, elapsedMs) / 260),
          emotion: baseEmotion,
          heldPropId: propId,
          heldHand,
          heldPropScale: 0.72,
          heldPropOffsetX: 16,
          heldPropOffsetY: -22,
          heldPropRotation: -0.35,
        };
      }

      const castProgress = clamp01((elapsedMs - castReleaseAt) / castFlightMs);
      return {
        pose: 'hold',
        prevPose: 'throw-windup',
        poseBlend: clamp01((elapsedMs - castWindupEnd) / 220),
        emotion: castProgress >= 1 ? 'happy' : baseEmotion,
        heldPropId: propId,
        heldHand,
        heldPropScale: 0.72,
        heldPropOffsetX: 20,
        heldPropOffsetY: -26,
        heldPropRotation: 0.12,
        fishingLine:
          elapsedMs >= castReleaseAt
            ? { targetX, targetY, castProgress }
            : undefined,
      };
    }
  }
}
