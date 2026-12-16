import type { PackCharacterPreset, PackEnginePreset } from '../types';

export const PAINTED_2D_PARALLAX_ENGINE: PackEnginePreset = {
  stageMode: 'three-25d',
  lookId: 'painted-depth',
  lightingPreset: 'dusk',
  dynamicPropLight: false,
  allowExplainerBoard: false,
  cameraDefaults: {
    cameraPackId: 'camera-documentary-drift',
    defaultMove: 'drift',
    defaultShotSize: 'wide',
    defaultAngle: 'eye-level',
    fovDeg: 40,
    autoDirectEnabled: true,
  },
};

export const PAINTED_2D_PARALLAX_CHARACTER: PackCharacterPreset = {
  rigStyle: 'classic',
  stickerOutlinePx: 0,
  snappyTransitions: false,
  allowedPoses: [
    'idle',
    'talk',
    'point',
    'shrug',
    'walk-1',
    'walk-2',
    'sit',
    'think',
    'hold',
    'wave',
    'cheer',
  ],
  allowedExpressions: ['neutral', 'happy', 'sad', 'worried', 'surprised', 'thinking'],
  screenHeightRatio: [0.32, 0.50],
  allowNoCharacter: true,
};
