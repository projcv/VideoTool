import * as THREE from 'three';
import { hashStringToSeed } from '../../shared/prng';
import type { TimeOfDay } from '../../shared/schemas';
import type { SceneGenre } from '../../scene3d/core/SceneDefinition';

export type EnvPresetId =
  | 'day'
  | 'dusk'
  | 'night'
  | 'indoor_warm'
  | 'overcast'
  | 'neon'
  | 'candlelight';

export interface ScenePalette603010 {
  /** 60% dominant low-saturation architectural/environmental surface */
  dominantHex: number;
  /** 30% secondary structural/furniture tone */
  secondaryHex: number;
  /** 10% single focal accent (warm lamp, brass, sunlit window, foliage) */
  accentHex: number;
  /** Maximum allowed HSL saturation for non-emissive surfaces */
  maxSaturation: number;
}

export interface LookLightingSpec {
  envPreset: EnvPresetId;
  envIntensity: number;
  exposure: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyColorHex: number;
  keyIntensity: number;
  fillColorHex: number;
  fillIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  practicalColorHex: number;
  practicalIntensity: number;
  practicalDistance: number;
  shadowMapSize: number;
  shadowBias: number;
  shadowNormalBias: number;
}

export interface LookPostSpec {
  bloomEnabled: boolean;
  bloomThreshold: number;
  bloomStrength: number;
  bloomRadius: number;
  vignetteStrength: number;
  vignetteSoftness: number;
  /** RGB lift/gain color-grading multipliers (1.0 = neutral) */
  gradeShadowsRGB: [number, number, number];
  gradeHighlightsRGB: [number, number, number];
  saturation: number;
  contrast: number;
  /** Seeded deterministic film grain strength (very subtle 0.012..0.024) */
  grainStrength: number;
  /** Gentle DOF edge softness only on closeup shots */
  closeupSoftness: number;
}

export interface LookProfile {
  id: string;
  envPreset: EnvPresetId;
  lighting: LookLightingSpec;
  post: LookPostSpec;
  palette: ScenePalette603010;
  /** Suggested non-frontal 3/4 yaw angle (radians) when scene uses 0 */
  defaultYawRad: number;
  /** Subtle ambient occlusion darkness for contact shadows and corner strips */
  aoOpacity: number;
  /** Character lighting harmony tint & rim color for 2D/3D actor integration */
  characterTintHex: number;
  characterTintAlpha: number;
  characterRimHex: number;
  characterShadowAlpha: number;
}

export interface ResolveLookProfileOptions {
  sceneId: string;
  timeOfDay: TimeOfDay;
  isIndoor: boolean;
  genres?: readonly SceneGenre[];
  customStyle?: string;
}

const _hsl = { h: 0, s: 0, l: 0 };
const _tmpCol = new THREE.Color();

/**
 * Harmonizes an arbitrary hex color into a stylized-realism palette by
 * reducing overly harsh toy/primary saturation by 18–35% while keeping
 * crisp hue identity and luminance contrast.
 */
export function harmonizeHexColor(hex: number, maxSaturation = 0.56, desatFactor = 0.78): number {
  _tmpCol.setHex(hex);
  _tmpCol.getHSL(_hsl);
  if (_hsl.s > 0.35) {
    const softened = Math.min(maxSaturation, _hsl.s * desatFactor);
    // Slightly pull overly bright midtones down so ACES highlights stay rich
    const l = _hsl.l > 0.55 && _hsl.s > 0.65 ? _hsl.l * 0.92 : _hsl.l;
    _tmpCol.setHSL(_hsl.h, softened, l);
  }
  return _tmpCol.getHex();
}

/**
 * In-place harmonization of a THREE.Color (skipping near-neutral greys and dark shadows).
 */
export function harmonizeThreeColor(color: THREE.Color, maxSaturation = 0.58): void {
  color.getHSL(_hsl);
  if (_hsl.s > 0.55 && _hsl.l > 0.14 && _hsl.l < 0.88) {
    const targetSat = Math.min(maxSaturation, _hsl.s * 0.72);
    const targetL = _hsl.l > 0.52 ? _hsl.l * 0.93 : _hsl.l;
    color.setHSL(_hsl.h, targetSat, targetL);
  }
}

/**
 * Deterministic per-frame float seed in [0, 1) for film grain and shader jitter.
 * Uses pure integer hashing with zero wall-clock or nondeterministic entropy.
 */
export function deterministicFrameNoiseSeed(seed: number, frameIndex: number): number {
  const h = hashStringToSeed(`look_grain:${seed}:${frameIndex}`);
  return (h % 10000) / 10000;
}

/**
 * Resolves the unified stylized-realism LookProfile for any of the 40 scenes
 * across day, sunset/dusk, and night moods.
 */
