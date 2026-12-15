import type { AgeGroup } from '../shared/schemas';

/**
 * Hệ thống tỷ lệ thế giới tất định (World Scale) cho Cartoon Studio `enhanced`.
 *
 * Nguồn tham chiếu kích thước thực (Việt Nam & chuẩn kiến trúc dân dụng TCVN):
 * - Chiều cao trung bình người trưởng thành Việt Nam: ~1,70 m (ứng với 507 px trên rig gốc -> chuẩn 300 px/m tại độ sâu tham chiếu yRef = 1410).
 * - Cửa đi dân dụng: ~2,10–2,20 m; cửa sổ: ~1,20–1,40 m; chiều cao tầng nhà phố: ~3,20 m.
 * - Nhà cấp 4 đến đỉnh mái: ~4,20 m; nhà phố 3–4 tầng: ~10,5–13,5 m; chung cư cao tầng: 36–54 m.
 * - Cây bóng mát phố: ~5,0–8,0 m; cây nhỏ: ~3,2 m.
 * - Ô tô sedan: cao ~1,50 m × dài ~4,50 m; xe máy phổ thông: cao ~1,10 m × dài ~1,90 m; xe đạp: cao ~1,05 m.
 * - Động vật: chó trung bình ~0,50 m; mèo ~0,28 m; thỏ ~0,30 m; chim nhỏ ~0,18 m; bướm ~0,08 m.
 * - Đồ nội thất & cầm tay: bàn ăn/bàn học ~0,75 m; quầy/kệ ~1,85 m; ly cà phê ~0,15 m; điện thoại ~0,15 m; laptop ~0,24 m.
 */

export const PX_PER_M_REF = 300;
export const REF_GROUND_Y = 1410;
export const ADULT_HEIGHT_M = 1.7;
export const RIG_ADULT_BASE_PX = 507;
export const RIG_ADULT_EYE_PX = 437;
export const RIG_EYE_HEIGHT_RATIO = RIG_ADULT_EYE_PX / RIG_ADULT_BASE_PX;

export type PropScaleMode = 'legacy' | 'world' | 'handheld' | 'tabletop' | 'overlay';

export interface CharacterHeightSpec {
  ageGroup: AgeGroup;
  realHeightM: number;
  minReasonableM: number;
  maxReasonableM: number;
  /** Hệ số điều chỉnh bổ sung trên rig gốc để đạt đúng chiều cao thực ở chế độ enhanced */
  enhancedRigCorrection: number;
}

export const CHARACTER_HEIGHT_SPECS: Record<AgeGroup, CharacterHeightSpec> = {
  kid: {
    ageGroup: 'kid',
    realHeightM: 1.2,
    minReasonableM: 0.95,
    maxReasonableM: 1.45,
    // Rig gốc kid = 413 px (1.38 m); co về ~0.87 để đúng ~1.20 m (360 px)
    enhancedRigCorrection: 360 / 413,
  },
  young: {
    ageGroup: 'young',
    realHeightM: 1.65,
    minReasonableM: 1.45,
    maxReasonableM: 1.9,
    enhancedRigCorrection: 495 / 491,
  },
  adult: {
    ageGroup: 'adult',
    realHeightM: 1.7,
    minReasonableM: 1.48,
    maxReasonableM: 1.98,
    enhancedRigCorrection: 510 / 507,
  },
  'middle-aged': {
    ageGroup: 'middle-aged',
    realHeightM: 1.66,
    minReasonableM: 1.45,
    maxReasonableM: 1.92,
    enhancedRigCorrection: 498 / 514,
  },
  senior: {
    ageGroup: 'senior',
    realHeightM: 1.56,
    minReasonableM: 1.38,
    maxReasonableM: 1.82,
    enhancedRigCorrection: 468 / 472,
  },
};

export interface WorldPropSpec {
  propId: string;
  defaultScaleMode: Exclude<PropScaleMode, 'legacy'>;
  /** Chiều cao thực tế tính bằng mét */
  realHeightM: number;
  /** Chiều rộng thực tế tính bằng mét */
  realWidthM: number;
  /** Chiều cao vẽ gốc bằng pixel trong props.ts khi scale = 1 */
  rawDrawHeightPx: number;
  /** Điểm đáy (bottomOffsetPx tính từ gốc tâm 0 của prop) để đặt sát mặt đất khi scaleMode = 'world' */
  rawBottomOffsetPx: number;
  /** Có cần đứng trên mặt đất (trừ khi có motion bay/lơ lửng) */
  groundBound: boolean;
  /** Nhãn phân loại để validator kiểm tra hợp lý với bối cảnh */
  category: 'building' | 'nature' | 'vehicle' | 'animal' | 'furniture' | 'item' | 'ui-icon' | 'astronomy';
  /** Giới hạn tối thiểu hệ số scale khi là handheld/tabletop để không quá bé trên màn dọc 9:16 */
  minReadableScale?: number;
}

