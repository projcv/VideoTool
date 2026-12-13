import { createPrng } from '../shared/prng';
import {
  AccessorySchema,
  AgeGroupSchema,
  CharacterSchema,
  HairStyleSchema,
  type Character,
  type Pose,
} from '../shared/schemas';

export interface PoseData {
  torsoY: number;
  torsoRot: number;
  headRot: number;
  leftArmRot: number;
  rightArmRot: number;
  leftForearmRot: number;
  rightForearmRot: number;
  leftLegRot: number;
  rightLegRot: number;
}

// 8 tư thế chuẩn khai báo dạng dữ liệu thuần để nội suy mượt
export const POSES: Record<Pose, PoseData> = {
  idle: {
    torsoY: 0,
    torsoRot: 0,
    headRot: 0,
    leftArmRot: 0.18,
    rightArmRot: -0.18,
    leftForearmRot: -0.15,
    rightForearmRot: 0.15,
    leftLegRot: 0.04,
    rightLegRot: -0.04,
  },
  talk: {
    torsoY: -4,
    torsoRot: 0.03,
    headRot: -0.04,
    leftArmRot: 0.55,
    rightArmRot: -0.72,
    leftForearmRot: -0.75,
    rightForearmRot: 0.85,
    leftLegRot: 0.06,
    rightLegRot: -0.05,
  },
  point: {
    torsoY: -5,
    torsoRot: 0.05,
    headRot: -0.03,
    leftArmRot: 0.25,
    rightArmRot: -1.35,
    leftForearmRot: -0.3,
    rightForearmRot: 0.15,
    leftLegRot: 0.08,
    rightLegRot: -0.08,
  },
  shrug: {
    torsoY: 6,
    torsoRot: 0,
    headRot: 0.11,
    leftArmRot: 1.05,
    rightArmRot: -1.05,
    leftForearmRot: -1.35,
    rightForearmRot: 1.35,
    leftLegRot: 0.07,
    rightLegRot: -0.07,
  },
  'walk-1': {
    torsoY: -8,
    torsoRot: 0.06,
    headRot: -0.03,
    leftArmRot: -0.42,
    rightArmRot: 0.45,
    leftForearmRot: -0.25,
    rightForearmRot: -0.35,
    leftLegRot: 0.38,
    rightLegRot: -0.36,
  },
  'walk-2': {
    torsoY: -8,
    torsoRot: 0.06,
    headRot: 0.02,
    leftArmRot: 0.45,
    rightArmRot: -0.42,
    leftForearmRot: -0.35,
    rightForearmRot: -0.25,
    leftLegRot: -0.36,
    rightLegRot: 0.38,
  },
  sit: {
    torsoY: 42,
    torsoRot: -0.04,
    headRot: 0.04,
    leftArmRot: 0.35,
    rightArmRot: -0.35,
    leftForearmRot: -0.8,
    rightForearmRot: 0.8,
    leftLegRot: -0.85,
    rightLegRot: -0.78,
  },
  think: {
    torsoY: 2,
    torsoRot: -0.03,
    headRot: -0.1,
    leftArmRot: 0.45,
    rightArmRot: -0.95,
    leftForearmRot: -1.1,
    rightForearmRot: 1.45,
    leftLegRot: 0.03,
    rightLegRot: -0.06,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Nội suy tuyến tính giữa hai tư thế ở hệ số t ∈ [0, 1] */
export function interpolatePose(poseA: PoseData, poseB: PoseData, t: number): PoseData {
  const k = Math.max(0, Math.min(1, t));
  return {
    torsoY: lerp(poseA.torsoY, poseB.torsoY, k),
    torsoRot: lerp(poseA.torsoRot, poseB.torsoRot, k),
    headRot: lerp(poseA.headRot, poseB.headRot, k),
    leftArmRot: lerp(poseA.leftArmRot, poseB.leftArmRot, k),
    rightArmRot: lerp(poseA.rightArmRot, poseB.rightArmRot, k),
    leftForearmRot: lerp(poseA.leftForearmRot, poseB.leftForearmRot, k),
    rightForearmRot: lerp(poseA.rightForearmRot, poseB.rightForearmRot, k),
    leftLegRot: lerp(poseA.leftLegRot, poseB.leftLegRot, k),
    rightLegRot: lerp(poseA.rightLegRot, poseB.rightLegRot, k),
  };
}

export interface IdleMotionState {
  breatheY: number;
  isBlinking: boolean;
  talkGestureWave: number;
}

/** Hoạt ảnh nghỉ (thở, chớp mắt, nhịp tay) hoàn toàn tất định theo seed và timeMs */
export function computeDeterministicIdle(seed: number, timeMs: number): IdleMotionState {
  const safeMs = Math.max(0, timeMs);
  const rng = createPrng(seed ^ 0x517cc1b7);
  const phaseOffset = rng.range(0, Math.PI * 2);
  const blinkCycleMs = rng.int(2600, 4200);
  const blinkOffsetMs = rng.int(0, blinkCycleMs - 1);

  // Chu kỳ thở nhẹ ~3.2 giây
  const breatheY = Math.sin((safeMs / 3200) * Math.PI * 2 + phaseOffset) * 3.2;

  // Chớp mắt kéo dài 130ms theo lịch cố định của hạt giống
  const cyclePos = (safeMs + blinkOffsetMs) % blinkCycleMs;
  const isBlinking = cyclePos < 130;

  // Dao động tay nhẹ khi nói
  const talkGestureWave = Math.sin((safeMs / 460) * Math.PI * 2 + phaseOffset) * 0.14;

  return { breatheY, isBlinking, talkGestureWave };
}

const SKIN_TONES = ['#F7D7BE', '#F3C6A5', '#E8B18B', '#D99E76', '#FBE2CC'] as const;
const HAIR_COLORS = ['#18181B', '#27272A', '#3B2314', '#4A2E1B', '#1E293B', '#523426'] as const;
const SHIRT_COLORS = ['#2563EB', '#E11D48', '#059669', '#D97706', '#7C3AED', '#0284C7', '#EA580C', '#0F766E'] as const;
const PANTS_COLORS = ['#1E293B', '#334155', '#3F3F46', '#1F2937', '#292524'] as const;
const SHOES_COLORS = ['#111827', '#334155', '#78350F', '#1E3A8A'] as const;
const ACCENT_COLORS = ['#F59E0B', '#38BDF8', '#FB7185', '#34D399', '#A78BFA'] as const;

/** Sinh nhân vật hợp lệ theo CharacterSchema hoàn toàn tất định từ tham số + seed */
export function generateCharacter(
  params: { id: string; name: string; voiceId?: string },
  seed: number,
): Character {
  const rng = createPrng(seed);
  return CharacterSchema.parse({
    id: params.id,
    name: params.name,
    seed: Math.max(1, Math.floor(Math.abs(seed))),
    ageGroup: rng.pick(AgeGroupSchema.options),
    voiceId: params.voiceId ?? 'default',
    parts: {
      hairStyle: rng.pick(HairStyleSchema.options),
      accessory: rng.pick(AccessorySchema.options),
    },
    palette: {
      skin: rng.pick(SKIN_TONES),
      hair: rng.pick(HAIR_COLORS),
      shirt: rng.pick(SHIRT_COLORS),
      pants: rng.pick(PANTS_COLORS),
      shoes: rng.pick(SHOES_COLORS),
      accent: rng.pick(ACCENT_COLORS),
    },
    proportions: {
      heightScale: Number(rng.range(0.92, 1.08).toFixed(2)),
      headScale: Number(rng.range(0.94, 1.08).toFixed(2)),
      shoulderScale: Number(rng.range(0.92, 1.08).toFixed(2)),
    },
  });
}