export function resolveLookProfile(opts: ResolveLookProfileOptions): LookProfile {
  const { sceneId, timeOfDay, isIndoor, genres = [], customStyle } = opts;
  const isSciFi =
    customStyle === 'space' ||
    customStyle === 'cyber' ||
    sceneId === 'space-station' ||
    sceneId === 'studio-board' ||
    genres.includes('scifi_fantasy');
  const isHistoricalOrCandle =
    sceneId === 'ancient-library' ||
    sceneId === 'palace-hall' ||
    sceneId === 'inventor-workshop' ||
    sceneId === 'fantasy-castle' ||
    genres.includes('historical');

  let envPreset: EnvPresetId = isIndoor ? 'indoor_warm' : 'day';
  if (timeOfDay === 'night') {
    if (isSciFi) envPreset = 'neon';
    else if (isHistoricalOrCandle) envPreset = 'candlelight';
    else envPreset = 'night';
  } else if (timeOfDay === 'sunset') {
    envPreset = 'dusk';
  } else if (isSciFi) {
    envPreset = 'neon';
  } else if (sceneId === 'hospital-clinic' || sceneId === 'science-lab' || sceneId === 'police-station') {
    envPreset = 'overcast';
  }

  // Deterministic gentle 3/4 default camera yaw (alternates sign cleanly per sceneId)
  const yawSign = hashStringToSeed(`yaw:${sceneId}`) % 2 === 0 ? 1 : -1;
  const defaultYawRad = (isIndoor ? 0.2 : 0.16) * yawSign;

  if (envPreset === 'candlelight') {
    return {
      id: 'candlelight_stylized',
      envPreset,
      lighting: {
        envPreset,
        envIntensity: 0.2,
        exposure: 0.96,
        hemiSkyHex: 0x3b4d71, // Cool night skylight bounce
        hemiGroundHex: 0x26170e, // Deep warm wood bounce
        hemiIntensity: 0.24,
        keyColorHex: 0x7a96cf, // Cool moonlit window directional key
        keyIntensity: 0.58,
        fillColorHex: 0x475569,
        fillIntensity: 0.22,
        rimColorHex: 0x8fb0f0,
        rimIntensity: 0.42,
        practicalColorHex: 0xffb46b, // 2700K warm desk/candle lamp
        practicalIntensity: 6.2,
        practicalDistance: 9.5,
        shadowMapSize: 2048,
        shadowBias: -0.0004,
        shadowNormalBias: 0.022,
      },
      post: {
        bloomEnabled: true,
        bloomThreshold: 0.84,
        bloomStrength: 0.38,
        bloomRadius: 0.48,
        vignetteStrength: 0.34,
        vignetteSoftness: 0.55,
        gradeShadowsRGB: [0.92, 0.96, 1.08], // Cool twilight shadows
        gradeHighlightsRGB: [1.08, 1.02, 0.92], // Golden warm practical highlights
        saturation: 0.96,
        contrast: 1.07,
        grainStrength: 0.018,
        closeupSoftness: 0.22,
      },
      palette: {
        dominantHex: 0x3a2618,
        secondaryHex: 0x5c3d28,
        accentHex: 0xffb46b,
        maxSaturation: 0.54,
      },
      defaultYawRad: 0.22,
      aoOpacity: 0.44,
      characterTintHex: 0x2a1e18,
      characterTintAlpha: 0.18,
      characterRimHex: 0xffc680,
      characterShadowAlpha: 0.48,
    };
  }

  if (envPreset === 'neon') {
    return {
      id: 'neon_scifi',
      envPreset,
      lighting: {
        envPreset,
        envIntensity: 0.24,
        exposure: 1.0,
        hemiSkyHex: 0x3b6e9c,
        hemiGroundHex: 0x111827,
        hemiIntensity: 0.28,
        keyColorHex: 0xa5d8f3,
        keyIntensity: 0.95,
        fillColorHex: 0x8b6bb5,
        fillIntensity: 0.34,
        rimColorHex: 0x67d1e8,
        rimIntensity: 0.58,
        practicalColorHex: 0x5ec8e5,
        practicalIntensity: 5.0,
        practicalDistance: 9.0,
        shadowMapSize: 2048,
        shadowBias: -0.0004,
        shadowNormalBias: 0.02,
      },
      post: {
        bloomEnabled: true,
        bloomThreshold: 0.82,
        bloomStrength: 0.42,
        bloomRadius: 0.5,
        vignetteStrength: 0.3,
        vignetteSoftness: 0.55,
        gradeShadowsRGB: [0.93, 0.97, 1.06],
        gradeHighlightsRGB: [1.0, 1.04, 1.07],
        saturation: 0.94,
        contrast: 1.08,
        grainStrength: 0.015,
        closeupSoftness: 0.2,
      },
      palette: {
        dominantHex: 0x1e293b,
        secondaryHex: 0x334155,
        accentHex: 0x5ec8e5,
        maxSaturation: 0.58,
      },
      defaultYawRad,
      aoOpacity: 0.4,
      characterTintHex: 0x142238,
      characterTintAlpha: 0.16,
      characterRimHex: 0x67d1e8,
      characterShadowAlpha: 0.46,
    };
  }

  if (envPreset === 'night') {
    return {
      id: 'night_cinematic',
      envPreset,
      lighting: {
        envPreset,
        envIntensity: 0.2,
        exposure: 0.95,
        hemiSkyHex: 0x4b6a9b, // Moonlit indigo sky
        hemiGroundHex: 0x171c26,
        hemiIntensity: 0.26,
        keyColorHex: 0x7f9fd9, // Cool moonlight
        keyIntensity: 0.72,
        fillColorHex: 0x3a4d6b,
        fillIntensity: 0.24,
        rimColorHex: 0x93b4eb,
        rimIntensity: 0.48,
        practicalColorHex: 0xffb46b, // 2700K warm lamp pool
        practicalIntensity: 5.6,
        practicalDistance: 10.0,
        shadowMapSize: 2048,
        shadowBias: -0.0004,
        shadowNormalBias: 0.022,
      },
      post: {
        bloomEnabled: true,
        bloomThreshold: 0.85,
        bloomStrength: 0.34,
        bloomRadius: 0.45,
        vignetteStrength: 0.32,
        vignetteSoftness: 0.56,
        gradeShadowsRGB: [0.91, 0.96, 1.09],
        gradeHighlightsRGB: [1.06, 1.01, 0.94],
        saturation: 0.94,
        contrast: 1.07,
        grainStrength: 0.018,
        closeupSoftness: 0.22,
      },
      palette: {
        dominantHex: 0x1d2738,
        secondaryHex: 0x364152,
        accentHex: 0xffb46b,
        maxSaturation: 0.56,
      },
      defaultYawRad,
      aoOpacity: 0.42,
      characterTintHex: 0x16243d,
      characterTintAlpha: 0.2,
      characterRimHex: 0xffc680,
      characterShadowAlpha: 0.46,
    };
  }

  if (envPreset === 'dusk') {
    return {
      id: 'dusk_golden',
      envPreset,
      lighting: {
        envPreset,
        envIntensity: 0.32,
        exposure: 1.02,
        hemiSkyHex: 0xdca583,
        hemiGroundHex: 0x4b3b34,
        hemiIntensity: 0.48,
        keyColorHex: 0xf4a261,
        keyIntensity: 1.48,
        fillColorHex: 0x7c98c2,
        fillIntensity: 0.38,
        rimColorHex: 0xf7c59f,
        rimIntensity: 0.54,
        practicalColorHex: 0xffb46b,
        practicalIntensity: 3.4,
        practicalDistance: 8.5,
        shadowMapSize: 2048,
        shadowBias: -0.0004,
        shadowNormalBias: 0.02,
      },
      post: {
        bloomEnabled: true,
        bloomThreshold: 0.88,
        bloomStrength: 0.24,
        bloomRadius: 0.42,
        vignetteStrength: 0.22,
        vignetteSoftness: 0.62,
        gradeShadowsRGB: [0.95, 0.96, 1.05],
        gradeHighlightsRGB: [1.07, 1.01, 0.93],
        saturation: 0.96,
        contrast: 1.05,
        grainStrength: 0.014,
        closeupSoftness: 0.18,
      },
      palette: {
        dominantHex: 0x8b6b58,
        secondaryHex: 0x5c4b47,
        accentHex: 0xf4a261,
        maxSaturation: 0.58,
      },
      defaultYawRad,
      aoOpacity: 0.34,
      characterTintHex: 0x8a4e32,
      characterTintAlpha: 0.1,
      characterRimHex: 0xf6bd85,
      characterShadowAlpha: 0.38,
    };
  }

  if (envPreset === 'overcast') {
    return {
      id: 'overcast_clean',
      envPreset,
      lighting: {
        envPreset,
        envIntensity: 0.38,
        exposure: 1.0,
        hemiSkyHex: 0xdce4ee,
        hemiGroundHex: 0x7d8896,
        hemiIntensity: 0.62,
        keyColorHex: 0xf4f7fb,
        keyIntensity: 1.15,
        fillColorHex: 0xb9cadf,
        fillIntensity: 0.42,
        rimColorHex: 0xe6effa,
        rimIntensity: 0.34,
        practicalColorHex: 0xfff0d4,
        practicalIntensity: 2.2,
        practicalDistance: 8.0,
        shadowMapSize: 2048,
        shadowBias: -0.0004,
        shadowNormalBias: 0.02,
      },
      post: {
        bloomEnabled: true,
        bloomThreshold: 0.92,
        bloomStrength: 0.14,
        bloomRadius: 0.38,
        vignetteStrength: 0.16,
        vignetteSoftness: 0.68,
        gradeShadowsRGB: [0.97, 0.99, 1.02],
        gradeHighlightsRGB: [1.0, 1.0, 1.01],
        saturation: 0.94,
        contrast: 1.04,
        grainStrength: 0.012,
        closeupSoftness: 0.16,
      },
      palette: {
        dominantHex: 0xdbe2ea,
        secondaryHex: 0x64748b,
        accentHex: 0x3b8ea5,
        maxSaturation: 0.54,
      },
      defaultYawRad,
      aoOpacity: 0.3,
      characterTintHex: 0x94a3b8,
      characterTintAlpha: 0.04,
      characterRimHex: 0xe2e8f0,
      characterShadowAlpha: 0.34,
    };
  }

  if (envPreset === 'indoor_warm') {
    return {
      id: 'indoor_warm_stylized',
      envPreset,
      lighting: {
        envPreset,
        envIntensity: 0.34,
        exposure: 1.02,
        hemiSkyHex: 0xf4ead8,
        hemiGroundHex: 0x8c735b,
        hemiIntensity: 0.52,
        keyColorHex: 0xffe9c7, // Warm sunlit window shaft
        keyIntensity: 1.38,
        fillColorHex: 0xb8cfe6, // Cool sky bounce opposite window
        fillIntensity: 0.38,
        rimColorHex: 0xffe4bd,
        rimIntensity: 0.38,
        practicalColorHex: 0xffb870,
        practicalIntensity: 2.8,
        practicalDistance: 8.0,
        shadowMapSize: 2048,
        shadowBias: -0.0004,
        shadowNormalBias: 0.02,
      },
      post: {
        bloomEnabled: true,
        bloomThreshold: 0.9,
        bloomStrength: 0.18,
        bloomRadius: 0.4,
        vignetteStrength: 0.19,
        vignetteSoftness: 0.64,
        gradeShadowsRGB: [0.96, 0.98, 1.03],
        gradeHighlightsRGB: [1.04, 1.01, 0.96],
        saturation: 0.95,
        contrast: 1.04,
        grainStrength: 0.012,
        closeupSoftness: 0.18,
      },
      palette: {
        dominantHex: 0xe8dfd1,
        secondaryHex: 0x7c5e44,
        accentHex: 0xd48b4b,
        maxSaturation: 0.56,
      },
      defaultYawRad,
      aoOpacity: 0.34,
      characterTintHex: 0x5c432c,
      characterTintAlpha: 0.05,
      characterRimHex: 0xffe2b8,
      characterShadowAlpha: 0.36,
    };
  }

  // Default: Outdoor stylized daylight
  return {
    id: 'day_stylized',
    envPreset: 'day',
    lighting: {
      envPreset: 'day',
      envIntensity: 0.38,
      exposure: 1.04,
      hemiSkyHex: 0xcbe3fa,
      hemiGroundHex: 0x85755e,
      hemiIntensity: 0.56,
      keyColorHex: 0xfff1d4,
      keyIntensity: 1.55,
      fillColorHex: 0xa4c8eb,
      fillIntensity: 0.4,
      rimColorHex: 0xfff5e0,
      rimIntensity: 0.42,
      practicalColorHex: 0xffca7a,
      practicalIntensity: 1.4,
      practicalDistance: 7.0,
      shadowMapSize: 2048,
      shadowBias: -0.0004,
      shadowNormalBias: 0.02,
    },
    post: {
      bloomEnabled: true,
      bloomThreshold: 0.92,
      bloomStrength: 0.16,
      bloomRadius: 0.38,
      vignetteStrength: 0.16,
      vignetteSoftness: 0.68,
      gradeShadowsRGB: [0.96, 0.98, 1.03],
      gradeHighlightsRGB: [1.03, 1.01, 0.97],
      saturation: 0.96,
      contrast: 1.04,
      grainStrength: 0.011,
      closeupSoftness: 0.16,
    },
    palette: {
      dominantHex: 0x8ba8c4,
      secondaryHex: 0x5d7a52,
      accentHex: 0xd99b52,
      maxSaturation: 0.58,
    },
    defaultYawRad,
    aoOpacity: 0.32,
    characterTintHex: 0x4b6b8a,
    characterTintAlpha: 0.03,
    characterRimHex: 0xfff1cc,
    characterShadowAlpha: 0.34,
  };
}