export const WORLD_PROP_SPECS: Record<string, WorldPropSpec> = {
  // ===== KIẾN TRÚC & THIÊN NHIÊN =====
  'house-model': {
    propId: 'house-model',
    defaultScaleMode: 'overlay',
    realHeightM: 4.0,
    realWidthM: 4.2,
    rawDrawHeightPx: 152,
    rawBottomOffsetPx: 76,
    groundBound: true,
    category: 'building',
  },
  tree: {
    propId: 'tree',
    defaultScaleMode: 'world',
    realHeightM: 4.5,
    realWidthM: 3.4,
    rawDrawHeightPx: 142,
    rawBottomOffsetPx: 70,
    groundBound: true,
    category: 'nature',
  },
  cloud: {
    propId: 'cloud',
    defaultScaleMode: 'overlay',
    realHeightM: 2.0,
    realWidthM: 3.2,
    rawDrawHeightPx: 82,
    rawBottomOffsetPx: 36,
    groundBound: false,
    category: 'nature',
  },
  'water-drop': {
    propId: 'water-drop',
    defaultScaleMode: 'overlay',
    realHeightM: 0.2,
    realWidthM: 0.14,
    rawDrawHeightPx: 120,
    rawBottomOffsetPx: 56,
    groundBound: false,
    category: 'ui-icon',
  },

  // ===== PHƯƠNG TIỆN =====
  car: {
    propId: 'car',
    defaultScaleMode: 'world',
    realHeightM: 1.5,
    realWidthM: 4.4,
    rawDrawHeightPx: 104,
    rawBottomOffsetPx: 56,
    groundBound: true,
    category: 'vehicle',
  },
  motorbike: {
    propId: 'motorbike',
    defaultScaleMode: 'world',
    realHeightM: 1.1,
    realWidthM: 1.9,
    rawDrawHeightPx: 116,
    rawBottomOffsetPx: 60,
    groundBound: true,
    category: 'vehicle',
  },
  bicycle: {
    propId: 'bicycle',
    defaultScaleMode: 'world',
    realHeightM: 1.05,
    realWidthM: 1.75,
    rawDrawHeightPx: 92,
    rawBottomOffsetPx: 52,
    groundBound: true,
    category: 'vehicle',
  },
  airplane: {
    propId: 'airplane',
    defaultScaleMode: 'overlay',
    realHeightM: 3.5,
    realWidthM: 10.0,
    rawDrawHeightPx: 112,
    rawBottomOffsetPx: 56,
    groundBound: false,
    category: 'vehicle',
  },
  rocket: {
    propId: 'rocket',
    defaultScaleMode: 'overlay',
    realHeightM: 8.0,
    realWidthM: 2.4,
    rawDrawHeightPx: 148,
    rawBottomOffsetPx: 76,
    groundBound: false,
    category: 'astronomy',
  },

  // ===== ĐỘNG VẬT =====
  dog: {
    propId: 'dog',
    defaultScaleMode: 'world',
    realHeightM: 0.52,
    realWidthM: 0.72,
    rawDrawHeightPx: 105,
    rawBottomOffsetPx: 58,
    groundBound: true,
    category: 'animal',
  },
  cat: {
    propId: 'cat',
    defaultScaleMode: 'world',
    realHeightM: 0.3,
    realWidthM: 0.45,
    rawDrawHeightPx: 122,
    rawBottomOffsetPx: 58,
    groundBound: true,
    category: 'animal',
  },
  rabbit: {
    propId: 'rabbit',
    defaultScaleMode: 'world',
    realHeightM: 0.3,
    realWidthM: 0.35,
    rawDrawHeightPx: 148,
    rawBottomOffsetPx: 58,
    groundBound: true,
    category: 'animal',
  },
  bird: {
    propId: 'bird',
    defaultScaleMode: 'world',
    realHeightM: 0.2,
    realWidthM: 0.32,
    rawDrawHeightPx: 74,
    rawBottomOffsetPx: 28,
    groundBound: false,
    category: 'animal',
  },
  fish: {
    propId: 'fish',
    defaultScaleMode: 'overlay',
    realHeightM: 0.2,
    realWidthM: 0.35,
    rawDrawHeightPx: 92,
    rawBottomOffsetPx: 30,
    groundBound: false,
    category: 'animal',
  },
  butterfly: {
    propId: 'butterfly',
    defaultScaleMode: 'world',
    realHeightM: 0.12,
    realWidthM: 0.16,
    rawDrawHeightPx: 84,
    rawBottomOffsetPx: 30,
    groundBound: false,
    category: 'animal',
  },
  robot: {
    propId: 'robot',
    defaultScaleMode: 'world',
    realHeightM: 0.85,
    realWidthM: 0.52,
    rawDrawHeightPx: 154,
    rawBottomOffsetPx: 74,
    groundBound: true,
    category: 'item',
  },

  // ===== ĐỒ CẦM TAY & TRÊN BÀN (HANDHELD / TABLETOP) =====
  'coffee-cup': {
    propId: 'coffee-cup',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.18,
    realWidthM: 0.1,
    rawDrawHeightPx: 136,
    rawBottomOffsetPx: 48,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.48,
  },
  'bowl-pho': {
    propId: 'bowl-pho',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.16,
    realWidthM: 0.22,
    rawDrawHeightPx: 108,
    rawBottomOffsetPx: 62,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.52,
  },
  laptop: {
    propId: 'laptop',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.26,
    realWidthM: 0.38,
    rawDrawHeightPx: 100,
    rawBottomOffsetPx: 48,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.65,
  },
  'piggy-bank': {
    propId: 'piggy-bank',
    defaultScaleMode: 'overlay',
    realHeightM: 0.22,
    realWidthM: 0.28,
    rawDrawHeightPx: 122,
    rawBottomOffsetPx: 66,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.65,
  },
  smartphone: {
    propId: 'smartphone',
    defaultScaleMode: 'handheld',
    realHeightM: 0.16,
    realWidthM: 0.08,
    rawDrawHeightPx: 124,
    rawBottomOffsetPx: 62,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.52,
  },
  wallet: {
    propId: 'wallet',
    defaultScaleMode: 'handheld',
    realHeightM: 0.12,
    realWidthM: 0.18,
    rawDrawHeightPx: 76,
    rawBottomOffsetPx: 38,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.55,
  },
  'bank-card': {
    propId: 'bank-card',
    defaultScaleMode: 'overlay',
    realHeightM: 0.09,
    realWidthM: 0.14,
    rawDrawHeightPx: 84,
    rawBottomOffsetPx: 42,
    groundBound: false,
    category: 'ui-icon',
  },
  'gold-bar': {
    propId: 'gold-bar',
    defaultScaleMode: 'overlay',
    realHeightM: 0.1,
    realWidthM: 0.2,
    rawDrawHeightPx: 56,
    rawBottomOffsetPx: 28,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.6,
  },
  calendar: {
    propId: 'calendar',
    defaultScaleMode: 'overlay',
    realHeightM: 0.35,
    realWidthM: 0.3,
    rawDrawHeightPx: 118,
    rawBottomOffsetPx: 58,
    groundBound: false,
    category: 'ui-icon',
  },
  document: {
    propId: 'document',
    defaultScaleMode: 'handheld',
    realHeightM: 0.3,
    realWidthM: 0.22,
    rawDrawHeightPx: 124,
    rawBottomOffsetPx: 62,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.6,
  },
  keys: {
    propId: 'keys',
    defaultScaleMode: 'overlay',
    realHeightM: 0.1,
    realWidthM: 0.14,
    rawDrawHeightPx: 60,
    rawBottomOffsetPx: 24,
    groundBound: false,
    category: 'ui-icon',
  },
  clock: {
    propId: 'clock',
    defaultScaleMode: 'overlay',
    realHeightM: 0.35,
    realWidthM: 0.35,
    rawDrawHeightPx: 112,
    rawBottomOffsetPx: 56,
    groundBound: false,
    category: 'ui-icon',
  },
  'shopping-bag': {
    propId: 'shopping-bag',
    defaultScaleMode: 'handheld',
    realHeightM: 0.36,
    realWidthM: 0.3,
    rawDrawHeightPx: 108,
    rawBottomOffsetPx: 60,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.68,
  },
  calculator: {
    propId: 'calculator',
    defaultScaleMode: 'overlay',
    realHeightM: 0.18,
    realWidthM: 0.12,
    rawDrawHeightPx: 120,
    rawBottomOffsetPx: 60,
    groundBound: false,
    category: 'ui-icon',
  },

  // ===== BIỂU TƯỢNG ĐỒ HỌA / KHOA HỌC / THIÊN VĂN (OVERLAY) =====
  'chart-up': {
    propId: 'chart-up',
    defaultScaleMode: 'overlay',
    realHeightM: 0.4,
    realWidthM: 0.5,
    rawDrawHeightPx: 116,
    rawBottomOffsetPx: 58,
    groundBound: false,
    category: 'ui-icon',
  },
  'chart-down': {
    propId: 'chart-down',
    defaultScaleMode: 'overlay',
    realHeightM: 0.4,
    realWidthM: 0.5,
    rawDrawHeightPx: 116,
    rawBottomOffsetPx: 58,
    groundBound: false,
    category: 'ui-icon',
  },
  gear: {
    propId: 'gear',
    defaultScaleMode: 'overlay',
    realHeightM: 0.35,
    realWidthM: 0.35,
    rawDrawHeightPx: 124,
    rawBottomOffsetPx: 62,
    groundBound: false,
    category: 'ui-icon',
  },
  lightbulb: {
    propId: 'lightbulb',
    defaultScaleMode: 'overlay',
    realHeightM: 0.25,
    realWidthM: 0.2,
    rawDrawHeightPx: 124,
    rawBottomOffsetPx: 56,
    groundBound: false,
    category: 'ui-icon',
  },
  'arrow-right': {
    propId: 'arrow-right',
    defaultScaleMode: 'overlay',
    realHeightM: 0.25,
    realWidthM: 0.4,
    rawDrawHeightPx: 80,
    rawBottomOffsetPx: 40,
    groundBound: false,
    category: 'ui-icon',
  },
  'coin-stack': {
    propId: 'coin-stack',
    defaultScaleMode: 'overlay',
    realHeightM: 0.2,
    realWidthM: 0.24,
    rawDrawHeightPx: 100,
    rawBottomOffsetPx: 52,
    groundBound: false,
    category: 'ui-icon',
  },
  atom: {
    propId: 'atom',
    defaultScaleMode: 'overlay',
    realHeightM: 0.4,
    realWidthM: 0.4,
    rawDrawHeightPx: 124,
    rawBottomOffsetPx: 62,
    groundBound: false,
    category: 'ui-icon',
  },
  battery: {
    propId: 'battery',
    defaultScaleMode: 'overlay',
    realHeightM: 0.28,
    realWidthM: 0.2,
    rawDrawHeightPx: 130,
    rawBottomOffsetPx: 62,
    groundBound: false,
    category: 'ui-icon',
  },
  magnet: {
    propId: 'magnet',
    defaultScaleMode: 'overlay',
    realHeightM: 0.25,
    realWidthM: 0.25,
    rawDrawHeightPx: 112,
    rawBottomOffsetPx: 52,
    groundBound: false,
    category: 'ui-icon',
  },
  dna: {
    propId: 'dna',
    defaultScaleMode: 'overlay',
    realHeightM: 0.4,
    realWidthM: 0.25,
    rawDrawHeightPx: 136,
    rawBottomOffsetPx: 68,
    groundBound: false,
    category: 'ui-icon',
  },
  'amber-spark': {
    propId: 'amber-spark',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.24,
    realWidthM: 0.24,
    rawDrawHeightPx: 100,
    rawBottomOffsetPx: 48,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.72,
  },
  'leyden-jar': {
    propId: 'leyden-jar',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.42,
    realWidthM: 0.24,
    rawDrawHeightPx: 156,
    rawBottomOffsetPx: 60,
    groundBound: true,
    category: 'item',
    minReadableScale: 0.78,
  },
  'volta-pile': {
    propId: 'volta-pile',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.46,
    realWidthM: 0.3,
    rawDrawHeightPx: 132,
    rawBottomOffsetPx: 64,
    groundBound: true,
    category: 'item',
    minReadableScale: 0.78,
  },
  'coil-generator': {
    propId: 'coil-generator',
    defaultScaleMode: 'tabletop',
    realHeightM: 0.45,
    realWidthM: 0.55,
    rawDrawHeightPx: 134,
    rawBottomOffsetPx: 48,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.78,
  },
  'steam-engine': {
    propId: 'steam-engine',
    defaultScaleMode: 'world',
    realHeightM: 1.5,
    realWidthM: 2.2,
    rawDrawHeightPx: 140,
    rawBottomOffsetPx: 64,
    groundBound: true,
    category: 'item',
    minReadableScale: 0.85,
  },
  'transformer-box': {
    propId: 'transformer-box',
    defaultScaleMode: 'world',
    realHeightM: 1.15,
    realWidthM: 0.85,
    rawDrawHeightPx: 132,
    rawBottomOffsetPx: 62,
    groundBound: true,
    category: 'item',
    minReadableScale: 0.8,
  },
  'palace-pedestal': {
    propId: 'palace-pedestal',
    defaultScaleMode: 'world',
    realHeightM: 0.95,
    realWidthM: 0.55,
    rawDrawHeightPx: 136,
    rawBottomOffsetPx: 70,
    groundBound: true,
    category: 'furniture',
    minReadableScale: 0.85,
  },
  earth: {
    propId: 'earth',
    defaultScaleMode: 'overlay',
    realHeightM: 0.5,
    realWidthM: 0.5,
    rawDrawHeightPx: 148,
    rawBottomOffsetPx: 74,
    groundBound: false,
    category: 'astronomy',
  },
  sun: {
    propId: 'sun',
    defaultScaleMode: 'overlay',
    realHeightM: 0.6,
    realWidthM: 0.6,
    rawDrawHeightPx: 168,
    rawBottomOffsetPx: 84,
    groundBound: false,
    category: 'astronomy',
  },
  moon: {
    propId: 'moon',
    defaultScaleMode: 'overlay',
    realHeightM: 0.35,
    realWidthM: 0.35,
    rawDrawHeightPx: 112,
    rawBottomOffsetPx: 56,
    groundBound: false,
    category: 'astronomy',
  },
  saturn: {
    propId: 'saturn',
    defaultScaleMode: 'overlay',
    realHeightM: 0.45,
    realWidthM: 0.75,
    rawDrawHeightPx: 116,
    rawBottomOffsetPx: 58,
    groundBound: false,
    category: 'astronomy',
  },

  // ===== ĐẠO CỤ TƯƠNG TÁC CẦM TAY & NGOÀI TRỜI =====
  'skipping-stone': {
    propId: 'skipping-stone',
    defaultScaleMode: 'handheld',
    realHeightM: 0.09,
    realWidthM: 0.14,
    rawDrawHeightPx: 46,
    rawBottomOffsetPx: 22,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.56,
  },
  'open-book': {
    propId: 'open-book',
    defaultScaleMode: 'handheld',
    realHeightM: 0.28,
    realWidthM: 0.36,
    rawDrawHeightPx: 88,
    rawBottomOffsetPx: 40,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.62,
  },
  'fishing-rod': {
    propId: 'fishing-rod',
    defaultScaleMode: 'handheld',
    realHeightM: 1.4,
    realWidthM: 0.9,
    rawDrawHeightPx: 156,
    rawBottomOffsetPx: 58,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.72,
  },
  'magnifying-glass': {
    propId: 'magnifying-glass',
    defaultScaleMode: 'handheld',
    realHeightM: 0.24,
    realWidthM: 0.16,
    rawDrawHeightPx: 114,
    rawBottomOffsetPx: 52,
    groundBound: false,
    category: 'item',
    minReadableScale: 0.56,
  },
  lantern: {
    propId: 'lantern',
    defaultScaleMode: 'handheld',
    realHeightM: 0.34,
    realWidthM: 0.22,
    rawDrawHeightPx: 126,
    rawBottomOffsetPx: 56,
    groundBound: true,
    category: 'item',
    minReadableScale: 0.62,
  },
  'soccer-ball': {
    propId: 'soccer-ball',
    defaultScaleMode: 'world',
    realHeightM: 0.24,
    realWidthM: 0.24,
    rawDrawHeightPx: 88,
    rawBottomOffsetPx: 44,
    groundBound: true,
    category: 'item',
    minReadableScale: 0.65,
  },
};

