import { createPrng } from '../shared/prng';
import {
  AccessorySchema,
  AgeGroupSchema,
  BottomStyleSchema,
  CharacterSchema,
  FacialHairSchema,
  FootwearStyleSchema,
  HairStyleSchema,
  TopStyleSchema,
  type Accessory,
  type AgeGroup,
  type BottomStyle,
  type Character,
  type CharacterStyle,
  type FacialHair,
  type FootwearStyle,
  type Gender,
  type HairStyle,
  type Pose,
  type TopStyle,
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

// 8 tư thế chuẩn khai báo dạng dữ liệu thuần tính theo động học 2D chính xác (trục Y hướng xuống)
// Quy ước PixiJS: góc dương (+) xoay theo chiều kim đồng hồ (về trái -X), góc âm (-) xoay ngược chiều kim đồng hồ (về phải +X)
export const POSES: Record<Pose, PoseData> = {
  idle: {
    torsoY: 0,
    torsoRot: 0.018,
    headRot: -0.025,
    leftArmRot: 0.2,
    rightArmRot: -0.1,
    leftForearmRot: -0.52,
    rightForearmRot: 0.34,
    leftLegRot: 0.05,
    rightLegRot: -0.03,
  },
  talk: {
    torsoY: -3,
    torsoRot: 0.02,
    headRot: -0.04,
    leftArmRot: 0.3,
    rightArmRot: -0.35,
    leftForearmRot: -1.15,
    rightForearmRot: -1.55,
    leftLegRot: 0.05,
    rightLegRot: -0.05,
  },
  point: {
    torsoY: -4,
    torsoRot: 0.05,
    headRot: -0.04,
    leftArmRot: 0.24,
    rightArmRot: -1.68,
    leftForearmRot: -0.65,
    rightForearmRot: -0.08,
    leftLegRot: 0.07,
    rightLegRot: -0.08,
  },
  shrug: {
    torsoY: 5,
    torsoRot: 0,
    headRot: 0.14,
    leftArmRot: 0.62,
    rightArmRot: -0.62,
    leftForearmRot: 1.55,
    rightForearmRot: -1.55,
    leftLegRot: 0.06,
    rightLegRot: -0.06,
  },
  'walk-1': {
    torsoY: -7,
    torsoRot: 0.05,
    headRot: -0.02,
    leftArmRot: 0.44,
    rightArmRot: -0.46,
    leftForearmRot: -0.3,
    rightForearmRot: -0.58,
    leftLegRot: -0.38,
    rightLegRot: 0.34,
  },
  'walk-2': {
    torsoY: -7,
    torsoRot: 0.05,
    headRot: 0.02,
    leftArmRot: -0.46,
    rightArmRot: 0.44,
    leftForearmRot: -0.58,
    rightForearmRot: -0.3,
    leftLegRot: 0.34,
    rightLegRot: -0.38,
  },
  sit: {
    torsoY: 56,
    torsoRot: -0.04,
    headRot: 0.02,
    leftArmRot: 0.28,
    rightArmRot: -0.3,
    leftForearmRot: -1.18,
    rightForearmRot: 0.88,
    leftLegRot: -1.02,
    rightLegRot: -0.92,
  },
  think: {
    torsoY: 1,
    torsoRot: -0.02,
    headRot: -0.1,
    // Tay trái (lớp trước thân) gập gọn lên chống đúng cằm; tay phải chống nhẹ bên hông
    leftArmRot: -1.12,
    rightArmRot: -0.42,
    leftForearmRot: -1.96,
    rightForearmRot: 0.9,
    leftLegRot: 0.04,
    rightLegRot: -0.06,
  },
  hold: {
    torsoY: -1,
    torsoRot: 0.02,
    headRot: -0.02,
    leftArmRot: 0.16,
    rightArmRot: -0.46,
    leftForearmRot: -0.25,
    rightForearmRot: -1.18,
    leftLegRot: 0.04,
    rightLegRot: -0.04,
  },
  'throw-windup': {
    torsoY: 12,
    torsoRot: -0.15,
    headRot: 0.08,
    leftArmRot: -0.78,
    rightArmRot: 1.08,
    leftForearmRot: -0.52,
    rightForearmRot: -0.82,
    leftLegRot: -0.22,
    rightLegRot: 0.24,
  },
  throw: {
    torsoY: 16,
    torsoRot: 0.18,
    headRot: -0.06,
    leftArmRot: 0.58,
    rightArmRot: -1.36,
    leftForearmRot: 0.35,
    rightForearmRot: -0.18,
    leftLegRot: 0.24,
    rightLegRot: -0.26,
  },
  'crouch-pickup': {
    torsoY: 62,
    torsoRot: 0.28,
    headRot: 0.24,
    leftArmRot: 0.45,
    rightArmRot: -0.22,
    leftForearmRot: 0.32,
    rightForearmRot: -0.14,
    leftLegRot: -0.34,
    rightLegRot: 0.34,
  },
  wave: {
    torsoY: -2,
    torsoRot: -0.03,
    headRot: -0.08,
    leftArmRot: 0.16,
    rightArmRot: -2.28,
    leftForearmRot: -0.22,
    rightForearmRot: -0.42,
    leftLegRot: 0.05,
    rightLegRot: -0.05,
  },
  cheer: {
    torsoY: -9,
    torsoRot: 0,
    headRot: -0.08,
    leftArmRot: 2.34,
    rightArmRot: -2.34,
    leftForearmRot: 0.34,
    rightForearmRot: -0.34,
    leftLegRot: 0.1,
    rightLegRot: -0.1,
  },
};

function lerp(a: number, b: number, t: number): number {
  if (t <= 0) return a;
  if (t >= 1) return b;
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
  secondaryWave: number;
}

/** Hoạt ảnh nghỉ (thở, chớp mắt, nhịp tay & ngữ điệu hai tần số) hoàn toàn tất định theo seed và timeMs */
export function computeDeterministicIdle(seed: number, timeMs: number): IdleMotionState {
  const safeMs = Math.max(0, timeMs);
  const rng = createPrng(seed ^ 0x517cc1b7);
  const phaseOffset = rng.range(0, Math.PI * 2);
  const blinkCycleMs = rng.int(2600, 4200);
  const blinkOffsetMs = rng.int(0, blinkCycleMs - 1);

  // Chu kỳ thở nhẹ ~3.2 giây
  const breatheY = Math.sin((safeMs / 3200) * Math.PI * 2 + phaseOffset) * 2.8;

  // Chớp mắt kéo dài 130ms theo lịch cố định của hạt giống
  const cyclePos = (safeMs + blinkOffsetMs) % blinkCycleMs;
  const isBlinking = cyclePos < 130;

  // Hai sóng điều hòa tự nhiên (nhịp câu & nhịp nhấn âm tiết) giúp cử chỉ tay và đầu có ngữ điệu, không cứng máy
  const talkGestureWave = Math.sin((safeMs / 540) * Math.PI * 2 + phaseOffset) * 0.13;
  const secondaryWave = Math.sin((safeMs / 860) * Math.PI * 2 + phaseOffset * 1.7) * 0.08;

  return { breatheY, isBlinking, talkGestureWave, secondaryWave };
}

const SKIN_TONES = ['#F7D7BE', '#F3C6A5', '#E8B18B', '#D99E76', '#FBE2CC'] as const;
const HAIR_COLORS = ['#18181B', '#27272A', '#3B2314', '#4A2E1B', '#1E293B', '#523426'] as const;
const MIDDLE_AGED_HAIR_COLORS = ['#27272A', '#3F3F46', '#52525B', '#475569', '#1E293B'] as const;
const SENIOR_HAIR_COLORS = ['#CBD5E1', '#E2E8F0', '#94A3B8', '#D1D5DB'] as const;
const SHIRT_COLORS = ['#2563EB', '#E11D48', '#059669', '#D97706', '#7C3AED', '#0284C7', '#EA580C', '#0F766E', '#F8FAFC'] as const;
const PANTS_COLORS = ['#1E293B', '#334155', '#3F3F46', '#1F2937', '#292524', '#1E3A8A'] as const;
const SHOES_COLORS = ['#111827', '#334155', '#78350F', '#1E3A8A', '#FEF08A', '#E2E8F0'] as const;
const ACCENT_COLORS = ['#F59E0B', '#38BDF8', '#FB7185', '#34D399', '#A78BFA', '#DC2626'] as const;

const MALE_HAIR_BY_AGE: Record<AgeGroup, readonly HairStyle[]> = {
  kid: ['short-neat', 'spiky', 'curly'],
  young: ['short-neat', 'spiky', 'curly'],
  adult: ['short-neat', 'spiky', 'curly', 'receding'],
  'middle-aged': ['short-neat', 'receding', 'bald-cap'],
  senior: ['receding', 'short-neat', 'bald-cap'],
};

const FEMALE_HAIR_BY_AGE: Record<AgeGroup, readonly HairStyle[]> = {
  kid: ['pigtails', 'bob', 'ponytail'],
  young: ['long-straight', 'ponytail', 'bob', 'curly'],
  adult: ['bob', 'long-straight', 'ponytail', 'bun'],
  'middle-aged': ['bun', 'bob', 'ponytail'],
  senior: ['bun', 'bob'],
};

const MALE_FACIAL_HAIR_BY_AGE: Record<AgeGroup, readonly FacialHair[]> = {
  kid: ['none'],
  young: ['none', 'none', 'stubble'],
  adult: ['none', 'none', 'stubble', 'mustache', 'goatee'],
  'middle-aged': ['mustache', 'stubble', 'goatee', 'full-beard', 'none'],
  senior: ['long-beard', 'mustache', 'full-beard', 'goatee', 'none'],
};

const TOP_STYLE_BY_GROUP: Record<Gender, Record<AgeGroup, readonly TopStyle[]>> = {
  male: {
    kid: ['t-shirt', 'tank-top', 'dress-shirt'],
    young: ['t-shirt', 'polo', 'tank-top', 'jacket'],
    adult: ['t-shirt', 'polo', 'dress-shirt', 'tank-top', 'jacket'],
    'middle-aged': ['tank-top', 'polo', 't-shirt', 'ao-ba-ba', 'dress-shirt'],
    senior: ['ao-ba-ba', 'polo', 'dress-shirt', 'tank-top'],
  },
  female: {
    kid: ['t-shirt', 'dress-shirt', 'polo'],
    young: ['t-shirt', 'polo', 'ao-dai', 'dress-shirt', 'jacket'],
    adult: ['t-shirt', 'dress-shirt', 'ao-dai', 'ao-ba-ba', 'polo'],
    'middle-aged': ['ao-ba-ba', 'polo', 't-shirt', 'ao-dai'],
    senior: ['ao-ba-ba', 'dress-shirt', 'ao-dai'],
  },
};

const BOTTOM_STYLE_BY_GROUP: Record<Gender, Record<AgeGroup, readonly BottomStyle[]>> = {
  male: {
    kid: ['shorts', 'cargo-shorts', 'long-pants'],
    young: ['long-pants', 'shorts', 'cargo-shorts'],
    adult: ['long-pants', 'shorts', 'cargo-shorts'],
    'middle-aged': ['shorts', 'long-pants', 'cargo-shorts'],
    senior: ['long-pants', 'shorts'],
  },
  female: {
    kid: ['skirt', 'shorts', 'long-pants'],
    young: ['long-pants', 'skirt', 'shorts', 'long-skirt'],
    adult: ['long-pants', 'long-skirt', 'skirt'],
    'middle-aged': ['long-pants', 'long-skirt'],
    senior: ['long-pants', 'long-skirt'],
  },
};

const FOOTWEAR_BY_AGE: Record<AgeGroup, readonly FootwearStyle[]> = {
  kid: ['sneakers', 'sandals', 'dep-to-ong'],
  young: ['sneakers', 'sandals', 'flip-flops', 'dep-to-ong'],
  adult: ['sneakers', 'leather-shoes', 'dep-to-ong', 'sandals'],
  'middle-aged': ['dep-to-ong', 'flip-flops', 'sandals', 'leather-shoes'],
  senior: ['dep-to-ong', 'sandals', 'flip-flops', 'leather-shoes'],
};

const ACCESSORY_BY_AGE: Record<AgeGroup, readonly Accessory[]> = {
  kid: ['none', 'red-scarf', 'cap', 'glasses'],
  young: ['none', 'glasses', 'cap', 'headset', 'sunglasses'],
  adult: ['none', 'glasses', 'tie', 'cap', 'non-la', 'sunglasses'],
  'middle-aged': ['none', 'glasses', 'non-la', 'bucket-hat', 'cap'],
  senior: ['glasses', 'none', 'non-la', 'scarf', 'bucket-hat'],
};

/** Sinh nhân vật hợp lệ theo CharacterSchema hoàn toàn tất định từ tham số + seed (hỗ trợ giới tính, lứa tuổi, râu ria & trang phục Việt Nam) */
export function generateCharacter(
  params: {
    id: string;
    name: string;
    rigStyle?: CharacterStyle;
    stickerOutline?: boolean;
    gender?: Gender;
    ageGroup?: AgeGroup;
    voiceId?: string;
    hairStyle?: HairStyle;
    facialHair?: FacialHair;
    accessory?: Accessory;
    topStyle?: TopStyle;
    bottomStyle?: BottomStyle;
    footwearStyle?: FootwearStyle;
    palette?: Partial<Character['palette']>;
    proportions?: Partial<Character['proportions']>;
  },
  seed: number,
): Character {
  const rng = createPrng(seed);
  const resolvedGender: Gender = params.gender ?? (rng.next() < 0.5 ? 'male' : 'female');
  const resolvedAge: AgeGroup = params.ageGroup ?? rng.pick(AgeGroupSchema.options);

  const hairPool = resolvedGender === 'female' ? FEMALE_HAIR_BY_AGE[resolvedAge] : MALE_HAIR_BY_AGE[resolvedAge];
  const pickedHair = params.hairStyle ?? rng.pick(hairPool);

  const pickedFacialHair: FacialHair =
    params.facialHair ??
    (resolvedGender === 'female' ? 'none' : rng.pick(MALE_FACIAL_HAIR_BY_AGE[resolvedAge]));

  const pickedAccessory = params.accessory ?? rng.pick(ACCESSORY_BY_AGE[resolvedAge]);
  const pickedTop = params.topStyle ?? rng.pick(TOP_STYLE_BY_GROUP[resolvedGender][resolvedAge]);
  // Áo dài mặc chuẩn cùng quần dài (nếu người dùng không chỉ định bottomStyle riêng)
  const pickedBottom =
    params.bottomStyle ??
    (pickedTop === 'ao-dai' ? 'long-pants' : rng.pick(BOTTOM_STYLE_BY_GROUP[resolvedGender][resolvedAge]));
  const pickedFootwear = params.footwearStyle ?? rng.pick(FOOTWEAR_BY_AGE[resolvedAge]);

  const hairColorPool =
    resolvedAge === 'senior'
      ? SENIOR_HAIR_COLORS
      : resolvedAge === 'middle-aged'
        ? MIDDLE_AGED_HAIR_COLORS
        : HAIR_COLORS;

  return CharacterSchema.parse({
    id: params.id,
    name: params.name,
    seed: Math.max(1, Math.floor(Math.abs(seed))),
    rigStyle: params.rigStyle ?? 'classic',
    ...(params.stickerOutline !== undefined ? { stickerOutline: params.stickerOutline } : {}),
    gender: resolvedGender,
    ageGroup: resolvedAge,
    voiceId: params.voiceId ?? 'auto',
    parts: {
      hairStyle: HairStyleSchema.options.includes(pickedHair) ? pickedHair : 'short-neat',
      facialHair: FacialHairSchema.options.includes(pickedFacialHair) ? pickedFacialHair : 'none',
      accessory: AccessorySchema.options.includes(pickedAccessory) ? pickedAccessory : 'none',
      topStyle: TopStyleSchema.options.includes(pickedTop) ? pickedTop : 't-shirt',
      bottomStyle: BottomStyleSchema.options.includes(pickedBottom) ? pickedBottom : 'long-pants',
      footwearStyle: FootwearStyleSchema.options.includes(pickedFootwear) ? pickedFootwear : 'sneakers',
    },
    palette: {
      skin: params.palette?.skin ?? rng.pick(SKIN_TONES),
      hair: params.palette?.hair ?? rng.pick(hairColorPool),
      shirt: params.palette?.shirt ?? rng.pick(SHIRT_COLORS),
      pants: params.palette?.pants ?? rng.pick(PANTS_COLORS),
      shoes: params.palette?.shoes ?? rng.pick(SHOES_COLORS),
      accent: params.palette?.accent ?? rng.pick(ACCENT_COLORS),
    },
    proportions: {
      heightScale: params.proportions?.heightScale ?? Number(rng.range(0.94, 1.06).toFixed(2)),
      headScale: params.proportions?.headScale ?? Number(rng.range(0.95, 1.06).toFixed(2)),
      shoulderScale: params.proportions?.shoulderScale ?? Number(rng.range(0.94, 1.06).toFixed(2)),
    },
  });
}
