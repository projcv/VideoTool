import * as THREE from 'three';
import type { TimeOfDay } from '../../shared/schemas';
import type { LightingPresetId, Vec3 } from './SceneDefinition';

export interface LightingPresetConfig {
  id: LightingPresetId;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyColorHex: number;
  keyIntensity: number;
  keyPosition: Vec3;
  fillColorHex: number;
  fillIntensity: number;
  fillPosition: Vec3;
  rimColorHex: number;
  rimIntensity: number;
  rimPosition: Vec3;
  backgroundHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  exposure: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  day: {
    id: 'day',
    hemiSkyHex: 0xd8eafc,
    hemiGroundHex: 0x8f7c64,
    hemiIntensity: 0.56,
    keyColorHex: 0xfff0d0,
    keyIntensity: 1.58,
    keyPosition: [4.2, 6.8, 4.4],
    fillColorHex: 0xa6c8eb,
    fillIntensity: 0.42,
    fillPosition: [-4.5, 3.5, 3.0],
    rimColorHex: 0xfff4de,
    rimIntensity: 0.44,
    rimPosition: [-2.0, 4.5, -5.0],
    backgroundHex: 0x9ec5e8,
    fogHex: 0xcce0f2,
    fogNear: 12,
    fogFar: 38,
    exposure: 1.04,
  },
  indoor_warm: {
    id: 'indoor_warm',
    hemiSkyHex: 0xf4e8d4,
    hemiGroundHex: 0x7c634b,
    hemiIntensity: 0.52,
    keyColorHex: 0xffe6bf,
    keyIntensity: 1.38,
    keyPosition: [2.8, 3.8, 3.2],
    fillColorHex: 0xb7cfe6,
    fillIntensity: 0.38,
    fillPosition: [-3.4, 2.4, 2.6],
    rimColorHex: 0xffe0b8,
    rimIntensity: 0.36,
    rimPosition: [0.0, 2.8, -3.2],
    backgroundHex: 0xe6dcd0,
    fogHex: 0xe6dcd0,
    fogNear: 10,
    fogFar: 26,
    exposure: 1.02,
  },
  dusk: {
    id: 'dusk',
    hemiSkyHex: 0xdca17e,
    hemiGroundHex: 0x4b3830,
    hemiIntensity: 0.48,
    keyColorHex: 0xf29f5e,
    keyIntensity: 1.5,
    keyPosition: [5.5, 3.2, 3.0],
    fillColorHex: 0x7b98c4,
    fillIntensity: 0.38,
    fillPosition: [-4.2, 2.8, 2.8],
    rimColorHex: 0xf5c39c,
    rimIntensity: 0.52,
    rimPosition: [-1.5, 3.0, -4.5],
    backgroundHex: 0xc97b55,
    fogHex: 0xd99e7e,
    fogNear: 11,
    fogFar: 34,
    exposure: 1.02,
  },
  night: {
    id: 'night',
    hemiSkyHex: 0x45608f,
    hemiGroundHex: 0x121824,
    hemiIntensity: 0.28, // Low ambient so shadows have real depth and warm lamps pop
    keyColorHex: 0x7d9ed6, // Cool moonlight
    keyIntensity: 0.72,
    keyPosition: [2.8, 4.2, 3.2],
    fillColorHex: 0x374c70,
    fillIntensity: 0.24,
    fillPosition: [-3.8, 2.6, 2.4],
    rimColorHex: 0x91b4eb,
    rimIntensity: 0.48,
    rimPosition: [0.0, 3.2, -4.2],
    backgroundHex: 0x0b1222,
    fogHex: 0x131e33,
    fogNear: 9,
    fogFar: 28,
    exposure: 0.95,
  },
  neon: {
    id: 'neon',
    hemiSkyHex: 0x3b6e9c,
    hemiGroundHex: 0x13182b,
    hemiIntensity: 0.3,
    keyColorHex: 0x7ad6eb,
    keyIntensity: 1.05,
    keyPosition: [3.2, 3.8, 3.5],
    fillColorHex: 0x9b6bc2,
    fillIntensity: 0.42,
    fillPosition: [-3.6, 2.5, 2.5],
    rimColorHex: 0x5ec8e5,
    rimIntensity: 0.56,
    rimPosition: [0.0, 3.5, -4.0],
    backgroundHex: 0x080c1a,
    fogHex: 0x0f1629,
    fogNear: 9,
    fogFar: 28,
    exposure: 1.0,
  },
  overcast: {
    id: 'overcast',
    hemiSkyHex: 0xd8e0e8,
    hemiGroundHex: 0x7a8594,
    hemiIntensity: 0.62,
    keyColorHex: 0xf2f6fa,
    keyIntensity: 1.12,
    keyPosition: [2.5, 6.0, 4.0],
    fillColorHex: 0xbac8d9,
    fillIntensity: 0.42,
    fillPosition: [-3.5, 3.5, 3.0],
    rimColorHex: 0xe2eaf4,
    rimIntensity: 0.3,
    rimPosition: [0.0, 4.0, -4.0],
    backgroundHex: 0xc2ccd8,
    fogHex: 0xd0d8e2,
    fogNear: 10,
    fogFar: 32,
    exposure: 1.0,
  },
  studio: {
    id: 'studio',
    hemiSkyHex: 0xdbe6f2,
    hemiGroundHex: 0x3b4759,
    hemiIntensity: 0.44,
    keyColorHex: 0xf7fafc,
    keyIntensity: 1.32,
    keyPosition: [3.2, 4.5, 4.2],
    fillColorHex: 0x9fc9e3,
    fillIntensity: 0.48,
    fillPosition: [-3.8, 3.0, 3.2],
    rimColorHex: 0x5ec8e5,
    rimIntensity: 0.52,
    rimPosition: [0.0, 3.8, -4.2],
    backgroundHex: 0x0d1526,
    fogHex: 0x0f172a,
    fogNear: 12,
    fogFar: 34,
    exposure: 1.02,
  },
  candlelight: {
    id: 'candlelight',
    hemiSkyHex: 0x3b4d71,
    hemiGroundHex: 0x24150c,
    hemiIntensity: 0.24,
    keyColorHex: 0x7b98d1,
    keyIntensity: 0.58,
    keyPosition: [2.4, 3.2, 2.8],
    fillColorHex: 0x523724,
    fillIntensity: 0.24,
    fillPosition: [-2.8, 2.0, 2.0],
    rimColorHex: 0xffc680,
    rimIntensity: 0.36,
    rimPosition: [0.0, 2.6, -3.5],
    backgroundHex: 0x140e0a,
    fogHex: 0x1e150f,
    fogNear: 8,
    fogFar: 24,
    exposure: 0.96,
  },
};