const FALLBACK_PROP_SPEC: WorldPropSpec = {
  propId: 'custom',
  defaultScaleMode: 'overlay',
  realHeightM: 0.4,
  realWidthM: 0.4,
  rawDrawHeightPx: 120,
  rawBottomOffsetPx: 56,
  groundBound: false,
  category: 'ui-icon',
};

/** Tra hồ sơ kích thước thực của một đạo cụ (tất định 100%) */
export function getWorldPropSpec(propId: string): WorldPropSpec {
  return WORLD_PROP_SPECS[propId] ?? { ...FALLBACK_PROP_SPEC, propId };
}

/** Tính chiều cao thực (mét) của nhân vật từ nhóm tuổi và heightScale */
export function computeCharacterRealHeightM(ageGroup: AgeGroup = 'adult', heightScale = 1): number {
  const spec = CHARACTER_HEIGHT_SPECS[ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;
  return Number((spec.realHeightM * heightScale).toFixed(3));
}

/** Tính chiều cao pixel mong đợi của nhân vật tại độ sâu có perspectiveScale cho trước */
export function computeCharacterHeightPx(params: {
  ageGroup?: AgeGroup;
  heightScale?: number;
  perspectiveScale?: number;
  enhanced: boolean;
}): number {
  const ageGroup = params.ageGroup ?? 'adult';
  const heightScale = params.heightScale ?? 1;
  const pScale = params.perspectiveScale ?? 1;
  const spec = CHARACTER_HEIGHT_SPECS[ageGroup] ?? CHARACTER_HEIGHT_SPECS.adult;
  if (params.enhanced) {
    return spec.realHeightM * heightScale * PX_PER_M_REF * pScale;
  }
  const legacyAgeMul =
    ageGroup === 'kid' ? 0.815 : ageGroup === 'young' ? 0.968 : ageGroup === 'middle-aged' ? 1.014 : ageGroup === 'senior' ? 0.931 : 1.0;
  return RIG_ADULT_BASE_PX * legacyAgeMul * heightScale * pScale;
}

/** Quy đổi mét sang pixel tại độ sâu cho trước */
export function metersToPx(meters: number, perspectiveScale = 1): number {
  return meters * PX_PER_M_REF * perspectiveScale;
}

/** Quy đổi pixel sang mét tại độ sâu cho trước */
export function pxToMeters(px: number, perspectiveScale = 1): number {
  const denom = Math.max(0.05, PX_PER_M_REF * perspectiveScale);
  return px / denom;
}

export interface ComputedPropScaleResult {
  effectiveScaleMode: PropScaleMode;
  renderScale: number;
  renderedHeightPx: number;
  expectedRealHeightM: number;
  bottomOffsetPx: number;
  isOverlayCard: boolean;
}

/**
 * Tính hệ số phóng đại cuối cùng cho đạo cụ theo chế độ `standard` (legacy) hoặc `enhanced`.
 * Trong `enhanced`:
 * - `world`: suy trực tiếp từ `realSizeM` × `PX_PER_M_REF` × `perspectiveScale` × `userScale` (coi `userScale` là hệ số nhân, mặc định 1).
 * - `handheld`/`tabletop`: theo kích thước thực có sàn tối thiểu để vẫn rõ nét trên màn hình điện thoại.
 * - `overlay`: giữ tỷ lệ màn hình, đánh dấu `isOverlayCard: true` để vẽ khung tách biệt với bối cảnh thực.
 */
export function computePropRenderScale(params: {
  propId: string;
  enhanced: boolean;
  requestedScaleMode?: PropScaleMode;
  realSizeM?: number;
  userScale?: number;
  perspectiveScale?: number;
}): ComputedPropScaleResult {
  const spec = getWorldPropSpec(params.propId);
  const userScale = params.userScale ?? 1;

  if (!params.enhanced || params.requestedScaleMode === 'legacy') {
    return {
      effectiveScaleMode: 'legacy',
      renderScale: userScale,
      renderedHeightPx: spec.rawDrawHeightPx * userScale,
      expectedRealHeightM: spec.realHeightM,
      bottomOffsetPx: spec.rawBottomOffsetPx * userScale,
      isOverlayCard: false,
    };
  }

  const effectiveMode: Exclude<PropScaleMode, 'legacy'> =
    params.requestedScaleMode ?? spec.defaultScaleMode;
  const pScale = Math.max(0.12, params.perspectiveScale ?? 1);
  const targetRealM = params.realSizeM ?? spec.realHeightM;

  if (effectiveMode === 'world') {
    const rawTargetPx = targetRealM * PX_PER_M_REF * pScale;
    const baseScale = rawTargetPx / Math.max(16, spec.rawDrawHeightPx);
    const renderScale = Math.max(0.15, Math.min(14, baseScale * userScale));
    return {
      effectiveScaleMode: 'world',
      renderScale,
      renderedHeightPx: spec.rawDrawHeightPx * renderScale,
      expectedRealHeightM: targetRealM,
      bottomOffsetPx: spec.rawBottomOffsetPx * renderScale,
      isOverlayCard: false,
    };
  }

  if (effectiveMode === 'handheld' || effectiveMode === 'tabletop') {
    const rawTargetPx = targetRealM * PX_PER_M_REF * pScale;
    const naturalScale = rawTargetPx / Math.max(16, spec.rawDrawHeightPx);
    const minScale = (spec.minReadableScale ?? 0.5) * Math.max(0.55, pScale);
    const renderScale = Math.max(minScale, Math.min(2.2, naturalScale * userScale));
    return {
      effectiveScaleMode: effectiveMode,
      renderScale,
      renderedHeightPx: spec.rawDrawHeightPx * renderScale,
      expectedRealHeightM: targetRealM,
      bottomOffsetPx: spec.rawBottomOffsetPx * renderScale,
      isOverlayCard: false,
    };
  }

  // Chế độ overlay: không chịu tỷ lệ thế giới, luôn có khung thẻ rõ ràng để không lẫn thành sticker
  const renderScale = Math.max(0.45, Math.min(2.4, userScale));
  return {
    effectiveScaleMode: 'overlay',
    renderScale,
    renderedHeightPx: spec.rawDrawHeightPx * renderScale,
    expectedRealHeightM: targetRealM,
    bottomOffsetPx: spec.rawBottomOffsetPx * renderScale,
    isOverlayCard: true,
  };
}

// =============================================================================
// 3D METER-BASED SCALE SPECIFICATION & VALIDATOR (1 unit = 1 meter)
// =============================================================================

export interface MeterDimensionSpec {
  id: string;
  label: string;
  heightM: number;
  widthM?: number;
  depthM?: number;
  minHeightM?: number;
  maxHeightM?: number;
}

/**
 * Standard architectural & human meter-scale specification (1 Three.js unit = 1 meter).
 * Used by `validateSceneScale()` to warn when 3D props/characters deviate > 25% from spec.
 */
export const METER_SPEC_TABLE: Record<string, MeterDimensionSpec> = {
  adult: { id: 'adult', label: 'Adult human', heightM: 1.7, widthM: 0.5, depthM: 0.35, minHeightM: 1.5, maxHeightM: 1.95 },
  kid: { id: 'kid', label: 'Child human', heightM: 1.2, widthM: 0.38, depthM: 0.28, minHeightM: 0.95, maxHeightM: 1.45 },
  door: { id: 'door', label: 'Interior/exterior door', heightM: 2.1, widthM: 0.9, depthM: 0.08 },
  ceiling: { id: 'ceiling', label: 'Room ceiling', heightM: 3.0, minHeightM: 2.6, maxHeightM: 4.5 },
  window: { id: 'window', label: 'Living room window', heightM: 1.8, widthM: 2.0 },
  sofa: { id: 'sofa', label: '3-seat sofa', heightM: 0.85, widthM: 2.2, depthM: 0.9 },
  coffee_table: { id: 'coffee_table', label: 'Coffee table', heightM: 0.45, widthM: 1.2, depthM: 0.65 },
  desk: { id: 'desk', label: 'Work desk / table', heightM: 0.75, widthM: 1.4, depthM: 0.7 },
  chair: { id: 'chair', label: 'Dining/office chair', heightM: 0.88, widthM: 0.5, depthM: 0.5 },
  cabinet_low: { id: 'cabinet_low', label: 'Low TV/storage cabinet', heightM: 0.58, widthM: 1.8, depthM: 0.42 },
  bookshelf: { id: 'bookshelf', label: 'Bookshelf', heightM: 2.1, widthM: 1.1, depthM: 0.4 },
  wall_clock: { id: 'wall_clock', label: 'Wall clock', heightM: 0.38, widthM: 0.38, depthM: 0.05 },
  floor_lamp: { id: 'floor_lamp', label: 'Floor lamp', heightM: 1.75, widthM: 0.36, depthM: 0.36 },
  potted_plant: { id: 'potted_plant', label: 'Indoor potted plant', heightM: 1.15, widthM: 0.55, depthM: 0.55 },
  car: { id: 'car', label: 'Sedan car', heightM: 1.5, widthM: 1.8, depthM: 4.4 },
  motorbike: { id: 'motorbike', label: 'Motorbike', heightM: 1.1, widthM: 0.72, depthM: 1.9 },
  street_tree: { id: 'street_tree', label: 'Street tree', heightM: 6.0, widthM: 4.0, depthM: 4.0 },
};

export interface SceneScaleObjectInput {
  id: string;
  specType: string;
  actualHeightM: number;
  actualWidthM?: number;
  actualDepthM?: number;
  /** Bottom Y coordinate in meters (optional; if groundBound is true, should be ≈ 0) */
  bottomYM?: number;
  groundBound?: boolean;
}

export interface SceneScaleWarning {
  objectId: string;
  specType: string;
  axis: 'height' | 'width' | 'depth' | 'ground';
  actualM: number;
  expectedM: number;
  deviationRatio: number;
  message: string;
}

/**
 * Validate 3D scene object dimensions against `METER_SPEC_TABLE`.
 * Emits a warning whenever any measured dimension deviates more than `maxDeviation` (default 0.25 = 25%)
 * or when a ground-bound prop floats/sinks more than 0.05 m from y = 0.
 */
export function validateSceneScale(
  objects: readonly SceneScaleObjectInput[],
  maxDeviation = 0.25,
): SceneScaleWarning[] {
  const warnings: SceneScaleWarning[] = [];

  for (const obj of objects) {
    const spec = METER_SPEC_TABLE[obj.specType];
    if (!spec) continue;

    // Check height against min/max range if specified, otherwise ±maxDeviation of spec.heightM
    if (spec.minHeightM !== undefined && spec.maxHeightM !== undefined) {
      if (obj.actualHeightM < spec.minHeightM || obj.actualHeightM > spec.maxHeightM) {
        const expectedM = spec.heightM;
        const deviationRatio = Math.abs(obj.actualHeightM - expectedM) / Math.max(0.01, expectedM);
        warnings.push({
          objectId: obj.id,
          specType: obj.specType,
          axis: 'height',
          actualM: Number(obj.actualHeightM.toFixed(3)),
          expectedM,
          deviationRatio: Number(deviationRatio.toFixed(3)),
          message: `Object "${obj.id}" (${spec.label}) height ${obj.actualHeightM.toFixed(2)}m outside allowed range ${spec.minHeightM}–${spec.maxHeightM}m.`,
        });
      }
    } else {
      const devH = Math.abs(obj.actualHeightM - spec.heightM) / Math.max(0.01, spec.heightM);
      if (devH > maxDeviation) {
        warnings.push({
          objectId: obj.id,
          specType: obj.specType,
          axis: 'height',
          actualM: Number(obj.actualHeightM.toFixed(3)),
          expectedM: spec.heightM,
          deviationRatio: Number(devH.toFixed(3)),
          message: `Object "${obj.id}" (${spec.label}) height ${obj.actualHeightM.toFixed(2)}m deviates ${(devH * 100).toFixed(0)}% from spec ${spec.heightM}m.`,
        });
      }
    }

    if (obj.actualWidthM !== undefined && spec.widthM !== undefined) {
      const devW = Math.abs(obj.actualWidthM - spec.widthM) / Math.max(0.01, spec.widthM);
      if (devW > maxDeviation) {
        warnings.push({
          objectId: obj.id,
          specType: obj.specType,
          axis: 'width',
          actualM: Number(obj.actualWidthM.toFixed(3)),
          expectedM: spec.widthM,
          deviationRatio: Number(devW.toFixed(3)),
          message: `Object "${obj.id}" (${spec.label}) width ${obj.actualWidthM.toFixed(2)}m deviates ${(devW * 100).toFixed(0)}% from spec ${spec.widthM}m.`,
        });
      }
    }

    if (obj.actualDepthM !== undefined && spec.depthM !== undefined) {
      const devD = Math.abs(obj.actualDepthM - spec.depthM) / Math.max(0.01, spec.depthM);
      if (devD > maxDeviation) {
        warnings.push({
          objectId: obj.id,
          specType: obj.specType,
          axis: 'depth',
          actualM: Number(obj.actualDepthM.toFixed(3)),
          expectedM: spec.depthM,
          deviationRatio: Number(devD.toFixed(3)),
          message: `Object "${obj.id}" (${spec.label}) depth ${obj.actualDepthM.toFixed(2)}m deviates ${(devD * 100).toFixed(0)}% from spec ${spec.depthM}m.`,
        });
      }
    }

    if (obj.groundBound && obj.bottomYM !== undefined && Math.abs(obj.bottomYM) > 0.05) {
      warnings.push({
        objectId: obj.id,
        specType: obj.specType,
        axis: 'ground',
        actualM: Number(obj.bottomYM.toFixed(3)),
        expectedM: 0,
        deviationRatio: Number(Math.abs(obj.bottomYM).toFixed(3)),
        message: `Ground-bound object "${obj.id}" has bottom at y=${obj.bottomYM.toFixed(2)}m (expected 0.00m).`,
      });
    }
  }

  return warnings;
}

