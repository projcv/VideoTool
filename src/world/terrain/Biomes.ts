import type { BiomeId } from '../WorldDefinition';

export interface BiomeVisualProfile {
  id: BiomeId;
  labelVi: string;
  groundColorHex: number;
  slopeRockHex: number;
  accentColorHex: number;
  maxSlopeWalkableDeg: number;
  scatterDensity: number;
  propKinds: ReadonlyArray<'tree' | 'rock' | 'house' | 'lamp' | 'reed'>;
}

export const BIOME_PROFILES: Record<BiomeId, BiomeVisualProfile> = {
  beach: {
    id: 'beach',
    labelVi: 'Bãi biển cát vàng',
    groundColorHex: 0xeed19c,
    slopeRockHex: 0x948979,
    accentColorHex: 0x0ea5e9,
    maxSlopeWalkableDeg: 32,
    scatterDensity: 0.35,
    propKinds: ['tree', 'rock'],
  },
  forest: {
    id: 'forest',
    labelVi: 'Rừng cây rậm',
    groundColorHex: 0x3f6f36,
    slopeRockHex: 0x6b675e,
    accentColorHex: 0x166534,
    maxSlopeWalkableDeg: 36,
    scatterDensity: 0.9,
    propKinds: ['tree', 'rock'],
  },
  mountain: {
    id: 'mountain',
    labelVi: 'Núi đá & đường mòn',
    groundColorHex: 0x737067,
    slopeRockHex: 0x57534e,
    accentColorHex: 0xe2e8f0,
    maxSlopeWalkableDeg: 38,
    scatterDensity: 0.45,
    propKinds: ['rock', 'tree'],
  },
  rice_field: {
    id: 'rice_field',
    labelVi: 'Cánh đồng lúa',
    groundColorHex: 0x84cc16,
    slopeRockHex: 0x65a30d,
    accentColorHex: 0xfacc15,
    maxSlopeWalkableDeg: 25,
    scatterDensity: 0.4,
    propKinds: ['reed', 'tree'],
  },
  village: {
    id: 'village',
    labelVi: 'Làng quê Việt Nam',
    groundColorHex: 0x6ba043,
    slopeRockHex: 0x8b7355,
    accentColorHex: 0xdc2626,
    maxSlopeWalkableDeg: 30,
    scatterDensity: 0.65,
    propKinds: ['house', 'tree', 'lamp'],
  },
  city: {
    id: 'city',
    labelVi: 'Thành phố nhỏ',
    groundColorHex: 0x64748b,
    slopeRockHex: 0x475569,
    accentColorHex: 0x38bdf8,
    maxSlopeWalkableDeg: 28,
    scatterDensity: 0.75,
    propKinds: ['house', 'lamp', 'tree'],
  },
  river: {
    id: 'river',
    labelVi: 'Bờ sông',
    groundColorHex: 0x528f42,
    slopeRockHex: 0x78716c,
    accentColorHex: 0x0284c7,
    maxSlopeWalkableDeg: 30,
    scatterDensity: 0.5,
    propKinds: ['reed', 'tree', 'rock'],
  },
  lake: {
    id: 'lake',
    labelVi: 'Bờ hồ',
    groundColorHex: 0x5a9a46,
    slopeRockHex: 0x78716c,
    accentColorHex: 0x0ea5e9,
    maxSlopeWalkableDeg: 30,
    scatterDensity: 0.5,
    propKinds: ['tree', 'reed', 'rock'],
  },
  desert: {
    id: 'desert',
    labelVi: 'Sa mạc cát',
    groundColorHex: 0xe2b76b,
    slopeRockHex: 0xb98548,
    accentColorHex: 0xf59e0b,
    maxSlopeWalkableDeg: 32,
    scatterDensity: 0.2,
    propKinds: ['rock'],
  },
  snow: {
    id: 'snow',
    labelVi: 'Vùng tuyết trắng',
    groundColorHex: 0xe2e8f0,
    slopeRockHex: 0x94a3b8,
    accentColorHex: 0x38bdf8,
    maxSlopeWalkableDeg: 34,
    scatterDensity: 0.35,
    propKinds: ['tree', 'rock'],
  },
};

export type WadingState = 'dry' | 'ankle_wade' | 'knee_wade' | 'deep_blocked';

export function classifyWaterWading(heightM: number, waterLevelM: number): {
  waterDepthM: number;
  wadingState: WadingState;
  walkable: boolean;
} {
  const depth = waterLevelM - heightM;
  if (depth <= 0.02) {
    return { waterDepthM: 0, wadingState: 'dry', walkable: true };
  }
  if (depth <= 0.18) {
    return { waterDepthM: Number(depth.toFixed(3)), wadingState: 'ankle_wade', walkable: true };
  }
  if (depth <= 0.48) {
    return { waterDepthM: Number(depth.toFixed(3)), wadingState: 'knee_wade', walkable: true };
  }
  return { waterDepthM: Number(depth.toFixed(3)), wadingState: 'deep_blocked', walkable: false };
}