export function resolveLightingPreset(
  timeOfDay: TimeOfDay,
  isIndoor: boolean,
  preferred?: LightingPresetId,
): LightingPresetConfig {
  if (timeOfDay === 'night') {
    if (preferred === 'neon' || preferred === 'candlelight') {
      return LIGHTING_PRESETS[preferred];
    }
    return LIGHTING_PRESETS.night;
  }
  if (timeOfDay === 'sunset') {
    return LIGHTING_PRESETS.dusk;
  }
  if (preferred) {
    return LIGHTING_PRESETS[preferred];
  }
  return isIndoor ? LIGHTING_PRESETS.indoor_warm : LIGHTING_PRESETS.day;
}

/**
 * Resolve a LightingPresetConfig from:
 * 1) Explicit per-shot `light:` override (`shotLightingOverride`) — highest priority
 * 2) Scene `isIndoor` + `timeOfDay` modulated by the ProductionPack's lighting bias
 *    (daytime indoor -> `indoor_warm`/`studio`, daytime outdoor -> `day`, never dark `candlelight` on day shots;
 *     nighttime indoor warm -> `candlelight`, nighttime outdoor -> `night` or pack `neon`).
 */
export function resolvePackLightingPreset(
  packLightingPreset: LightingPresetId | undefined,
  timeOfDay: TimeOfDay,
  isIndoor: boolean,
  shotLightingOverride?: LightingPresetId,
): LightingPresetConfig {
  if (shotLightingOverride && LIGHTING_PRESETS[shotLightingOverride]) {
    return LIGHTING_PRESETS[shotLightingOverride];
  }

  if (timeOfDay === 'day') {
    if (isIndoor) {
      if (packLightingPreset === 'studio') return LIGHTING_PRESETS.studio;
      if (packLightingPreset === 'overcast') return LIGHTING_PRESETS.overcast;
      return LIGHTING_PRESETS.indoor_warm;
    }
    if (packLightingPreset === 'overcast') return LIGHTING_PRESETS.overcast;
    return LIGHTING_PRESETS.day;
  }

  if (timeOfDay === 'sunset') {
    if (packLightingPreset === 'candlelight' && isIndoor) {
      return LIGHTING_PRESETS.candlelight;
    }
    return LIGHTING_PRESETS.dusk;
  }

  // Nighttime
  if (packLightingPreset === 'neon') return LIGHTING_PRESETS.neon;
  if (packLightingPreset === 'candlelight') return LIGHTING_PRESETS.candlelight;
  if (packLightingPreset === 'indoor_warm' && isIndoor) return LIGHTING_PRESETS.candlelight;
  if (packLightingPreset === 'studio' && isIndoor) return LIGHTING_PRESETS.studio;
  return LIGHTING_PRESETS.night;
}

/**
 * Builds a deterministic 3-point + hemisphere light rig (with 2048px soft shadow-casting key light)
 * tuned for warm-cool stylized realism contrast.
 */
export function buildThreePointLightRig(
  preset: LightingPresetConfig,
  enableShadows = false,
): THREE.Group {
  const rig = new THREE.Group();
  rig.name = `light_rig_${preset.id}`;

  const hemi = new THREE.HemisphereLight(
    preset.hemiSkyHex,
    preset.hemiGroundHex,
    preset.hemiIntensity,
  );
  hemi.name = 'light_hemi';
  rig.add(hemi);

  const key = new THREE.DirectionalLight(preset.keyColorHex, preset.keyIntensity);
  key.name = 'light_key';
  key.position.set(...preset.keyPosition);
  key.castShadow = enableShadows;
  if (enableShadows) {
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    const d = 8.0;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.022;
    key.shadow.radius = 3;
  }
  rig.add(key);

  const fill = new THREE.DirectionalLight(preset.fillColorHex, preset.fillIntensity);
  fill.name = 'light_fill';
  fill.position.set(...preset.fillPosition);
  rig.add(fill);

  const rim = new THREE.DirectionalLight(preset.rimColorHex, preset.rimIntensity);
  rim.name = 'light_rim';
  rim.position.set(...preset.rimPosition);
  rig.add(rim);

  return rig;
}
